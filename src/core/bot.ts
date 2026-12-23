import type { Journey } from './journey.ts';
import { LANDS } from './lands.ts';
import type { Body, Wish } from './walk.ts';

/** Walks the way by itself, for measuring and for pictures. Turns no faster than a calm person. */
export function botStep(body: Body, journey: Journey, dt: number): { wish: Wish; touch: boolean } {
  const land = LANDS[journey.chapter.id], outside = journey.phase === 'outside', aimZ = body.z - 7, aimX = land && outside ? land.pathX(aimZ) : 0;
  const want = Math.atan2(-(aimX - body.x), -(aimZ - body.z)), turn = Math.max(-0.9 * dt, Math.min(0.9 * dt, want - body.yaw));
  body.yaw += turn; body.pitch += (0.02 - body.pitch) * Math.min(1, dt);
  const stop = journey.chapter.id === 'end' ? body.z < -2.4 : journey.phase !== 'outside' && journey.chapter.unfolds > 0 && body.z < -3;
  // Indoors it knocks all the time, outdoors only near the door.
  return { wish: { ahead: stop ? 0 : 1, aside: 0 }, touch: !land || body.z - land.door.z < 9 };
}
