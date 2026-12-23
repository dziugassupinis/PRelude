import { TUNING } from './tuning.ts';
import type { Body } from './walk.ts';

/** Something in the air that can be touched, in metres from the threshold. */
export interface Floating { readonly x: number; readonly y: number; readonly z: number }

/** The one a hand would reach: near, and close to where the player looks. `eye` is the height of the eyes. */
export function reachable(body: Pick<Body, 'x' | 'z' | 'yaw' | 'pitch'>, eye: number, all: readonly Floating[]): number | null {
  const { reach, aside } = TUNING.touch, flat = Math.cos(body.pitch), ahead = [-Math.sin(body.yaw) * flat, Math.sin(body.pitch), -Math.cos(body.yaw) * flat] as const; let best: number | null = null, least: number = aside;
  for (const [i, one] of all.entries()) {
    const dx = one.x - body.x, dy = one.y - eye, dz = one.z - body.z, away = Math.hypot(dx, dy, dz); if (away > reach || away < 0.01) continue;
    const off = Math.acos(Math.max(-1, Math.min(1, (dx * ahead[0] + dy * ahead[1] + dz * ahead[2]) / away))); if (off < least) { least = off; best = i; }
  }
  return best;
}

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
