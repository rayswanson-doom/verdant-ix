using System.Text.Json;
using System.Text.Json.Nodes;
using Verdant.Persistence;
using Xunit;

namespace Verdant.Persistence.Tests;

public class PersistenceTests
{
    private static string Fx(string name) => File.ReadAllText(Path.Combine(AppContext.BaseDirectory, "fixtures", name));

    [Theory]
    [InlineData("", "811c9dc5")]
    [InlineData("a", "e40c292c")]
    [InlineData("foobar", "bf9cf968")]
    public void Fnv1a_matches_reference_vectors(string input, string expected) => Assert.Equal(expected, Fnv1a.Hash(input));

    [Fact]
    public void Fnv1a_agrees_with_typescript_checksums_in_every_fixture()
    {
        foreach (var f in new[] { "save_v3.json", "save_v2.json", "save_v1.json", "save_exit.json", "save_repair.json" })
        {
            var env = JsonNode.Parse(Fx(f))!.AsObject();
            Assert.Equal(env["checksum"]!.GetValue<string>(), Fnv1a.Hash(env["data"]!.GetValue<string>()));
        }
    }

    [Fact]
    public void Decodes_v3_fixture_written_by_typescript()
    {
        var r = SaveCodec.Decode(Fx("save_v3.json"));
        Assert.True(r.Ok, r.Error.ToString());
        var s = r.State!;
        Assert.Equal(3, r.Version);
        Assert.Equal(2, s.Ex.Floor);
        Assert.Equal("f2.c", s.Ex.Node);
        Assert.Equal(54.5, s.Ex.Energy);
        Assert.Equal(38, s.Ex.Warmth);
        Assert.Equal("salvaged_blade", s.Ex.Equip.Weapon);
        Assert.Equal("rain_shield", s.Ex.Equip.Offhand);
        Assert.Equal(2, s.Ex.Inventory.Count(i => i == "ration"));
        Assert.Equal(new[] { true, true, false, false, false }, s.Ex.Restored.ToArray());
        Assert.True(s.Flags["introSeen"]);
        Assert.Equal(72, s.Player.Hp);
    }

    [Fact]
    public void V2_fixture_migrates_and_gets_defaults()
    {
        var r = SaveCodec.Decode(Fx("save_v2.json"));
        Assert.True(r.Ok, r.Error.ToString());
        Assert.Equal(2, r.Version);
        Assert.Equal(100, r.State!.Ex.Warmth);
        Assert.Null(r.State.Ex.Equip.Weapon);
        Assert.Empty(r.State.Ex.Flags);
        Assert.Equal(new[] { "ration", "brass_gear" }, r.State.Ex.Inventory.ToArray());
    }

    [Fact]
    public void V1_fixture_restarts_exploration_but_keeps_player_and_playtime()
    {
        var r = SaveCodec.Decode(Fx("save_v1.json"));
        Assert.True(r.Ok, r.Error.ToString());
        Assert.Equal(0, r.State!.Ex.Floor);
        Assert.Equal("f0.wake", r.State.Ex.Node);
        Assert.Equal("wake", r.State.Ex.Phase);
        Assert.Equal(183000, r.State.PlaytimeMs);
        Assert.Equal(72, r.State.Player.Hp);
    }

    [Fact]
    public void Rejects_newer_versions_and_bad_checksums()
    {
        Assert.Equal(DecodeError.NewerVersion, SaveCodec.Decode(Fx("save_future.json")).Error);
        Assert.Equal(DecodeError.BadChecksum, SaveCodec.Decode(Fx("save_bad_checksum.json")).Error);
        Assert.Equal(DecodeError.Empty, SaveCodec.Decode(null).Error);
        Assert.Equal(DecodeError.Malformed, SaveCodec.Decode("{not json").Error);
        Assert.Equal(DecodeError.Malformed, SaveCodec.Decode("{\"v\":3}").Error);
    }

    [Fact]
    public void Repairs_bad_floor_node_energy_equip_and_flags()
    {
        var s = SaveCodec.Decode(Fx("save_repair.json")).State!;
        Assert.Equal(0, s.Ex.Floor);
        Assert.Equal("f0.wake", s.Ex.Node);
        Assert.Equal(100, s.Ex.Energy);
        Assert.Equal(0, s.Ex.Warmth);
        Assert.Equal(new[] { "ration", "salvaged_blade" }, s.Ex.Inventory.ToArray());
        Assert.Null(s.Ex.Equip.Weapon);   // rope is not a weapon and is not carried
        Assert.Null(s.Ex.Equip.Offhand);  // a blade does not fit the off-hand slot
        Assert.Equal(new[] { "gate_open" }, s.Ex.Flags.ToArray());
    }

    [Fact]
    public void Exit_fixture_reaches_the_forest_threshold()
    {
        var s = SaveCodec.Decode(Fx("save_exit.json")).State!;
        Assert.Equal(5, s.Ex.Floor);
        Assert.Equal("f5.edge", s.Ex.Node);
        Assert.Contains("forest_reached", s.Ex.Flags);
        Assert.All(s.Ex.Restored, b => Assert.True(b));
    }

    [Fact]
    public void Encode_then_decode_roundtrips_and_typescript_checksum_rule_holds()
    {
        var s = SaveValidator.NewGame();
        s.Ex.Inventory.AddRange(new[] { "duct_tape", "umbrella", "salvaged_blade" });
        s.Ex.Equip.Weapon = "salvaged_blade";
        s.Ex.Flags.Add("vines_cut");
        var raw = SaveCodec.Encode(s, 1234);
        var env = JsonSerializer.Deserialize<SaveEnvelope>(raw)!;
        Assert.Equal(Fnv1a.Hash(env.Data), env.Checksum);
        Assert.Equal(Catalog.SaveVersion, env.V);
        var back = SaveCodec.Decode(raw);
        Assert.True(back.Ok);
        Assert.Equal(1234, back.SavedAt);
        Assert.Equal("salvaged_blade", back.State!.Ex.Equip.Weapon);
        Assert.Equal(new[] { "vines_cut" }, back.State.Ex.Flags.ToArray());
    }

    [Fact]
    public void Invalid_player_state_is_refused()
    {
        var s = SaveValidator.NewGame();
        s.Player.Hp = 999; // > maxHp
        Assert.Throws<ArgumentException>(() => SaveCodec.Encode(s, 1));
    }

    [Fact]
    public void SaveService_keeps_a_rolling_backup_and_recovers_from_corruption()
    {
        var store = new InMemorySaveStore();
        long t = 0;
        var svc = new SaveService(store, () => ++t);
        var a = SaveValidator.NewGame(); a.PlaytimeMs = 1000;
        var b = SaveValidator.NewGame(); b.PlaytimeMs = 2000;
        svc.Write("1", a);
        svc.Write("1", b);
        Assert.Equal(SlotStatus.Ok, svc.Read("1").Status);
        Assert.Equal(2000, svc.Read("1").State!.PlaytimeMs);
        store.Write("1", "garbage");
        var rec = svc.Read("1");
        Assert.Equal(SlotStatus.Recovered, rec.Status);
        Assert.Equal(1000, rec.State!.PlaytimeMs);
        Assert.Equal(SlotStatus.Ok, svc.Read("1").Status); // primary healed
        Assert.Equal(SlotStatus.Empty, svc.Read("2").Status);
        store.Write("3", "garbage");
        Assert.Equal(SlotStatus.Corrupt, svc.Read("3").Status);
    }

    [Fact]
    public void FileSaveStore_persists_to_disk_and_rejects_unknown_slots()
    {
        var dir = Path.Combine(Path.GetTempPath(), "verdant-test-" + Guid.NewGuid().ToString("N"));
        try
        {
            var svc = new SaveService(new FileSaveStore(dir));
            var s = SaveValidator.NewGame(); s.Ex.Inventory.Add("lantern");
            svc.Write("auto", s);
            var again = new SaveService(new FileSaveStore(dir)).Read("auto");
            Assert.Equal(SlotStatus.Ok, again.Status);
            Assert.Contains("lantern", again.State!.Ex.Inventory);
            Assert.Throws<ArgumentException>(() => new FileSaveStore(dir).Read("../evil"));
        }
        finally { if (Directory.Exists(dir)) Directory.Delete(dir, true); }
    }

    [Fact]
    public void Raechal_memory_drops_unknown_notes_and_keeps_loop_safe_keepsake()
    {
        var m = SaveValidator.ValidateRaechal(JsonNode.Parse(Fx("raechal_v1.json")));
        Assert.Equal(3, m.Boots);
        Assert.Equal(new[] { "rain_shield" }, m.Notes.ToArray());
        Assert.Equal("salvaged_blade", m.Carried);
        var bad = SaveValidator.ValidateRaechal(JsonNode.Parse("{\"carried\":\"relay_key\"}"));
        Assert.Null(bad.Carried); // keys never survive a loop reset
    }

    [Fact]
    public void Catalog_matches_the_typescript_game()
    {
        Assert.Equal(3, Catalog.SaveVersion);
        Assert.Equal(6, Catalog.Floors.Count);
        Assert.Equal("weapon", Catalog.ItemSlots["salvaged_blade"]);
        Assert.Null(Catalog.ItemSlots["rope"]);
        Assert.DoesNotContain("relay_key", Catalog.LoopSafe);
    }
}
