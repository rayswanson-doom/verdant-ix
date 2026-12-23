/**
 * Start / pause menu. Component-per-screen structure follows the idea of
 *   https://github.com/Team-GuLab/quiz-game-demo  (src/components/)
 */
import { ALL_SLOTS, type SaveManager, type SlotId, type SlotInfo } from '../save/saveManager';
import { loadBindings } from '../settings/bindings';
import { guideSections } from './guide';
import type { Settings, SettingsStore } from '../settings/settings';
import type { GameState } from '../game/types';
import { GAME_CONFIG } from '../game/config';
import lore from '../../data/lore.json';
import { exitGame } from '../platform/exit';

export interface MenuContext {
  settings: SettingsStore;
  saves: SaveManager;
  backendLabel: () => string;
  rendererNote: () => string | undefined;
  isInGame: () => boolean;
  getState: () => GameState;
  onNewGame: () => void;
  onLoad: (s: GameState) => void;
  onResume: () => void;
}

type Screen = 'main' | 'save' | 'load' | 'settings' | 'controls' | 'credits' | 'farewell';
type Child = Node | string | null;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, unknown> = {},
  ...kids: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') el.className = String(v);
    else if (k === 'testid') el.setAttribute('data-testid', String(v));
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v as EventListener);
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of kids) if (c !== null) el.append(c);
  return el;
}

const fmtTime = (ms: number): string => {
  const s = Math.floor(ms / 1000);
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, '0')}s`;
};
const slotName = (s: SlotId): string => (s === 'auto' ? 'Autosave' : `Slot ${s}`);

export class Menu {
  private screen: Screen = 'main';
  private message = '';
  private opened = false;
  private pendingConfirm: { text: string; yes: () => void } | null = null;

  constructor(private readonly root: HTMLElement, private readonly ctx: MenuContext) {}

  get isOpen(): boolean {
    return this.opened;
  }

  open(screen: Screen = 'main'): void {
    this.opened = true;
    this.screen = screen;
    this.message = '';
    this.root.classList.add('open');
    this.render();
  }

  close(): void {
    this.opened = false;
    this.pendingConfirm = null;
    this.root.classList.remove('open');
    this.root.replaceChildren();
  }

  private go(s: Screen): void {
    this.screen = s;
    this.message = '';
    this.render();
  }

  private confirm(text: string, yes: () => void): void {
    this.pendingConfirm = { text, yes };
    this.render();
  }

  private btn(label: string, testid: string, onclick: () => void, opts: { disabled?: boolean; danger?: boolean } = {}): HTMLButtonElement {
    return h('button', { class: opts.danger ? 'btn danger' : 'btn', testid, disabled: opts.disabled, onclick }, label);
  }

  private render(): void {
    if (!this.opened) return;
    const body =
      this.screen === 'main' ? this.main()
      : this.screen === 'save' ? this.slots('save')
      : this.screen === 'load' ? this.slots('load')
      : this.screen === 'settings' ? this.settingsScreen()
      : this.screen === 'controls' ? this.controls()
      : this.screen === 'credits' ? this.credits()
      : this.farewell();
    const panel = h('div', { class: 'panel' }, body);
    if (this.pendingConfirm) panel.append(this.confirmDialog(this.pendingConfirm));
    this.root.replaceChildren(panel);
  }

  private confirmDialog(c: { text: string; yes: () => void }): HTMLElement {
    return h('div', { class: 'modal', role: 'alertdialog' },
      h('div', { class: 'modal-box' },
        h('p', {}, c.text),
        h('div', { class: 'row' },
          this.btn('Yes', 'confirm-yes', () => { const y = c.yes; this.pendingConfirm = null; y(); this.render(); }, { danger: true }),
          this.btn('Cancel', 'confirm-no', () => { this.pendingConfirm = null; this.render(); }),
        )));
  }

  private back(): HTMLElement {
    return this.btn('Back', 'menu-back', () => this.go('main'));
  }

  private header(title: string): HTMLElement {
    return h('header', {}, h('h1', { class: 'title' }, title), this.message ? h('p', { class: 'msg', testid: 'menu-message' }, this.message) : null);
  }

  // ---------- main ----------
  private main(): HTMLElement {
    const inGame = this.ctx.isInGame();
    return h('div', { class: 'screen' },
      h('header', {},
        h('h1', { class: 'logo' }, GAME_CONFIG.title),
        h('p', { class: 'sub' }, GAME_CONFIG.subtitle)),
      h('nav', { class: 'stack' },
        inGame ? this.btn('Resume', 'menu-resume', () => this.ctx.onResume()) : null,
        this.btn('New Game', 'menu-new-game', () => {
          const start = (): void => { this.ctx.onNewGame(); };
          if (inGame) this.confirm('Start a new game? Unsaved progress will be lost.', start);
          else start();
        }),
        this.btn('Save Game', 'menu-save', () => this.go('save'), { disabled: !inGame }),
        this.btn('Load Game', 'menu-load', () => this.go('load')),
        this.btn('Settings', 'menu-settings', () => this.go('settings')),
        this.btn('Controls Guide', 'menu-controls', () => this.go('controls')),
        this.btn('Credits / Lore Codex', 'menu-credits', () => this.go('credits')),
        this.btn('Exit Game', 'menu-exit', () => this.confirm('Exit the game?', () => {
          if (exitGame() === 'unsupported') this.go('farewell');
        }), { danger: true })),
      h('footer', {}, `v${GAME_CONFIG.version} · ${this.ctx.backendLabel()}`));
  }

  // ---------- save / load ----------
  private slots(mode: 'save' | 'load'): HTMLElement {
    const infos = this.ctx.saves.list().filter((i) => mode === 'load' || i.slot !== 'auto');
    return h('div', { class: 'screen' },
      this.header(mode === 'save' ? 'Save Game' : 'Load Game'),
      h('div', { class: 'stack' }, ...infos.map((i) => this.slotRow(i, mode))),
      this.back());
  }

  private statusText(i: SlotInfo): string {
    switch (i.status) {
      case 'empty': return 'Empty';
      case 'corrupt': return 'Corrupted, no usable backup. Delete to reset.';
      case 'recovered': return `Recovered from backup · ${fmtTime(i.playtimeMs ?? 0)} · ${new Date(i.savedAt ?? 0).toLocaleString()}`;
      default: return `${fmtTime(i.playtimeMs ?? 0)} · ${new Date(i.savedAt ?? 0).toLocaleString()}`;
    }
  }

  private slotRow(i: SlotInfo, mode: 'save' | 'load'): HTMLElement {
    const id = String(i.slot);
    const act = mode === 'save'
      ? this.btn('Save', `slot-${id}-save`, () => {
          const doSave = (): void => {
            const r = this.ctx.saves.write(i.slot, this.ctx.getState());
            this.message = r.ok ? `Saved to ${slotName(i.slot)}.` : `Save failed: ${r.error ?? 'unknown error'}`;
            this.render();
          };
          if (i.status === 'empty') doSave();
          else this.confirm(`Overwrite ${slotName(i.slot)}?`, doSave);
        })
      : this.btn('Load', `slot-${id}-load`, () => {
          const r = this.ctx.saves.read(i.slot);
          if (!r.state) { this.message = 'That save could not be loaded.'; this.render(); return; }
          this.ctx.onLoad(r.state);
        }, { disabled: i.status === 'empty' || i.status === 'corrupt' });
    return h('div', { class: 'slot' },
      h('div', { class: 'slot-info' },
        h('strong', {}, slotName(i.slot)),
        h('span', { class: `status ${i.status}`, testid: `slot-${id}-status` }, this.statusText(i))),
      h('div', { class: 'row' },
        act,
        i.slot === 'auto' ? null : this.btn('Delete', `slot-${id}-delete`, () =>
          this.confirm(`Delete ${slotName(i.slot)}? This cannot be undone.`, () => {
            this.ctx.saves.delete(i.slot);
            this.message = `${slotName(i.slot)} deleted.`;
          }), { disabled: i.status === 'empty', danger: true })));
  }

  // ---------- settings ----------
  private slider(label: string, key: keyof Settings, min: number, max: number, step: number, pct = true): HTMLElement {
    const s = this.ctx.settings.get();
    const val = s[key] as number;
    const out = h('output', {}, pct ? `${Math.round(val * 100)}%` : `${val.toFixed(2)}×`);
    const input = h('input', { type: 'range', min, max, step, value: val, testid: `set-${key}`, 'aria-label': label });
    input.addEventListener('input', () => {
      const v = Number(input.value);
      this.ctx.settings.set({ [key]: v } as Partial<Settings>);
      out.textContent = pct ? `${Math.round(v * 100)}%` : `${v.toFixed(2)}×`;
    });
    return h('label', { class: 'field' }, h('span', {}, label), input, out);
  }

  private settingsScreen(): HTMLElement {
    const s = this.ctx.settings.get();
    const sel = h('select', { testid: 'set-renderer', 'aria-label': 'Renderer mode' },
      ...(['auto', 'webgpu', 'webgl'] as const).map((m) =>
        h('option', { value: m, selected: s.renderer === m }, m === 'auto' ? 'Auto (WebGPU if available)' : m === 'webgpu' ? 'WebGPU' : 'WebGL (fallback)')));
    sel.addEventListener('change', () => {
      this.ctx.settings.set({ renderer: sel.value as Settings['renderer'] });
      this.message = 'Renderer change applies after a restart.';
      this.render();
    });
    const note = this.ctx.rendererNote();
    return h('div', { class: 'screen' },
      this.header('Settings'),
      h('div', { class: 'stack scroll' },
        h('h2', {}, 'Graphics'),
        h('label', { class: 'field' }, h('span', {}, 'Renderer'), sel),
        h('p', { class: 'hint' }, `Active: ${this.ctx.backendLabel()}${note ? ` — ${note}` : ''}`),
        this.slider('Dither intensity', 'ditherIntensity', 0, 1, 0.05),
        this.slider('CRT intensity', 'crtIntensity', 0, 1, 0.05),
        this.slider('Resolution scale', 'resolutionScale', 0.5, 1, 0.05),
        this.slider('9:16 frame scale', 'frameScale', 0.6, 1, 0.05),
        h('h2', {}, 'Audio'),
        this.slider('Master volume', 'masterVolume', 0, 1, 0.05),
        this.slider('Voiceover volume', 'voiceVolume', 0, 1, 0.05),
        this.slider('Effects volume', 'sfxVolume', 0, 1, 0.05),
        h('h2', {}, 'Controls'),
        this.slider('Look sensitivity', 'lookSensitivity', 0.25, 2, 0.05, false),
        this.slider('Move sensitivity', 'moveSensitivity', 0.25, 2, 0.05, false),
        this.btn('Restart to apply renderer', 'set-reload', () => location.reload()),
        this.btn('Reset settings to defaults', 'set-reset', () =>
          this.confirm('Reset all settings to defaults?', () => { this.ctx.settings.reset(); this.message = 'Settings reset.'; }), { danger: true })),
      this.back());
  }

  // ---------- controls ----------
  private controls(): HTMLElement {
    // Same generated content as the in-game guide (src/ui/guide.ts); reflects the live bindings.
    return h('div', { class: 'screen' },
      this.header('Controls Guide'),
      h('div', { class: 'stack scroll' },
        ...guideSections(loadBindings()).flatMap((sec) => [
          h('h2', {}, sec.title),
          ...sec.rows.map(([a, k]) => h('div', { class: 'kv' }, h('strong', {}, a), h('span', {}, k))),
        ])),
      this.back());
  }

  // ---------- credits / lore ----------
  private credits(): HTMLElement {
    const refs = [
      'https://github.com/marginsystems/the-lost-storm',
      'https://github.com/instax-dutta/FactorYG',
      'https://github.com/ThanhNguyxnOrg/AFTERFRAME-THE-LAST-LOOP',
      'https://github.com/luzhenqian/overworld',
      'https://github.com/Team-GuLab/quiz-game-demo',
    ];
    return h('div', { class: 'screen' },
      this.header('Credits & Lore Codex'),
      h('div', { class: 'stack scroll' },
        h('h2', {}, 'Lore Codex'),
        ...lore.entries.map((e) => h('div', { class: 'kv' }, h('strong', {}, e.title), h('span', {}, e.text))),
        h('h2', {}, 'Pattern references'),
        ...refs.map((r) => h('a', { class: 'link', href: r, target: '_blank', rel: 'noopener noreferrer' }, r.replace('https://github.com/', ''))),
        h('p', { class: 'hint' }, 'Built with Three.js, Vite and TypeScript.')),
      this.back());
  }

  private farewell(): HTMLElement {
    return h('div', { class: 'screen center' },
      h('h1', { class: 'title' }, 'Thanks for playing'),
      h('p', {}, 'Your browser blocks apps from closing their own window. It is safe to close this tab now.'),
      this.btn('Back to menu', 'menu-back', () => this.go('main')));
  }
}

export { ALL_SLOTS };
