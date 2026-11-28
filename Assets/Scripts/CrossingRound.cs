using UnityEngine;

public sealed class CrossingRound
{
    public enum Phase { ReturnToStart, Playing, Hit }
    public Phase State { get; private set; } = Phase.ReturnToStart;
    public int Level { get; private set; } = 1;
    public int Collected { get; private set; }
    public int Furthest { get; private set; }
    public string Hint { get; private set; }
    readonly CrossingCourse course;
    float clock, restingHeight;

    public CrossingRound(CrossingCourse course)
    {
        this.course = course;
        Replay();
    }

    public void Replay()
    {
        State = Phase.ReturnToStart;
        Level = 1;
        Collected = Furthest = 0;
        clock = 0;
        course.ResetCoins(false);
        course.Animate(0, Level);
        Hint = "Stand at the start ring.";
    }

    public void Tick(Vector3 player, float dt)
    {
        if (State == Phase.ReturnToStart)
        {
            if (Mathf.Abs(player.x) < .45f && Mathf.Abs(player.z) < .3f)
            {
                restingHeight = player.y;
                State = Phase.Playing;
            }
            return;
        }
        if (State != Phase.Playing) return;
        clock += dt;
        course.Animate(clock, Level);
        if (Mathf.Abs(player.x) > 2.25f || player.z < -.65f || player.z > CrossingCourse.FinishZ + .65f)
        {
            Hit("Outside the course.");
            return;
        }

        foreach (var car in course.Cars)
        {
            Vector3 offset = player - car.localPosition;
            float dx = Mathf.Max(0, Mathf.Abs(offset.x) - CrossingCourse.CarHalfWidth);
            float dz = Mathf.Max(0, Mathf.Abs(offset.z) - .34f);
            if (dx * dx + dz * dz < .16f * .16f)
            {
                Hit("Traffic collision.");
                return;
            }
        }

        if (Mathf.Abs(player.z - CrossingCourse.RiverZ) < .44f && player.y - restingHeight < .13f)
        {
            bool supported = false;
            foreach (var log in course.Logs)
                supported |= Mathf.Abs(player.x - log.localPosition.x) < CrossingCourse.LogHalfWidth;
            if (!supported)
            {
                Hit("Missed the log.");
                return;
            }
        }

        foreach (var coin in course.Coins)
        {
            Vector3 offset = player - coin.localPosition;
            if (coin.gameObject.activeSelf && offset.x * offset.x + offset.z * offset.z < .32f * .32f)
            {
                coin.gameObject.SetActive(false);
                Collected++;
            }
        }

        bool returning = Level % 2 == 0;
        float progress = returning ? CrossingCourse.FinishZ - player.z : player.z;
        Furthest = Mathf.Max(Furthest, (Level - 1) * 4 + Mathf.Clamp(Mathf.RoundToInt(progress / 1.2f), 0, 4));
        if (progress >= CrossingCourse.FinishZ - .22f)
        {
            Level++;
            course.ResetCoins(!returning);
            Hint = "Turn around for the next crossing.";
        }
        else if (progress > .55f)
            Hint = "Cross between cars. Follow a log across the river.";
    }

    void Hit(string reason)
    {
        State = Phase.Hit;
        Hint = reason + " Return to the start to retry.";
    }
}
