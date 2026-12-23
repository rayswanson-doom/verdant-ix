namespace Verdant.Persistence;

/// <summary>Raw slot storage. Slots are "auto", "1", "2", "3" (same ids as the web build's localStorage keys).</summary>
public interface ISaveStore
{
    string? Read(string slot, bool backup = false);
    void Write(string slot, string raw, bool backup = false);
    void Delete(string slot);
}

public sealed class InMemorySaveStore : ISaveStore
{
    private readonly Dictionary<string, string> _d = new();
    private static string K(string slot, bool bak) => $"verdant-ix:save:{slot}{(bak ? ":bak" : "")}";
    public string? Read(string slot, bool backup = false) => _d.TryGetValue(K(slot, backup), out var v) ? v : null;
    public void Write(string slot, string raw, bool backup = false) => _d[K(slot, backup)] = raw;
    public void Delete(string slot) { _d.Remove(K(slot, false)); _d.Remove(K(slot, true)); }
}

/// <summary>One file per slot under a directory: <c>{slot}.json</c> and <c>{slot}.bak.json</c>. Writes are atomic (temp + move).</summary>
public sealed class FileSaveStore : ISaveStore
{
    private readonly string _dir;
    public FileSaveStore(string directory) { _dir = directory; Directory.CreateDirectory(_dir); }

    private string P(string slot, bool bak)
    {
        if (slot is not ("auto" or "1" or "2" or "3")) throw new ArgumentException("Unknown slot", nameof(slot));
        return Path.Combine(_dir, bak ? $"{slot}.bak.json" : $"{slot}.json");
    }

    public string? Read(string slot, bool backup = false)
    {
        var p = P(slot, backup);
        try { return File.Exists(p) ? File.ReadAllText(p) : null; } catch (IOException) { return null; }
    }

    public void Write(string slot, string raw, bool backup = false)
    {
        var p = P(slot, backup);
        var tmp = p + ".tmp";
        File.WriteAllText(tmp, raw);
        File.Move(tmp, p, overwrite: true);
    }

    public void Delete(string slot)
    {
        foreach (var bak in new[] { false, true })
        {
            var p = P(slot, bak);
            if (File.Exists(p)) File.Delete(p);
        }
    }
}

public enum SlotStatus { Empty, Ok, Recovered, Corrupt }
public sealed record SlotRead(SlotStatus Status, GameStateDto? State, long SavedAt);

/// <summary>Rolling backup + recovery, like <c>SaveManager</c> in src/save/saveManager.ts.</summary>
public sealed class SaveService
{
    private readonly ISaveStore _store;
    private readonly Func<long> _clock;
    public SaveService(ISaveStore store, Func<long>? clock = null)
    {
        _store = store;
        _clock = clock ?? (() => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
    }

    public void Write(string slot, GameStateDto state)
    {
        var prev = _store.Read(slot);
        if (prev is not null && SaveCodec.Decode(prev).Ok) _store.Write(slot, prev, backup: true);
        _store.Write(slot, SaveCodec.Encode(state, _clock()));
    }

    public SlotRead Read(string slot)
    {
        var primaryRaw = _store.Read(slot);
        var primary = SaveCodec.Decode(primaryRaw);
        if (primary.Ok) return new(SlotStatus.Ok, primary.State, primary.SavedAt);
        var backupRaw = _store.Read(slot, backup: true);
        var backup = SaveCodec.Decode(backupRaw);
        if (backup.Ok)
        {
            _store.Write(slot, backupRaw!); // heal the primary
            return new(SlotStatus.Recovered, backup.State, backup.SavedAt);
        }
        return primaryRaw is not null || backupRaw is not null ? new(SlotStatus.Corrupt, null, 0) : new(SlotStatus.Empty, null, 0);
    }

    public void Delete(string slot) => _store.Delete(slot);
}
