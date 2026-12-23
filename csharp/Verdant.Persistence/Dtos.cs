using System.Text.Json.Serialization;

namespace Verdant.Persistence;

/// <summary>Outer save slot wrapper: {v, savedAt, checksum, data}. <c>data</c> is the JSON text of <see cref="GameStateDto"/>.</summary>
public sealed class SaveEnvelope
{
    [JsonPropertyName("v")] public int V { get; set; }
    [JsonPropertyName("savedAt")] public long SavedAt { get; set; }
    [JsonPropertyName("checksum")] public string Checksum { get; set; } = "";
    [JsonPropertyName("data")] public string Data { get; set; } = "";
}

public sealed class PlayerStateDto
{
    [JsonPropertyName("x")] public double X { get; set; }
    [JsonPropertyName("z")] public double Z { get; set; }
    [JsonPropertyName("hp")] public double Hp { get; set; }
    [JsonPropertyName("maxHp")] public double MaxHp { get; set; }
}

/// <summary>Equipped item id per slot (null = empty). Every id must also be in the inventory.</summary>
public sealed class EquipDto
{
    [JsonPropertyName("weapon")] public string? Weapon { get; set; }
    [JsonPropertyName("offhand")] public string? Offhand { get; set; }
    [JsonPropertyName("body")] public string? Body { get; set; }
    [JsonPropertyName("tool")] public string? Tool { get; set; }

    public string? Get(string slot) => slot switch
    {
        "weapon" => Weapon, "offhand" => Offhand, "body" => Body, "tool" => Tool, _ => null,
    };
    public void Set(string slot, string? id)
    {
        switch (slot)
        {
            case "weapon": Weapon = id; break;
            case "offhand": Offhand = id; break;
            case "body": Body = id; break;
            case "tool": Tool = id; break;
        }
    }
    public static readonly string[] Slots = { "weapon", "offhand", "body", "tool" };
}

public sealed class ExploreStateDto
{
    [JsonPropertyName("floor")] public int Floor { get; set; }
    [JsonPropertyName("node")] public string Node { get; set; } = "";
    [JsonPropertyName("energy")] public double Energy { get; set; } = Catalog.MaxEnergy;
    [JsonPropertyName("warmth")] public double Warmth { get; set; } = Catalog.StartWarmth;
    [JsonPropertyName("inventory")] public List<string> Inventory { get; set; } = new();
    [JsonPropertyName("equip")] public EquipDto Equip { get; set; } = new();
    [JsonPropertyName("flags")] public List<string> Flags { get; set; } = new();
    [JsonPropertyName("taken")] public List<string> Taken { get; set; } = new();
    [JsonPropertyName("restored")] public List<bool> Restored { get; set; } = new();
    [JsonPropertyName("seen")] public List<string> Seen { get; set; } = new();
    [JsonPropertyName("phase")] public string Phase { get; set; } = "wake";
    [JsonPropertyName("objective")] public string Objective { get; set; } = "";
    [JsonPropertyName("walked")] public double Walked { get; set; }
}

public sealed class GameStateDto
{
    [JsonPropertyName("player")] public PlayerStateDto Player { get; set; } = new();
    [JsonPropertyName("ex")] public ExploreStateDto Ex { get; set; } = new();
    [JsonPropertyName("tier")] public int Tier { get; set; }
    [JsonPropertyName("playtimeMs")] public double PlaytimeMs { get; set; }
    [JsonPropertyName("flags")] public Dictionary<string, bool> Flags { get; set; } = new();
}

/// <summary>RAECHAL's persistent carrier memory (own storage key; survives New Game).</summary>
public sealed class RaechalMemoryDto
{
    [JsonPropertyName("boots")] public long Boots { get; set; }
    [JsonPropertyName("resets")] public long Resets { get; set; }
    [JsonPropertyName("firstSeen")] public long FirstSeen { get; set; }
    [JsonPropertyName("lastSeen")] public long LastSeen { get; set; }
    [JsonPropertyName("learned")] public List<string> Learned { get; set; } = new();
    [JsonPropertyName("endings")] public long Endings { get; set; }
    [JsonPropertyName("notes")] public List<string> Notes { get; set; } = new();
    [JsonPropertyName("carried")] public string? Carried { get; set; }
}
