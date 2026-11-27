using UnityEngine;

public sealed class CrossingRound
{
    public enum Phase { ReturnToStart, Playing, Hit, Complete }
    public Phase State { get; private set; } = Phase.ReturnToStart;
    public int Level { get; private set; } = 1;
    public int Collected { get; private set; }
    public string Hint { get; private set; }
    readonly CrossingCourse course;
    float clock;
    float timeOnIsland;
    float baseline;
    bool onIsland;

    public CrossingRound(CrossingCourse course)
    {
        this.course = course;
        course.Animate(0, Level);
    }

    public void ForgetBaseline()
    {
        onIsland = false;
        timeOnIsland = 0;
    }

    public void Replay()
    {
        if (State == Phase.Complete) Level++;
        Collected = 0;
        clock = 0;
        ForgetBaseline();
        for (int i = 0; i < course.Carrots.Length; i++) course.ShowCarrot(i, true);
        course.Animate(0, Level);
        State = Phase.ReturnToStart;
    }

    // All positions use course-local metres, so rotating the road during placement
    // changes neither the traffic rules nor the pickup zones.
    public void Tick(Vector3 player, float dt)
    {
        if (State == Phase.ReturnToStart)
        {
            Hint = "Stand on the green starting path.";
            if (Mathf.Abs(player.x) < .55f && Mathf.Abs(player.z) < .35f)
                State = Phase.Playing;
            return;
        }
        if (State != Phase.Playing) return;
        clock += dt;
        course.Animate(clock, Level);
        foreach (var car in course.Cars)
        {
            // Distance from the player's floor circle to the nearest point of the car rectangle.
            Vector3 offset = player - car.localPosition;
            float dx = Mathf.Max(0, Mathf.Abs(offset.x) - .375f);
            float dz = Mathf.Max(0, Mathf.Abs(offset.z) - .2f);
            if (dx * dx + dz * dz <= .13f * .13f)
            {
                State = Phase.Hit;
                Hint = "Hit by traffic. Return to the start for another try.";
                return;
            }
        }

        if (Mathf.Abs(player.x) > 1.6f || player.z < -.5f || player.z > CrossingCourse.FinishZ + .5f)
        {
            State = Phase.Hit;
            Hint = "Outside the course. Return to the start.";
            return;
        }

        Vector3 carrot = course.Carrots[Collected].localPosition;
        float forward = player.z - carrot.z;
        if (player.x * player.x + forward * forward > .28f * .28f)
        {
            ForgetBaseline();
            Hint = "Wait for a gap. Cross to the orange marker.";
            return;
        }

        // Sample a standing height before arming. An ordinary step onto the island
        // must not count as a pickup; a phone lift intentionally works like a hop.
        if (!onIsland || (timeOnIsland < .5f && Mathf.Abs(player.y - baseline) > .04f))
        {
            baseline = player.y;
            timeOnIsland = 0;
            onIsland = true;
        }
        timeOnIsland += dt;
        Hint = timeOnIsland < .5f ? "Hold steady on the marker." : "Hop or lift the phone!";
        if (timeOnIsland < .5f || player.y - baseline < .13f) return;
        course.ShowCarrot(Collected++, false);
        ForgetBaseline();
        if (Collected == course.Carrots.Length)
        {
            State = Phase.Complete;
            Hint = "Both carrots collected!";
        }
    }
}
