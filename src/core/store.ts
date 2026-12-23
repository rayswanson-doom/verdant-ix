/**
 * Game state holder with throttled UI notifications.
 * Pattern: https://github.com/instax-dutta/FactorYG  (throttled UI state updates)
 */
import { GAME_CONFIG } from '../game/config';
import { newGameState, type GameState } from '../game/types';

export class GameStore {
  state: GameState = newGameState();
  running = false;
  private dirty = false;
  private lastEmit = 0;
  private listeners = new Set<(s: GameState) => void>();

  startNew(): void {
    this.state = newGameState();
    this.running = true;
    this.emitNow();
  }

  load(state: GameState): void {
    this.state = state;
    this.running = true;
    this.emitNow();
  }

  markDirty(): void {
    this.dirty = true;
  }

  /** Call every frame; notifies listeners at most every ui.throttleMs. */
  flush(nowMs: number): void {
    if (!this.dirty || nowMs - this.lastEmit < GAME_CONFIG.ui.throttleMs) return;
    this.emitNow(nowMs);
  }

  subscribe(fn: (s: GameState) => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private emitNow(nowMs = performance.now()): void {
    this.dirty = false;
    this.lastEmit = nowMs;
    this.listeners.forEach((l) => l(this.state));
  }
}
