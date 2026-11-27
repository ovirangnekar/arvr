# Carrot Crossing

## Play in a browser

Open **index.html** in Chrome and choose **Practice in 3D**. It runs offline with a keyboard or the on-screen buttons. Walk beneath a floating carrot, hold still for half a second, then hop. Collect both carrots to play a faster round.

For first-person AR, serve the same file over HTTPS and open it directly in Android Chrome with Google Play Services for AR installed. Choose **Play in AR** facing a clear path. Street mode uses an 8 m route and compact mode uses a 3.2 m route.

Aim at a recognizable spot on the bare floor, such as a tile seam. Hold briefly until the gold start marker appears on that spot, then tap **Place crossing**. If the phone cannot identify the floor at playing height, point down from about 25 cm above the floor until **Floor measured** appears. Raise the phone and aim at the starting spot again. Take a step sideways to check the marker stays on the seam. Use **Reposition** to scan another spot.

Step onto the marker to begin. Wait for gaps, walk beneath each floating carrot, and lift the phone about 13 cm when prompted. After a hit or a win, walk back to the start.

To host using GitHub Pages, choose **Settings → Pages → Deploy from a branch → main → / (root)** and open the site URL GitHub reports. The web game uses JavaScript, WebGL and WebXR. All browser code lives in index.html, with no packages or build step.

## Unity edition


A first-person Android AR crossing game for a short, clear indoor space. Place two virtual roads on the floor, wait for gaps in opposing traffic, and pick up the carrots on the central pedestrian island and far footpath. A small hop or a deliberate phone lift collects a carrot. Complete a round to unlock faster traffic on the same course.

## Play on a laptop

1. In Unity Hub install **Unity 2022.3.62f1**. Add this repository as an existing project. Allow Package Manager to finish importing.
2. Open **Assets/Scenes/Crossing.unity** and press **Play**. The scene constructs its geometry and camera when the game starts.
3. Walk with **WASD** or **arrow keys**. Stop on an orange square until the HUD asks you to hop, then press **Space**. A car hit ends the round. Click **Try again** or **Next level**, then walk back to the starting path while traffic is frozen.

## Install on the Galaxy M22

1. Add **Android Build Support**, **Android SDK & NDK Tools**, and **OpenJDK** to the same editor installation in Unity Hub. On the phone install or update **Google Play Services for AR**.
2. In Unity select **File > Build Settings > Android > Switch Platform**. Open **Project Settings > XR Plug-in Management**, select the Android tab, enable **ARCore**, and leave **Initialize XR on Startup** enabled. Use the built-in render pipeline and the legacy Input Manager (or Both) for this project.
3. Select **Carrot Crossing > Build Android APK**. The build script sets ARM64, IL2CPP, OpenGL ES 3, and landscape orientation. Copy **Builds/CarrotCrossing.apk** to the phone to install, or enable USB debugging and run `adb install -r Builds/CarrotCrossing.apk` on a connected laptop.
4. Grant camera permission. Face along a clear indoor play area with at least **3.2 m ahead of the start**, plus room around the edges. Slowly scan a textured floor. Aim the crosshair at your starting spot and tap **Place crossing**. Step onto the first green path to begin.
5. Walk across the first road when clear. Stand over the orange marker for half a second, then lift the phone about **13 cm** or hop gently while holding it steady. Repeat on the far path. The game measures phone height, so a standing lift works too. Use a clear room and keep the roads virtual.
6. If tracking is interrupted, traffic and pickup checks pause. Point the camera back at the course. Restart the app to place a new course.

## How the code fits together

| File | Responsibility |
| --- | --- |
| Assets/Scripts/CrossingGame.cs | Creates the AR session or keyboard simulator, anchors the course to a detected horizontal surface, and converts the player position into course coordinates. |
| Assets/Scripts/CrossingCourse.cs | Builds the roads, cars and carrots from original coloured primitives. Moves cars in opposite directions using metres per second. |
| Assets/Scripts/CrossingRound.cs | Handles collisions on the floor, standing-height calibration, one-time pickups, retries and difficulty. |
| Assets/Editor/AndroidBuild.cs | Checks the Android loader and builds the playable scene into an APK. |

The small ground marker helps locate a carrot when it is overhead and outside the camera frame. A car collision uses a circle for the player's footprint and a rectangle for the vehicle. This keeps collisions consistent across different phone holding heights. Traffic speed starts at 0.85 m/s, increases by 0.2 m/s per completed level and caps at 1.85 m/s.

## Quick playtest

- Wait on the starting path and let a car pass. Walking into the next car should end the round.
- Stand on the central island without lifting. After the prompt changes, lift once. The counter should show 1/2, including if you lift again on that island.
- Collect the far carrot. Start the next level and walk back to the starting path. The carrot counter should reset and traffic should run faster.
- On Android, interrupt tracking on an island. When tracking returns, the pickup should require a fresh steady baseline.
