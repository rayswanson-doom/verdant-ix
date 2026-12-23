/**
 * Exploration rules: tap-to-walk, move-then-interact, floors/stairs/doors, items, repairs, energy & pace.
 * Pure TypeScript (no DOM / Three.js) so it runs in the 30 Hz fixed sim and in Node unit tests.
 * Approach-then-act structure follows the point-and-click model of
 *   https://github.com/carenalgas/popochiu
 * Small condition/priority "what next?" selection in the spirit of the behaviour-tree ideas in
 *   https://github.com/limbonaut/limboai   (see objectiveFor / nextTutorial in story.ts)
 */
import { GAME_CONFIG } from '../game/config';
import { type GameState } from '../game/types';
import { dist, Walker } from './graph';
import { FLOORS, floorGraph, type Exit, type Hotspot, type ItemId } from './floors';
import { ITEM_DEFS } from '../inventory/items';
import * as inv from '../inventory/logic';

const C = GAME_CONFIG.explore;

export type EngineEvent =
  | { t: 'line'; id: string }
  | { t: 'toast'; text: string }
  | { t: 'moved' }
  | { t: 'inspected'; id: string }
  | { t: 'interacted'; id: string }
  | { t: 'item'; item: ItemId }
  | { t: 'repair'; level: number }
  | { t: 'floor'; floor: number; from: number }
  | { t: 'blocked'; level: number }
  | { t: 'rested' }
  | { t: 'ate' }
  | { t: 'scan' }
  | { t: 'tired' }
  | { t: 'exhausted' }
  | { t: 'inv'; msg: string; ok: boolean }
  | { t: 'flag'; flag: string }
  | { t: 'cold' }
  | { t: 'threshold' };

type Pending = { kind: 'hotspot'; h: Hotspot; mode: 'interact' | 'inspect' } | { kind: 'exit'; e: Exit } | null;

export interface RepairStep {
  item: ItemId;
  pickup: string;
  target: string;
}
/** What the next repair needs and where to find it (drives objectives + RAECHAL hints). */
export const REPAIR_PLAN: RepairStep[] = [
  { item: 'brass_gear', pickup: 'the rusted chest by the Moat Court stairs', target: 'the seized winch on the Moat Court wall' },
  { item: 'copper_coil', pickup: 'the copper coil near the Moat Court stairs', target: 'the cable junction on the Terrace Walk' },
  { item: 'ember_cell', pickup: 'the brass chest on the Terrace Walk', target: 'the brass boiler in the Boiler Gallery' },
  { item: 'data_shard', pickup: 'the sealed chest in the Boiler Gallery', target: 'the signal console on the Roof Deck' },
  { item: 'relay_key', pickup: 'the weathered chest on the Roof Deck', target: 'the relay dish at the top of the Solstice Spire' },
];

const nm = (id: string): string => (ITEM_DEFS[id]?.name ?? id).toLowerCase();

/** Items a pending repair still needs: combining must not eat the last one. */
export function protectedItems(ex: GameState['ex']): Set<string> {
  const p = new Set<string>();
  REPAIR_PLAN.forEach((r, i) => {
    if (!ex.restored[i]) p.add(r.item);
  });
  if (ex.restored[4]) {
    if (!ex.flags.includes('bridge_lowered')) p.add('rope');
    if (!ex.flags.includes('gate_open')) p.add('gate_token');
  }
  return p;
}

export function objectiveFor(ex: GameState['ex']): string {
  const level = ex.restored.findIndex((r) => !r);
  if (level < 0) {
    const f = ex.flags;
    if (f.includes('forest_reached')) return 'The Overgrown Forest. Follow the survey chart. The road goes on.';
    if (!f.includes('vines_cut')) return 'The relay is awake. Cut the vines at the Moat Court bank with an equipped blade or dagger.';
    if (!f.includes('bridge_lowered')) return ex.inventory.includes('rope') ? 'Lower the bridge: use the rope at the Moat Court bridge winch.' : 'Find rope for the bridge winch (the Terrace Walk landing).';
    if (!f.includes('gate_open')) return ex.inventory.includes('gate_token') ? 'Open the south gate with the gate token.' : 'Find the gate token (the Solstice Spire locker).';
    return 'The south gate is open. Walk through to the Overgrown Forest.';
  }
  const step = REPAIR_PLAN[level]!;
  return ex.inventory.includes(step.item)
    ? `Bring the ${nm(step.item)} to ${step.target}.`
    : `Find the ${nm(step.item)}: ${step.pickup}.`;
}

export class ExploreEngine {
  walker!: Walker;
  floor = 0;
  /** true during dialogue/cutscenes: no movement, no energy use */
  locked = true;
  running = false;
  /** seconds of rest remaining (0 = not resting) */
  resting = 0;
  /** ms left on the transient scan sweep */
  scanMs = 0;
  private pending: Pending = null;
  private wasMoving = false;
  private tiredFlag = false;
  private exhaustedFlag = false;
  private gateCooldown = 0;
  private movedAnnounced = false;

  constructor(public state: GameState, private readonly emit: (e: EngineEvent) => void) {
    this.attach(state);
  }

  attach(state: GameState): void {
    this.state = state;
    this.floor = state.ex.floor;
    this.walker = new Walker(floorGraph(this.floor), state.ex.node);
    this.pending = null;
    this.resting = 0;
    this.scanMs = 0;
    this.coldFlag = state.ex.warmth <= C.warmthLow;
    inv.reconcileEquip(state.ex);
    this.tiredFlag = state.ex.energy <= C.tiredAt;
    this.exhaustedFlag = state.ex.energy <= C.exhaustedAt;
    state.ex.objective = objectiveFor(state.ex);
    this.sync();
  }

  get ex(): GameState['ex'] {
    return this.state.ex;
  }
  get graph() {
    return floorGraph(this.floor);
  }
  get floorData() {
    return FLOORS[this.floor]!;
  }
  get restoredCount(): number {
    return this.ex.restored.filter(Boolean).length;
  }
  get tired(): boolean {
    return this.ex.energy <= C.tiredAt;
  }

  exitAt(node: string | null): Exit | undefined {
    return node ? this.floorData.exits.find((e) => e.node === node) : undefined;
  }

  /** Nearest hotspot to Kaelen within `range` plate px. */
  nearestHotspot(range = 190): Hotspot | null {
    let best: Hotspot | null = null;
    let bd = range;
    for (const h of this.floorData.hotspots) {
      const d = dist(h.x, h.y, this.walker.x, this.walker.y);
      if (d < bd) {
        bd = d;
        best = h;
      }
    }
    return best;
  }

  hotspotAt(x: number, y: number, slack = 0): Hotspot | null {
    let best: Hotspot | null = null;
    let bd = Infinity;
    for (const h of this.floorData.hotspots) {
      const d = dist(h.x, h.y, x, y);
      if (d <= h.r + slack && d < bd) {
        bd = d;
        best = h;
      }
    }
    return best;
  }

  exitMarkerAt(x: number, y: number, slack = 0): Exit | null {
    const g = this.graph;
    for (const e of this.floorData.exits) {
      const n = g.nodes[e.node]!;
      if (dist(n.x, n.y, x, y) <= 70 + slack) return e;
    }
    return null;
  }

  // ---------- commands ----------

  /** Tap / click on the plate (plate px). Hotspot > stairs/door marker > walk to nearest node. */
  tapPlate(x: number, y: number, run = false): void {
    if (this.locked) return;
    this.stopRest();
    this.running = run;
    const h = this.hotspotAt(x, y, 24);
    if (h) return this.approachHotspot(h, 'interact');
    const e = this.exitMarkerAt(x, y, 24);
    if (e) {
      this.pending = { kind: 'exit', e };
      return this.walkToNode(e.node);
    }
    this.pending = null;
    let best = '';
    let bd = Infinity;
    for (const n of Object.values(this.graph.nodes)) {
      const d = dist(n.x, n.y, x, y);
      if (d < bd) {
        bd = d;
        best = n.id;
      }
    }
    this.walkToNode(best);
  }

  /** Long-press / right-click / Inspect button. */
  inspectAt(x: number, y: number): void {
    if (this.locked) return;
    this.stopRest();
    const h = this.hotspotAt(x, y, 40) ?? this.nearestHotspot(140);
    if (h) this.approachHotspot(h, 'inspect');
    else this.scanNothing();
  }

  /** Inspect button / F key: nearest object. */
  inspect(): void {
    if (this.locked) return;
    const h = this.nearestHotspot(260);
    if (h) this.approachHotspot(h, 'inspect');
    else this.scanNothing();
  }

  /** Interact button / E key: object in reach, else stairs/door underfoot. */
  interact(): void {
    if (this.locked) return;
    this.stopRest();
    const here = this.walker.atNode;
    const ex = this.exitAt(here);
    const near = this.nearestHotspot(170);
    if (near && (!ex || dist(near.x, near.y, this.walker.x, this.walker.y) < 120)) {
      this.approachHotspot(near, 'interact');
    } else if (ex) {
      this.useExit(ex);
    } else {
      this.emit({ t: 'toast', text: 'Nothing to use here. Walk closer to an object or stairs.' });
    }
  }

  rest(): void {
    if (this.locked) return;
    if (this.walker.moving) this.walker.moving = false;
    this.pending = null;
    if (this.ex.energy >= C.restCap) {
      this.emit({ t: 'line', id: 'rest.fine' });
      return;
    }
    this.resting = C.restSeconds;
  }

  eat(): void {
    if (this.locked) return;
    if (!this.ex.inventory.includes('ration')) return void this.emit({ t: 'toast', text: 'No rations.' });
    this.useItem('ration');
  }

  // ---------- inventory commands ----------

  private invDone(r: inv.Result): inv.Result {
    this.refreshFlags();
    this.ex.objective = objectiveFor(this.ex);
    this.emit({ t: 'inv', msg: r.msg, ok: r.ok });
    return r;
  }
  equip(id: string): inv.Result {
    return this.invDone(inv.equip(this.ex, id));
  }
  unequip(slot: import('../inventory/items').Slot): inv.Result {
    return this.invDone(inv.unequip(this.ex, slot));
  }
  useItem(id: string): inv.Result {
    const r = inv.useItem(this.state, id);
    if (r.ok && id === 'ration') this.emit({ t: 'ate' });
    return this.invDone(r);
  }
  combine(a: string, b: string): inv.Result {
    return this.invDone(inv.combine(this.state, a, b, protectedItems(this.ex)));
  }

  toggleRun(): boolean {
    this.running = !this.running;
    return this.running;
  }

  private stopRest(): void {
    this.resting = 0;
  }

  private scanNothing(): void {
    this.scanMs = C.scanMs;
    this.emit({ t: 'scan' });
    this.emit({ t: 'line', id: 'scan.nothing' });
    this.emit({ t: 'inspected', id: '-' });
  }

  private approachHotspot(h: Hotspot, mode: 'interact' | 'inspect'): void {
    const at = h.at ?? this.nearestNodeId(h.x, h.y);
    this.pending = { kind: 'hotspot', h, mode };
    const here = this.walker.atNode;
    if (here === at) {
      this.runPending();
    } else {
      this.walkToNode(at);
    }
  }

  private nearestNodeId(x: number, y: number): string {
    let best = '';
    let bd = Infinity;
    for (const n of Object.values(this.graph.nodes)) {
      const d = dist(n.x, n.y, x, y);
      if (d < bd) {
        bd = d;
        best = n.id;
      }
    }
    return best;
  }

  private walkToNode(id: string): void {
    if (!this.walker.goTo(this.graph, id)) {
      this.pending = null;
      this.emit({ t: 'toast', text: "Can't reach that." });
      return;
    }
    if (!this.walker.moving) this.runPending(); // already there
  }

  // ---------- actions ----------

  private runPending(): void {
    const p = this.pending;
    this.pending = null;
    if (!p) return;
    if (p.kind === 'exit') return this.useExit(p.e);
    this.doHotspot(p.h, p.mode);
  }

  private spend(n: number): void {
    this.ex.energy = Math.max(0, this.ex.energy - n);
    this.refreshFlags();
  }

  private doHotspot(h: Hotspot, mode: 'interact' | 'inspect'): void {
    this.spend(C.actionDrain);
    this.ex.objective = objectiveFor(this.ex);
    if (mode === 'inspect') {
      this.scanMs = C.scanMs;
      this.emit({ t: 'scan' });
      const done = this.isDone(h);
      this.emit({ t: 'line', id: done && h.lineDone ? h.lineDone : h.line });
      this.emit({ t: 'inspected', id: h.id });
      return;
    }
    this.emit({ t: 'interacted', id: h.id });
    if (h.kind === 'inspect') {
      this.scanMs = C.scanMs;
      this.emit({ t: 'scan' });
      this.emit({ t: 'line', id: h.line });
      return;
    }
    if (h.kind === 'take') {
      if (this.ex.taken.includes(h.id)) return this.emit({ t: 'line', id: h.lineDone ?? 'obj.empty' });
      const loot = h.items ?? (h.item ? [h.item] : []);
      if (loot.length) {
        this.ex.taken.push(h.id);
        for (const it of loot) {
          this.ex.inventory.push(it);
          this.emit({ t: 'item', item: it });
        }
      }
      this.emit({ t: 'line', id: h.line });
      this.ex.objective = objectiveFor(this.ex);
      return;
    }
    if (h.kind === 'use') return this.doUse(h);
    // repair
    const level = h.restores ?? 0;
    if (this.ex.restored[level]) return this.emit({ t: 'line', id: 'obj.already' });
    const i = h.needs ? this.ex.inventory.indexOf(h.needs) : -1;
    if (!h.needs || i < 0) return this.emit({ t: 'line', id: h.line });
    this.ex.inventory.splice(i, 1);
    this.ex.restored[level] = true;
    this.ex.objective = objectiveFor(this.ex);
    this.emit({ t: 'repair', level });
    this.emit({ t: 'line', id: h.lineDone ?? 'obj.already' });
  }

  private doUse(h: Hotspot): void {
    const flag = h.setsFlag;
    if (flag && this.ex.flags.includes(flag)) return void this.emit({ t: 'line', id: h.lineDone ?? 'obj.already' });
    if (h.after !== undefined && !this.ex.restored[h.after]) return void this.emit({ t: 'line', id: 'exit.early' });
    if (h.needsTag && !inv.hasTag(this.ex, h.needsTag)) return void this.emit({ t: 'line', id: h.line });
    if (h.needsItem && !this.ex.inventory.includes(h.needsItem)) return void this.emit({ t: 'line', id: h.line });
    if (h.needsItem && h.consume) inv.removeOne(this.ex, h.needsItem);
    if (flag) {
      this.ex.flags.push(flag);
      this.emit({ t: 'flag', flag });
      if (flag === 'forest_reached') this.emit({ t: 'threshold' });
    }
    this.ex.objective = objectiveFor(this.ex);
    this.emit({ t: 'line', id: h.lineDone ?? 'obj.already' });
  }

  private isDone(h: Hotspot): boolean {
    if (h.kind === 'use') return !!h.setsFlag && this.ex.flags.includes(h.setsFlag);
    if (h.kind === 'take') return this.ex.taken.includes(h.id);
    if (h.kind === 'repair') return !!this.ex.restored[h.restores ?? 0];
    return false;
  }

  private useExit(e: Exit): void {
    if (e.gate !== undefined && !this.ex.restored[e.gate]) {
      if (this.gateCooldown <= 0) {
        this.gateCooldown = 4;
        this.emit({ t: 'blocked', level: e.gate });
        this.emit({ t: 'line', id: `gate.${e.gate}` });
      }
      return;
    }
    if (e.flags && !e.flags.every((f) => this.ex.flags.includes(f))) {
      if (this.gateCooldown <= 0) {
        this.gateCooldown = 4;
        this.emit({ t: 'blocked', level: 99 });
        this.emit({ t: 'line', id: 'gate.forest' });
      }
      return;
    }
    const from = this.floor;
    this.floor = e.to.floor;
    this.ex.floor = this.floor;
    this.walker = new Walker(floorGraph(this.floor), e.to.node);
    this.pending = null;
    this.sync();
    this.emit({ t: 'floor', floor: this.floor, from });
  }

  // ---------- simulation ----------

  /** One fixed step. `steer` is a screen-space axis (x right, y DOWN as in plate px). */
  update(dt: number, steer: { x: number; y: number }, run: boolean): void {
    this.gateCooldown = Math.max(0, this.gateCooldown - dt);
    this.scanMs = Math.max(0, this.scanMs - dt * 1000);
    if (this.locked) return;
    this.state.playtimeMs += dt * 1000;

    const steering = Math.hypot(steer.x, steer.y) > 0.15;
    if (steering) {
      this.stopRest();
      this.pending = null;
    }
    if (this.resting > 0) {
      this.ex.energy = Math.min(C.restCap, this.ex.energy + (C.restGain / C.restSeconds) * dt);
      this.resting -= dt;
      if (this.resting <= 0) {
        this.resting = 0;
        this.emit({ t: 'rested' });
        this.emit({ t: 'toast', text: `Rested. Energy ${Math.round(this.ex.energy)}.` });
      }
      this.refreshFlags();
    }

    this.tickWarmth(dt);
    const exhausted = this.ex.energy <= C.exhaustedAt;
    const wantRun = (run || this.running) && !exhausted;
    const base = wantRun ? C.runSpeed : C.walkSpeed;
    const speed = base * (exhausted ? 0.4 : this.tired ? 0.6 : 1);

    const px = this.walker.x;
    const py = this.walker.y;
    if (steering) this.walker.steer(this.graph, steer.x, steer.y, dt, speed);
    else this.walker.step(this.graph, dt, speed);
    const d = dist(px, py, this.walker.x, this.walker.y);
    if (d > 0) {
      this.ex.walked += d;
      this.spend((d / 100) * (wantRun ? C.runDrain : C.walkDrain) * (this.ex.warmth < C.warmthLow ? C.coldPenalty : 1));
      if (!this.movedAnnounced && this.ex.walked > 40) {
        this.movedAnnounced = true;
      }
      this.emit({ t: 'moved' });
    }
    const moving = this.walker.moving;
    if (this.wasMoving && !moving) this.onArrive();
    this.wasMoving = moving;
    this.sync();
  }

  private coldFlag = false;
  private tickWarmth(dt: number): void {
    const r = inv.warmthRate(this.ex, this.floorData.climate);
    this.ex.warmth = Math.max(0, Math.min(inv.MAX_WARMTH, this.ex.warmth + r * dt));
    if (this.ex.warmth <= C.warmthLow && !this.coldFlag) {
      this.coldFlag = true;
      this.emit({ t: 'cold' });
    } else if (this.ex.warmth > C.warmthLow + 10) this.coldFlag = false;
  }

  private onArrive(): void {
    if (this.pending) return this.runPending();
    const ex = this.exitAt(this.walker.atNode);
    if (ex) this.useExit(ex);
  }

  private refreshFlags(): void {
    const e = this.ex.energy;
    if (e <= C.tiredAt && !this.tiredFlag) {
      this.tiredFlag = true;
      this.emit({ t: 'tired' });
    } else if (e > C.tiredAt + 10) this.tiredFlag = false;
    if (e <= C.exhaustedAt && !this.exhaustedFlag) {
      this.exhaustedFlag = true;
      this.emit({ t: 'exhausted' });
    } else if (e > C.exhaustedAt + 8) this.exhaustedFlag = false;
  }

  /** Mirror the walker into the serialisable state. */
  sync(): void {
    this.ex.floor = this.floor;
    this.ex.node = this.walker.a;
    this.state.player.x = this.walker.x;
    this.state.player.z = this.walker.y;
    this.state.tier = this.floor;
  }
}
