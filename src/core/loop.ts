/**
 * Fixed-timestep simulation decoupled from rendering.
 * Pattern: https://github.com/instax-dutta/FactorYG  (decoupled simulation loop)
 */
import { GAME_CONFIG } from '../game/config';

export class FixedLoop {
  private raf = 0;
  private last = 0;
  private acc = 0;
  private readonly step = 1 / GAME_CONFIG.sim.hz;

  constructor(
    private readonly update: (dt: number) => void,
    private readonly render: (frameDt: number, nowMs: number) => void,
  ) {}

  start(): void {
    this.last = performance.now();
    const tick = (now: number): void => {
      const frame = Math.min(0.25, (now - this.last) / 1000);
      this.last = now;
      this.acc += frame;
      let steps = 0;
      while (this.acc >= this.step && steps < GAME_CONFIG.sim.maxCatchUpSteps) {
        this.update(this.step);
        this.acc -= this.step;
        steps++;
      }
      if (steps === GAME_CONFIG.sim.maxCatchUpSteps) this.acc = 0; // drop backlog after a stall
      this.render(frame, now);
      this.raf = requestAnimationFrame(tick);
    };
    this.raf = requestAnimationFrame(tick);
  }

  stop(): void {
    cancelAnimationFrame(this.raf);
  }
}
