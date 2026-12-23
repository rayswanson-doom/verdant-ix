/**
 * Data-driven Castle Ruins: floors (painted plates), walk nodes, hotspots, exits, items.
 * Content-as-data (rooms, hotspots, exits) follows the point-and-click model of
 *   https://github.com/carenalgas/popochiu   (rooms, hotspots, walkable areas)
 * and the data-first world definition of
 *   https://github.com/jasonkneen/tiny-world-builder
 * Node networks echo the edge/node authoring of
 *   https://github.com/theduckcow/godot-road-generator
 * Coordinates are plate pixels (756 x 1344). Tune them freely: nothing else depends on exact values.
 */
import { buildGraph, type Graph, type GNode } from './graph';

import type { ItemId } from '../inventory/items';
export { ITEM_DEFS as ITEMS } from '../inventory/items';
export type { ItemId };

export type HotspotKind = 'inspect' | 'take' | 'repair' | 'use';
export type Climate = 'mild' | 'rain' | 'cold';

export interface Hotspot {
  id: string;
  label: string;
  x: number;
  y: number;
  /** tap radius in plate px (kept >= 48 css px by the view) */
  r: number;
  kind: HotspotKind;
  /** node Kaelen walks to first (default: nearest node) */
  at?: string;
  /** take: item gained (single) or items (treasure box, multi-loot) */
  item?: ItemId;
  items?: ItemId[];
  /** use: needs an equipped weapon carrying this tag (e.g. 'cut'), and/or an item (consumed when `consume`) */
  needsTag?: string;
  needsItem?: ItemId;
  consume?: boolean;
  /** use: world flag set on success */
  setsFlag?: string;
  /** use: repair level that must be done first (else RAECHAL says it is too early) */
  after?: number;
  /** repair: item consumed + progression level set (0..4) */
  needs?: ItemId;
  restores?: number;
  /** story line ids (see story.ts LINES) */
  line: string;
  lineDone?: string;
}

export interface Exit {
  node: string;
  to: { floor: number; node: string };
  kind: 'stairs' | 'door';
  label: string;
  /** progression level that must be restored (restored[level] === true) */
  gate?: number;
  /** world flags that must all be set (vines_cut ...) */
  flags?: string[];
}

export interface Floor {
  id: number;
  name: string;
  climate: Climate;
  /** plate image (decayed) and restored variant */
  plate: string;
  plateRestored: string;
  nodes: GNode[];
  edges: [string, string][];
  start: string;
  hotspots: Hotspot[];
  exits: Exit[];
}

const P = (n: number): string => `ruins/ruins_${n}.jpg`;

/** Shared stair-and-terrace layout used by the upper plates (same isometric footprint). */
function upper(prefix: string, upNode: string | null): { nodes: GNode[]; edges: [string, string][] } {
  const n = (id: string, x: number, y: number): GNode => ({ id: `${prefix}.${id}`, x, y });
  const nodes = [
    n('in', 250, 1240), n('a', 330, 1090), n('b', 440, 950), n('c', 520, 830),
    n('d', 630, 760), n('e', 420, 700), n('g', 480, 470),
    ...(upNode ? [n('h', 590, 330), n('top', 610, 250)] : [n('dish', 540, 560)]),
  ];
  const e = (a: string, b: string): [string, string] => [`${prefix}.${a}`, `${prefix}.${b}`];
  const edges: [string, string][] = [
    e('in', 'a'), e('a', 'b'), e('b', 'c'), e('c', 'd'), e('b', 'e'), e('c', 'e'), e('e', 'g'),
    ...(upNode ? [e('g', 'h'), e('h', 'top')] : [e('g', 'dish')]),
  ];
  return { nodes, edges };
}

const f1 = upper('f1', 'top');
const f2 = upper('f2', 'top');
const f3 = upper('f3', 'top');
const f4 = upper('f4', null);

export const FLOORS: Floor[] = [
  {
    id: 0,
    name: 'Moat Court',
    climate: 'rain',
    plate: P(1),
    plateRestored: P(2),
    start: 'f0.wake',
    nodes: [
      { id: 'f0.wake', x: 230, y: 1130 }, { id: 'f0.path', x: 390, y: 1075 }, { id: 'f0.bank', x: 520, y: 1000 },
      { id: 'f0.bridge', x: 440, y: 880 }, { id: 'f0.court', x: 350, y: 770 }, { id: 'f0.door', x: 560, y: 790 },
      { id: 'f0.terrace', x: 300, y: 640 }, { id: 'f0.s0', x: 250, y: 500 }, { id: 'f0.s1', x: 330, y: 400 },
      { id: 'f0.s2', x: 430, y: 290 }, { id: 'f0.top', x: 450, y: 205 }, { id: 'f0.gate', x: 680, y: 930 },
    ],
    edges: [
      ['f0.wake', 'f0.path'], ['f0.path', 'f0.bank'], ['f0.path', 'f0.bridge'], ['f0.bank', 'f0.bridge'],
      ['f0.bridge', 'f0.court'], ['f0.court', 'f0.door'], ['f0.court', 'f0.terrace'], ['f0.terrace', 'f0.s0'],
      ['f0.s0', 'f0.s1'], ['f0.s1', 'f0.s2'], ['f0.s2', 'f0.top'], ['f0.bank', 'f0.gate'],
    ],
    hotspots: [
      { id: 'cradle', label: 'Cryo cradle', x: 200, y: 1075, r: 60, kind: 'inspect', at: 'f0.wake', line: 'obj.cradle' },
      { id: 'grate', label: 'Drain grate', x: 330, y: 1190, r: 55, kind: 'inspect', at: 'f0.path', line: 'obj.grate' },
      { id: 'pipe', label: 'Sluice pipe', x: 600, y: 1040, r: 60, kind: 'inspect', at: 'f0.bank', line: 'obj.pipe' },
      { id: 'door0', label: 'Sluice door', x: 560, y: 740, r: 60, kind: 'inspect', at: 'f0.door', line: 'obj.sluice' },
      { id: 'chest0', label: 'Rusted chest', x: 470, y: 405, r: 55, kind: 'take', at: 'f0.s1', items: ['brass_gear', 'rust_dagger'], line: 'obj.chest0', lineDone: 'obj.empty' },
      { id: 'coil0', label: 'Copper coil', x: 570, y: 470, r: 50, kind: 'take', at: 'f0.s1', item: 'copper_coil', line: 'obj.coil0', lineDone: 'obj.empty' },
      { id: 'winch', label: 'Seized winch', x: 140, y: 520, r: 60, kind: 'repair', at: 'f0.s0', needs: 'brass_gear', restores: 0, line: 'obj.winch', lineDone: 'obj.winch.done' },
      { id: 'alcove0', label: 'Dry alcove', x: 200, y: 760, r: 55, kind: 'take', at: 'f0.court', items: ['umbrella', 'duct_tape'], line: 'obj.box', lineDone: 'obj.empty' },
      { id: 'landing0', label: 'Landing rack', x: 330, y: 300, r: 55, kind: 'take', at: 'f0.s2', items: ['salvaged_blade'], line: 'obj.box', lineDone: 'obj.empty' },
      { id: 'vines', label: 'Choking vines', x: 560, y: 880, r: 60, kind: 'use', at: 'f0.bank', needsTag: 'cut', setsFlag: 'vines_cut', after: 4, line: 'obj.vines', lineDone: 'obj.vines.done' },
      { id: 'bridge_winch', label: 'Bridge winch', x: 360, y: 940, r: 60, kind: 'use', at: 'f0.bridge', needsItem: 'rope', consume: true, setsFlag: 'bridge_lowered', after: 4, line: 'obj.bridge', lineDone: 'obj.bridge.done' },
      { id: 'gate', label: 'South gate', x: 690, y: 1045, r: 65, kind: 'use', at: 'f0.gate', needsItem: 'gate_token', consume: true, setsFlag: 'gate_open', after: 4, line: 'obj.gate', lineDone: 'obj.gate.done' },
    ],
    exits: [
      { node: 'f0.top', to: { floor: 1, node: 'f1.in' }, kind: 'stairs', label: 'Stairs up', gate: 0 },
      { node: 'f0.gate', to: { floor: 5, node: 'f5.in' }, kind: 'door', label: 'South gate', gate: 4, flags: ['vines_cut', 'bridge_lowered', 'gate_open'] },
    ],
  },
  {
    id: 1,
    name: 'Terrace Walk',
    climate: 'rain',
    plate: P(3),
    plateRestored: P(4),
    start: 'f1.in',
    ...f1,
    hotspots: [
      { id: 'bench1', label: 'Workbench', x: 520, y: 700, r: 60, kind: 'inspect', at: 'f1.c', line: 'obj.bench1' },
      { id: 'crate1', label: 'Supply crate', x: 560, y: 930, r: 55, kind: 'take', at: 'f1.b', items: ['ration', 'copper_wire'], line: 'obj.crate1', lineDone: 'obj.empty' },
      { id: 'chest1', label: 'Brass chest', x: 548, y: 530, r: 55, kind: 'take', at: 'f1.g', items: ['ember_cell', 'buckler_shield'], line: 'obj.chest1', lineDone: 'obj.empty' },
      { id: 'junction1', label: 'Cable junction', x: 330, y: 600, r: 60, kind: 'repair', at: 'f1.e', needs: 'copper_coil', restores: 1, line: 'obj.junction1', lineDone: 'obj.junction1.done' },
      { id: 'door1', label: 'Locked door', x: 640, y: 700, r: 60, kind: 'inspect', at: 'f1.d', line: 'obj.door1' },
      { id: 'niche1', label: 'Wall niche', x: 220, y: 1000, r: 55, kind: 'take', at: 'f1.a', items: ['thermal_wrap', 'fuse', 'battery_cell'], line: 'obj.box', lineDone: 'obj.empty' },
      { id: 'landing1', label: 'Landing crate', x: 500, y: 250, r: 55, kind: 'take', at: 'f1.top', items: ['rope', 'lantern'], line: 'obj.box', lineDone: 'obj.empty' },
    ],
    exits: [
      { node: 'f1.in', to: { floor: 0, node: 'f0.top' }, kind: 'stairs', label: 'Stairs down' },
      { node: 'f1.top', to: { floor: 2, node: 'f2.in' }, kind: 'stairs', label: 'Stairs up', gate: 1 },
    ],
  },
  {
    id: 2,
    name: 'Boiler Gallery',
    climate: 'cold',
    plate: P(5),
    plateRestored: P(5),
    start: 'f2.in',
    ...f2,
    hotspots: [
      { id: 'boiler2', label: 'Brass boiler', x: 340, y: 610, r: 65, kind: 'repair', at: 'f2.e', needs: 'ember_cell', restores: 2, line: 'obj.boiler2', lineDone: 'obj.boiler2.done' },
      { id: 'chest2', label: 'Sealed chest', x: 480, y: 750, r: 55, kind: 'take', at: 'f2.c', items: ['data_shard', 'med_gel'], line: 'obj.chest2', lineDone: 'obj.empty' },
      { id: 'pipes2', label: 'Pipe run', x: 200, y: 700, r: 55, kind: 'inspect', at: 'f2.e', line: 'obj.pipes2' },
      { id: 'door2', label: 'Iron door', x: 650, y: 730, r: 60, kind: 'inspect', at: 'f2.d', line: 'obj.door2' },
      { id: 'alcove2', label: 'Pipe alcove', x: 150, y: 850, r: 55, kind: 'take', at: 'f2.b', items: ['conduit_pipe', 'copper_wire', 'duct_tape'], line: 'obj.box', lineDone: 'obj.empty' },
      { id: 'landing2', label: 'Landing locker', x: 500, y: 230, r: 55, kind: 'take', at: 'f2.top', items: ['plate_vest', 'stim_tonic'], line: 'obj.box', lineDone: 'obj.empty' },
    ],
    exits: [
      { node: 'f2.in', to: { floor: 1, node: 'f1.top' }, kind: 'stairs', label: 'Stairs down' },
      { node: 'f2.top', to: { floor: 3, node: 'f3.in' }, kind: 'stairs', label: 'Stairs up', gate: 2 },
    ],
  },
  {
    id: 3,
    name: 'Roof Deck',
    climate: 'cold',
    plate: P(6),
    plateRestored: P(6),
    start: 'f3.in',
    ...f3,
    hotspots: [
      { id: 'chest3', label: 'Weathered chest', x: 220, y: 740, r: 55, kind: 'take', at: 'f3.e', items: ['relay_key', 'heat_pack'], line: 'obj.chest3', lineDone: 'obj.empty' },
      { id: 'console3', label: 'Signal console', x: 520, y: 760, r: 65, kind: 'repair', at: 'f3.c', needs: 'data_shard', restores: 3, line: 'obj.console3', lineDone: 'obj.console3.done' },
      { id: 'mast3', label: 'Antenna mast', x: 250, y: 420, r: 55, kind: 'inspect', at: 'f3.e', line: 'obj.mast3' },
      { id: 'alcove3', label: 'Vent alcove', x: 700, y: 640, r: 55, kind: 'take', at: 'f3.d', items: ['fuse', 'duct_tape', 'amber_idol'], line: 'obj.box', lineDone: 'obj.empty' },
      { id: 'landing3', label: 'Landing case', x: 500, y: 230, r: 55, kind: 'take', at: 'f3.top', items: ['survey_chart', 'diag_probe'], line: 'obj.box', lineDone: 'obj.empty' },
    ],
    exits: [
      { node: 'f3.in', to: { floor: 2, node: 'f2.top' }, kind: 'stairs', label: 'Stairs down' },
      { node: 'f3.top', to: { floor: 4, node: 'f4.in' }, kind: 'stairs', label: 'Stairs up', gate: 3 },
    ],
  },
  {
    id: 4,
    name: 'Solstice Spire',
    climate: 'cold',
    plate: P(7),
    plateRestored: P(7),
    start: 'f4.in',
    ...f4,
    hotspots: [
      { id: 'table4', label: 'Survey table', x: 640, y: 790, r: 60, kind: 'inspect', at: 'f4.d', line: 'obj.table4' },
      { id: 'spire4', label: 'Spire', x: 300, y: 330, r: 70, kind: 'inspect', at: 'f4.e', line: 'obj.spire4' },
      { id: 'locker4', label: 'Keeper locker', x: 560, y: 960, r: 55, kind: 'take', at: 'f4.b', items: ['gate_token', 'heat_pack', 'gold_signet'], line: 'obj.box', lineDone: 'obj.empty' },
      { id: 'dish', label: 'Relay dish', x: 560, y: 360, r: 75, kind: 'repair', at: 'f4.dish', needs: 'relay_key', restores: 4, line: 'obj.dish', lineDone: 'obj.dish.done' },
    ],
    exits: [{ node: 'f4.in', to: { floor: 3, node: 'f3.top' }, kind: 'stairs', label: 'Stairs down' }],
  },
  {
    id: 5,
    name: 'Forest Threshold',
    climate: 'mild',
    plate: 'ruins/forest.jpg',
    plateRestored: 'ruins/forest.jpg',
    start: 'f5.in',
    nodes: [
      { id: 'f5.in', x: 250, y: 1230 }, { id: 'f5.a', x: 380, y: 1010 }, { id: 'f5.b', x: 430, y: 780 }, { id: 'f5.edge', x: 460, y: 540 },
    ],
    edges: [['f5.in', 'f5.a'], ['f5.a', 'f5.b'], ['f5.b', 'f5.edge']],
    hotspots: [
      { id: 'sign5', label: 'Survey post', x: 600, y: 1000, r: 55, kind: 'inspect', at: 'f5.a', line: 'obj.sign5' },
      { id: 'edge5', label: 'Forest edge', x: 470, y: 420, r: 80, kind: 'use', at: 'f5.edge', setsFlag: 'forest_reached', line: 'end.forest', lineDone: 'end.forest.again' },
    ],
    exits: [{ node: 'f5.in', to: { floor: 0, node: 'f0.gate' }, kind: 'door', label: 'Back to the gate' }],
  },
];

export const FLOOR_COUNT = FLOORS.length;
export const REPAIR_COUNT = 5;

const graphs = new Map<number, Graph>();
export function floorGraph(i: number): Graph {
  let g = graphs.get(i);
  if (!g) {
    const f = FLOORS[i];
    if (!f) throw new Error(`No floor ${i}`);
    g = buildGraph(f.nodes, f.edges);
    graphs.set(i, g);
  }
  return g;
}

export function floorOfNode(node: string): number {
  const i = FLOORS.findIndex((f) => f.nodes.some((n) => n.id === node));
  return i;
}
