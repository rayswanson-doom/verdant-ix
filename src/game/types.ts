/**
 * Modular state shapes in the spirit of:
 *   https://github.com/luzhenqian/overworld  (modular TypeScript RPG persistence/state structure)
 */
import playerDefaults from '../../data/player.json';
import { FLOORS, REPAIR_COUNT } from '../explore/floors';
import { emptyEquip, isItem, SLOT_ORDER, ITEM_DEFS, type Equip, type ItemId } from '../inventory/items';

export interface PlayerState {
  x: number;
  z: number;
  hp: number;
  maxHp: number;
}

/** Exploration state (save v3: + equip, warmth, flags). Position is stored as a walk node; x/z in PlayerState mirror plate px. */
export interface ExploreState {
  floor: number;
  node: string;
  energy: number;
  inventory: ItemId[];
  /** equipped item per slot (must also be in `inventory`) */
  equip: Equip;
  /** 0..100, drained by cold/rain, restored by heat packs / lantern */
  warmth: number;
  /** world flags: vines_cut, bridge_lowered, gate_open, forest_reached */
  flags: string[];
  /** hotspot ids already looted */
  taken: string[];
  /** repair levels 0..4 completed */
  restored: boolean[];
  /** story line ids already played (so repeats stay short) */
  seen: string[];
  phase: 'wake' | 'free';
  objective: string;
  /** distance walked in plate px, for pacing/telemetry */
  walked: number;
}

export interface GameState {
  player: PlayerState;
  ex: ExploreState;
  tier: number;
  playtimeMs: number;
  flags: Record<string, boolean>;
}

export const PLAYER_SPEED: number = playerDefaults.speed;

export const FLAG_IDS = ['vines_cut', 'bridge_lowered', 'gate_open', 'forest_reached'];

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

export const MAX_ENERGY = 100;
export const START_WARMTH = 100;

export function newExploreState(): ExploreState {
  const f = FLOORS[0]!;
  return {
    floor: 0,
    node: f.start,
    energy: MAX_ENERGY,
    inventory: [],
    equip: emptyEquip(),
    warmth: START_WARMTH,
    flags: [],
    taken: [],
    restored: Array.from({ length: REPAIR_COUNT }, () => false),
    seen: [],
    phase: 'wake',
    objective: '',
    walked: 0,
  };
}

export function newGameState(): GameState {
  return {
    player: {
      x: playerDefaults.x,
      z: playerDefaults.z,
      hp: playerDefaults.hp,
      maxHp: playerDefaults.maxHp,
    },
    ex: newExploreState(),
    tier: 0,
    playtimeMs: 0,
    flags: {},
  };
}

function validateExplore(raw: unknown): ExploreState {
  const d = newExploreState();
  if (typeof raw !== 'object' || raw === null) return d;
  const r = raw as Record<string, unknown>;
  const floor = typeof r.floor === 'number' && FLOORS[Math.floor(r.floor)] ? Math.floor(r.floor) : 0;
  const f = FLOORS[floor]!;
  const node = typeof r.node === 'string' && f.nodes.some((n) => n.id === r.node) ? r.node : f.start;
  const strs = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 400) : []);
  const inv = strs(r.inventory).filter((x): x is ItemId => isItem(x));
  const equip = emptyEquip();
  if (typeof r.equip === 'object' && r.equip !== null) {
    for (const s of SLOT_ORDER) {
      const v = (r.equip as Record<string, unknown>)[s];
      if (typeof v === 'string' && inv.includes(v) && ITEM_DEFS[v]?.slot === s) equip[s] = v;
    }
  }
  const restored = Array.from({ length: REPAIR_COUNT }, (_, i) => Array.isArray(r.restored) && r.restored[i] === true);
  return {
    floor,
    node,
    energy: num(r.energy) ? Math.max(0, Math.min(MAX_ENERGY, r.energy)) : MAX_ENERGY,
    inventory: inv,
    equip,
    warmth: num(r.warmth) ? Math.max(0, Math.min(100, r.warmth)) : START_WARMTH,
    flags: strs(r.flags).filter((x) => FLAG_IDS.includes(x)),
    taken: strs(r.taken),
    restored,
    seen: strs(r.seen),
    phase: r.phase === 'free' ? 'free' : 'wake',
    objective: typeof r.objective === 'string' ? r.objective.slice(0, 200) : '',
    walked: num(r.walked) ? Math.max(0, r.walked) : 0,
  };
}


/** Strict shape validation. Returns a clean copy or null. */
export function validateState(raw: unknown): GameState | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const p = r.player as Record<string, unknown> | undefined;
  if (!p || !num(p.x) || !num(p.z) || !num(p.hp) || !num(p.maxHp)) return null;
  if (!num(r.tier) || !num(r.playtimeMs)) return null;
  if (p.maxHp <= 0 || p.hp < 0 || p.hp > p.maxHp) return null;
  const flags: Record<string, boolean> = {};
  if (typeof r.flags === 'object' && r.flags !== null) {
    for (const [k, v] of Object.entries(r.flags)) if (typeof v === 'boolean') flags[k] = v;
  }
  return {
    player: { x: p.x, z: p.z, hp: p.hp, maxHp: p.maxHp },
    ex: validateExplore(r.ex),
    tier: Math.max(0, Math.floor(r.tier)),
    playtimeMs: Math.max(0, r.playtimeMs),
    flags,
  };
}
