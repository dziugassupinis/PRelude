import { TUNING } from './tuning.ts';
import type { Body, Spot } from './walk.ts';

/** What can be touched besides doors: a jellyfish, the shell on the seabed, and the northern lights. */
export type Touchable = 'friend' | 'shell' | 'sky';
/** Something in the air that can be touched, in metres from the threshold. */
export interface Floating extends Spot { readonly y: number }

/** The one a hand would reach: near, and close to where the player looks. `eye` is the height of the eyes. */
export function reachable(body: Pick<Body, 'x' | 'z' | 'yaw' | 'pitch'>, eye: number, all: readonly Floating[]): number | null {
  const { reach, aside } = TUNING.touch, flat = Math.cos(body.pitch), ahead = [-Math.sin(body.yaw) * flat, Math.sin(body.pitch), -Math.cos(body.yaw) * flat] as const; let best: number | null = null, least: number = aside;
  for (const [i, one] of all.entries()) {
    const dx = one.x - body.x, dy = one.y - eye, dz = one.z - body.z, away = Math.hypot(dx, dy, dz); if (away > reach || away < 0.01) continue;
    const off = Math.acos(Math.max(-1, Math.min(1, (dx * ahead[0] + dy * ahead[1] + dz * ahead[2]) / away))); if (off < least) { least = off; best = i; }
  }
  return best;
}
/** Whether something on the ground lies in front of the player. Nobody has to look down for it. */
export function atFeet(body: Pick<Body, 'x' | 'z' | 'yaw'>, spot: Spot): boolean {
  const dx = spot.x - body.x, dz = spot.z - body.z, away = Math.hypot(dx, dz), { reach, aside } = TUNING.shell;
  return away < reach && (away < 0.5 || Math.acos(Math.max(-1, Math.min(1, (-dx * Math.sin(body.yaw) - dz * Math.cos(body.yaw)) / away))) < aside);
}
