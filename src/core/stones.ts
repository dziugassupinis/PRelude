import { MOON, groundAt, pathX } from './moon.ts';
import { TUNING } from './tuning.ts';
import type { Body } from './walk.ts';

/** A stone that lies loose. `y` is its middle. */
export interface Stone { x: number; y: number; z: number; readonly size: number; vx: number; vy: number; vz: number; /** How far it has turned, in radians. */ turned: number; /** Around which line, as an angle on the ground. */ axis: number; moving: boolean; /** Seconds until it can be kicked again. */ rest: number }
/** A stone was hit by a foot, or came down again. */
export interface Knock { readonly which: number; readonly landed: boolean; /** 1 is a kick by someone who runs. */ readonly hard: number }

/** Always the same luck, from 0 to 1. */
const odd = (n: number): number => { const v = Math.sin(n * 127.1 + 3.7) * 43758.5453; return v - Math.floor(v); };
/** Where they lie, in metres along the way. The first ones come soon after the walls are gone. */
const ROWS = [-14, -23, -33, -44, -56, -68, -81, -97, -113, -127] as const, EACH = 7, GAP = 0.62;

/** Loose stones lie across the way in rows with small gaps, so whoever walks along it runs into one without looking for it. */
export function looseStones(): Stone[] {
  return ROWS.flatMap((row, r) => Array.from({ length: EACH }, (_, i): Stone => {
    const n = r * EACH + i, z = Math.max(MOON.door.z + 6, row + (odd(n) - 0.5) * 3.4), x = pathX(z) + (i - (EACH - 1) / 2) * GAP + (odd(n + 90) - 0.5) * 0.3, size = 0.07 + odd(n + 170) ** 2 * 0.085;
    return { x, y: groundAt(x, z) + size * 0.45, z, size, vx: 0, vy: 0, vz: 0, turned: odd(n + 40) * 6, axis: odd(n + 60) * 6, moving: false, rest: 0 };
  }));
}

/** Moves everything that flies, and lets the player's feet hit what lies in the way. */
export function moveStones(stones: readonly Stone[], body: Pick<Body, 'x' | 'z' | 'vx' | 'vz'>, dt: number): Knock[] {
  const knocks: Knock[] = [], speed = Math.hypot(body.vx, body.vz), { gravity, along, up, aside, foot, bounce } = TUNING.stones;
  for (const [which, one] of stones.entries()) {
    one.rest = Math.max(0, one.rest - dt);
    if (one.moving) {
      one.vy -= gravity * dt; one.x += one.vx * dt; one.y += one.vy * dt; one.z += one.vz * dt; one.turned += Math.hypot(one.vx, one.vz) * dt * 0.7;
      const floor = groundAt(one.x, one.z) + one.size * 0.45;
      if (one.y <= floor && one.vy < 0) { const hard = Math.min(1, -one.vy / 2.4); one.y = floor; if (-one.vy * bounce < 0.16) { one.moving = false; one.vx = one.vy = one.vz = 0; } else { one.vy *= -bounce; one.vx *= 0.6; one.vz *= 0.6; } if (hard > 0.1) knocks.push({ which, landed: true, hard }); }
    }
    const dx = one.x - body.x, dz = one.z - body.z, away = Math.hypot(dx, dz);
    if (one.rest > 0 || speed < 0.6 || away > foot + one.size || dx * body.vx + dz * body.vz <= 0 || one.y - groundAt(body.x, body.z) > 0.3) continue;
    // Forwards, and a little to the side on which the foot met it. Fast enough to be gone before the face gets there.
    const turn = Math.max(-1, Math.min(1, (dz * body.vx - dx * body.vz) / (speed * foot))) * aside + (odd(which + 300) - 0.5) * 0.3, heading = Math.atan2(body.vz, body.vx) + turn, fast = along[0] + along[1] * speed;
    Object.assign(one, { vx: Math.cos(heading) * fast, vz: Math.sin(heading) * fast, vy: up[0] + up[1] * speed, axis: heading, moving: true, rest: 0.7 }); one.y += 0.02;
    knocks.push({ which, landed: false, hard: Math.min(1, speed / 5) });
  }
  return knocks;
}
