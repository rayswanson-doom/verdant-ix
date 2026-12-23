/**
 * Central tunables.
 * Pattern adapted from:
 *   https://github.com/ThanhNguyxnOrg/AFTERFRAME-THE-LAST-LOOP  (src/game/config.ts)
 */
export const GAME_CONFIG = {
  title: 'VERDANT-IX',
  subtitle: 'The Last Relay',
  version: '0.1.0',
  /** Portrait 9:16 framing. */
  aspect: 9 / 16,
  logical: { w: 1080, h: 1920 },
  /** Decoupled simulation: fixed step independent of render rate.
   *  Pattern: https://github.com/instax-dutta/FactorYG */
  sim: { hz: 30, maxCatchUpSteps: 5 },
  /** HUD/UI state is pushed at most this often (ms). */
  ui: { throttleMs: 100 },
  save: {
    version: 3,
    prefix: 'verdant-ix',
    autosaveEveryMs: 60_000,
  },
  explore: {
    /** warmth (0..100): drain per second in cold; rain drains 80% of this; below warmthLow energy costs rise */
    warmthDrain: 0.12,
    warmthLow: 25,
    /** energy multiplier on walking while cold (warmth < warmthLow) */
    coldPenalty: 1.6,
    combineCost: 3,
    combineMinEnergy: 5,
    combineMinWarmth: 8,
    /** plate px per second */
    walkSpeed: 150,
    runSpeed: 255,
    /** energy lost per 100 px walked / run, and per interaction */
    walkDrain: 0.9,
    runDrain: 2.2,
    actionDrain: 1.5,
    /** below this Kaelen is tired: speed x0.6 and RAECHAL nags once */
    tiredAt: 25,
    exhaustedAt: 6,
    restGain: 40,
    restCap: 70,
    restSeconds: 3,
    rationGain: 35,
    /** long-press time (ms) to inspect on touch */
    longPressMs: 450,
    swipeMinPx: 60,
    /** scan sweep animation shown after Inspect (ms) */
    scanMs: 1800,
    typeCps: 55,
  },
  world: {
    /** Walkable half-extent of the bottom tier (courtyard ring). */
    outerHalf: 8.5,
    /** Half-extent of the tier-1 keep that blocks the player. */
    innerHalf: 6.4,
    tierCount: 6,
  },
} as const;
