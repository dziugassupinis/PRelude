import { pathX } from './island.ts';
import type { Journey } from './journey.ts';
import type { Body, Wish } from './walk.ts';

/** Walks the way by itself, for measuring and for pictures. Turns no faster than a calm person. */
export function botStep(body: Body, journey: Journey, dt: number): { wish: Wish; touch: boolean } {
  const island = journey.chapter.id === 'island', outside = journey.phase === 'outside', aimZ = body.z - 7, aimX = island && outside ? pathX(aimZ) : 0;
  const want = Math.atan2(-(aimX - body.x), -(aimZ - body.z)), turn = Math.max(-0.9 * dt, Math.min(0.9 * dt, want - body.yaw));
  body.yaw += turn; body.pitch += (0.02 - body.pitch) * Math.min(1, dt);
  const stop = journey.chapter.id === 'end' ? body.z < -2.4 : journey.phase !== 'outside' && journey.chapter.unfolds > 0 && body.z < -3;
  return { wish: { ahead: stop ? 0 : 1, aside: 0 }, touch: true };
}
