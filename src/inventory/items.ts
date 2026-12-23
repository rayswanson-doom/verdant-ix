/**
 * Item database for the Castle Ruins (data-driven, in the spirit of the RPG database tools below).
 * Modular TypeScript RPG inventory data/persistence layout: https://github.com/luzhenqian/overworld
 * Item / equipment / recipe database structure: https://github.com/newold3/Godot-RPG-Creator ,
 *   https://github.com/djkotori/rpgcobo-tool , https://github.com/tensor2023/OpenPixel-RPG
 * Roguelike-style item categories + combining: https://github.com/goblinhack/zorbash
 * Hotspot-inspect -> item-state idea: https://github.com/carenalgas/popochiu
 */
export type Category = 'weapon' | 'armor' | 'part' | 'diagnostic' | 'supply' | 'treasure';
export type Slot = 'weapon' | 'offhand' | 'body' | 'tool';

export const CATEGORY_LABEL: Record<Category, string> = {
  weapon: 'Blades & weapons',
  armor: 'Armor & wraps',
  part: 'Parts',
  diagnostic: 'Diagnostic & keys',
  supply: 'Supplies',
  treasure: 'Treasure',
};
export const SLOT_LABEL: Record<Slot, string> = { weapon: 'Weapon', offhand: 'Off-hand', body: 'Body', tool: 'Tool' };

export interface Effect {
  energy?: number;
  hp?: number;
  warmth?: number;
}

export interface ItemDef {
  id: string;
  name: string;
  cat: Category;
  /** two-letter badge shown on the tile */
  glyph: string;
  blurb: string;
  /** RAECHAL's analysis note; revealed the first time the item is analysed (persists across loops) */
  analysis: string;
  slot?: Slot;
  atk?: number;
  def?: number;
  /** 0..1: fraction of cold warmth-drain blocked while equipped */
  coldGuard?: number;
  /** blocks rain warmth-drain while equipped */
  rainGuard?: boolean;
  /** warmth regained per second while equipped (lantern) */
  warmthRegen?: number;
  /** weapon tags: 'cut' can cut vines/rope */
  tags?: string[];
  /** consumable effect (Use button) */
  use?: Effect;
  /** may be pinned to RAECHAL's carrier and survive a loop reset (gear only, never progression items) */
  loopSafe?: boolean;
}

const I = (d: ItemDef): ItemDef => d;

export const ITEM_LIST: ItemDef[] = [
  // ---- blades & weapons ----
  I({ id: 'salvaged_blade', name: 'Salvaged blade', cat: 'weapon', glyph: 'SB', slot: 'weapon', atk: 4, tags: ['cut'], loopSafe: true,
    blurb: 'A long blade pulled from a collapsed armory rack.', analysis: 'High-carbon steel under rust. Edge is recoverable; it will cut vines and rope.' }),
  I({ id: 'rust_dagger', name: 'Rust dagger', cat: 'weapon', glyph: 'RD', slot: 'weapon', atk: 2, tags: ['cut'], loopSafe: true,
    blurb: 'Short, pitted, still sharp where it counts.', analysis: 'Pattern-welded. Brittle at the tang. Fine for cutting, poor for prying.' }),
  I({ id: 'pipe_club', name: 'Pipe club', cat: 'weapon', glyph: 'PC', slot: 'weapon', atk: 3, loopSafe: true,
    blurb: 'A length of capped conduit with a weighted end.', analysis: 'Brass-filled steel tube. Blunt, reliable, will not cut anything.' }),
  I({ id: 'wrapped_blade', name: 'Wrapped blade', cat: 'weapon', glyph: 'WB', slot: 'weapon', atk: 5, tags: ['cut'], loopSafe: true,
    blurb: 'Salvaged blade with a taped, non-slip grip.', analysis: 'The tape grip improves control. Estimated handling: noticeably better.' }),
  // ---- armor, shields, wraps ----
  I({ id: 'buckler_shield', name: 'Buckler shield', cat: 'armor', glyph: 'BS', slot: 'offhand', def: 2, loopSafe: true,
    blurb: 'A small round shield, dented by something heavy.', analysis: 'Riveted bronze plate over oak. Turns glancing blows, not much more.' }),
  I({ id: 'plate_vest', name: 'Plate vest', cat: 'armor', glyph: 'PV', slot: 'body', def: 3, coldGuard: 0.1, loopSafe: true,
    blurb: 'Overlapping steel plates on a canvas backing.', analysis: 'Heavy but sound. Offers slight insulation from the steel mass.' }),
  I({ id: 'thermal_wrap', name: 'Thermal wrap', cat: 'armor', glyph: 'TW', slot: 'body', def: 1, coldGuard: 0.5, loopSafe: true,
    blurb: 'A foil-lined wrap that holds body heat.', analysis: 'Reflective film between two woven layers. Blocks about half of cold-drain on the upper decks.' }),
  I({ id: 'sealed_wrap', name: 'Sealed wrap', cat: 'armor', glyph: 'SW', slot: 'body', def: 1, coldGuard: 0.75, rainGuard: true, loopSafe: true,
    blurb: 'Thermal wrap with taped seams.', analysis: 'Seams sealed with duct tape. Cold-drain cut by roughly three quarters and rain no longer soaks through.' }),
  I({ id: 'rain_shield', name: 'Rain shield', cat: 'armor', glyph: 'RS', slot: 'offhand', def: 1, rainGuard: true, loopSafe: true,
    blurb: 'An umbrella taped into a hand-held canopy.', analysis: 'A crude but effective rain canopy. Rain stops draining your warmth while it is equipped.' }),
  // ---- parts ----
  I({ id: 'ember_cell', name: 'Ember cell', cat: 'part', glyph: 'EC', blurb: 'A warm amber power cell. Still holds charge.', analysis: 'Cell voltage nominal. Enough to restart a boiler firebox.' }),
  I({ id: 'battery_cell', name: 'Battery cell', cat: 'part', glyph: 'BC', blurb: 'A dull grey cell, mostly drained.', analysis: 'Residual charge: low. Usable in crafts, not enough to start machinery.' }),
  I({ id: 'fuse', name: 'Fuse', cat: 'part', glyph: 'FU', blurb: 'A glass-bodied fuse with a good filament.', analysis: 'Filament intact. Rated for the castle’s old bus.' }),
  I({ id: 'copper_coil', name: 'Copper coil', cat: 'part', glyph: 'CC', blurb: 'Intact windings. Someone wanted this kept.', analysis: 'Winding resistance in range. It will bridge a burned junction.' }),
  I({ id: 'copper_wire', name: 'Copper wire', cat: 'part', glyph: 'CW', blurb: 'A short spool of bare wire.', analysis: 'Pure copper, lightly oxidized. Good for repairs and crafts.' }),
  I({ id: 'brass_gear', name: 'Brass gear', cat: 'part', glyph: 'BG', blurb: 'Hand-sized, worn smooth. Fits a winch spindle.', analysis: 'Tooth profile matches the winch spindle on the Moat Court wall.' }),
  I({ id: 'conduit_pipe', name: 'Conduit pipe', cat: 'part', glyph: 'CP', blurb: 'A length of straight steel conduit.', analysis: 'Clean bore. Can sleeve wiring or serve as a handle.' }),
  // ---- diagnostic, data, key, clue ----
  I({ id: 'data_shard', name: 'Data shard', cat: 'diagnostic', glyph: 'DS', blurb: 'A cracked slate of old memory. RAECHAL hums at it.', analysis: 'Partial sky map. My carrier partition resonates with it.' }),
  I({ id: 'relay_key', name: 'Relay key', cat: 'diagnostic', glyph: 'RK', blurb: 'A heavy key stamped VERDANT-IX. Opens the spire console.', analysis: 'The stamp matches a name in my carrier partition. I do not know why.' }),
  I({ id: 'gate_token', name: 'Gate token', cat: 'diagnostic', glyph: 'GT', blurb: 'A bronze token with a bridge and a green ring.', analysis: 'Matches the lock plate on the south exit gate. Without it the gate will not turn.' }),
  I({ id: 'diag_probe', name: 'Diagnostic probe', cat: 'diagnostic', glyph: 'DP', blurb: 'A two-pin probe on a cable.', analysis: 'Plugs into my wrist port. Lets me test cells and fuses for you.' }),
  I({ id: 'survey_chart', name: 'Survey chart', cat: 'diagnostic', glyph: 'SC', blurb: 'A weathered chart: a basin under a green ring.', analysis: 'It draws the road from the gate to the Overgrown Forest. Thin, but readable.' }),
  // ---- supplies: heal, stamina, light, rope, tape, umbrella ----
  I({ id: 'ration', name: 'Sealed ration', cat: 'supply', glyph: 'RA', use: { energy: 35 }, blurb: 'Dull foil, dated beyond reading.', analysis: 'Edible, barely. Restores about 35 energy.' }),
  I({ id: 'med_gel', name: 'Med gel', cat: 'supply', glyph: 'MG', use: { hp: 40 }, blurb: 'A sealed tube of clear gel.', analysis: 'Dermal repair compound. Restores about 40 health.' }),
  I({ id: 'stim_tonic', name: 'Stim tonic', cat: 'supply', glyph: 'ST', use: { energy: 25 }, blurb: 'A bitter amber vial.', analysis: 'Mild stimulant. Restores about 25 energy; the crash is yours to manage.' }),
  I({ id: 'heat_pack', name: 'Heat pack', cat: 'supply', glyph: 'HP', use: { warmth: 40 }, blurb: 'A chemical warmer in a foil sleeve.', analysis: 'Exothermic. Restores about 40 warmth.' }),
  I({ id: 'charged_cell', name: 'Charged cell', cat: 'supply', glyph: 'CH', use: { energy: 20, warmth: 30 }, blurb: 'A battery cell wired to a heater coil.', analysis: 'A makeshift heater pack: restores 20 energy and 30 warmth.' }),
  I({ id: 'lantern', name: 'Lantern', cat: 'supply', glyph: 'LA', slot: 'tool', warmthRegen: 0.15, loopSafe: true, blurb: 'A brass lantern with a wick.', analysis: 'Burns slowly. Its glow keeps you a little warmer while equipped.' }),
  I({ id: 'powered_lantern', name: 'Powered lantern', cat: 'supply', glyph: 'PL', slot: 'tool', warmthRegen: 0.4, loopSafe: true, blurb: 'A lantern driven by an ember cell.', analysis: 'Steady, bright, and warm. Much better than the wick.' }),
  I({ id: 'rope', name: 'Rope', cat: 'supply', glyph: 'RO', blurb: 'Twenty paces of hemp rope.', analysis: 'Sound. Bridge winches and gate chains both need rope.' }),
  I({ id: 'duct_tape', name: 'Duct tape', cat: 'supply', glyph: 'DT', blurb: 'A half roll of silver tape.', analysis: 'Fixes almost anything, for a while.' }),
  I({ id: 'umbrella', name: 'Umbrella', cat: 'supply', glyph: 'UM', blurb: 'A black umbrella, ribs bent.', analysis: 'Canopy torn. With tape it could become a rain shield.' }),
  // ---- treasure ----
  I({ id: 'gold_signet', name: 'Gold signet', cat: 'treasure', glyph: 'GS', blurb: 'A signet ring bearing the tower crest.', analysis: 'Royal crest, Vern line. Of no use in the ruins, but it is yours.' }),
  I({ id: 'amber_idol', name: 'Amber idol', cat: 'treasure', glyph: 'AI', blurb: 'A palm-sized idol with something dark inside.', analysis: 'Fossil resin. Contains an insect older than the castle.' }),
];

export const ITEM_DEFS: Record<string, ItemDef> = Object.fromEntries(ITEM_LIST.map((i) => [i.id, i]));
/** Back-compat shape used by older code/tests. */
export const ITEMS = ITEM_DEFS as Record<string, { name: string; blurb: string }>;
export type ItemId = string;

export const isItem = (id: unknown): id is ItemId => typeof id === 'string' && id in ITEM_DEFS;

export interface Recipe {
  a: string;
  b: string;
  out: string;
  /** RAECHAL line shown on success */
  note: string;
}

/** Order-independent two-item recipes. */
export const RECIPES: Recipe[] = [
  { a: 'duct_tape', b: 'umbrella', out: 'rain_shield', note: 'Tape across the torn canopy: a Rain Shield. Rain will not drain your warmth.' },
  { a: 'duct_tape', b: 'salvaged_blade', out: 'wrapped_blade', note: 'A taped grip. Better control, same edge.' },
  { a: 'duct_tape', b: 'thermal_wrap', out: 'sealed_wrap', note: 'Seams sealed. The wrap now keeps out cold and rain.' },
  { a: 'copper_wire', b: 'battery_cell', out: 'charged_cell', note: 'Wire to cell to heater coil: a charged cell. Restores energy and warmth.' },
  { a: 'ember_cell', b: 'lantern', out: 'powered_lantern', note: 'The ember cell drives the lamp: a Powered Lantern.' },
];

export function findRecipe(a: string, b: string): Recipe | null {
  return RECIPES.find((r) => (r.a === a && r.b === b) || (r.a === b && r.b === a)) ?? null;
}

export const SLOT_ORDER: Slot[] = ['weapon', 'offhand', 'body', 'tool'];
export type Equip = Record<Slot, string | null>;
export const emptyEquip = (): Equip => ({ weapon: null, offhand: null, body: null, tool: null });
