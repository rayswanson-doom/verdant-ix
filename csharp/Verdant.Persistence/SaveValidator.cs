using System.Text.Json.Nodes;

namespace Verdant.Persistence;

/// <summary>
/// Lenient-in, strict-out validation that mirrors <c>validateState</c> / <c>validateExplore</c> in
/// src/game/types.ts: unknown or malformed values are repaired to defaults; a structurally invalid
/// player/tier/playtime makes the whole state invalid (null).
/// </summary>
public static class SaveValidator
{
    private static bool Num(JsonNode? n, out double d)
    {
        d = 0;
        if (n is JsonValue v && v.TryGetValue<double>(out d)) return double.IsFinite(d);
        return false;
    }

    private static bool Str(JsonNode? n, out string s)
    {
        s = "";
        if (n is JsonValue v && v.TryGetValue<string>(out var t) && t is not null) { s = t; return true; }
        return false;
    }

    private static List<string> Strs(JsonNode? n, int max = 400)
    {
        var l = new List<string>();
        if (n is JsonArray a)
            foreach (var x in a)
                if (Str(x, out var s) && l.Count < max) l.Add(s);
        return l;
    }

    public static GameStateDto? Validate(JsonNode? raw)
    {
        if (raw is not JsonObject r) return null;
        if (r["player"] is not JsonObject p) return null;
        if (!Num(p["x"], out var x) || !Num(p["z"], out var z) || !Num(p["hp"], out var hp) || !Num(p["maxHp"], out var maxHp)) return null;
        if (!Num(r["tier"], out var tier) || !Num(r["playtimeMs"], out var playtime)) return null;
        if (maxHp <= 0 || hp < 0 || hp > maxHp) return null;
        var flags = new Dictionary<string, bool>();
        if (r["flags"] is JsonObject fo)
            foreach (var kv in fo)
                if (kv.Value is JsonValue v && v.TryGetValue<bool>(out var b)) flags[kv.Key] = b;
        return new GameStateDto
        {
            Player = new PlayerStateDto { X = x, Z = z, Hp = hp, MaxHp = maxHp },
            Ex = ValidateExplore(r["ex"]),
            Tier = (int)Math.Max(0, Math.Floor(tier)),
            PlaytimeMs = Math.Max(0, playtime),
            Flags = flags,
        };
    }

    public static ExploreStateDto ValidateExplore(JsonNode? raw)
    {
        var d = NewExplore();
        if (raw is not JsonObject r) return d;

        int floor = 0;
        if (Num(r["floor"], out var fl) && Catalog.Floors.ContainsKey((int)Math.Floor(fl))) floor = (int)Math.Floor(fl);
        var info = Catalog.Floors[floor];
        string node = Str(r["node"], out var nd) && Array.IndexOf(info.Nodes, nd) >= 0 ? nd : info.Start;

        var inv = Strs(r["inventory"]).Where(i => Catalog.ItemSlots.ContainsKey(i)).ToList();
        var equip = new EquipDto();
        if (r["equip"] is JsonObject eo)
            foreach (var slot in EquipDto.Slots)
                if (Str(eo[slot], out var id) && inv.Contains(id) && Catalog.ItemSlots.TryGetValue(id, out var s) && s == slot)
                    equip.Set(slot, id);

        var restored = new List<bool>();
        for (int i = 0; i < Catalog.RepairCount; i++)
            restored.Add(r["restored"] is JsonArray ra && i < ra.Count && ra[i] is JsonValue rv && rv.TryGetValue<bool>(out var rb) && rb);

        string obj = Str(r["objective"], out var o) ? o : "";
        if (obj.Length > 200) obj = obj.Substring(0, 200);

        d.Floor = floor;
        d.Node = node;
        d.Energy = Num(r["energy"], out var en) ? Math.Max(0, Math.Min(Catalog.MaxEnergy, en)) : Catalog.MaxEnergy;
        d.Warmth = Num(r["warmth"], out var wm) ? Math.Max(0, Math.Min(100, wm)) : Catalog.StartWarmth;
        d.Inventory = inv;
        d.Equip = equip;
        d.Flags = Strs(r["flags"]).Where(f => Catalog.Flags.Contains(f)).ToList();
        d.Taken = Strs(r["taken"]);
        d.Restored = restored;
        d.Seen = Strs(r["seen"]);
        d.Phase = Str(r["phase"], out var ph) && ph == "free" ? "free" : "wake";
        d.Objective = obj;
        d.Walked = Num(r["walked"], out var wk) ? Math.Max(0, wk) : 0;
        return d;
    }

    public static ExploreStateDto NewExplore()
    {
        var f = Catalog.Floors[0];
        return new ExploreStateDto
        {
            Floor = 0,
            Node = f.Start,
            Restored = Enumerable.Repeat(false, Catalog.RepairCount).ToList(),
        };
    }

    public static GameStateDto NewGame() => new()
    {
        Player = new PlayerStateDto { X = 230, Z = 1130, Hp = 100, MaxHp = 100 },
        Ex = NewExplore(),
    };

    /// <summary>RAECHAL memory: counters clamped, unknown notes dropped, a non-loop-safe keepsake refused.</summary>
    public static RaechalMemoryDto ValidateRaechal(JsonNode? raw)
    {
        var m = new RaechalMemoryDto();
        if (raw is not JsonObject r) return m;
        long N(JsonNode? n, double max = 1e6) => Num(n, out var v) ? (long)Math.Max(0, Math.Min(max, Math.Floor(v))) : 0;
        m.Boots = N(r["boots"]);
        m.Resets = N(r["resets"]);
        m.FirstSeen = N(r["firstSeen"], 1e15);
        m.LastSeen = N(r["lastSeen"], 1e15);
        m.Learned = Strs(r["learned"], 50);
        m.Endings = N(r["endings"]);
        m.Notes = Strs(r["notes"], 100).Where(i => Catalog.ItemSlots.ContainsKey(i)).ToList();
        m.Carried = Str(r["carried"], out var c) && Catalog.LoopSafe.Contains(c) ? c : null;
        return m;
    }
}
