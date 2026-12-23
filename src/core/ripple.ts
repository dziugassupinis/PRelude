import { TUNING } from './tuning.ts';

/** Light that runs from one animal to the next, in both directions, until the last one had it. */
export class Ripples {
  private readonly spots: readonly { readonly x: number; readonly z: number }[];
  private running: { since: number; next: number; readonly order: readonly { which: number; at: number }[] }[] = [];
  constructor(spots: readonly { readonly x: number; readonly z: number }[]) { this.spots = spots; }

  start(from: number): void {
    const home = this.spots[from]; if (!home) return;
    this.running.push({ since: 0, next: 0, order: this.spots.map(({ x, z }, which) => ({ which, at: Math.hypot(x - home.x, z - home.z) / TUNING.touch.speed })).sort((a, b) => a.at - b.at) });
  }
  /** Whoever the light reaches now. `order` counts from the one that was touched. */
  update(dt: number): { which: number; order: number }[] {
    const reached: { which: number; order: number }[] = [];
    for (const one of this.running) { one.since += dt; for (let next = one.order[one.next]; next && next.at <= one.since; next = one.order[one.next]) { reached.push({ which: next.which, order: one.next }); one.next += 1; } }
    this.running = this.running.filter(({ next, order }) => next < order.length); return reached;
  }
}
