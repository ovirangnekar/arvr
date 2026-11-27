using UnityEngine;

public sealed class CrossingCourse
{
    public const float FinishZ = 3.2f;
    public const float LaneSpacing = 1.6f;
    public readonly Transform Root;
    public readonly Transform[] Cars = new Transform[2];
    public readonly Transform[] Carrots = new Transform[2];
    readonly Transform[] markers = new Transform[2];
    static readonly Color Grass = new Color(.26f, .68f, .32f);
    static readonly Color Orange = new Color(1f, .43f, .06f);

    public CrossingCourse(Transform root, float eyeHeight)
    {
        Root = root;
        for (int i = 0; i < 3; i++)
            Box(root, "Safe footpath", new Vector3(0, .01f, i * LaneSpacing),
                new Vector3(3.2f, .02f, .7f), Grass);

        for (int lane = 0; lane < 2; lane++)
        {
            float roadZ = LaneSpacing * (lane + .5f);
            Box(root, "Road", new Vector3(0, .01f, roadZ), new Vector3(3.2f, .02f, .9f), Color.gray);
            for (int stripe = -3; stripe <= 3; stripe++)
                Box(root, "Lane marking", new Vector3(stripe * .45f, .027f, roadZ),
                    new Vector3(.24f, .01f, .03f), Color.white);

            Cars[lane] = Group(root, "Car");
            Color paint = lane == 0 ? Color.red : new Color(.13f, .5f, 1f);
            Box(Cars[lane], "Body", new Vector3(0, .18f, 0), new Vector3(.75f, .2f, .4f), paint);
            Box(Cars[lane], "Cabin", new Vector3(0, .34f, 0), new Vector3(.4f, .15f, .34f), Color.cyan);
            for (int axle = -1; axle <= 1; axle += 2)
                for (int side = -1; side <= 1; side += 2)
                    Box(Cars[lane], "Wheel", new Vector3(axle * .22f, .1f, side * .2f),
                        new Vector3(.14f, .14f, .06f), Color.black);

            float islandZ = (lane + 1) * LaneSpacing;
            markers[lane] = Box(root, "Stand here", new Vector3(0, .032f, islandZ),
                new Vector3(.48f, .014f, .48f), Orange);
            Carrots[lane] = Group(root, "Carrot");
            Carrots[lane].localPosition = new Vector3(0, eyeHeight + .28f, islandZ);
            Box(Carrots[lane], "Root", Vector3.zero, new Vector3(.13f, .22f, .13f), Orange);
            Box(Carrots[lane], "Tip", Vector3.down * .14f, new Vector3(.07f, .08f, .07f), Orange);
            Box(Carrots[lane], "Leaves", Vector3.up * .15f, new Vector3(.1f, .12f, .07f), Grass);
        }
    }

    // Run on a clock that stops during tracking loss or between rounds.
    public void Animate(float seconds, int level)
    {
        float speed = Mathf.Min(.85f + .2f * (level - 1), 1.85f);
        for (int i = 0; i < Cars.Length; i++)
        {
            float x = Mathf.Repeat(seconds * speed + i * 1.4f, 4.2f) - 2.1f;
            Cars[i].localPosition = new Vector3(i == 0 ? x : -x, 0, (i + .5f) * LaneSpacing);
            Carrots[i].localRotation = Quaternion.Euler(0, seconds * 65, 12);
        }
    }

    public void ShowCarrot(int index, bool visible)
    {
        Carrots[index].gameObject.SetActive(visible);
        markers[index].gameObject.SetActive(visible);
    }

    static Transform Group(Transform parent, string name)
    {
        var item = new GameObject(name).transform;
        item.SetParent(parent, false);
        return item;
    }

    static Transform Box(Transform parent, string name, Vector3 position, Vector3 size, Color color)
    {
        var obj = GameObject.CreatePrimitive(PrimitiveType.Cube);
        obj.name = name;
        obj.transform.SetParent(parent, false);
        obj.transform.localPosition = position;
        obj.transform.localScale = size;
        obj.GetComponent<Collider>().enabled = false;
        obj.GetComponent<Renderer>().material.color = color;
        return obj.transform;
    }
}
