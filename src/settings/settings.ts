/**
 * Settings persistence, adapted from the localStorage patterns in:
 *   https://github.com/marginsystems/the-lost-storm  (src/settings/, localStorage save/load)
 */
export type RendererMode = 'auto' | 'webgpu' | 'webgl';

export interface Settings {
  renderer: RendererMode;
  /** 0..1 */
  ditherIntensity: number;
  crtIntensity: number;
  masterVolume: number;
  voiceVolume: number;
  sfxVolume: number;
  /** 0.25..2 multipliers */
  lookSensitivity: number;
  moveSensitivity: number;
  /** 9:16 frame scale inside the window, 0.6..1 */
  frameScale: number;
  /** Internal render resolution multiplier, 0.5..1 */
  resolutionScale: number;
}

export const DEFAULT_SETTINGS: Settings = {
  renderer: 'auto',
  ditherIntensity: 0.35,
  crtIntensity: 0.25,
  masterVolume: 0.8,
  voiceVolume: 1,
  sfxVolume: 0.8,
  lookSensitivity: 1,
  moveSensitivity: 1,
  frameScale: 1,
  resolutionScale: 1,
};

const KEY = 'verdant-ix:settings:v1';
const clamp = (v: unknown, lo: number, hi: number, d: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d;

export function sanitizeSettings(raw: unknown): Settings {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const d = DEFAULT_SETTINGS;
  const renderer: RendererMode =
    r.renderer === 'webgpu' || r.renderer === 'webgl' || r.renderer === 'auto' ? r.renderer : d.renderer;
  return {
    renderer,
    ditherIntensity: clamp(r.ditherIntensity, 0, 1, d.ditherIntensity),
    crtIntensity: clamp(r.crtIntensity, 0, 1, d.crtIntensity),
    masterVolume: clamp(r.masterVolume, 0, 1, d.masterVolume),
    voiceVolume: clamp(r.voiceVolume, 0, 1, d.voiceVolume),
    sfxVolume: clamp(r.sfxVolume, 0, 1, d.sfxVolume),
    lookSensitivity: clamp(r.lookSensitivity, 0.25, 2, d.lookSensitivity),
    moveSensitivity: clamp(r.moveSensitivity, 0.25, 2, d.moveSensitivity),
    frameScale: clamp(r.frameScale, 0.6, 1, d.frameScale),
    resolutionScale: clamp(r.resolutionScale, 0.5, 1, d.resolutionScale),
  };
}

export class SettingsStore {
  private value: Settings;
  private listeners = new Set<(s: Settings) => void>();

  constructor() {
    let raw: unknown = null;
    try {
      const txt = localStorage.getItem(KEY);
      raw = txt ? JSON.parse(txt) : null;
    } catch {
      raw = null; // corrupt settings fall back to defaults
    }
    this.value = sanitizeSettings(raw);
  }

  get(): Settings {
    return this.value;
  }

  set(patch: Partial<Settings>): void {
    this.value = sanitizeSettings({ ...this.value, ...patch });
    try {
      localStorage.setItem(KEY, JSON.stringify(this.value));
    } catch {
      /* storage full or blocked: keep in-memory value */
    }
    this.listeners.forEach((l) => l(this.value));
  }

  reset(): void {
    this.set({ ...DEFAULT_SETTINGS });
  }

  subscribe(fn: (s: Settings) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
}
