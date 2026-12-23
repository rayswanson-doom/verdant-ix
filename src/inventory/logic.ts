/**
 * Inventory rules (pure TS, no DOM): equip / unequip / use / combine / warmth / loop carry.
 * Slot-based equipment + item-use + two-item combine in the spirit of
 *   https://github.com/carenalgas/popochiu   (inventory items combined with items)
 *   https://github.com/goblinhack/zorbash    (roguelike gear slots)
 * Loop-reset carrying (one keepsake survives a New Game) after
 *   https://github.com/achimala/dream-loop
 */
import { GAME_CONFIG } from '../game/config';
import { MAX_ENERGY, type GameState } from '../game/types';
import { ITEM_DEFS, findRecipe, SLOT_ORDER, emptyEquip, type Category, type Equip, type Slot } from './items';
export { emptyEquip, type Equip };

const C = GAME_CONFIG.explore;
export const SLOTS: Slot[] = SLOT_ORDER;

export interface Result {
  ok: boolean;
  msg: string;
  /** item created by a combine */
  made?: string;
}
const fail = (msg: string): Result => ({ ok: false, msg });

export const count = (inv: string[], id: string): number => inv.filter((x) => x === id).length;

export interface Stack {
  id: string;
  n: number;
}
export function stacks(inv: string[], cat?: Category): Stack[] {
  const m = new Map<string, number>();
  for (const i of inv) m.set(i, (m.get(i) ?? 0) + 1);
  const out = [...m].map(([id, n]) => ({ id, n }));
  const f = cat ? out.filter((s) => ITEM_DEFS[s.id]?.cat === cat) : out;
  const order = Object.keys(ITEM_DEFS);
  return f.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}

/** Drop equipment entries whose item is no longer carried. */
export function reconcileEquip(ex: GameState['ex']): void {
  for (const s of SLOTS) {
    const id = ex.equip[s];
    if (id && !ex.inventory.includes(id)) ex.equip[s] = null;
  }
}

export function equip(ex: GameState['ex'], id: string): Result {
  const d = ITEM_DEFS[id];
  if (!d || !ex.inventory.includes(id)) return fail('You do not have that.');
  if (!d.slot) return fail(`${d.name} cannot be equipped.`);
  ex.equip[d.slot] = id;
  return { ok: true, msg: `Equipped ${d.name}.` };
}

export function unequip(ex: GameState['ex'], slot: Slot): Result {
  const id = ex.equip[slot];
  if (!id) return fail('Nothing there.');
  ex.equip[slot] = null;
  return { ok: true, msg: `Unequipped ${ITEM_DEFS[id]?.name ?? id}.` };
}

export const isEquipped = (ex: GameState['ex'], id: string): boolean => SLOTS.some((s) => ex.equip[s] === id);

/** Does the equipped weapon carry a tag such as 'cut'? */
export function hasTag(ex: GameState['ex'], tag: string): boolean {
  const w = ex.equip.weapon && ITEM_DEFS[ex.equip.weapon];
  return !!w && !!w.tags?.includes(tag);
}

export function removeOne(ex: GameState['ex'], id: string): boolean {
  const i = ex.inventory.indexOf(id);
  if (i < 0) return false;
  ex.inventory.splice(i, 1);
  reconcileEquip(ex);
  return true;
}

export function useItem(state: GameState, id: string): Result {
  const d = ITEM_DEFS[id];
  const ex = state.ex;
  if (!d || !ex.inventory.includes(id)) return fail('You do not have that.');
  if (!d.use) return fail(d.slot ? `${d.name}: use Equip instead.` : `${d.name} has no direct use. Try combining it.`);
  const u = d.use;
  const pl = state.player;
  const wouldHelp =
    (u.energy && ex.energy < MAX_ENERGY - 5) || (u.warmth && ex.warmth < 95) || (u.hp && pl.hp < pl.maxHp);
  if (!wouldHelp) return fail('Not needed right now. Save it.');
  removeOne(ex, id);
  const bits: string[] = [];
  if (u.energy) {
    ex.energy = Math.min(MAX_ENERGY, ex.energy + u.energy);
    bits.push(`energy ${Math.round(ex.energy)}`);
  }
  if (u.warmth) {
    ex.warmth = Math.min(MAX_WARMTH, ex.warmth + u.warmth);
    bits.push(`warmth ${Math.round(ex.warmth)}`);
  }
  if (u.hp) {
    pl.hp = Math.min(pl.maxHp, pl.hp + u.hp);
    bits.push(`health ${Math.round(pl.hp)}`);
  }
  return { ok: true, msg: `Used ${d.name}: ${bits.join(', ')}.` };
}

export const MAX_WARMTH = 100;

/**
 * Combine two carried items. Costs energy; refused when too tired or numb with cold.
 * `protect` = items that must not be consumed because a pending repair still needs them.
 */
export function combine(state: GameState, a: string, b: string, protect: ReadonlySet<string> = new Set()): Result {
  const ex = state.ex;
  if (a === b && count(ex.inventory, a) < 2) return fail('Pick two different items.');
  if (!ex.inventory.includes(a) || !ex.inventory.includes(b)) return fail('You do not have both.');
  const r = findRecipe(a, b);
  if (!r) return fail('Those do not fit together.');
  if (ex.energy < C.combineMinEnergy) return fail('Too tired to work with your hands. Rest first.');
  if (ex.warmth < C.combineMinWarmth) return fail('Fingers too numb to work. Warm up first.');
  for (const id of [r.a, r.b]) {
    if (protect.has(id) && count(ex.inventory, id) <= 1) return fail(`Keep the ${ITEM_DEFS[id]!.name.toLowerCase()}: a repair still needs it.`);
  }
  const numb = ex.warmth < C.warmthLow;
  const cost = C.combineCost * (numb ? 2 : 1);
  removeOne(ex, r.a);
  removeOne(ex, r.b);
  ex.inventory.push(r.out);
  ex.energy = Math.max(0, ex.energy - cost);
  return { ok: true, made: r.out, msg: `${r.note}${numb ? ' (Cold hands cost extra energy.)' : ''}` };
}

/** warmth change per second for a climate and the current gear */
export function warmthRate(ex: GameState['ex'], climate: 'mild' | 'rain' | 'cold'): number {
  let rate = 0;
  const eq = SLOTS.map((s) => (ex.equip[s] ? ITEM_DEFS[ex.equip[s]!] : undefined));
  if (climate === 'cold') {
    const guard = Math.min(0.9, eq.reduce((a, d) => a + (d?.coldGuard ?? 0), 0));
    rate -= C.warmthDrain * (1 - guard);
  } else if (climate === 'rain') {
    const dry = eq.some((d) => d?.rainGuard);
    rate -= dry ? 0 : C.warmthDrain * 0.8;
  }
  for (const d of eq) rate += d?.warmthRegen ?? 0;
  return rate;
}

/** Equipped-gear numbers for the HUD. */
export function gearStats(ex: GameState['ex']): { atk: number; def: number } {
  let atk = 0;
  let def = 0;
  for (const s of SLOTS) {
    const d = ex.equip[s] ? ITEM_DEFS[ex.equip[s]!] : undefined;
    atk += d?.atk ?? 0;
    def += d?.def ?? 0;
  }
  return { atk, def };
}

/** Loop reset: gear flagged loopSafe may be carried by RAECHAL into the next run (never keys/repair parts). */
export const canCarry = (id: string): boolean => !!ITEM_DEFS[id]?.loopSafe;
