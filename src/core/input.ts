/**
 * Unified PC + Android controls. One pointer pipeline (mouse, touch, pen) produces the same commands:
 *   tap / click          -> walk there, or use the object / stairs under the pointer
 *   double tap / dbl-click -> run there
 *   long-press / right-click -> inspect (RAECHAL scan)
 *   swipe up/down        -> take stairs up/down when standing on them (Interact)
 *   swipe left/right     -> open Bag / RAECHAL panel
 * Keyboard: WASD / arrows steer, E/Space/Enter interact, F inspect, I bag, R rest, Shift run, H guide, C RAECHAL, Esc/M menu.
 * Binding-map approach adapted from
 *   https://github.com/marginsystems/the-lost-storm   (src/settings/bindings.ts)
 * Tap-to-move + tap-to-interact + gesture scheme informed by the point-and-click input in
 *   https://github.com/carenalgas/popochiu
 */
import { GAME_CONFIG } from '../game/config';
import { matches, type Action, type BindingMap } from '../settings/bindings';
import type { Settings } from '../settings/settings';

export interface Commands {
  /** u,v in 0..1 stage coordinates */
  tap(u: number, v: number, run: boolean): void;
  inspectAt(u: number, v: number): void;
  advance(): void;
  action(a: Exclude<Action, 'moveUp' | 'moveDown' | 'moveLeft' | 'moveRight' | 'run'>): void;
  swipe(dir: 'up' | 'down' | 'left' | 'right'): void;
}

const NOOP: Commands = { tap() {}, inspectAt() {}, advance() {}, action() {}, swipe() {} };
const EXPLORE = GAME_CONFIG.explore;
const DOUBLE_MS = 300;

export class InputController {
  cmd: Commands = NOOP;
  /** when true every tap/keypress means "advance dialogue" */
  dialogue = false;
  /** when false (menu / overlays open) world gestures + hotkeys are ignored */
  enabled = true;
  /** live Shift state, plus the on-screen Run toggle */
  runToggle = false;

  private down = new Set<string>();
  private ptr: { id: number; x0: number; y0: number; t0: number; moved: boolean; long: boolean; timer: number } | null = null;
  private lastTap = { t: 0, x: 0, y: 0 };

  constructor(
    private readonly el: HTMLElement,
    private readonly bindings: BindingMap,
    private readonly settings: () => Settings,
  ) {
    window.addEventListener('keydown', (e) => this.onKey(e));
    window.addEventListener('keyup', (e) => this.down.delete(e.code));
    window.addEventListener('blur', () => this.down.clear());

    el.addEventListener('pointerdown', (e) => this.onDown(e));
    el.addEventListener('pointermove', (e) => this.onMove(e));
    el.addEventListener('pointerup', (e) => this.onUp(e));
    el.addEventListener('pointercancel', () => this.cancel());
    el.addEventListener('contextmenu', (e) => {
      e.preventDefault(); // right-click = inspect
      if (!this.enabled || this.dialogue) return;
      if ((e.target as HTMLElement).closest('.ui-block')) return;
      const [u, v] = this.uv(e);
      this.cmd.inspectAt(u, v);
    });
  }

  private uv(e: { clientX: number; clientY: number }): [number, number] {
    const r = this.el.getBoundingClientRect();
    return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
  }

  private isBlock(e: Event): boolean {
    return !!(e.target as HTMLElement).closest('.ui-block, button, input, select, a');
  }

  private onKey(e: KeyboardEvent): void {
    if ((e.target as HTMLElement)?.closest?.('input, select, textarea')) return;
    const code = e.code;
    this.down.add(code);
    if (matches(this.bindings, 'pause', code) && !e.repeat) {
      this.cmd.action('pause');
      e.preventDefault();
      return;
    }
    if (!this.enabled || e.repeat) return;
    if (this.dialogue) {
      if (matches(this.bindings, 'interact', code) || code === 'Escape') {
        this.cmd.advance();
        e.preventDefault();
      }
      return;
    }
    const acts: Action[] = ['interact', 'inspect', 'inventory', 'rest', 'guide', 'raechal'];
    for (const a of acts) {
      if (matches(this.bindings, a, code)) {
        this.cmd.action(a as Parameters<Commands['action']>[0]);
        e.preventDefault();
        return;
      }
    }
  }

  private onDown(e: PointerEvent): void {
    if (this.isBlock(e) || !this.enabled) return;
    if (this.ptr) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const t = e.timeStamp;
    const timer = window.setTimeout(() => {
      if (!this.ptr || this.ptr.moved || this.dialogue) return;
      this.ptr.long = true;
      if (navigator.vibrate) navigator.vibrate(15);
      const [u, v] = this.uv({ clientX: this.ptr.x0, clientY: this.ptr.y0 });
      this.cmd.inspectAt(u, v);
    }, EXPLORE.longPressMs);
    this.ptr = { id: e.pointerId, x0: e.clientX, y0: e.clientY, t0: t, moved: false, long: false, timer };
  }

  private onMove(e: PointerEvent): void {
    const p = this.ptr;
    if (!p || p.id !== e.pointerId) return;
    if (Math.hypot(e.clientX - p.x0, e.clientY - p.y0) > 12) {
      p.moved = true;
      clearTimeout(p.timer);
    }
  }

  private onUp(e: PointerEvent): void {
    const p = this.ptr;
    if (!p || p.id !== e.pointerId) return;
    clearTimeout(p.timer);
    this.ptr = null;
    if (p.long) return;
    const dx = e.clientX - p.x0;
    const dy = e.clientY - p.y0;
    const dt = e.timeStamp - p.t0;
    if (this.dialogue) {
      this.cmd.advance();
      return;
    }
    if (p.moved && Math.hypot(dx, dy) >= EXPLORE.swipeMinPx && dt < 700) {
      const dir = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
      this.cmd.swipe(dir);
      return;
    }
    if (p.moved) return;
    const [u, v] = this.uv(e);
    const dbl = e.timeStamp - this.lastTap.t < DOUBLE_MS && Math.hypot(e.clientX - this.lastTap.x, e.clientY - this.lastTap.y) < 30;
    this.lastTap = { t: dbl ? 0 : e.timeStamp, x: e.clientX, y: e.clientY };
    this.cmd.tap(u, v, dbl);
  }

  private cancel(): void {
    if (this.ptr) clearTimeout(this.ptr.timer);
    this.ptr = null;
  }

  private isDown(a: Action): boolean {
    for (const c of this.down) if (matches(this.bindings, a, c)) return true;
    return false;
  }

  /** Keyboard steering axis in plate space: x right, y DOWN. */
  axis(): { x: number; y: number } {
    if (!this.enabled || this.dialogue) return { x: 0, y: 0 };
    const k = this.settings().moveSensitivity;
    const x = (this.isDown('moveRight') ? 1 : 0) - (this.isDown('moveLeft') ? 1 : 0);
    const y = (this.isDown('moveDown') ? 1 : 0) - (this.isDown('moveUp') ? 1 : 0);
    return { x: Math.max(-1, Math.min(1, x * k)), y: Math.max(-1, Math.min(1, y * k)) };
  }

  get running(): boolean {
    return this.runToggle || this.isDown('run');
  }
}
