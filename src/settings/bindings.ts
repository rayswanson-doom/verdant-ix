/**
 * Key bindings, adapted from:
 *   https://github.com/marginsystems/the-lost-storm  (src/settings/bindings.ts)
 */
export type Action =
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'interact'
  | 'inspect'
  | 'inventory'
  | 'rest'
  | 'run'
  | 'guide'
  | 'raechal'
  | 'pause';

export type BindingMap = Record<Action, string[]>;

export const DEFAULT_BINDINGS: BindingMap = {
  moveUp: ['KeyW', 'ArrowUp'],
  moveDown: ['KeyS', 'ArrowDown'],
  moveLeft: ['KeyA', 'ArrowLeft'],
  moveRight: ['KeyD', 'ArrowRight'],
  // Exploration hotkeys (v2). Menu/pause stays on Escape; M also opens the menu.
  interact: ['KeyE', 'Space', 'Enter'],
  inspect: ['KeyF', 'KeyQ'],
  inventory: ['KeyI', 'Tab'],
  rest: ['KeyR'],
  run: ['ShiftLeft', 'ShiftRight'],
  guide: ['KeyH', 'F1'],
  raechal: ['KeyC'],
  pause: ['Escape', 'KeyM'],
};

const KEY = 'verdant-ix:bindings:v1';

export function loadBindings(): BindingMap {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<BindingMap> | null;
    const out = { ...DEFAULT_BINDINGS };
    if (raw && typeof raw === 'object') {
      for (const a of Object.keys(out) as Action[]) {
        const v = raw[a];
        if (Array.isArray(v) && v.every((s) => typeof s === 'string') && v.length > 0) out[a] = v;
      }
    }
    return out;
  } catch {
    return { ...DEFAULT_BINDINGS };
  }
}

export function saveBindings(b: BindingMap): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(b));
  } catch {
    /* ignore */
  }
}

/** Join all keys of an action for display, e.g. "E / Space / Enter". */
export function keysLabel(map: BindingMap, a: Action): string {
  return map[a].map(prettyKey).join(' / ');
}

export function matches(map: BindingMap, action: Action, code: string): boolean {
  return map[action].includes(code);
}

/** Human-readable label for the Controls Guide. */
export function prettyKey(code: string): string {
  return code.replace(/^Key/, '').replace(/^Arrow/, 'Arrow ').replace(/^Shift(Left|Right)$/, 'Shift').replace('Escape', 'Esc');
}
