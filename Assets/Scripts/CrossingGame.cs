using System.Collections.Generic;
using Unity.XR.CoreUtils;
using UnityEngine;
using UnityEngine.XR.ARFoundation;
using UnityEngine.XR.ARSubsystems;

public sealed class CrossingGame : MonoBehaviour
{
    Camera view;
    AudioSource feedback;
    AudioClip pickupTone;
    AudioClip hitTone;
    CrossingCourse course;
    CrossingRound round;
    ARRaycastManager raycasts;
    ARPlaneManager planes;
    ARAnchorManager anchors;
    ARAnchor anchor;
    readonly List<ARRaycastHit> hits = new List<ARRaycastHit>();
    ARPlane floor;
    Pose placement;
    string status;
    float jumpTime;
    bool paused;

    // Play mode always uses the simulator, even if the active build target is Android.
    static bool OnPhone => Application.platform == RuntimePlatform.Android;

    void Start()
    {
        Application.targetFrameRate = 30;
        view = new GameObject("Player camera").AddComponent<Camera>();
        view.tag = "MainCamera";
        view.gameObject.AddComponent<AudioListener>();
        feedback = gameObject.AddComponent<AudioSource>();
        pickupTone = Tone("Pickup", 740, .15f);
        hitTone = Tone("Hit", 155, .22f);
        view.nearClipPlane = .05f;
        var light = new GameObject("Daylight").AddComponent<Light>();
        light.type = LightType.Directional;
        light.transform.rotation = Quaternion.Euler(48, -35, 0);
        RenderSettings.ambientLight = Color.gray;

        if (OnPhone)
        {
            var rig = new GameObject("AR origin");
            rig.SetActive(false);
            var offset = new GameObject("Camera offset");
            offset.transform.SetParent(rig.transform, false);
            view.transform.SetParent(offset.transform, false);
            var origin = rig.AddComponent<XROrigin>();
            origin.CameraFloorOffsetObject = offset;
            origin.Camera = view;
            origin.CameraYOffset = 0;
            view.gameObject.AddComponent<ARCameraManager>();
            view.gameObject.AddComponent<ARCameraBackground>();
            view.gameObject.AddComponent<ARPoseDriver>();
            planes = rig.AddComponent<ARPlaneManager>();
            planes.requestedDetectionMode = PlaneDetectionMode.Horizontal;
            raycasts = rig.AddComponent<ARRaycastManager>();
            anchors = rig.AddComponent<ARAnchorManager>();
            rig.SetActive(true);
            var session = new GameObject("AR session");
            session.AddComponent<ARInputManager>();
            session.AddComponent<ARSession>();
        }
        else
        {
            view.backgroundColor = new Color(.51f, .76f, .89f);
            view.clearFlags = CameraClearFlags.SolidColor;
            view.transform.SetPositionAndRotation(new Vector3(0, 1.35f, 0), Quaternion.Euler(27, 0, 0));
            StartCourse(new GameObject("Practice course").transform);
        }
    }

    void StartCourse(Transform root)
    {
        float holdingHeight = root.InverseTransformPoint(view.transform.position).y;
        course = new CrossingCourse(root, Mathf.Clamp(holdingHeight, .6f, 2f));
        round = new CrossingRound(course);
        status = null;
    }

    void Update()
    {
        if (OnPhone)
        {
            paused = ARSession.state != ARSessionState.SessionTracking ||
                (course != null && (anchor == null || anchor.trackingState != TrackingState.Tracking));
            if (paused)
            {
                floor = null;

                status = ARSession.state == ARSessionState.Unsupported
                    ? "AR unavailable. Check Google Play Services for AR."
                    : "Move the phone slowly and point at a well-lit floor.";
                return;
            }
            if (course == null)
            {
                FindFloor();
                return;
            }
        }
        else
        {
            // Translate the same player transform the phone would drive.
            float x = Axis(KeyCode.D, KeyCode.RightArrow, KeyCode.A, KeyCode.LeftArrow);
            float z = Axis(KeyCode.W, KeyCode.UpArrow, KeyCode.S, KeyCode.DownArrow);
            Vector3 pos = view.transform.position + Vector3.ClampMagnitude(new Vector3(x, 0, z), 1)
                * Time.deltaTime * 1.15f;
            if (Input.GetKeyDown(KeyCode.Space)) jumpTime = .5f;
            jumpTime = Mathf.Max(0, jumpTime - Time.deltaTime);
            pos.y = 1.35f + .23f * Mathf.Sin(jumpTime / .5f * Mathf.PI);
            view.transform.position = pos;
        }
        status = null;
        int previousScore = round.Collected;
        var previousState = round.State;
        round.Tick(course.Root.InverseTransformPoint(view.transform.position), Time.deltaTime);
        if (round.Collected > previousScore) feedback.PlayOneShot(pickupTone);
        if (round.State == CrossingRound.Phase.Hit && previousState != round.State)
            feedback.PlayOneShot(hitTone);
    }

    // Short synthesised cues keep the build independent of external audio assets.
    static AudioClip Tone(string name, int frequency, float duration)
    {
        const int rate = 22050;
        var samples = new float[Mathf.CeilToInt(rate * duration)];
        for (int i = 0; i < samples.Length; i++)
        {
            float envelope = 1f - (float)i / samples.Length;
            samples[i] = .25f * envelope * Mathf.Sin(2f * Mathf.PI * frequency * i / rate);
        }
        var clip = AudioClip.Create(name, samples.Length, 1, rate, false);
        clip.SetData(samples, 0);
        return clip;
    }

    static int Axis(KeyCode positive, KeyCode positiveArrow, KeyCode negative, KeyCode negativeArrow)
    {
        int forward = Input.GetKey(positive) || Input.GetKey(positiveArrow) ? 1 : 0;
        int backward = Input.GetKey(negative) || Input.GetKey(negativeArrow) ? 1 : 0;
        return forward - backward;
    }

    void FindFloor()
    {
        floor = null;
        status = "Aim the centre of the screen at the floor where the starting path should be.";
        if (!raycasts.Raycast(new Vector2(Screen.width * .5f, Screen.height * .5f), hits,
            TrackableType.PlaneWithinPolygon)) return;

        Vector3 forward = Vector3.ProjectOnPlane(view.transform.forward, Vector3.up);
        if (forward.sqrMagnitude < .02f) return;
        foreach (var hit in hits)
        {
            ARPlane candidate = planes.GetPlane(hit.trackableId);
            Vector3 point = hit.pose.position;
            float drop = view.transform.position.y - point.y;
            if (candidate == null || candidate.alignment != PlaneAlignment.HorizontalUp ||
                candidate.trackingState != TrackingState.Tracking || drop < .15f || hit.distance > 3f)
                continue;
            if (floor != null && point.y >= placement.position.y) continue;
            floor = candidate;
            placement = new Pose(point, Quaternion.LookRotation(forward.normalized));
        }
        if (floor != null) status = "Floor surface found. Face a clear 4.8 m path and place the start.";

    }

    void OnGUI()
    {
        float scale = Mathf.Max(.75f, Mathf.Min(Screen.width / 820f, Screen.height / 450f));
        GUI.matrix = Matrix4x4.Scale(new Vector3(scale, scale, 1));
        float w = Screen.width / scale;
        float h = Screen.height / scale;
        var label = new GUIStyle(GUI.skin.label) { fontSize = 18, wordWrap = true };
        GUI.Box(new Rect(8, 8, Mathf.Min(w - 16, 640), 92), "");
        string title = round == null ? "LANTERN RUN" :
            $"LANTERN RUN    Level {round.Level}    Coins {round.Collected}    Score {round.Furthest + round.Collected}";
        GUI.Label(new Rect(20, 13, w - 40, 28), title, label);
        GUI.Label(new Rect(20, 42, Mathf.Min(w - 40, 610), 56), status ?? round?.Hint ?? "", label);
        if (course == null)
        {
            GUI.Label(new Rect(w / 2 - 8, h / 2 - 13, 22, 26), "+", label);
            if (floor != null && GUI.Button(new Rect(w / 2 - 100, h - 65, 200, 50), "Place crossing"))
            {
                anchor = anchors.AttachAnchor(floor, placement);
                if (anchor != null)
                {
                    // Set the start beneath the phone while keeping the floor anchor on the measured plane.
                    Transform start = new GameObject("Crossing origin").transform;
                    start.SetParent(anchor.transform, false);
                    Vector3 position = view.transform.position;
                    position.y = placement.position.y;
                    start.SetPositionAndRotation(position, placement.rotation);
                    StartCourse(start);
                }
            }
            return;
        }
        if (OnPhone && GUI.Button(new Rect(12, h - 56, 145, 44), "Rescan floor"))
        {
            if (anchor != null) Destroy(anchor.gameObject);
            course = null;
            round = null;
            anchor = null;
            floor = null;
            return;
        }
        if (!OnPhone)
            GUI.Box(new Rect(12, h - 40, 345, 30), "WASD / arrows to walk   |   Space to hop");
        if (!paused && (round.State == CrossingRound.Phase.Hit))
        {
            const string action = "Try again";
            if (GUI.Button(new Rect(w - 170, h - 60, 155, 48), action)) round.Replay();
        }
    }
}
