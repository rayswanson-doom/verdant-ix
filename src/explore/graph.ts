/**
 * Walk graph + path following for point-and-click exploration on painted floor plates.
 * Walkable-area-as-graph, tap-to-walk, and "go there then interact" follow the point-and-click
 * room model of:
 *   https://github.com/carenalgas/popochiu   (rooms, walkable areas, hotspots, move-then-interact)
 * Path/waypoint authoring ideas from:
 *   https://github.com/theduckcow/godot-road-generator   (node + edge networks)
 *   https://github.com/jasonkneen/tiny-world-builder     (data-driven tile/world definition)
 * Coordinates are in plate pixels (756 x 1344). Pure module: no DOM, no Three.js.
 */
export interface GNode {
  id: string;
  x: number;
  y: number;
}

export interface Graph {
  nodes: Record<string, GNode>;
  adj: Record<string, string[]>;
}

export const dist = (ax: number, ay: number, bx: number, by: number): number => Math.hypot(ax - bx, ay - by);

export function buildGraph(nodes: GNode[], edges: [string, string][]): Graph {
  const g: Graph = { nodes: {}, adj: {} };
  for (const n of nodes) {
    g.nodes[n.id] = n;
    g.adj[n.id] = [];
  }
  for (const [a, b] of edges) {
    if (!g.nodes[a] || !g.nodes[b]) throw new Error(`Edge references unknown node: ${a} - ${b}`);
    g.adj[a]!.push(b);
    g.adj[b]!.push(a);
  }
  return g;
}

export function nearestNode(g: Graph, x: number, y: number): GNode {
  let best: GNode | undefined;
  let bd = Infinity;
  for (const n of Object.values(g.nodes)) {
    const d = dist(n.x, n.y, x, y);
    if (d < bd) {
      bd = d;
      best = n;
    }
  }
  if (!best) throw new Error('Empty graph');
  return best;
}

/** Dijkstra over node ids. Returns the node id list from..to inclusive, or null. */
export function shortestPath(g: Graph, from: string, to: string): string[] | null {
  if (!g.nodes[from] || !g.nodes[to]) return null;
  const d: Record<string, number> = { [from]: 0 };
  const prev: Record<string, string> = {};
  const open = new Set<string>([from]);
  const done = new Set<string>();
  while (open.size) {
    let cur = '';
    let cd = Infinity;
    for (const id of open) {
      const v = d[id] ?? Infinity;
      if (v < cd) {
        cd = v;
        cur = id;
      }
    }
    open.delete(cur);
    if (cur === to) break;
    done.add(cur);
    const c = g.nodes[cur]!;
    for (const nb of g.adj[cur] ?? []) {
      if (done.has(nb)) continue;
      const n = g.nodes[nb]!;
      const nd = cd + dist(c.x, c.y, n.x, n.y);
      if (nd < (d[nb] ?? Infinity)) {
        d[nb] = nd;
        prev[nb] = cur;
        open.add(nb);
      }
    }
  }
  if (d[to] === undefined) return null;
  const path = [to];
  while (path[0] !== from) path.unshift(prev[path[0]!]!);
  return path;
}

export function pathLength(g: Graph, path: string[]): number {
  let s = 0;
  for (let i = 1; i < path.length; i++) {
    const a = g.nodes[path[i - 1]!]!;
    const b = g.nodes[path[i]!]!;
    s += dist(a.x, a.y, b.x, b.y);
  }
  return s;
}

/** Moves a point along graph edges. Works from a node or from the middle of an edge. */
export class Walker {
  x: number;
  y: number;
  /** last node reached */
  a: string;
  /** node currently heading to (null when standing on `a`) */
  b: string | null = null;
  route: string[] = [];
  moving = false;
  /** last movement direction (for facing) */
  vx = 0;
  vy = 1;

  constructor(g: Graph, node: string) {
    const n = g.nodes[node];
    if (!n) throw new Error(`Unknown node ${node}`);
    this.a = node;
    this.x = n.x;
    this.y = n.y;
  }

  teleport(g: Graph, node: string): void {
    const n = g.nodes[node]!;
    this.a = node;
    this.b = null;
    this.route = [];
    this.moving = false;
    this.x = n.x;
    this.y = n.y;
  }

  get atNode(): string | null {
    return this.b === null && !this.moving ? this.a : null;
  }

  /** Walk to a node by the cheapest route, allowed to turn back mid-edge. Returns false if unreachable. */
  goTo(g: Graph, target: string): boolean {
    if (this.b === null) {
      const p = shortestPath(g, this.a, target);
      if (!p) return false;
      this.route = p.slice(1);
      this.b = this.route.shift() ?? null;
      this.moving = this.b !== null;
      return true;
    }
    const nb = g.nodes[this.b]!;
    const na = g.nodes[this.a]!;
    const pf = shortestPath(g, this.b, target);
    const pb = shortestPath(g, this.a, target);
    const cf = pf ? dist(this.x, this.y, nb.x, nb.y) + pathLength(g, pf) : Infinity;
    const cb = pb ? dist(this.x, this.y, na.x, na.y) + pathLength(g, pb) : Infinity;
    if (cf === Infinity && cb === Infinity) return false;
    if (cf <= cb) {
      this.route = pf!.slice(1);
    } else {
      this.route = pb!.slice(1);
      this.b = this.a;
      this.a = nb.id;
    }
    this.moving = true;
    return true;
  }

  /** Keyboard / stick steering: pick the edge that best matches the input direction. */
  steer(g: Graph, ix: number, iy: number, dt: number, speed: number): void {
    const len = Math.hypot(ix, iy);
    if (len < 0.15) {
      if (this.route.length === 0) this.moving = false; // stand still (even mid-edge)
      return;
    }
    const dx = ix / len;
    const dy = iy / len;
    if (this.b === null) {
      const n = g.nodes[this.a]!;
      let best: string | null = null;
      let bd = 0.35;
      for (const id of g.adj[this.a] ?? []) {
        const o = g.nodes[id]!;
        const l = dist(n.x, n.y, o.x, o.y) || 1;
        const dot = ((o.x - n.x) / l) * dx + ((o.y - n.y) / l) * dy;
        if (dot > bd) {
          bd = dot;
          best = id;
        }
      }
      if (!best) return;
      this.b = best;
      this.route = [];
    } else if (this.route.length === 0) {
      // mid-edge reverse when the player pushes the other way
      const nb = g.nodes[this.b]!;
      const l = dist(this.x, this.y, nb.x, nb.y) || 1;
      const dot = ((nb.x - this.x) / l) * dx + ((nb.y - this.y) / l) * dy;
      if (dot < -0.35) {
        const old = this.b;
        this.b = this.a;
        this.a = old;
      }
    }
    this.moving = true;
    this.step(g, dt, speed, true);
  }

  /** Advance along the current route. `steering` chains onto the next best edge instead of stopping. */
  step(g: Graph, dt: number, speed: number, steering = false): void {
    if (!this.moving || this.b === null) return;
    let budget = speed * dt;
    while (budget > 0 && this.b !== null) {
      const t = g.nodes[this.b]!;
      const d = dist(this.x, this.y, t.x, t.y);
      if (d > 0.001) {
        this.vx = (t.x - this.x) / d;
        this.vy = (t.y - this.y) / d;
      }
      if (d <= budget) {
        this.x = t.x;
        this.y = t.y;
        budget -= d;
        this.a = this.b;
        this.b = this.route.shift() ?? null;
        if (this.b === null) {
          this.moving = false;
          return;
        }
      } else {
        this.x += this.vx * budget;
        this.y += this.vy * budget;
        budget = 0;
      }
    }
    if (steering && this.b === null) this.moving = false;
  }
}
