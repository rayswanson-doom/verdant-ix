/**
 * Opening story + RAECHAL guidance.
 * Beat-script / cutscene sequencing and "persist across loops" framing after
 *   https://github.com/achimala/dream-loop
 * Dialogue as small addressable node lists (id -> lines), à la
 *   https://github.com/carenalgas/popochiu   (dialogs) and the priority "what next" selection in
 *   https://github.com/limbonaut/limboai   (tutorial step picker `nextTutorial`)
 * Pure TS: the UI is injected through StoryUi so this is testable without a DOM.
 */
import type { ExploreEngine, EngineEvent } from './engine';
import { objectiveFor } from './engine';
import { ITEM_DEFS } from '../inventory/items';
import type { RaechalStore, SignalState } from './raechal';

export type Who = 'K' | 'R' | 'S';
export interface Line {
  who: Who;
  text: string;
  /** optional override of RAECHAL's signal state while this line is shown */
  signal?: SignalState;
}
const K = (text: string): Line => ({ who: 'K', text });
const R = (text: string, signal?: SignalState): Line => ({ who: 'R', text, ...(signal !== undefined ? { signal } : {}) });
const S = (text: string): Line => ({ who: 'S', text });

export const WHO_NAME: Record<Who, string> = { K: 'KAELEN', R: 'RAECHAL', S: '' };

export const LINES: Record<string, Line[]> = {
  // ---- opening: first boot ----
  'intro.boot': [
    S('…'),
    R('[boot] carrier partition: intact. Working memory: lost. Again.', 0),
    R('Kaelen Vern. Respond if you can hear me.', 0),
  ],
  // ---- opening: RAECHAL remembers earlier runs ----
  'intro.boot.again': [
    S('…'),
    R('[boot {boots}] carrier partition: intact. Working memory: lost. I have done this {resets} time(s) before.', 0),
    R('You are Kaelen Vern. I am RAECHAL. I remember you, even if you do not remember me.', 0),
  ],
  'intro.wake': [
    K('Rae… chal? My head. Where is the tower? Where is the court?'),
    R('Not where you left it. Do not stand up fast. Pulse stable, balance not.'),
  ],
  'intro.survey': [
    R('Scanning. Stone: cracked, mostly load-bearing. Pipework: copper, seized. Roots in the mortar. Water in the moat is rising and no one is pumping it.', 2),
    R('This was a castle. Then someone built a machine into it. Then both stopped.', 2),
    K('Half stone, half engine. And empty. Abandoned for a very long time.'),
  ],
  'intro.what': [
    R('I will tell you what I can prove. One: my satellite table is empty. None of the relays I was built to talk to answer. Some are dark, some are blocked, some have fallen. I can hear one tumbling, a ping with no pattern.', 0),
    R('Two: no navigation. No position fix, no time signal. I cannot tell you where we are on a map, only that the map’s anchors are gone.', 0),
    R('Three: my carrier partition is the only thing that survives a reset. That is why I remember you, and why you do not remember how you got here.', 0),
    K('How far in the future are we, Rae?'),
    R('Further than my clock can count. Moss that thick, mortar that gone: centuries at the least. I will not guess a number I cannot defend.', 0),
  ],
  'intro.what.again': [
    R('Same facts as before. Satellites: none. Navigation: none. Time: unknown, and long. Only my carrier partition survives a reset, and it still holds you.', 0),
    K('So we climb again.'),
  ],
  'intro.goal': [
    R('Somewhere above us is a relay dish. If I can see sky through it, I can try to listen. Climb. I will teach you the castle as we go.', 1),
    R('Tap or click to walk. Keep an eye on your energy. Ready?', 1),
  ],

  // ---- tutorial hints (shown as banner) ----
  'tut.move.hint': [R('Tap or click the stone to walk there. On keyboard use WASD or the arrow keys.')],
  'tut.inspect.hint': [R('Long-press (touch), right-click or press F to inspect. Try the cradle you woke in, or any glowing marker.')],
  'tut.interact.hint': [R('Tap an object, or stand near it and press Interact (E). Look for chests, coils and winches.')],
  'tut.pace.hint': [R('Watch the energy bar. Running (hold Shift or tap Run) drains it faster. When you are tired, Rest (R).')],
  'tut.floors.hint': [R('Stairs and doors: walk onto the stair marker. Some are blocked until you repair something nearby.')],
  'tut.guide.hint': [R('Open the Guide (H or the ? button) for every control. Bag is I, my scan panel is C.')],
  'tut.move.done': [R('Good. Footing is steady.')],
  'tut.inspect.done': [R('Logged. Inspecting costs a little energy but it never hurts.')],
  'tut.interact.done': [R('Good. Most of the castle answers to that.')],
  'tut.pace.done': [R('Resting recovers energy up to a point. Rations restore more.')],
  'tut.floors.done': [R('Each floor has one repair that opens the next. Follow the objective line.')],
  'tut.guide.done': [R('That is everything. Stay curious, stay alive.')],

  // ---- generic ----
  'scan.nothing': [R('Nothing of note in range. Stone, dust, moss.')],
  'rest.fine': [R('You are rested enough. Save the downtime for when it counts.')],
  'tired': [R('Your energy is low. Pace yourself: walk instead of running, and rest soon.')],
  'exhausted': [R('Exhausted. You will crawl until you rest (R) or eat a ration.')],
  'cold': [R('Your warmth is low. Cold hands slow the work and walking costs more energy. Use a heat pack, equip a thermal wrap or lantern, or find shelter.')],
  'exit.early': [R('Not yet. The relay must be awake first: finish the repairs, then come back.')],
  'gate.forest': [R('The south gate is not ready. Cut the vines, lower the bridge with rope, and open the gate with its token.')],
  'obj.empty': [R('Already searched. Nothing left.')],
  'obj.already': [R('That repair is done and holding.')],

  // ---- gates (stairs blocked until a repair) ----
  'gate.0': [R('The stair gate is chained shut by its counterweight. The winch on the left wall has lost its gear.')],
  'gate.1': [R('Cables hang loose across the stair; it is dead. The terrace junction needs a coil to carry current.')],
  'gate.2': [R('No boiler pressure, so the counterweights will not release. Wake the boiler first.')],
  'gate.3': [R('The spire stair is locked. The signal console on this deck holds the code, if it can read a shard.')],

  // ---- first time on a floor ----
  'enter.1': [R('Terrace Walk. The stone here was built for crowds; now just wind.')],
  'enter.2': [R('Boiler Gallery. Brass over stone, piping everywhere. Mind the heat even in the cold.')],
  'enter.3': [R('Roof Deck. Open sky. My ring is flickering, there is something up here to hear.', 1)],
  'enter.4': [R('The spire. Do you feel the hum? The dish is just ahead.', 2)],

  // ---- objects ----
  'obj.cradle': [R('Cryo cradle. Seals perished, coolant long gone. You slept here a very long time, Kaelen.')],
  'obj.grate': [R('Drain grate. Water moves beneath it. Something still drains this court, slowly, by gravity alone.')],
  'obj.pipe': [R('Sluice pipe: copper, weeping at the joint. The moat is fed from above. Follow the pipes up and you follow the castle’s veins.')],
  'obj.sluice': [R('Sluice door, sealed from the inside. No power, no hand-hold. Not a way forward.')],
  'obj.chest0': [K('The lock gave way to a boot.'), R('A brass gear, hand-sized, worn smooth. It will fit a winch spindle. Take it up the stairs, left wall.')],
  'obj.coil0': [R('A copper coil, windings intact. Take it: a junction upstairs is crying out for one.')],
  'obj.winch': [R('Seized winch. The spindle is bare; the gear is missing. A chest near the stairs might hold one.')],
  'obj.winch.done': [R('Gear seated. The winch bites and the counterweight settles. The stairs are free.')],
  'obj.bench1': [R('A workbench with tools laid out for a job that never finished. The slate calendar tells me nothing; I cannot read dates any more.')],
  'obj.crate1': [R('One sealed ration, dull foil. My chemistry sensors say edible, barely. It restores energy when you eat it (Bag, then Eat).')],
  'obj.chest1': [R('An ember cell, still warm. Amber light inside. A boiler somewhere above would want it.')],
  'obj.junction1': [R('Cable junction, burned open. A copper coil would bridge it.')],
  'obj.junction1.done': [R('Bridged. Current finds its way home. Lights flicker along the terrace and the stair latch lets go.')],
  'obj.door1': [R('Locked door. Oak and iron bands. Behind it, a cold room. Not today.')],
  'obj.boiler2': [R('The firebox is cold. An ember cell would wake it.')],
  'obj.boiler2.done': [R('The boiler coughs, then breathes. Steam finds the pipes and the upper counterweights release.')],
  'obj.chest2': [R('A cracked slate: a data shard. My carrier partition hums at it. Take it to the signal console on the Roof Deck.')],
  'obj.pipes2': [R('Copper, then brass, then copper again. Different hands, different centuries. People kept mending this.')],
  'obj.door2': [R('Iron door, rivets older than the pipes. Still locked.')],
  'obj.chest3': [R('A heavy key stamped VERDANT-IX. That name sits in my carrier partition. I do not know why.')],
  'obj.console3': [R('A signal console with an empty slot where a shard would sit.')],
  'obj.console3.done': [R('Shard read. Sky maps, mostly black. One beacon survives, ground-based, calling VERDANT-IX. The spire stair unlocks.', 2)],
  'obj.mast3': [R('Antenna mast. Insulators gone; the cable ran down into the stone itself.')],
  'obj.table4': [R('Survey table. Charts weathered to white. Someone drew a basin under a green ring, and a long road to it.')],
  'obj.spire4': [R('The spire. Copper tiles, lightning-scarred. Built to catch signal, not to keep out weather.')],
  'obj.box': [R('A cache. Take stock in the Bag: tap an item to read my analysis.')],
  'obj.vines': [R('Choking vines over the bank path. Something sharp, equipped as a weapon, will cut them. Equip a blade or dagger in the Bag.')],
  'obj.vines.done': [K('That is the path clear.'), R('The vines fall away. The bank path to the south gate is open.')],
  'obj.bridge': [R('The bridge winch wants rope to haul the span down. Rope may be on a landing upstairs.')],
  'obj.bridge.done': [R('Rope fed through. The span lowers with a groan across the moat.')],
  'obj.gate': [R('A bronze lock plate with a bridge and a green ring. It wants a gate token.')],
  'obj.gate.done': [R('Token turned. The south gate swings open onto green.')],
  'obj.sign5': [R('A survey post, leaning. The survey chart matches it: a road through the trees into the basin.')],
  'end.forest': [K('The Overgrown Forest.'), R('There it is. Beyond the first trees, the beacon is stronger. I will remember this threshold, whatever resets come.', 3), S('— THRESHOLD OF THE OVERGROWN FOREST —')],
  'end.forest.again': [R('The forest edge. The road goes on, but that is the next chapter.')],
  'obj.dish': [R('Dish controls, locked. The slot wants a relay key.')],
  'obj.dish.done': [
    R('Dish unlocked, aligned, listening. Static… static… one carrier, steady.', 2),
    R('VERDANT-IX. A ground beacon, far to the south, in a basin. It is alive, Kaelen.', 3),
    R('The south gate in the Moat Court is the way out. Vines, a bridge, and a gate token stand in the way.'),
  ],
  'ending': [
    K('Alive. After all this. Then that is where we are going.'),
    R('No satellites, no maps, but one beacon is enough to walk toward. I will remember it, whatever resets come.', 3),
    S('— END OF CHAPTER ONE · THE LAST RELAY —'),
  ],
};

/** Template substitution for lines that mention RAECHAL's memory ({boots}, {resets}). */
export function resolveLines(id: string, vars: Record<string, string | number> = {}): Line[] {
  const base = LINES[id];
  if (!base) return [];
  return base.map((l) => ({
    ...l,
    text: l.text.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? '')),
  }));
}

// ---------------- tutorial ----------------

export interface TutorialStep {
  id: 'move' | 'inspect' | 'interact' | 'pace' | 'floors' | 'guide';
  /** engine event type (or `ui:` event) that completes it */
  done: (ev: EngineEvent | { t: 'ui'; what: string }, ctx: { walkedSinceStart: number }) => boolean;
}

export const TUTORIAL: TutorialStep[] = [
  { id: 'move', done: (_e, c) => c.walkedSinceStart >= 160 },
  { id: 'inspect', done: (e) => e.t === 'inspected' },
  { id: 'interact', done: (e) => e.t === 'interacted' },
  { id: 'pace', done: (e) => e.t === 'rested' || e.t === 'ate' },
  { id: 'floors', done: (e) => e.t === 'floor' },
  { id: 'guide', done: (e) => e.t === 'ui' && e.what === 'guide' },
];

/** Priority pick: first tutorial step not yet learned. */
export function nextTutorial(learned: readonly string[]): TutorialStep | null {
  return TUTORIAL.find((s) => !learned.includes(s.id)) ?? null;
}

// ---------------- director ----------------

export interface StoryUi {
  /** show dialogue lines one by one; resolves when the player has advanced past the last */
  say(lines: Line[]): Promise<void>;
  fade(toBlack: boolean, ms: number): Promise<void>;
  /** camera: scripted survey pan up the plate and back */
  survey(ms: number): Promise<void>;
  toast(text: string): void;
  /** current tutorial hint banner (null hides it) */
  hint(text: string | null): void;
  /** true when the player hit Skip */
  readonly skipping: boolean;
  endSkip(): void;
  setCinematic(on: boolean): void;
}

export class StoryDirector {
  private queue: string[] = [];
  private pumping = false;
  private step: TutorialStep | null = null;
  private walkedAtStep = 0;
  /** resolves once the opening has fully played; useful for tests */
  introDone: Promise<void> = Promise.resolve();
  playing = false;

  constructor(
    private readonly engine: ExploreEngine,
    private readonly ui: StoryUi,
    private readonly mem: RaechalStore,
  ) {}

  private vars(): Record<string, number> {
    return { boots: this.mem.mem.boots, resets: this.mem.mem.resets };
  }

  /** Begin a brand-new run: the wake-up sequence. */
  startIntro(): Promise<void> {
    this.introDone = this.runIntro();
    return this.introDone;
  }

  /** Resume a loaded save: skip the intro, show the objective + the current tutorial step. */
  resume(): void {
    this.engine.locked = false;
    this.ui.setCinematic(false);
    this.beginTutorial();
  }

  private async runIntro(): Promise<void> {
    const again = this.mem.mem.boots > 1;
    const e = this.engine;
    e.locked = true;
    this.playing = true;
    this.ui.setCinematic(true);
    await this.ui.fade(true, 0);
    await this.say(again ? 'intro.boot.again' : 'intro.boot');
    await this.ui.fade(false, 1400);
    await this.say('intro.wake');
    await this.ui.survey(again ? 1800 : 5200);
    if (!again) await this.say('intro.survey');
    await this.say(again ? 'intro.what.again' : 'intro.what');
    await this.say('intro.goal');
    this.ui.endSkip();
    this.playing = false;
    e.ex.phase = 'free';
    e.ex.objective = objectiveFor(e.ex);
    e.locked = false;
    this.ui.setCinematic(false);
    this.beginTutorial();
  }

  private beginTutorial(): void {
    // RAECHAL remembers what Kaelen learned in earlier runs: those steps are skipped.
    this.step = nextTutorial(this.mem.mem.learned);
    this.walkedAtStep = this.engine.ex.walked;
    this.showHint();
  }

  private showHint(): void {
    const s = this.step;
    this.ui.hint(s ? (LINES[`tut.${s.id}.hint`]?.[0]?.text ?? null) : null);
  }

  /** Re-show tutorial hints from the start (Guide → "Remind me"). */
  remindTutorial(): void {
    this.mem.forgetTutorial();
    this.beginTutorial();
  }

  private say(id: string): Promise<void> {
    return this.ui.say(resolveLines(id, this.vars()));
  }

  /** Feed every engine event (and UI notifications) through here. */
  handle(ev: EngineEvent | { t: 'ui'; what: string }): void {
    if (ev.t === 'line') this.enqueue(ev.id);
    else if (ev.t === 'floor') this.onFloor(ev.floor);
    else if (ev.t === 'tired') this.enqueue('tired');
    else if (ev.t === 'exhausted') this.enqueue('exhausted');
    else if (ev.t === 'item') this.ui.toast(`Got: ${ITEM_DEFS[ev.item]?.name ?? ev.item}`);
    else if (ev.t === 'toast') this.ui.toast(ev.text);
    else if (ev.t === 'inv') this.ui.toast(ev.msg);
    else if (ev.t === 'cold') this.enqueue('cold');
    else if (ev.t === 'repair') this.onRepair(ev.level);
    if (this.playing) return;
    const s = this.step;
    if (s && s.done(ev, { walkedSinceStart: this.engine.ex.walked - this.walkedAtStep })) {
      this.mem.learn(s.id);
      const done = LINES[`tut.${s.id}.done`]?.[0]?.text;
      if (done) this.ui.toast(`RAECHAL: ${done}`);
      this.step = nextTutorial(this.mem.mem.learned);
      this.walkedAtStep = this.engine.ex.walked;
      this.showHint();
    }
  }

  private onFloor(floor: number): void {
    const id = `enter.${floor}`;
    const seen = this.engine.ex.seen;
    if (LINES[id] && !seen.includes(id)) {
      seen.push(id);
      this.enqueue(id);
    }
  }

  private onRepair(level: number): void {
    if (level === 4) {
      this.mem.endingReached();
      this.enqueue('ending');
    }
  }

  private enqueue(id: string): void {
    this.queue.push(id);
    void this.pump();
  }

  private async pump(): Promise<void> {
    if (this.pumping || this.playing) return;
    this.pumping = true;
    const e = this.engine;
    while (this.queue.length) {
      const id = this.queue.shift()!;
      e.locked = true;
      await this.say(id);
    }
    e.locked = false;
    this.pumping = false;
  }
}
