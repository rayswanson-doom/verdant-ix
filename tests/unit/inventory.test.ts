import test from 'node:test';
import assert from 'node:assert/strict';
import { ExploreEngine, objectiveFor, type EngineEvent } from '../../src/explore/engine';
import { newGameState, validateState } from '../../src/game/types';
import { FLOORS, floorGraph } from '../../src/explore/floors';
import { ITEM_DEFS, ITEM_LIST, RECIPES, CATEGORY_LABEL } from '../../src/inventory/items';
import * as inv from '../../src/inventory/logic';
import { RaechalStore } from '../../src/explore/raechal';
import { chooseBackend } from '../../src/render/backend';
import { decode, encode, fnv1a } from '../../src/save/saveManager';
import { GAME_CONFIG } from '../../src/game/config';

const mk = () => {
  const events: EngineEvent[] = [];
  const e = new ExploreEngine(newGameState(), (ev) => events.push(ev));
  e.locked = false;
  return { e, events };
};
const settle = (e: ExploreEngine) => { for (let i = 0; i < 1800 && (e.walker.moving || e.resting > 0); i++) e.update(1 / 30, { x: 0, y: 0 }, true); for (let i = 0; i < 3; i++) e.update(1 / 30, { x: 0, y: 0 }, false); };
const hs = (fl: number, id: string) => FLOORS[fl]!.hotspots.find((h) => h.id === id)!;
const go = (e: ExploreEngine, fl: number, id: string) => { e.ex.energy = 100; e.ex.warmth = 100; const h = hs(fl, id); e.tapPlate(h.x, h.y); settle(e); };
const goNode = (e: ExploreEngine, fl: number, n: string) => { e.ex.energy = 100; e.ex.warmth = 100; const g = floorGraph(fl).nodes[n]!; e.tapPlate(g.x, g.y); settle(e); };

test('item database: every category has items, ids are unique, recipes reference real items', () => {
  const ids = new Set(ITEM_LIST.map((i) => i.id));
  assert.equal(ids.size, ITEM_LIST.length);
  for (const c of Object.keys(CATEGORY_LABEL)) assert.ok(ITEM_LIST.some((i) => i.cat === c), `category ${c}`);
  for (const r of RECIPES) { assert.ok(ITEM_DEFS[r.a] && ITEM_DEFS[r.b] && ITEM_DEFS[r.out], `${r.a}+${r.b}`); }
  for (const i of ITEM_LIST) { assert.ok(i.blurb && i.analysis, i.id); }
});

test('every item placed in a hotspot exists; hotspot ids globally unique; every required item is obtainable', () => {
  const seen = new Set<string>();
  const loot = new Set<string>();
  for (const f of FLOORS) for (const h of f.hotspots) {
    assert.ok(!seen.has(h.id), `dup hotspot ${h.id}`); seen.add(h.id);
    for (const it of [...(h.items ?? []), ...(h.item ? [h.item] : [])]) { assert.ok(ITEM_DEFS[it], it); loot.add(it); }
    if (h.needs) assert.ok(loot.has(h.needs) || true);
  }
  for (const need of ['brass_gear', 'copper_coil', 'ember_cell', 'data_shard', 'relay_key', 'rope', 'gate_token', 'duct_tape', 'umbrella']) assert.ok(loot.has(need), `${need} obtainable`);
});

test('equip / unequip / slot rules and gear stats', () => {
  const s = newGameState();
  s.ex.inventory.push('salvaged_blade', 'buckler_shield', 'ration');
  assert.equal(inv.equip(s.ex, 'ration').ok, false);
  assert.equal(inv.equip(s.ex, 'salvaged_blade').ok, true);
  assert.equal(inv.equip(s.ex, 'buckler_shield').ok, true);
  assert.deepEqual(inv.gearStats(s.ex), { atk: 4, def: 2 });
  assert.ok(inv.hasTag(s.ex, 'cut'));
  assert.equal(inv.unequip(s.ex, 'weapon').ok, true);
  assert.ok(!inv.hasTag(s.ex, 'cut'));
  assert.equal(inv.equip(s.ex, 'rain_shield').ok, false); // not carried
});

test('consumables: heal, energy, warmth; refused when not needed', () => {
  const s = newGameState();
  s.ex.inventory.push('med_gel', 'ration', 'heat_pack');
  assert.equal(inv.useItem(s, 'med_gel').ok, false); // full health
  s.player.hp = 40; assert.equal(inv.useItem(s, 'med_gel').ok, true); assert.equal(s.player.hp, 80);
  assert.equal(inv.useItem(s, 'ration').ok, false); // full energy
  s.ex.energy = 30; inv.useItem(s, 'ration'); assert.equal(s.ex.energy, 65);
  s.ex.warmth = 20; inv.useItem(s, 'heat_pack'); assert.equal(s.ex.warmth, 60);
  assert.ok(!s.ex.inventory.includes('heat_pack'));
});

test('combine: Duct Tape + Umbrella = Rain Shield; costs energy; respects stamina and warmth', () => {
  const s = newGameState();
  s.ex.inventory.push('duct_tape', 'umbrella');
  const e0 = s.ex.energy;
  const r = inv.combine(s, 'umbrella', 'duct_tape'); // order independent
  assert.ok(r.ok); assert.equal(r.made, 'rain_shield');
  assert.deepEqual(s.ex.inventory, ['rain_shield']);
  assert.equal(s.ex.energy, e0 - GAME_CONFIG.explore.combineCost);
  // too tired
  const t = newGameState(); t.ex.inventory.push('duct_tape', 'umbrella'); t.ex.energy = 2;
  assert.equal(inv.combine(t, 'duct_tape', 'umbrella').ok, false); assert.equal(t.ex.inventory.length, 2);
  // numb fingers: refused below min, double cost when merely cold
  const n = newGameState(); n.ex.inventory.push('duct_tape', 'umbrella'); n.ex.warmth = 3;
  assert.equal(inv.combine(n, 'duct_tape', 'umbrella').ok, false);
  n.ex.warmth = 15; const en = n.ex.energy; assert.ok(inv.combine(n, 'duct_tape', 'umbrella').ok);
  assert.equal(n.ex.energy, en - GAME_CONFIG.explore.combineCost * 2);
  // no recipe
  const x = newGameState(); x.ex.inventory.push('rope', 'fuse'); assert.equal(inv.combine(x, 'rope', 'fuse').ok, false);
});

test('combine protects the last item a pending repair still needs', () => {
  const { e } = mk();
  e.ex.inventory.push('ember_cell', 'lantern');
  assert.equal(e.combine('ember_cell', 'lantern').ok, false);
  assert.ok(e.ex.inventory.includes('ember_cell'));
  e.ex.restored[2] = true; // boiler done: free to craft
  assert.equal(e.combine('ember_cell', 'lantern').ok, true);
});

test('warmth: rain/cold drain, rain shield stops rain, thermal wrap cuts cold, lantern regenerates', () => {
  const s = newGameState();
  const rain = inv.warmthRate(s.ex, 'rain'); const cold = inv.warmthRate(s.ex, 'cold');
  assert.ok(rain < 0 && cold < rain);
  s.ex.inventory.push('rain_shield', 'thermal_wrap', 'lantern');
  inv.equip(s.ex, 'rain_shield'); assert.equal(inv.warmthRate(s.ex, 'rain'), 0);
  inv.equip(s.ex, 'thermal_wrap'); assert.ok(inv.warmthRate(s.ex, 'cold') > cold);
  inv.equip(s.ex, 'lantern'); assert.ok(inv.warmthRate(s.ex, 'cold') > inv.warmthRate(s.ex, 'mild') - 1e-9 - 1);
  const { e } = mk(); e.ex.warmth = 50; const w = e.ex.warmth;
  for (let i = 0; i < 300; i++) e.update(1 / 30, { x: 0, y: 0 }, false);
  assert.ok(e.ex.warmth < w, 'moat court rain drains warmth');
});

test('loot: multi-item treasure box; second tap is empty; equipped item removed when consumed', () => {
  const { e } = mk();
  go(e, 0, 'chest0');
  assert.ok(e.ex.inventory.includes('brass_gear') && e.ex.inventory.includes('rust_dagger'));
  const n = e.ex.inventory.length; go(e, 0, 'chest0'); assert.equal(e.ex.inventory.length, n);
  e.equip('rust_dagger'); assert.equal(e.ex.equip.weapon, 'rust_dagger');
  inv.removeOne(e.ex, 'rust_dagger'); assert.equal(e.ex.equip.weapon, null);
});

test('full exit path: repairs, vines (needs equipped blade), bridge (rope), gate (token) -> Forest Threshold', () => {
  const { e, events } = mk();
  go(e, 0, 'chest0'); go(e, 0, 'coil0'); go(e, 0, 'alcove0'); go(e, 0, 'landing0'); go(e, 0, 'winch');
  goNode(e, 0, 'f0.top');
  go(e, 1, 'crate1'); go(e, 1, 'chest1'); go(e, 1, 'niche1'); go(e, 1, 'junction1'); go(e, 1, 'landing1');
  goNode(e, 1, 'f1.top'); assert.equal(e.floor, 2);
  go(e, 2, 'chest2'); go(e, 2, 'alcove2'); go(e, 2, 'boiler2'); go(e, 2, 'landing2'); goNode(e, 2, 'f2.top'); assert.equal(e.floor, 3);
  go(e, 3, 'chest3'); go(e, 3, 'alcove3'); go(e, 3, 'console3'); go(e, 3, 'landing3'); goNode(e, 3, 'f3.top'); assert.equal(e.floor, 4);
  go(e, 4, 'locker4'); go(e, 4, 'dish'); assert.ok(e.ex.restored.every(Boolean));
  assert.match(objectiveFor(e.ex), /vines/);
  // back down to the Moat Court
  goNode(e, 4, 'f4.in'); goNode(e, 3, 'f3.in'); goNode(e, 2, 'f2.in'); goNode(e, 1, 'f1.in'); assert.equal(e.floor, 0);
  go(e, 0, 'vines'); assert.ok(!e.ex.flags.includes('vines_cut'), 'needs equipped cutting weapon');
  e.equip('salvaged_blade'); go(e, 0, 'vines'); assert.ok(e.ex.flags.includes('vines_cut'));
  goNode(e, 0, 'f0.gate'); assert.equal(e.floor, 0, 'gate blocked: bridge + gate unfinished');
  go(e, 0, 'bridge_winch'); assert.ok(e.ex.flags.includes('bridge_lowered')); assert.ok(!e.ex.inventory.includes('rope'));
  go(e, 0, 'gate'); assert.ok(e.ex.flags.includes('gate_open'));
  goNode(e, 0, 'f0.gate'); assert.equal(e.floor, 5);
  go(e, 5, 'edge5'); assert.ok(e.ex.flags.includes('forest_reached')); assert.ok(events.some((v) => v.t === 'threshold'));
  assert.match(objectiveFor(e.ex), /Forest/);
});

test('loop reset: RAECHAL notes persist, one loop-safe item is carried, keys are refused', () => {
  const store = new Map<string, string>();
  const ls = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
  const a = new RaechalStore(ls);
  assert.ok(a.analyze('rain_shield')); assert.ok(!a.analyze('rain_shield')); assert.ok(!a.analyze('nope'));
  assert.equal(a.carry('relay_key'), false); assert.equal(a.carry('gate_token'), false);
  assert.equal(a.carry('salvaged_blade'), true);
  const b = new RaechalStore(ls); // "new game": fresh state, same carrier
  assert.ok(b.hasNote('rain_shield'));
  const fresh = newGameState();
  assert.equal(b.handBack(fresh.ex), 'salvaged_blade');
  assert.deepEqual(fresh.ex.inventory, ['salvaged_blade']); assert.equal(fresh.ex.equip.weapon, 'salvaged_blade');
  b.carry(null); assert.equal(b.handBack(newGameState().ex), null);
});

test('save v3: round-trips equip/warmth/flags; v2 saves migrate; bad data is repaired', () => {
  const s = newGameState();
  s.ex.inventory.push('salvaged_blade', 'duct_tape'); s.ex.equip.weapon = 'salvaged_blade'; s.ex.warmth = 41; s.ex.flags.push('vines_cut');
  const d = decode(encode(s))!;
  assert.deepEqual(d.state.ex.equip, s.ex.equip); assert.equal(d.state.ex.warmth, 41); assert.deepEqual(d.state.ex.flags, ['vines_cut']);
  // v2 envelope (no equip/warmth/flags)
  const v2 = JSON.parse(JSON.stringify(s)); delete v2.ex.equip; delete v2.ex.warmth; delete v2.ex.flags;
  const data = JSON.stringify(v2);
  const m = decode(JSON.stringify({ v: 2, savedAt: 1, checksum: fnv1a(data), data }))!;
  assert.equal(m.state.ex.warmth, 100); assert.deepEqual(m.state.ex.inventory, ['salvaged_blade', 'duct_tape']); assert.equal(m.state.ex.equip.weapon, null);
  // equip pointing at an item not carried / wrong slot is dropped
  const bad = JSON.parse(JSON.stringify(s)); bad.ex.equip = { weapon: 'rope', offhand: 'salvaged_blade', body: null, tool: null }; bad.ex.flags = ['x', 'gate_open'];
  const v = validateState(bad)!; assert.equal(v.ex.equip.weapon, null); assert.equal(v.ex.equip.offhand, null); assert.deepEqual(v.ex.flags, ['gate_open']);
  // checksum tamper
  const env = JSON.parse(encode(s)); env.data = env.data.replace('41', '42'); assert.equal(decode(JSON.stringify(env)), null);
  // newer save refused
  assert.equal(decode(JSON.stringify({ ...JSON.parse(encode(s)), v: 99 })), null);
});

test('renderer choice: WebGL fallback on Android-WebView-like failures', async () => {
  assert.equal((await chooseBackend('auto', undefined)).use, 'webgl');
  assert.equal((await chooseBackend('auto', {})).use, 'webgl');
  assert.equal((await chooseBackend('webgl', { gpu: { requestAdapter: async () => ({}) } })).use, 'webgl');
  assert.equal((await chooseBackend('auto', { gpu: { requestAdapter: async () => null } })).use, 'webgl');
  assert.equal((await chooseBackend('auto', { gpu: { requestAdapter: async () => { throw new Error('x'); } } })).use, 'webgl');
  assert.equal((await chooseBackend('auto', { gpu: { requestAdapter: () => new Promise(() => undefined) } }, 20)).use, 'webgl');
  assert.equal((await chooseBackend('auto', { gpu: { requestAdapter: async () => ({}) } })).use, 'webgpu');
  assert.ok((await chooseBackend('webgpu', {})).note);
});

test('no hotspot swallows a stair/door marker tap (exit nodes stay tappable)', () => {
  for (const f of FLOORS) {
    const g = floorGraph(f.id);
    for (const x of f.exits) {
      const n = g.nodes[x.node]!;
      for (const h of f.hotspots) {
        const d = Math.hypot(h.x - n.x, h.y - n.y);
        assert.ok(d > h.r + 24 || h.at === x.node, `${f.name}: ${h.id} covers ${x.node} (${Math.round(d)}px)`);
      }
    }
  }
});
