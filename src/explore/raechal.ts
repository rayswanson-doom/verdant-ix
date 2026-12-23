/**
 * RAECHAL — Reconnaissance, Analysis, Environmental Calibration, Heuristic Assistant & Logic.
 * The wrist AI is the *persistent memory carrier*: this store lives under its own localStorage key and is
 * deliberately NOT part of a save slot, so it survives New Game, slot deletion and save-slot resets.
 * Memory-carrier / "persistent companion" idea after
 *   https://github.com/achimala/dream-loop   (loops where one thing persists across resets)
 */
import { ITEM_DEFS } from '../inventory/items';
import { canCarry } from '../inventory/logic';

export const RAECHAL_NAME = 'RAECHAL';
export const RAECHAL_EXPANDED =
  'Reconnaissance, Analysis, Environmental Calibration, Heuristic Assistant & Logic';

/** 0 shattered/glitched · 1 empty ring · 2 scanning sweep · 3 locked · 4 full signal (matches art strip). */
export type SignalState = 0 | 1 | 2 | 3 | 4;
export const SIGNAL_LABELS: Record<SignalState, { name: string; text: string }> = {
  0: { name: 'NO LINK', text: 'Core glitched. Zero satellites. No navigation.' },
  1: { name: 'SEARCHING', text: 'Ring online. Listening for any relay.' },
  2: { name: 'SCANNING', text: 'Sweeping the surroundings.' },
  3: { name: 'LOCKED', text: 'Ground beacon locked: VERDANT-IX.' },
  4: { name: 'FULL SIGNAL', text: 'Satellite network restored.' },
};

export interface RaechalMemory {
  /** times RAECHAL has booted in this browser profile */
  boots: number;
  /** New Game resets survived (boots - 1 once the first run began) */
  resets: number;
  firstSeen: number;
  lastSeen: number;
  /** tutorial steps Kaelen has already mastered (hints are skipped on later runs) */
  learned: string[];
  /** chapter endings reached */
  endings: number;
  /** item ids RAECHAL has analysed: their notes persist across loops (inventory save slots never hold this) */
  notes: string[];
  /** one loop-safe gear item pinned to the carrier: handed back after every New Game (never keys/repair parts) */
  carried: string | null;
}

const KEY = 'verdant-ix:raechal:v1';

const fresh = (): RaechalMemory => ({ boots: 0, resets: 0, firstSeen: 0, lastSeen: 0, learned: [], endings: 0, notes: [], carried: null });

export function sanitizeMemory(raw: unknown): RaechalMemory {
  const d = fresh();
  if (typeof raw !== 'object' || raw === null) return d;
  const r = raw as Record<string, unknown>;
  const n = (v: unknown, max = 1e6): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.floor(v))) : 0);
  return {
    boots: n(r.boots),
    resets: n(r.resets),
    firstSeen: n(r.firstSeen, 1e15),
    lastSeen: n(r.lastSeen, 1e15),
    learned: Array.isArray(r.learned) ? r.learned.filter((x): x is string => typeof x === 'string').slice(0, 50) : [],
    endings: n(r.endings),
    notes: Array.isArray(r.notes) ? r.notes.filter((x): x is string => typeof x === 'string' && x in ITEM_DEFS).slice(0, 100) : [],
    carried: typeof r.carried === 'string' && canCarry(r.carried) ? r.carried : null,
  };
}

export class RaechalStore {
  mem: RaechalMemory;
  constructor(private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null = safeStorage()) {
    this.mem = sanitizeMemory(this.read());
  }

  private read(): unknown {
    try {
      return JSON.parse(this.storage?.getItem(KEY) ?? 'null');
    } catch {
      return null;
    }
  }

  private write(): void {
    try {
      this.storage?.setItem(KEY, JSON.stringify(this.mem));
    } catch {
      /* quota / private mode: RAECHAL just forgets */
    }
  }

  /** Called whenever a run (New Game) begins. */
  beginRun(now = Date.now()): RaechalMemory {
    if (this.mem.boots > 0) this.mem.resets += 1;
    this.mem.boots += 1;
    if (!this.mem.firstSeen) this.mem.firstSeen = now;
    this.mem.lastSeen = now;
    this.write();
    return this.mem;
  }

  learn(step: string): void {
    if (!this.mem.learned.includes(step)) {
      this.mem.learned.push(step);
      this.write();
    }
  }

  knows(step: string): boolean {
    return this.mem.learned.includes(step);
  }

  endingReached(): void {
    this.mem.endings += 1;
    this.write();
  }

  /** First analysis of an item stores its note permanently. Returns true when new. */
  analyze(id: string): boolean {
    if (!(id in ITEM_DEFS) || this.mem.notes.includes(id)) return false;
    this.mem.notes.push(id);
    this.write();
    return true;
  }
  hasNote(id: string): boolean {
    return this.mem.notes.includes(id);
  }
  /** Pin a loop-safe gear item (or null to clear). Progression items are refused. */
  carry(id: string | null): boolean {
    if (id !== null && !canCarry(id)) return false;
    this.mem.carried = id;
    this.write();
    return true;
  }

  /** New Game: RAECHAL hands back the pinned keepsake (loop-safe gear only) and equips it into a free slot. */
  handBack(ex: { inventory: string[]; equip: Record<string, string | null> }): string | null {
    const id = this.mem.carried;
    if (!id || !canCarry(id)) return null;
    ex.inventory.push(id);
    const slot = ITEM_DEFS[id]?.slot;
    if (slot && !ex.equip[slot]) ex.equip[slot] = id;
    return id;
  }

  forgetTutorial(): void {
    this.mem.learned = [];
    this.write();
  }
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Derived signal state from progress (pure; testable). `scanning` is the transient sweep after Inspect. */
export function signalFor(opts: { introDone: boolean; restoredCount: number; dishRestored: boolean; scanning: boolean }): SignalState {
  if (opts.dishRestored) return 3;
  if (opts.scanning) return 2;
  if (!opts.introDone) return 0;
  return 1;
}
