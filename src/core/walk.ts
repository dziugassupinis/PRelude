import { TUNING } from './tuning.ts';

export interface Body { x: number; z: number; yaw: number; pitch: number; vx: number; vz: number; /** Steps taken, as a running number. */ stride: number }
export interface Wish { /** -1 back, 1 ahead. */ readonly ahead: number; /** -1 left, 1 right. */ readonly aside: number; readonly run?: boolean }
/** Where someone may stand: takes a place and gives the nearest allowed one. */
export type Bounds = (x: number, z: number) => readonly [number, number];
export interface Spot { readonly x: number; readonly z: number }
/** How a body walks here. */
export interface Gait { readonly pace: number; readonly stride: number; readonly quickens: number }
export const newBody = (): Body => ({ x: 0, z: 0, yaw: 0, pitch: 0, vx: 0, vz: 0, stride: 0 });

/** Yaw 0 looks along -z, and turning right lowers it. */
export function look(body: Body, right: number, down: number): void {
  body.yaw -= right * TUNING.look.perPixel;
  body.pitch = Math.max(-TUNING.look.up, Math.min(TUNING.look.up, body.pitch - down * TUNING.look.perPixel));
}

/** Someone may already stand outside the bounds, for example right after a doorway. Then they are eased back in, never thrown. */
function eased(from: number, wanted: number, allowed: number, dt: number): number {
  const own = wanted - from, much = allowed - from, most = Math.sign(own) === Math.sign(much) ? Math.max(Math.abs(own), TUNING.walk.push * dt) : TUNING.walk.push * dt;
  return from + Math.max(-most, Math.min(most, much));
}

/** Moves the body and says whether a foot came down. `pace` is 1 for a walk and more for a run. */
export function step(body: Body, wish: Wish, dt: number, bounds: Bounds, pace = 1, gait: Gait = { pace: 1, ...TUNING.walk }): boolean {
  const size = Math.hypot(wish.ahead, wish.aside), scale = size > 1 ? 1 / size : 1, { quickens, stride } = gait, speed = TUNING.walk.speed * gait.pace;
  const sin = Math.sin(body.yaw), cos = Math.cos(body.yaw), ahead = wish.ahead * scale, aside = wish.aside * scale * 0.85;
  const wantX = (-sin * ahead + cos * aside) * speed * pace, wantZ = (-cos * ahead - sin * aside) * speed * pace, ease = 1 - Math.exp(-dt * quickens);
  body.vx += (wantX - body.vx) * ease; body.vz += (wantZ - body.vz) * ease;
  const toX = body.x + body.vx * dt, toZ = body.z + body.vz * dt, [inX, inZ] = bounds(toX, toZ), x = eased(body.x, toX, inX, dt), z = eased(body.z, toZ, inZ, dt), moved = Math.hypot(x - body.x, z - body.z);
  // Speed into a wall is lost, along it stays.
  if (dt > 0) { body.vx = (x - body.x) / dt; body.vz = (z - body.z) / dt; }
  body.x = x; body.z = z;
  const before = Math.floor(body.stride);
  // Whoever runs takes longer steps, not just faster ones.
  body.stride += moved / (stride * Math.max(0.6, moved / Math.max(dt, 1e-6) / speed) ** 0.7);
  return Math.floor(body.stride) > before;
}

/** Free to roam, but not to get lost: `wide` metres to both sides of the way, and through the door once it is open. */
export function wayBounds(way: { pathX(z: number): number; wide(z: number): number }, pastDoor: () => boolean, door: Spot): Bounds {
  const gap = TUNING.door.width / 2 - TUNING.walk.radius * 0.55;
  return (x, z) => {
    if (pastDoor() && Math.abs(x - door.x) < gap + 0.1 && z < door.z + 0.6) return [Math.max(door.x - gap, Math.min(door.x + gap, x)), Math.max(door.z - 1.2, z)];
    const wide = way.wide(z), middle = way.pathX(z);
    return [Math.max(middle - wide, Math.min(middle + wide, x)), Math.max(door.z + 0.42, Math.min(5, z))];
  };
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
