/**
 * Versioned save envelope with checksum, rolling backup and recovery.
 * Patterns adapted from:
 *   https://github.com/instax-dutta/FactorYG  (versioned save validation/recovery)
 *   https://github.com/marginsystems/the-lost-storm  (localStorage save/load, data/player.json defaults)
 *   https://github.com/luzhenqian/overworld  (modular TypeScript persistence)
 */
import { GAME_CONFIG } from '../game/config';
import { validateState, type GameState } from '../game/types';

export type SlotId = 'auto' | 1 | 2 | 3;
export const ALL_SLOTS: SlotId[] = ['auto', 1, 2, 3];

interface Envelope {
  v: number;
  savedAt: number;
  checksum: string;
  data: string; // JSON of GameState, checksummed exactly as stored
}

export interface SlotInfo {
  slot: SlotId;
  status: 'empty' | 'ok' | 'recovered' | 'corrupt';
  savedAt?: number;
  playtimeMs?: number;
  hp?: number;
}

const CURRENT = GAME_CONFIG.save.version;

/** Add `[oldVersion]: (data) => newData` here whenever CURRENT is bumped. */
const MIGRATIONS: Record<number, (d: unknown) => unknown> = {
  // v1 -> v2: exploration state (floor/node/energy/inventory/story) was added. Old saves restart the
  // opening in the ruins but keep playtime, hp and flags. validateState() fills `ex` with defaults.
  // v2 -> v3: inventory system (equip, warmth, world flags). validateState() defaults the new fields;
  // the flat v2 inventory array is kept as-is (item ids unchanged).
  2: (d) => d,
  1: (d) => (typeof d === 'object' && d !== null ? { ...(d as object), ex: undefined } : d),
};

const key = (s: SlotId, bak = false): string =>
  `${GAME_CONFIG.save.prefix}:save:${s}${bak ? ':bak' : ''}`;

export function fnv1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, '0');
}

export function decode(raw: string | null): { state: GameState; savedAt: number } | null {
  if (!raw) return null;
  try {
    const env = JSON.parse(raw) as Partial<Envelope>;
    if (typeof env.v !== 'number' || typeof env.data !== 'string' || typeof env.checksum !== 'string') {
      return null;
    }
    if (env.v > CURRENT) return null; // saved by a newer build
    if (fnv1a(env.data) !== env.checksum) return null;
    let data: unknown = JSON.parse(env.data);
    for (let v = env.v; v < CURRENT; v++) {
      const m = MIGRATIONS[v];
      if (!m) return null;
      data = m(data);
    }
    const state = validateState(data);
    if (!state) return null;
    return { state, savedAt: Number(env.savedAt) || 0 };
  } catch {
    return null;
  }
}

export function encode(state: GameState): string {
  const data = JSON.stringify(state);
  const env: Envelope = { v: CURRENT, savedAt: Date.now(), checksum: fnv1a(data), data };
  return JSON.stringify(env);
}

function get(k: string): string | null {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

export class SaveManager {
  read(slot: SlotId): { info: SlotInfo; state?: GameState } {
    const primaryRaw = get(key(slot));
    const backupRaw = get(key(slot, true));
    const primary = decode(primaryRaw);
    if (primary) return { info: this.info(slot, 'ok', primary), state: primary.state };

    const backup = decode(backupRaw);
    if (backup) {
      try {
        localStorage.setItem(key(slot), backupRaw as string); // heal the primary
      } catch {
        /* ignore */
      }
      return { info: this.info(slot, 'recovered', backup), state: backup.state };
    }
    if (primaryRaw || backupRaw) return { info: { slot, status: 'corrupt' } };
    return { info: { slot, status: 'empty' } };
  }

  list(): SlotInfo[] {
    return ALL_SLOTS.map((s) => this.read(s).info);
  }

  write(slot: SlotId, state: GameState): { ok: boolean; error?: string } {
    try {
      const prev = get(key(slot));
      if (prev && decode(prev)) localStorage.setItem(key(slot, true), prev); // rolling backup
      localStorage.setItem(key(slot), encode(state));
      return { ok: true };
    } catch (e) {
      return { ok: false, error: e instanceof Error ? e.message : 'Storage unavailable' };
    }
  }

  delete(slot: SlotId): void {
    try {
      localStorage.removeItem(key(slot));
      localStorage.removeItem(key(slot, true));
    } catch {
      /* ignore */
    }
  }

  private info(slot: SlotId, status: 'ok' | 'recovered', d: { state: GameState; savedAt: number }): SlotInfo {
    return { slot, status, savedAt: d.savedAt, playtimeMs: d.state.playtimeMs, hp: d.state.player.hp };
  }
}
