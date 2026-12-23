/**
 * Exploration HUD + dialogue + RAECHAL panels (DOM, throttled via the game store).
 * Dialogue / adventure-UI structure echoes
 *   https://github.com/carenalgas/popochiu   (dialog box, inventory, hotspot labels)
 * and the story-beat presentation of
 *   https://github.com/achimala/dream-loop
 * All touch targets >= 48 px; nothing is hover-only (project constraint 6).
 */
import { GAME_CONFIG } from '../game/config';
import type { ExploreEngine } from '../explore/engine';
import { FLOORS } from '../explore/floors';
import { renderBag } from './bag';
import { RAECHAL_EXPANDED, SIGNAL_LABELS, signalFor, type RaechalStore, type SignalState } from '../explore/raechal';
import { WHO_NAME, type Line, type StoryUi } from '../explore/story';
import type { PlateView } from '../render/plateView';
import type { InputController } from '../core/input';
import type { BindingMap } from '../settings/bindings';
import { keysLabel } from '../settings/bindings';
import { guideSections } from './guide';

const asset = (p: string): string => `${import.meta.env.BASE_URL}assets/${p}`;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}
const btn = (label: string, testid: string, cls = 'abtn'): HTMLButtonElement => {
  const b = el('button', cls, label);
  b.type = 'button';
  b.setAttribute('data-testid', testid);
  return b;
};

export interface HudDeps {
  root: HTMLElement;
  engine: ExploreEngine;
  view: PlateView;
  input: InputController;
  mem: RaechalStore;
  bindings: BindingMap;
  onMenu: () => void;
  onNotify: (what: string) => void;
  onRemind: () => void;
}

export class ExploreHud implements StoryUi {
  skipping = false;
  private d: HudDeps;
  private bar = el('div', 'bar ui-block');
  private energyFill = el('i');
  private warmFill = el('i');
  private floorLbl = el('span', 'floor');
  private objective = el('div', 'objective ui-block');
  private hintEl = el('div', 'hintbar ui-block');
  private wrist = el('button', 'wrist ui-block');
  private wristImg = el('img');
  private markers = el('div', 'markers');
  private actions = el('div', 'actions');
  private runBtn!: HTMLButtonElement;
  private toastEl = el('div', 'toast');
  private dlg = el('div', 'dlg ui-block');
  private dlgName = el('b');
  private dlgText = el('p');
  private dlgPortrait = el('img', 'portrait');
  private skipBtn = btn('Skip ▸▸', 'skip', 'abtn skip ui-block');
  private panel = el('div', 'overlay ui-block');
  private hotspotEls = new Map<string, HTMLButtonElement>();
  private exitEls: HTMLButtonElement[] = [];
  private markerFloor = -1;
  private signalOverride: SignalState | null = null;
  private lastSignal: SignalState | null = null;
  private advanceFn: (() => void) | null = null;
  private toastT = 0;
  private cinematic = true;
  private panelKind: 'bag' | 'raechal' | 'guide' | null = null;

  constructor(deps: HudDeps) {
    this.d = deps;
    const r = deps.root;
    r.innerHTML = '';
    // top bar
    const menuBtn = btn('☰', 'hud-pause', 'abtn sq');
    menuBtn.setAttribute('aria-label', 'Menu');
    menuBtn.addEventListener('click', () => deps.onMenu());
    const guideBtn = btn('?', 'hud-guide', 'abtn sq');
    guideBtn.setAttribute('aria-label', 'Controls guide');
    guideBtn.addEventListener('click', () => this.openPanel('guide'));
    const energy = el('div', 'energy');
    energy.append(this.energyFill);
    const warm = el('div', 'energy warm');
    warm.setAttribute('data-testid', 'hud-warmth');
    warm.append(this.warmFill);
    this.wrist.type = 'button';
    this.wrist.setAttribute('data-testid', 'hud-raechal');
    this.wrist.setAttribute('aria-label', 'RAECHAL scan panel');
    this.wrist.append(this.wristImg);
    this.wrist.addEventListener('click', () => this.openPanel('raechal'));
    const mid = el('div', 'mid');
    mid.append(this.floorLbl, energy, warm);
    this.bar.append(this.wrist, mid, guideBtn, menuBtn);
    this.objective.setAttribute('data-testid', 'hud-objective');
    this.hintEl.setAttribute('data-testid', 'hud-hint');

    // actions
    const mk = (label: string, id: string, fn: () => void): HTMLButtonElement => {
      const b = btn(label, id);
      b.addEventListener('click', fn);
      this.actions.append(b);
      return b;
    };
    mk('Use', 'act-interact', () => this.d.input.cmd.action('interact')).classList.add('primary');
    mk('Inspect', 'act-inspect', () => this.d.input.cmd.action('inspect'));
    this.runBtn = mk('Run', 'act-run', () => this.setRun(!this.d.input.runToggle));
    mk('Rest', 'act-rest', () => this.d.input.cmd.action('rest'));
    mk('Bag', 'act-bag', () => this.d.input.cmd.action('inventory'));
    this.actions.classList.add('ui-block');

    // dialogue
    const dtxt = el('div', 'dtxt');
    dtxt.append(this.dlgName, this.dlgText);
    const next = el('span', 'next', '▼');
    this.dlg.append(this.dlgPortrait, dtxt, next);
    this.dlg.setAttribute('data-testid', 'dialogue');
    this.dlg.addEventListener('click', () => this.advance());
    this.skipBtn.addEventListener('click', () => {
      this.skipping = true;
      this.d.view.endSurvey();
      this.advance(true);
    });
    this.panel.setAttribute('data-testid', 'overlay');

    r.append(this.bar, this.objective, this.hintEl, this.markers, this.toastEl, this.actions, this.dlg, this.skipBtn, this.panel);
    this.dlg.hidden = true;
    this.panel.hidden = true;
    window.addEventListener('keydown', (ev) => {
      if (ev.key === 'Escape' && this.panelKind && this.panelKind !== 'bag') this.closePanel();
    });
    this.setCinematic(true);
  }

  // ---------- StoryUi ----------
  say(lines: Line[]): Promise<void> {
    if (this.skipping || !lines.length) return Promise.resolve();
    return new Promise((resolve) => {
      let i = 0;
      let typing = false;
      let timer = 0;
      const full = (): string => lines[i]!.text;
      const showLine = (): void => {
        const l = lines[i]!;
        this.dlg.hidden = false;
        this.dlg.classList.toggle('narr', l.who === 'S');
        this.dlgName.textContent = WHO_NAME[l.who];
        this.dlgName.className = l.who === 'R' ? 'r' : 'k';
        this.dlgPortrait.hidden = l.who === 'S';
        this.dlgPortrait.src = l.who === 'K' ? asset('kaelen/portrait.png') : asset(`raechal/state_${l.signal ?? this.currentSignal()}.png`);
        if (l.signal !== undefined) this.signalOverride = l.signal;
        this.dlgText.textContent = '';
        typing = true;
        let n = 0;
        const t = full();
        window.clearInterval(timer);
        timer = window.setInterval(() => {
          n += Math.max(1, Math.round(GAME_CONFIG.explore.typeCps / 20));
          this.dlgText.textContent = t.slice(0, n);
          if (n >= t.length) {
            typing = false;
            window.clearInterval(timer);
          }
        }, 50);
      };
      const finish = (): void => {
        window.clearInterval(timer);
        this.advanceFn = null;
        this.dlg.hidden = true;
        this.signalOverride = null;
        this.d.input.dialogue = false;
        resolve();
      };
      this.advanceFn = (skipAll?: boolean): void => {
        if (skipAll === true) return finish();
        if (typing) {
          window.clearInterval(timer);
          typing = false;
          this.dlgText.textContent = full();
          return;
        }
        i += 1;
        if (i >= lines.length) return finish();
        showLine();
      };
      this.d.input.dialogue = true;
      showLine();
    });
  }

  advance(skipAll = false): void {
    (this.advanceFn as ((s?: boolean) => void) | null)?.(skipAll);
  }

  fade(toBlack: boolean, ms: number): Promise<void> {
    const v = this.d.view;
    if (ms <= 0 || this.skipping) {
      v.setBlack(toBlack ? 1 : 0);
      return Promise.resolve();
    }
    return new Promise((res) => {
      const t0 = performance.now();
      const from = toBlack ? 0 : 1;
      const step = (): void => {
        const p = Math.min(1, (performance.now() - t0) / ms);
        v.setBlack(from + ((toBlack ? 1 : 0) - from) * p);
        if (p < 1 && !this.skipping) requestAnimationFrame(step);
        else {
          v.setBlack(toBlack ? 1 : 0);
          res();
        }
      };
      step();
    });
  }

  survey(ms: number): Promise<void> {
    if (this.skipping) return Promise.resolve();
    return this.d.view.survey(ms);
  }

  toast(text: string): void {
    this.toastEl.textContent = text;
    this.toastEl.classList.add('on');
    window.clearTimeout(this.toastT);
    this.toastT = window.setTimeout(() => this.toastEl.classList.remove('on'), 2800);
  }

  hint(text: string | null): void {
    this.hintEl.textContent = text ?? '';
    this.hintEl.hidden = !text;
  }

  endSkip(): void {
    this.skipping = false;
  }

  setCinematic(on: boolean): void {
    this.cinematic = on;
    this.d.root.classList.toggle('cine', on);
    this.skipBtn.hidden = !on;
  }

  // ---------- actions / panels ----------
  setRun(on: boolean): void {
    this.d.input.runToggle = on;
    this.runBtn.classList.toggle('on', on);
    this.runBtn.setAttribute('aria-pressed', String(on));
  }

  get panelOpen(): boolean {
    return this.panelKind !== null;
  }

  closePanel(): void {
    this.bagCleanup?.();
    this.bagCleanup = null;
    this.panelKind = null;
    this.panel.hidden = true;
    this.d.input.enabled = true;
  }

  openPanel(kind: 'bag' | 'raechal' | 'guide'): void {
    if (this.panelKind === kind) return this.closePanel();
    this.panelKind = kind;
    this.d.input.enabled = false;
    this.panel.hidden = false;
    this.renderPanel();
    if (kind === 'guide') this.d.onNotify('guide');
  }

  private renderPanel(): void {
    this.bagCleanup?.();
    this.bagCleanup = null;
    const p = this.panel;
    p.innerHTML = '';
    const head = el('div', 'ohead');
    const title = el('h2', '', this.panelKind === 'bag' ? 'Bag' : this.panelKind === 'raechal' ? 'RAECHAL' : 'Controls Guide');
    const close = btn('✕', 'overlay-close', 'abtn sq');
    close.setAttribute('aria-label', 'Close');
    close.addEventListener('click', () => this.closePanel());
    head.append(title, close);
    const body = el('div', 'obody');
    if (this.panelKind === 'bag') this.bagBody(body);
    else if (this.panelKind === 'raechal') this.raechalBody(body);
    else this.guideBody(body);
    p.append(head, body);
  }

  private bagCleanup: (() => void) | null = null;
  private bagBody(b: HTMLElement): void {
    this.bagCleanup = renderBag(b, {
      engine: this.d.engine,
      mem: this.d.mem,
      refresh: () => this.renderPanel(),
      close: () => this.closePanel(),
    });
  }

  private raechalBody(b: HTMLElement): void {
    const sig = this.currentSignal();
    const m = this.d.mem.mem;
    const wrap = el('div', 'wristview');
    wrap.append(Object.assign(el('img', 'wimg'), { src: asset('raechal/wrist_0.png'), alt: '' }));
    wrap.append(Object.assign(el('img', 'lens'), { src: asset(`raechal/state_${sig}.png`), alt: SIGNAL_LABELS[sig].name }));
    const label = el('div', 'siglabel', `<b>${SIGNAL_LABELS[sig].name}</b><span>${SIGNAL_LABELS[sig].text}</span>`);
    const strip = el('div', 'sigstrip');
    ([0, 1, 2, 3, 4] as SignalState[]).forEach((s) => {
      const t = el('button', `sigtile${s === sig ? ' cur' : ''}`);
      t.type = 'button';
      t.setAttribute('data-testid', `sig-${s}`);
      t.innerHTML = `<img src="${asset(`raechal/state_${s}.png`)}" alt=""><i>${SIGNAL_LABELS[s].name}</i>`;
      t.addEventListener('click', () => {
        (label.children[0] as HTMLElement).textContent = SIGNAL_LABELS[s].name + (s === sig ? ' (now)' : '');
        (label.children[1] as HTMLElement).textContent = SIGNAL_LABELS[s].text;
        (wrap.querySelector('.lens') as HTMLImageElement).src = asset(`raechal/state_${s}.png`);
      });
      strip.append(t);
    });
    const exploded = btn('Exploded view', 'raechal-exploded', 'abtn');
    const layers = el('div', 'layers');
    layers.hidden = true;
    for (let i = 0; i < 7; i++) layers.append(Object.assign(el('img'), { src: asset(`raechal/layer_${i}.png`), alt: '' }));
    exploded.addEventListener('click', () => (layers.hidden = !layers.hidden));
    const memory = el('div', 'kv2');
    memory.innerHTML =
      `<b>${RAECHAL_EXPANDED}</b>` +
      `<span>Satellites: <em>0 answering</em> · Navigation: <em>${sig >= 3 ? 'ground beacon only' : 'none'}</em></span>` +
      `<span>Memory carrier — boot ${m.boots} · resets survived ${m.resets} · lessons kept ${m.learned.length}/6 · chapters ${m.endings}</span>` +
      `<span>Objective: ${this.d.engine.ex.objective}</span>`;
    b.append(wrap, label, strip, memory, exploded, layers);
  }

  private guideBody(b: HTMLElement): void {
    for (const s of guideSections(this.d.bindings)) {
      b.append(el('h3', '', s.title));
      for (const [k, v] of s.rows) b.append(el('div', 'grow', `<b>${k}</b><span>${v}</span>`));
    }
    const again = btn('Remind me the tutorial', 'guide-remind', 'abtn');
    again.addEventListener('click', () => {
      this.d.onRemind();
      this.closePanel();
      this.toast('RAECHAL: Tutorial hints restored.');
    });
    b.append(again);
  }

  // ---------- per-frame ----------
  private currentSignal(): SignalState {
    const e = this.d.engine;
    if (this.signalOverride !== null) return this.signalOverride;
    return signalFor({
      introDone: e.ex.phase === 'free',
      restoredCount: e.restoredCount,
      dishRestored: !!e.ex.restored[4],
      scanning: e.scanMs > 0,
    });
  }

  private buildMarkers(): void {
    const e = this.d.engine;
    this.markers.innerHTML = '';
    this.hotspotEls.clear();
    this.exitEls = [];
    const f = FLOORS[e.floor]!;
    for (const h of f.hotspots) {
      const b = el('button', `hs ${h.kind}`);
      b.type = 'button';
      b.setAttribute('data-testid', `hs-${h.id}`);
      b.setAttribute('aria-label', h.label);
      b.innerHTML = `<span class="ring"></span><span class="lbl">${h.label}</span>`;
      b.addEventListener('click', () => this.d.engine.tapPlate(h.x, h.y, this.d.input.running));
      this.markers.append(b);
      this.hotspotEls.set(h.id, b);
    }
    for (const x of f.exits) {
      const b = el('button', 'hs exit');
      b.type = 'button';
      b.setAttribute('data-testid', `exit-${x.node}`);
      b.setAttribute('aria-label', x.label);
      b.dataset.gate = x.gate === undefined ? '' : String(x.gate);
      b.innerHTML = `<span class="ring"></span><span class="lbl">${x.label}</span>`;
      b.addEventListener('click', () => {
        const n = this.d.engine.graph.nodes[x.node]!;
        this.d.engine.tapPlate(n.x, n.y, this.d.input.running);
      });
      this.markers.append(b);
      this.exitEls.push(b);
    }
    this.markerFloor = e.floor;
  }

  /** Called every render frame (cheap: ~10 elements). */
  frame(): void {
    const e = this.d.engine;
    const v = this.d.view;
    if (e.floor !== this.markerFloor) this.buildMarkers();
    const f = FLOORS[e.floor]!;
    const show = !this.cinematic;
    this.markers.hidden = !show;
    const place = (b: HTMLElement, x: number, y: number, near: boolean): void => {
      const s = v.plateToScreen(x, y);
      b.style.left = `${s.u * 100}%`;
      b.style.top = `${s.v * 100}%`;
      b.classList.toggle('near', near);
      b.hidden = s.u < -0.1 || s.u > 1.1 || s.v < -0.1 || s.v > 1.1;
    };
    for (const h of f.hotspots) {
      const b = this.hotspotEls.get(h.id);
      if (!b) continue;
      const done = (h.kind === 'take' && e.ex.taken.includes(h.id)) || (h.kind === 'repair' && !!e.ex.restored[h.restores ?? 0]);
      b.classList.toggle('done', done);
      const d = Math.hypot(h.x - e.walker.x, h.y - e.walker.y);
      place(b, h.x, h.y, d < 230);
    }
    f.exits.forEach((x, i) => {
      const b = this.exitEls[i];
      if (!b) return;
      const n = e.graph.nodes[x.node]!;
      const locked = (x.gate !== undefined && !e.ex.restored[x.gate]) || !!(x.flags && !x.flags.every((f) => e.ex.flags.includes(f)));
      b.classList.toggle('locked', locked);
      place(b, n.x, n.y, true);
    });

    this.floorLbl.textContent = `${f.name} · ${e.floor + 1}/${FLOORS.length}`;
    const en = e.ex.energy;
    this.energyFill.style.width = `${en}%`;
    this.warmFill.style.width = `${e.ex.warmth}%`;
    this.warmFill.className = e.ex.warmth <= GAME_CONFIG.explore.warmthLow ? 'low' : '';
    this.energyFill.className = en <= 6 ? 'crit' : en <= 25 ? 'low' : '';
    this.objective.textContent = e.ex.objective ? `▸ ${e.ex.objective}` : '';
    this.objective.hidden = !show || !e.ex.objective;
    const sig = this.currentSignal();
    if (sig !== this.lastSignal) {
      this.lastSignal = sig;
      this.wristImg.src = asset(`raechal/state_${sig}.png`);
      this.wrist.className = `wrist ui-block s${sig}`;
    }
    this.wrist.classList.toggle('scan', e.scanMs > 0);
    const inv = this.d.engine.ex.inventory.some((i) => i === 'ration' || i === 'med_gel' || i === 'heat_pack');
    this.actions.querySelector<HTMLElement>('[data-testid=act-bag]')!.classList.toggle('badge', inv);
    this.runBtn.classList.toggle('on', this.d.input.runToggle);
  }

  /** Hint text for key hotkey legends under buttons (desktop). */
  hotkeyLabels(): void {
    const b = this.d.bindings;
    const set = (id: string, a: Parameters<typeof keysLabel>[1], label: string): void => {
      const n = this.actions.querySelector<HTMLElement>(`[data-testid=${id}]`);
      if (n) n.innerHTML = `${label}<small>${keysLabel(b, a).split(' / ')[0]}</small>`;
    };
    set('act-interact', 'interact', 'Use');
    set('act-inspect', 'inspect', 'Inspect');
    set('act-run', 'run', 'Run');
    set('act-rest', 'rest', 'Rest');
    set('act-bag', 'inventory', 'Bag');
  }
}
