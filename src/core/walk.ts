import { TUNING } from './tuning.ts';

export interface Body { x: number; z: number; yaw: number; pitch: number; vx: number; vz: number; /** Steps taken, as a running number. */ stride: number }
export interface Wish { /** -1 back, 1 ahead. */ readonly ahead: number; /** -1 left, 1 right. */ readonly aside: number }
/** Where someone may stand: takes a place and gives the nearest allowed one. */
export type Bounds = (x: number, z: number) => readonly [number, number];
export const newBody = (): Body => ({ x: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, stride: 0 });

/** Yaw 0 looks along -z, and turning right lowers it. */
export function look(body: Body, right: number, down: number): void {
  body.yaw -= right * TUNING.look.perPixel;
  body.pitch = Math.max(-TUNING.look.up, Math.min(TUNING.look.up, body.pitch - down * TUNING.look.perPixel));
}

/** Moves the body and says whether a foot came down. `pace` slows the walk where it should feel heavy. */
export function step(body: Body, wish: Wish, dt: number, bounds: Bounds, pace = 1): boolean {
  const size = Math.hypot(wish.ahead, wish.aside), scale = size > 1 ? 1 / size : 1, { speed, quickens, stride } = TUNING.walk;
  const sin = Math.sin(body.yaw), cos = Math.cos(body.yaw), ahead = wish.ahead * scale, aside = wish.aside * scale * 0.85;
  const wantX = (-sin * ahead + cos * aside) * speed * pace, wantZ = (-cos * ahead - sin * aside) * speed * pace, ease = 1 - Math.exp(-dt * quickens);
  body.vx += (wantX - body.vx) * ease; body.vz += (wantZ - body.vz) * ease;
  const [x, z] = bounds(body.x + body.vx * dt, body.z + body.vz * dt), moved = Math.hypot(x - body.x, z - body.z);
  // Speed into a wall is lost, along it stays.
  if (dt > 0) { body.vx = (x - body.x) / dt; body.vz = (z - body.z) / dt; }
  body.x = x; body.z = z;
  const before = Math.floor(body.stride);
  body.stride += moved / stride;
  return Math.floor(body.stride) > before;
}

/** A closed box with a doorway in its far wall. The box reaches from z = 0 to -length. */
export function roomBounds(doorOpen: () => boolean): Bounds {
  const { half, length } = TUNING.room, { radius } = TUNING.walk, gap = TUNING.door.width / 2 - radius * 0.55;
  return (x, z) => {
    const inGap = doorOpen() && Math.abs(x) < gap + 0.12 && z < -length + radius + 0.05;
    if (inGap) return [Math.max(-gap, Math.min(gap, x)), Math.max(-length - 1.2, z)];
    return [Math.max(-half + radius, Math.min(half - radius, x)), Math.max(-length + radius, Math.min(-radius, z))];
  };
}
