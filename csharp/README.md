# Verdant.Persistence (C#)

Typed save DTOs, validator, migrations, FNV-1a checksum and file/in-memory stores for VERDANT-IX.
It mirrors the TypeScript save format exactly (`src/save/saveManager.ts`, `src/game/types.ts`):
the TypeScript game is the source of truth, `scripts/gen-contract.ts` generates `Catalog.g.cs`
and the JSON fixtures in `tests/fixtures/`, and the xunit tests decode those TS-written saves.

Run (CI does this on every push, you do not need .NET locally): `dotnet test csharp/Verdant.Persistence.Tests`.
Use it from a Unity/Godot-C#/desktop wrapper: `new SaveService(new FileSaveStore(dir)).Write("1", state)`.
Browser builds keep using localStorage (`verdant-ix:save:{auto|1|2|3}`); the envelope format is identical.
