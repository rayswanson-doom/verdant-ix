/**
 * Boot + wiring.
 * Shell/settings/save patterns: https://github.com/marginsystems/the-lost-storm
 * Decoupled loop, throttled UI, versioned saves: https://github.com/instax-dutta/FactorYG
 * Three.js scene setup: https://github.com/ThanhNguyxnOrg/AFTERFRAME-THE-LAST-LOOP
 * Module layout: https://github.com/luzhenqian/overworld
 */
import { GAME_CONFIG } from './game/config';
import { GameStore } from './core/store';
import { FixedLoop } from './core/loop';
import { InputController } from './core/input';
import { createRenderer, type RendererHandle } from './render/createRenderer';
import { createMaterialKit } from './render/materials';
import { createWorld } from './render/world';
import { PlateView } from './render/plateView';
import { SettingsStore, type Settings } from './settings/settings';
import { loadBindings } from './settings/bindings';
import { SaveManager } from './save/saveManager';
import { Menu } from './ui/menu';
import { ExploreHud } from './ui/explorehud';
import { ExploreEngine, type EngineEvent } from './explore/engine';
import { StoryDirector } from './explore/story';
import { RaechalStore } from './explore/raechal';

/*
 * Exploration layer (v2): wake-up story, RAECHAL guidance, tap/click/keyboard/touch controls.
 *   https://github.com/achimala/dream-loop · https://github.com/carenalgas/popochiu · https://github.com/limbonaut/limboai
 *   https://github.com/jbunke/tdsm · https://github.com/jasonkneen/tiny-world-builder · https://github.com/theduckcow/godot-road-generator
 * Input bindings: https://github.com/marginsystems/the-lost-storm (src/settings/bindings.ts)
 */

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
};

const BACKEND_LABEL: Record<RendererHandle['backend'], string> = {
  webgpu: 'WebGPU',
  'webgl2-fallback': 'WebGPURenderer (WebGL2 backend)',
  webgl: 'WebGL',
};

async function boot(): Promise<void> {
  const stage = $('stage');
  const settings = new SettingsStore();
  const bindings = loadBindings();
  const store = new GameStore();
  const saves = new SaveManager();
  const mem = new RaechalStore();

  const handle = await createRenderer(settings.get().renderer, $('gl'));
  const kit = await createMaterialKit(handle.nodeMaterials);
  const world = createWorld(kit); // title / menu backdrop (tower blockout)
  const view = new PlateView(); // in-game painted-plate exploration view
  const input = new InputController(stage, bindings, () => settings.get());

  // ---- 9:16 framing + FX ----
  const layout = (): void => {
    const s = settings.get();
    const w = Math.min(window.innerWidth, window.innerHeight * GAME_CONFIG.aspect) * s.frameScale;
    const hgt = w / GAME_CONFIG.aspect;
    stage.style.width = `${w}px`;
    stage.style.height = `${hgt}px`;
    const pr = Math.min(window.devicePixelRatio || 1, 2) * s.resolutionScale;
    handle.setSize(w, hgt, pr);
    world.resize(w / hgt);
    view.resize(w / hgt);
  };
  const applyFx = (s: Settings): void => {
    stage.style.setProperty('--dither', String(s.ditherIntensity));
    stage.style.setProperty('--crt', String(s.crtIntensity));
    document.documentElement.style.setProperty('--dither', String(s.ditherIntensity));
    document.documentElement.style.setProperty('--crt', String(s.crtIntensity));
    layout();
  };
  settings.subscribe(applyFx);
  applyFx(settings.get());
  window.addEventListener('resize', layout);

  // ---- exploration core ----
  const hudRoot = $('hud');
  let director!: StoryDirector;
  const engine = new ExploreEngine(store.state, (ev: EngineEvent) => director.handle(ev));
  let menu!: Menu;
  const hud = new ExploreHud({
    root: hudRoot,
    engine,
    view,
    input,
    mem,
    bindings,
    onMenu: () => togglePause(),
    onNotify: (what) => director.handle({ t: 'ui', what }),
    onRemind: () => director.remindTutorial(),
  });
  hud.hotkeyLabels();
  director = new StoryDirector(engine, hud, mem);

  const togglePause = (): void => {
    if (!store.running) return;
    if (hud.panelOpen) return hud.closePanel();
    if (menu.isOpen) menu.close();
    else menu.open('main');
  };

  const startRun = (): void => {
    engine.attach(store.state);
    hudRoot.classList.add('on');
    menu.close();
    hud.closePanel();
    hud.endSkip();
    if (store.state.ex.phase === 'wake') void director.startIntro();
    else director.resume();
  };

  menu = new Menu($('menu'), {
    settings,
    saves,
    backendLabel: () => BACKEND_LABEL[handle.backend],
    rendererNote: () => handle.note,
    isInGame: () => store.running,
    getState: () => store.state,
    onNewGame: () => {
      mem.beginRun(); // RAECHAL's carrier memory survives this reset
      store.startNew();
      mem.handBack(store.state.ex); // a pinned loop-safe keepsake survives the reset
      startRun();
    },
    onLoad: (s) => {
      if (mem.mem.boots === 0) mem.beginRun();
      store.load(s);
      startRun();
    },
    onResume: () => menu.close(),
  });

  // ---- unified controls -> commands ----
  const plate = (u: number, v: number): { x: number; y: number } => view.screenToPlate(u, v);
  input.cmd = {
    tap: (u, v, run) => {
      const p = plate(u, v);
      engine.tapPlate(p.x, p.y, run);
    },
    inspectAt: (u, v) => {
      const p = plate(u, v);
      engine.inspectAt(p.x, p.y);
    },
    advance: () => hud.advance(),
    action: (a) => {
      switch (a) {
        case 'interact': return engine.interact();
        case 'inspect': return engine.inspect();
        case 'rest': return engine.rest();
        case 'inventory': return hud.openPanel('bag');
        case 'raechal': return hud.openPanel('raechal');
        case 'guide': return hud.openPanel('guide');
        case 'pause': return togglePause();
      }
    },
    swipe: (dir) => {
      if (dir === 'left') hud.openPanel('bag');
      else if (dir === 'right') hud.openPanel('raechal');
      else engine.interact(); // up/down: use the stairs underfoot (or the nearest object)
    },
  };

  // ---- Autosave ----
  let sinceAutosave = 0;
  const autosave = (): void => { if (store.running) { engine.sync(); saves.write('auto', store.state); } };
  document.addEventListener('visibilitychange', () => { if (document.hidden) autosave(); });
  window.addEventListener('pagehide', autosave);

  // ---- Loop ----
  const loop = new FixedLoop(
    (dt) => {
      input.enabled = store.running && !menu.isOpen && !hud.panelOpen;
      if (!store.running || menu.isOpen || hud.panelOpen) return;
      engine.update(dt, input.axis(), input.running);
      store.markDirty();
      sinceAutosave += dt * 1000;
      if (sinceAutosave >= GAME_CONFIG.save.autosaveEveryMs) { sinceAutosave = 0; autosave(); }
    },
    (frameDt, now) => {
      if (store.running) {
        view.frame(frameDt, engine);
        hud.frame();
        handle.render(view.scene, view.camera);
      } else {
        world.frame(frameDt, store.state, false, now / 1000);
        handle.render(world.scene, world.camera);
      }
      store.flush(now);
    },
  );
  loop.start();

  $('boot').classList.add('gone');
  menu.open('main');

  // Test/debug hook (harmless in production).
  (window as unknown as { __verdant?: unknown }).__verdant = { backend: handle.backend, store, engine, view, hud, director, mem };
}

boot().catch((err) => {
  console.error(err);
  const b = document.getElementById('boot');
  if (b) b.textContent = `Failed to start: ${err instanceof Error ? err.message : String(err)}`;
});
