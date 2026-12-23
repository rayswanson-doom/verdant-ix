/**
 * Bag / inventory panel: 9:16 touch + mouse + keyboard.
 * - tap a tile to select; tap "Combine" then a second tile, OR drag one tile onto another
 * - category tabs, equipment slots, item detail with RAECHAL analysis, Equip / Use / Analyze / Pin
 * - keyboard: arrows move, Enter = primary action, C combine, A analyze, P pin, Esc / I close
 * Inventory-as-adventure-UI after https://github.com/carenalgas/popochiu ;
 * data-driven item database after https://github.com/luzhenqian/overworld and https://github.com/newold3/Godot-RPG-Creator
 * All targets >= 48 px (project constraint 6).
 */
import type { ExploreEngine } from '../explore/engine';
import type { RaechalStore } from '../explore/raechal';
import { CATEGORY_LABEL, ITEM_DEFS, SLOT_LABEL, type Category } from '../inventory/items';
import { SLOTS, canCarry, gearStats, isEquipped, stacks } from '../inventory/logic';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', html = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
}
const esc = (s: string): string => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
const mkBtn = (label: string, testid: string, cls = 'abtn'): HTMLButtonElement => {
  const b = el('button', cls, label);
  b.type = 'button';
  b.setAttribute('data-testid', testid);
  return b;
};

export interface BagDeps {
  engine: ExploreEngine;
  mem: RaechalStore;
  /** re-render the panel container */
  refresh: () => void;
  close: () => void;
}

type Tab = 'all' | Category;
const TABS: Tab[] = ['all', 'weapon', 'armor', 'part', 'diagnostic', 'supply', 'treasure'];
const TAB_LABEL: Record<Tab, string> = { all: 'All', ...CATEGORY_LABEL };

/** UI state survives re-renders within a session. */
const ui: { tab: Tab; sel: string | null; combining: string | null; msg: string } = { tab: 'all', sel: null, combining: null, msg: '' };

export function renderBag(b: HTMLElement, d: BagDeps): () => void {
  const e = d.engine;
  const ex = e.ex;
  const list = stacks(ex.inventory, ui.tab === 'all' ? undefined : ui.tab);
  if (ui.sel && !ex.inventory.includes(ui.sel)) ui.sel = null;
  if (!ui.sel && list[0]) ui.sel = list[0].id;
  if (ui.combining && !ex.inventory.includes(ui.combining)) ui.combining = null;

  // ----- status: energy, warmth, gear -----
  const gs = gearStats(ex);
  const st = el('div', 'bag-status');
  st.innerHTML =
    `<div class="meter"><label>Energy <b>${Math.round(ex.energy)}</b></label><i style="width:${ex.energy}%"></i></div>` +
    `<div class="meter warm ${ex.warmth <= 25 ? 'low' : ''}"><label>Warmth <b>${Math.round(ex.warmth)}</b></label><i style="width:${ex.warmth}%"></i></div>` +
    `<div class="gear">ATK ${gs.atk} · DEF ${gs.def}</div>`;
  b.append(st);

  // ----- equipment slots -----
  const slots = el('div', 'eqslots');
  for (const s of SLOTS) {
    const id = ex.equip[s];
    const t = mkBtn('', `slot-${s}`, `eqslot${id ? ' on' : ''}`);
    t.innerHTML = `<small>${SLOT_LABEL[s]}</small><b>${id ? esc(ITEM_DEFS[id]!.glyph) : '—'}</b>`;
    t.setAttribute('aria-label', id ? `${SLOT_LABEL[s]}: ${ITEM_DEFS[id]!.name}. Tap to unequip` : `${SLOT_LABEL[s]} empty`);
    t.addEventListener('click', () => {
      if (id) {
        e.unequip(s);
        d.refresh();
      } else ui.msg = `${SLOT_LABEL[s]} slot is empty. Select a ${SLOT_LABEL[s].toLowerCase()} item and tap Equip.`, d.refresh();
    });
    slots.append(t);
  }
  b.append(slots);

  // ----- tabs -----
  const tabs = el('div', 'bagtabs');
  tabs.setAttribute('role', 'tablist');
  for (const t of TABS) {
    const n = t === 'all' ? ex.inventory.length : ex.inventory.filter((i) => ITEM_DEFS[i]?.cat === t).length;
    const tb = mkBtn(`${TAB_LABEL[t]} <small>${n}</small>`, `tab-${t}`, `abtn tab${ui.tab === t ? ' on' : ''}`);
    tb.setAttribute('role', 'tab');
    tb.addEventListener('click', () => {
      ui.tab = t;
      ui.sel = null;
      d.refresh();
    });
    tabs.append(tb);
  }
  b.append(tabs);

  // ----- grid (tap or drag-onto to combine) -----
  const grid = el('div', 'baggrid');
  grid.setAttribute('data-testid', 'bag-grid');
  if (!list.length) grid.append(el('p', 'dim', 'Nothing here. Search chests, crates, alcoves and landings.'));
  const tiles: HTMLButtonElement[] = [];
  for (const s of list) {
    const def = ITEM_DEFS[s.id]!;
    const t = mkBtn('', `item-${s.id}`, 'tile');
    t.dataset.id = s.id;
    const noted = d.mem.hasNote(s.id);
    t.innerHTML =
      `<span class="g">${esc(def.glyph)}</span><small>${esc(def.name)}</small>` +
      (s.n > 1 ? `<em class="n">×${s.n}</em>` : '') +
      (isEquipped(ex, s.id) ? '<em class="eq">E</em>' : '') +
      (ex.equip && d.mem.mem.carried === s.id ? '<em class="pin">★</em>' : '') +
      (noted ? '' : '<em class="new">!</em>');
    if (ui.sel === s.id) t.classList.add('sel');
    if (ui.combining === s.id) t.classList.add('comb');
    attachGestures(t, s.id, d);
    tiles.push(t);
    grid.append(t);
  }
  b.append(grid);

  // ----- detail -----
  const det = el('div', 'bagdetail');
  det.setAttribute('data-testid', 'bag-detail');
  const id = ui.sel;
  const def = id ? ITEM_DEFS[id] : undefined;
  if (id && def) {
    const noted = d.mem.hasNote(id);
    const stats = [def.atk ? `ATK +${def.atk}` : '', def.def ? `DEF +${def.def}` : '', def.coldGuard ? `Cold guard ${Math.round(def.coldGuard * 100)}%` : '', def.rainGuard ? 'Rain guard' : '',
      def.warmthRegen ? `Warmth +${def.warmthRegen}/s` : '', def.tags?.includes('cut') ? 'Cuts vines & rope' : '', def.slot ? `Slot: ${SLOT_LABEL[def.slot]}` : ''].filter(Boolean).join(' · ');
    const u = def.use;
    const eff = u ? 'Use: ' + [u.energy ? `+${u.energy} energy` : '', u.warmth ? `+${u.warmth} warmth` : '', u.hp ? `+${u.hp} health` : ''].filter(Boolean).join(', ') : '';
    det.innerHTML =
      `<h3>${esc(def.name)} <small>${esc(CATEGORY_LABEL[def.cat])}</small></h3><p>${esc(def.blurb)}</p>` +
      (stats ? `<p class="stats">${esc(stats)}</p>` : '') + (eff ? `<p class="stats">${esc(eff)}</p>` : '') +
      `<p class="rnote">${noted ? `<b>RAECHAL</b> ${esc(def.analysis)}` : '<b>RAECHAL</b> <i>Not analysed yet. Tap Analyze.</i>'}</p>`;
    const row = el('div', 'bagacts');
    const act = (label: string, tid: string, fn: () => void, cls = 'abtn'): void => {
      const x = mkBtn(label, tid, cls);
      x.addEventListener('click', fn);
      row.append(x);
    };
    if (def.slot) {
      if (isEquipped(ex, id)) act('Unequip', 'bag-unequip', () => (e.unequip(def.slot!), d.refresh()));
      else act('Equip', 'bag-equip', () => (e.equip(id), d.refresh()), 'abtn primary');
    }
    if (def.use) act('Use', 'bag-use', () => (e.useItem(id), d.refresh()), 'abtn primary');
    if (!noted) act('Analyze', 'bag-analyze', () => (d.mem.analyze(id), ui.msg = `RAECHAL: ${def.analysis}`, d.refresh()));
    act(ui.combining === id ? 'Cancel' : 'Combine…', 'bag-combine', () => {
      ui.combining = ui.combining === id ? null : id;
      ui.msg = ui.combining ? `Combine ${def.name} with… (tap another item, or drag one onto another)` : '';
      d.refresh();
    });
    if (canCarry(id)) {
      const pinned = d.mem.mem.carried === id;
      act(pinned ? '★ Unpin' : '☆ Carry', 'bag-pin', () => {
        d.mem.carry(pinned ? null : id);
        ui.msg = pinned ? 'RAECHAL will not carry it.' : `RAECHAL will carry ${def.name} through any loop reset.`;
        d.refresh();
      });
    }
    det.append(row);
  } else det.append(el('p', 'dim', 'Select an item.'));
  const msg = el('p', 'bagmsg', esc(ui.msg));
  msg.setAttribute('data-testid', 'bag-msg');
  msg.setAttribute('aria-live', 'polite');
  b.append(det, msg);

  const done = ex.restored.filter(Boolean).length;
  const flags = ex.flags.length ? ` · Exit: ${ex.flags.length}/3` : '';
  b.append(el('p', 'dim', `Repairs ${done}/5${flags} · Analysed ${d.mem.mem.notes.length}/${Object.keys(ITEM_DEFS).length}`));

  // ----- keyboard -----
  const onKey = (ev: KeyboardEvent): void => {
    const k = ev.key;
    if (k === 'Escape' || k === 'i' || k === 'I' || k === 'Tab') { ev.preventDefault(); d.close(); return; }
    const idx = list.findIndex((s) => s.id === ui.sel);
    const cols = 4;
    const go = (n: number): void => { const t = list[Math.max(0, Math.min(list.length - 1, n))]; if (t) { ui.sel = t.id; d.refresh(); } };
    if (k === 'ArrowRight') { ev.preventDefault(); go(idx + 1); }
    else if (k === 'ArrowLeft') { ev.preventDefault(); go(idx - 1); }
    else if (k === 'ArrowDown') { ev.preventDefault(); go(idx + cols); }
    else if (k === 'ArrowUp') { ev.preventDefault(); go(idx - cols); }
    else if (k === 'Enter' && id && def) {
      ev.preventDefault();
      if (ui.combining && ui.combining !== id) return void doCombine(d, ui.combining, id);
      if (def.slot) (isEquipped(ex, id) ? e.unequip(def.slot) : e.equip(id));
      else if (def.use) e.useItem(id);
      d.refresh();
    } else if ((k === 'c' || k === 'C') && id) { ui.combining = ui.combining === id ? null : id; d.refresh(); }
    else if ((k === 'a' || k === 'A') && id && def) { d.mem.analyze(id); ui.msg = `RAECHAL: ${def.analysis}`; d.refresh(); }
    else if ((k === 'p' || k === 'P') && id && canCarry(id)) { d.mem.carry(d.mem.mem.carried === id ? null : id); d.refresh(); }
  };
  window.addEventListener('keydown', onKey);
  return () => window.removeEventListener('keydown', onKey);
}

function doCombine(d: BagDeps, a: string, b: string): void {
  const r = d.engine.combine(a, b);
  ui.msg = r.msg;
  ui.combining = null;
  if (r.made) {
    ui.sel = r.made;
    ui.tab = 'all';
    d.mem.analyze(r.made);
  }
  d.refresh();
}

/** Tap = select (or finish a combine); drag past 10px and release over another tile = combine. */
function attachGestures(t: HTMLButtonElement, id: string, d: BagDeps): void {
  let sx = 0;
  let sy = 0;
  let dragging = false;
  let active = false;
  t.addEventListener('pointerdown', (ev) => {
    active = true;
    dragging = false;
    sx = ev.clientX;
    sy = ev.clientY;
  });
  t.addEventListener('pointermove', (ev) => {
    if (!active) return;
    if (!dragging && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 10) {
      dragging = true;
      t.setPointerCapture(ev.pointerId);
      t.classList.add('drag');
    }
    if (dragging) t.style.transform = `translate(${ev.clientX - sx}px, ${ev.clientY - sy}px)`;
  });
  const end = (ev: PointerEvent): void => {
    if (!active) return;
    active = false;
    t.classList.remove('drag');
    t.style.transform = '';
    if (dragging) {
      const over = document.elementsFromPoint(ev.clientX, ev.clientY).map((n) => (n as HTMLElement).closest?.('.tile') as HTMLElement | null).find((n) => n && n !== t);
      const other = over?.dataset.id;
      if (other) doCombine(d, id, other);
      else d.refresh();
      return;
    }
  };
  t.addEventListener('pointerup', end);
  t.addEventListener('pointercancel', () => { active = false; t.classList.remove('drag'); t.style.transform = ''; });
  t.addEventListener('click', () => {
    if (dragging) { dragging = false; return; }
    if (ui.combining && ui.combining !== id) return void doCombine(d, ui.combining, id);
    ui.sel = id;
    ui.msg = '';
    d.refresh();
  });
}
