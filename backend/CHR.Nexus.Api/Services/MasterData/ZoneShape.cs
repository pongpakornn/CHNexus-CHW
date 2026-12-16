namespace Nexus.Services;

/// <summary>shape of a zone / sub zone area: corners [x, z, bend]; same maths as frontend model-line/shape.ts (bend = metres the middle of the edge to the next corner is pushed sideways)</summary>
public static class ZoneShape
{
    public const int MaxCorners = 12, Steps = 12;
    public const double MinSize = 0.25;   // m2
    private static double R2(double v) => Math.Round(v * 100) / 100;
    private static (double X, double Z) Pt(double[][] s, int i) => (s[i % s.Length][0], s[i % s.Length][1]);
    public static double[][] OfBox(double x0, double x1, double z0, double z1) => new[] { new[] { x0, z0, 0d }, new[] { x1, z0, 0d }, new[] { x1, z1, 0d }, new[] { x0, z1, 0d } };

    private static (double X, double Z) Edge(double[][] s, int i, double t)
    {
        var (a, b) = (Pt(s, i), Pt(s, i + 1));
        double l = Math.Sqrt((b.X - a.X) * (b.X - a.X) + (b.Z - a.Z) * (b.Z - a.Z));
        if (l == 0) l = 1;
        double nx = (b.Z - a.Z) / l, nz = -(b.X - a.X) / l, k = 4 * s[i][2] * t * (1 - t);
        return (a.X + (b.X - a.X) * t + nx * k, a.Z + (b.Z - a.Z) * t + nz * k);
    }

    /// <summary>closed outline as straight pieces (first point not repeated)</summary>
    public static List<(double X, double Z)> Outline(double[][] s)
    {
        var o = new List<(double, double)>();
        for (int i = 0; i < s.Length; i++)
            if (s[i][2] != 0) for (int k = 0; k < Steps; k++) o.Add(Edge(s, i, (double)k / Steps));
            else o.Add(Pt(s, i));
        return o;
    }

    public static (double X0, double X1, double Z0, double Z1) Box(double[][] s)
    {
        var o = Outline(s);
        return (R2(o.Min(p => p.X)), R2(o.Max(p => p.X)), R2(o.Min(p => p.Z)), R2(o.Max(p => p.Z)));
    }

    private static bool Inside(double px, double pz, List<(double X, double Z)> o)
    {
        bool inn = false;
        for (int i = 0, j = o.Count - 1; i < o.Count; j = i++)
            if (o[i].Z > pz != o[j].Z > pz && px < (o[j].X - o[i].X) * (pz - o[i].Z) / (o[j].Z - o[i].Z) + o[i].X) inn = !inn;
        return inn;
    }

    private static double Dist(double px, double pz, (double X, double Z) a, (double X, double Z) b)
    {
        double dx = b.X - a.X, dz = b.Z - a.Z, d = dx * dx + dz * dz;
        double t = Math.Max(0, Math.Min(1, ((px - a.X) * dx + (pz - a.Z) * dz) / (d == 0 ? 1 : d)));
        return Math.Sqrt((px - a.X - dx * t) * (px - a.X - dx * t) + (pz - a.Z - dz * t) * (pz - a.Z - dz * t));
    }

    /// <summary>every corner and middle of the pieces of inner stays in outer; tol metres over its line is fine</summary>
    public static bool Inside(double[][] inner, double[][] outer, double tol)
    {
        var o = Outline(outer);
        var n = Outline(inner);
        for (int k = 0; k < n.Count; k++)
        {
            var q = n[(k + 1) % n.Count];
            foreach (var (x, z) in new[] { n[k], ((n[k].X + q.X) / 2, (n[k].Z + q.Z) / 2) })
                if (!Inside(x, z, o) && !o.Select((a, i) => Dist(x, z, a, o[(i + 1) % o.Count])).Any(d => d <= tol + 1e-9)) return false;
        }
        return true;
    }

    public static double Size(double[][] s)
    {
        var o = Outline(s);
        double sum = 0;
        for (int i = 0; i < o.Count; i++) { var n = o[(i + 1) % o.Count]; sum += o[i].X * n.Z - n.X * o[i].Z; }
        return Math.Abs(sum) / 2;
    }

    /// <summary>edges that cross each other = not an area</summary>
    public static bool Crosses(double[][] s)
    {
        var o = Outline(s);
        static int Turn((double X, double Z) a, (double X, double Z) b, (double X, double Z) c) => Math.Sign((b.X - a.X) * (c.Z - a.Z) - (b.Z - a.Z) * (c.X - a.X));
        for (int i = 0; i < o.Count; i++)
            for (int j = i + 2; j < o.Count; j++)
            {
                if (i == 0 && j == o.Count - 1) continue;
                var (a, b, c, d) = (o[i], o[(i + 1) % o.Count], o[j], o[(j + 1) % o.Count]);
                if (Turn(a, b, c) * Turn(a, b, d) < 0 && Turn(c, d, a) * Turn(c, d, b) < 0) return true;
            }
        return false;
    }

    /// <summary>edge length between corner i and the next</summary>
    public static double EdgeLength(double[][] s, int i) { var (a, b) = (Pt(s, i), Pt(s, i + 1)); return Math.Sqrt((b.X - a.X) * (b.X - a.X) + (b.Z - a.Z) * (b.Z - a.Z)); }
}
