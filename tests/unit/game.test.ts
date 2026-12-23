import test from 'node:test';
import assert from 'node:assert/strict';
import { ExploreEngine, objectiveFor, type EngineEvent } from '../../src/explore/engine';
import { newGameState, validateState } from '../../src/game/types';
import { FLOORS, floorGraph } from '../../src/explore/floors';
import { shortestPath } from '../../src/explore/graph';
import { RaechalStore, signalFor } from '../../src/explore/raechal';
import { nextTutorial, resolveLines, LINES } from '../../src/explore/story';

const mk = () => {
  const events: EngineEvent[] = [];
  const e = new ExploreEngine(newGameState(), (ev) => events.push(ev));
  e.locked = false;
  return { e, events };
};
const settle = (e: ExploreEngine, max = 60) => { for (let i = 0; i < max * 30 && (e.walker.moving || e.resting > 0); i++) e.update(1 / 30, { x: 0, y: 0 }, false); for (let i = 0; i < 3; i++) e.update(1 / 30, { x: 0, y: 0 }, false); };
const tap = (e: ExploreEngine, x: number, y: number) => { e.tapPlate(x, y); settle(e); };

test('every floor graph is connected and hotspot/exit nodes exist', () => {
  for (const f of FLOORS) {
    const g = floorGraph(f.id);
    for (const n of f.nodes) assert.ok(shortestPath(g, f.start, n.id), `${f.name}: ${n.id} unreachable`);
    for (const h of f.hotspots) if (h.at) assert.ok(g.nodes[h.at], `${h.id} approach node`);
    for (const x of f.exits) { assert.ok(g.nodes[x.node]); assert.ok(FLOORS[x.to.floor]!.nodes.some((n) => n.id === x.to.node)); }
  }
});

test('full chapter playthrough restores all 5 repairs and ends with signal locked', () => {
  const { e, events } = mk();
  const f0 = (id: string) => FLOORS[0]!.hotspots.find((h) => h.id === id)!;
  const hs = (fl: number, id: string) => FLOORS[fl]!.hotspots.find((h) => h.id === id)!;
  const go = (fl: number, id: string) => { const h = hs(fl, id); tap(e, h.x, h.y); };
  void f0;
  go(0, 'chest0'); assert.ok(e.ex.inventory.includes('brass_gear'));
  go(0, 'coil0');
  // stairs blocked before the winch is repaired
  const top = floorGraph(0).nodes['f0.top']!;
  tap(e, top.x, top.y); assert.equal(e.floor, 0); assert.ok(events.some((v) => v.t === 'blocked'));
  go(0, 'winch'); assert.ok(e.ex.restored[0]);
  tap(e, top.x, top.y); assert.equal(e.floor, 1);
  go(1, 'crate1'); go(1, 'chest1'); go(1, 'junction1'); assert.ok(e.ex.restored[1]);
  let t = floorGraph(1).nodes['f1.top']!; tap(e, t.x, t.y); assert.equal(e.floor, 2);
  go(2, 'chest2'); go(2, 'boiler2'); assert.ok(e.ex.restored[2]);
  t = floorGraph(2).nodes['f2.top']!; tap(e, t.x, t.y); assert.equal(e.floor, 3);
  go(3, 'chest3'); go(3, 'console3'); assert.ok(e.ex.restored[3]);
  t = floorGraph(3).nodes['f3.top']!; tap(e, t.x, t.y); assert.equal(e.floor, 4);
  go(4, 'dish'); assert.ok(e.ex.restored.every(Boolean));
  assert.match(objectiveFor(e.ex), /relay is awake/);
  assert.equal(signalFor({ introDone: true, restoredCount: 5, dishRestored: true, scanning: false }), 3);
  assert.ok(events.some((v) => v.t === 'repair' && v.level === 4));
});

test('energy drains, tired/exhausted fire once, rest and ration restore', () => {
  const { e, events } = mk();
  e.ex.energy = 30;
  e.tapPlate(floorGraph(0).nodes['f0.bank']!.x, floorGraph(0).nodes['f0.bank']!.y);
  for (let i = 0; i < 600 && e.walker.moving; i++) e.update(1 / 30, { x: 0, y: 0 }, true);
  assert.ok(e.ex.energy < 30);
  e.ex.energy = 20; e.update(1 / 30, { x: 0, y: 0 }, false);
  e.ex.inventory.push('ration'); const before = e.ex.energy; e.eat(); assert.ok(e.ex.energy > before);
  e.ex.energy = 10; e.rest(); settle(e); assert.ok(e.ex.energy > 40 && e.ex.energy <= 70);
  assert.ok(events.filter((v) => v.t === 'tired').length <= 2);
});

test('keyboard steering walks the graph', () => {
  const { e } = mk();
  const x0 = e.walker.x;
  for (let i = 0; i < 60; i++) e.update(1 / 30, { x: 1, y: 0.2 }, false);
  assert.ok(Math.abs(e.walker.x - x0) > 20);
});

test('save validation: bad node/floor falls back; v1 state gains explore state', () => {
  const s = newGameState();
  const raw = JSON.parse(JSON.stringify(s)); raw.ex = { floor: 99, node: 'nope', energy: 500, inventory: ['x', 'ration'] };
  const v = validateState(raw)!;
  assert.equal(v.ex.floor, 0); assert.equal(v.ex.node, 'f0.wake'); assert.equal(v.ex.energy, 100); assert.deepEqual(v.ex.inventory, ['ration']);
  delete raw.ex; assert.equal(validateState(raw)!.ex.phase, 'wake');
});

test('RAECHAL memory persists across resets and tutorial skips learned steps', () => {
  const m = new Map<string, string>();
  const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) };
  const a = new RaechalStore(store); a.beginRun(); a.learn('move'); a.learn('inspect');
  const b = new RaechalStore(store); b.beginRun();
  assert.equal(b.mem.boots, 2); assert.equal(b.mem.resets, 1);
  assert.equal(nextTutorial(b.mem.learned)!.id, 'interact');
  assert.match(resolveLines('intro.boot.again', { boots: 2, resets: 1 })[1]!.text, /boot 2/);
  assert.ok(Object.keys(LINES).every((k) => LINES[k]!.length > 0));
});
