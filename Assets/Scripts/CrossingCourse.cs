using UnityEngine;

public sealed class CrossingCourse
{
    public const float FinishZ = 4.8f;
    public const float RiverZ = 3.6f;
    public const float CarHalfWidth = .84f;
    public const float LogHalfWidth = 1.12f;
    public readonly Transform Root;
    public readonly Transform[] Cars = new Transform[3];
    public readonly Transform[] Logs = new Transform[3];
    public readonly Transform[] Coins = new Transform[3];

    public CrossingCourse(Transform root, float eyeHeight)
    {
        Root = root;
        Box(root, "Road", new Vector3(0,.012f,1.2f), new Vector3(11,.024f,.95f), new Color(.23f,.25f,.36f));
        Box(root, "River", new Vector3(0,.012f,RiverZ), new Vector3(11,.024f,.95f), new Color(.015f,.65f,1f));
        for (int stripe = -8; stripe <= 8; stripe++)
        {
            Box(root, "Lane marking", new Vector3(stripe*.6f,.027f,1.2f), new Vector3(.28f,.01f,.035f), Color.white);
            Box(root, "Water glint", new Vector3(stripe*.6f,.027f,RiverZ + Mathf.Sin(stripe)*.29f),
                new Vector3(.22f,.01f,.032f), Color.cyan);
        }

        // Safe lanes have no mesh, so the camera shows the room floor through them.
        for (int i = 0; i < Cars.Length; i++)
        {
            Cars[i] = Group(root,"Traffic");
            Color paint = i == 0 ? new Color(1f,.12f,.045f) : i == 1 ? new Color(1f,.67f,.025f) : new Color(.015f,.9f,.69f);
            Box(Cars[i],"Body",new Vector3(0,.31f,0),new Vector3(CarHalfWidth*2,.39f,.68f),paint);
            Box(Cars[i],"Windows",new Vector3(-.1f,.61f,0),new Vector3(.85f,.31f,.56f),new Color(.43f,.88f,1f));
            Box(Cars[i],"Roof",new Vector3(-.1f,.79f,0),new Vector3(.87f,.07f,.58f),paint);
            for (int side = -1; side <= 1; side += 2)
                for (int axle = -1; axle <= 1; axle += 2)
                    Box(Cars[i],"Wheel",new Vector3(axle*.51f,.15f,side*.34f),new Vector3(.29f,.29f,.12f),Color.black);

            Logs[i] = Group(root,"Drifting log");
            Box(Logs[i],"Wood",new Vector3(0,.11f,0),new Vector3(LogHalfWidth*2,.21f,.88f),new Color(.76f,.31f,.09f));
            Box(Logs[i],"Bark stripe",new Vector3(0,.22f,0),new Vector3(2.08f,.025f,.12f),new Color(1f,.65f,.22f));
            Coins[i] = Group(root,"Coin");
            Coins[i].localPosition = new Vector3(0,Mathf.Min(.95f,eyeHeight*.68f),i*2.4f);
            Box(Coins[i],"Gold",Vector3.zero,new Vector3(.28f,.33f,.09f),new Color(1f,.77f,.025f));
            Box(Coins[i],"Coin face",Vector3.forward*.048f,new Vector3(.1f,.18f,.02f),new Color(1f,.96f,.59f));
        }

        // The start marker indicates where to stand without adding a virtual floor.
        for (int i = 0; i < 4; i++)
        {
            var marker = Box(root,"Start marker",Quaternion.Euler(0,i*90,0)*new Vector3(0,.02f,.32f),
                new Vector3(.18f,.015f,.038f),new Color(1,.69f,.23f));
            marker.localRotation = Quaternion.Euler(0,i*90,0);
        }
    }

    public void Animate(float seconds, int level)
    {
        float difficulty = 1 + Mathf.Min(8,level-1)*.085f;
        for (int i = 0; i < Cars.Length; i++)
        {
            Cars[i].localPosition = new Vector3(Mathf.Repeat(seconds*1.65f*difficulty+i*3.7f,11.1f)-5.55f,0,1.2f);
            Logs[i].localPosition = new Vector3(Mathf.Repeat(i*2.8f-seconds*.68f*difficulty+1.1f,8.4f)-4.2f,0,RiverZ);
            Coins[i].localRotation = Quaternion.Euler(0,seconds*105f,0);
        }
    }

    public void ResetCoins(bool returning)
    {
        for (int i = 0; i < Coins.Length; i++)
            Coins[i].gameObject.SetActive(i != (returning ? 2 : 0));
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
        // Keep directional shading while lifting the palette in dim rooms.
        Material material = obj.GetComponent<Renderer>().material;
        material.color = color;
        if (material.HasProperty("_EmissionColor"))
        {
            material.EnableKeyword("_EMISSION");
            material.SetColor("_EmissionColor", color * .22f);
        }
        return obj.transform;
    }
}
