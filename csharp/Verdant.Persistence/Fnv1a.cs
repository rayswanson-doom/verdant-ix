namespace Verdant.Persistence;

/// <summary>
/// FNV-1a 32-bit over the UTF-16 code units of a string, exactly like the TypeScript save code
/// (src/save/saveManager.ts: h ^= charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0), lowercase hex, 8 chars.
/// </summary>
public static class Fnv1a
{
    public static string Hash(string s)
    {
        uint h = 0x811c9dc5;
        foreach (char c in s)
        {
            h ^= c;
            h = unchecked(h * 0x01000193u);
        }
        return h.ToString("x8");
    }
}
