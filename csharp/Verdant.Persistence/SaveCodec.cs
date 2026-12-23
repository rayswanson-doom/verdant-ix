using System.Text.Json;
using System.Text.Json.Nodes;

namespace Verdant.Persistence;

public enum DecodeError { None, Empty, Malformed, NewerVersion, BadChecksum, MigrationMissing, InvalidState }

public sealed record DecodeResult(GameStateDto? State, long SavedAt, int Version, DecodeError Error)
{
    public bool Ok => State is not null;
}

/// <summary>
/// Encode/decode the save envelope. Same steps as <c>decode()</c> in src/save/saveManager.ts:
/// reject v &gt; current, verify FNV-1a checksum over <c>data</c>, run migrations v..current-1, validate.
/// </summary>
public static class SaveCodec
{
    public static readonly JsonSerializerOptions Json = new() { WriteIndented = false, DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.Never };

    /// <summary>MIGRATIONS[oldVersion] - same table as the TypeScript side.</summary>
    private static readonly Dictionary<int, Func<JsonNode?, JsonNode?>> Migrations = new()
    {
        // v1 -> v2: exploration state added; old saves restart in the ruins (validator fills ex with defaults).
        [1] = d => { if (d is JsonObject o) o.Remove("ex"); return d; },
        // v2 -> v3: equip / warmth / flags added; the validator fills them with defaults.
        [2] = d => d,
    };

    public static string Encode(GameStateDto state, long savedAtMs)
    {
        var clean = SaveValidator.Validate(JsonSerializer.SerializeToNode(state, Json));
        if (clean is null) throw new ArgumentException("State is not valid and cannot be saved.", nameof(state));
        string data = JsonSerializer.Serialize(clean, Json);
        var env = new SaveEnvelope { V = Catalog.SaveVersion, SavedAt = savedAtMs, Checksum = Fnv1a.Hash(data), Data = data };
        return JsonSerializer.Serialize(env, Json);
    }

    public static DecodeResult Decode(string? raw)
    {
        if (string.IsNullOrEmpty(raw)) return new(null, 0, 0, DecodeError.Empty);
        try
        {
            if (JsonNode.Parse(raw) is not JsonObject env) return new(null, 0, 0, DecodeError.Malformed);
            if (!(env["v"] is JsonValue vv && vv.TryGetValue<double>(out var vd)) ||
                !(env["data"] is JsonValue dv && dv.TryGetValue<string>(out var data) && data is not null) ||
                !(env["checksum"] is JsonValue cv && cv.TryGetValue<string>(out var checksum) && checksum is not null))
                return new(null, 0, 0, DecodeError.Malformed);
            int v = (int)vd;
            long savedAt = env["savedAt"] is JsonValue sv && sv.TryGetValue<double>(out var sd) ? (long)sd : 0;
            if (v > Catalog.SaveVersion) return new(null, savedAt, v, DecodeError.NewerVersion);
            if (!string.Equals(Fnv1a.Hash(data), checksum, StringComparison.Ordinal)) return new(null, savedAt, v, DecodeError.BadChecksum);
            JsonNode? node = JsonNode.Parse(data);
            for (int ver = v; ver < Catalog.SaveVersion; ver++)
            {
                if (!Migrations.TryGetValue(ver, out var m)) return new(null, savedAt, v, DecodeError.MigrationMissing);
                node = m(node);
            }
            var state = SaveValidator.Validate(node);
            return state is null ? new(null, savedAt, v, DecodeError.InvalidState) : new(state, savedAt, v, DecodeError.None);
        }
        catch (JsonException)
        {
            return new(null, 0, 0, DecodeError.Malformed);
        }
    }
}
