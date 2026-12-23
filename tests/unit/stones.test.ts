import { describe, expect, it } from 'vitest';
import { groundAt, moonBounds, pathX } from '../../src/core/moon.ts';
import { looseStones, moveStones } from '../../src/core/stones.ts';
import { TUNING } from '../../src/core/tuning.ts';

const DT = 1 / 60, still = { x: 0, z: 40, vx: 0, vz: 0 };
/** Walks along the way, some metres beside its middle, and counts what the feet hit. */
function walk(aside: number, speed: number): number {
  const stones = looseStones(); let hits = 0;
  for (let z = -8; z > -130; z -= speed * DT) hits += moveStones(stones, { x: pathX(z) + aside, z, vx: (pathX(z - 0.1) - pathX(z)) * 10 * speed, vz: -speed }, DT).filter(({ landed }) => !landed).length;
  return hits;
}

describe('loose stones', () => {
  it('lie on the ground, where people walk', () => { const inside = moonBounds(() => false); for (const { x, y, z, size } of looseStones()) { expect(y - groundAt(x, z)).toBeCloseTo(size * 0.45); expect(inside(x, z)).toEqual([x, z]); } });
  it('are hit by nearly everyone, wherever they walk on the way', () => { for (const speed of [TUNING.walk.speed, TUNING.walk.speed * TUNING.walk.run]) for (const aside of [-1.6, -1, -0.5, 0, 0.5, 1, 1.6]) expect(walk(aside, speed), `${aside} m aside at ${speed} m/s`).toBeGreaterThanOrEqual(3); });
  it('fly long and slowly, ahead of whoever kicked them, and come to rest', () => {
    const stones = looseStones().slice(3, 4), one = stones[0]!, body = { x: one.x, z: one.z + 0.38, vx: 0, vz: -3.1 }, start = one.z; expect(moveStones(stones, body, DT)).toHaveLength(1);
    let first = 0, high = 0, nearest = 99; for (let t = 0; t < 40 && one.moving; t += DT) { body.z -= 3.1 * DT; const down = moveStones(stones, first ? still : body, DT).some(({ landed }) => landed); if (down && !first) first = t; const up = one.y - groundAt(one.x, one.z); high = Math.max(high, up); if (up > 1.1 && !first) nearest = Math.min(nearest, Math.hypot(one.x - body.x, one.z - body.z)); }
    expect(first).toBeGreaterThan(6); expect(high).toBeGreaterThan(2.5); expect(start - one.z).toBeGreaterThan(20); expect(one.moving).toBe(false);
    // Never in front of someone's face.
    expect(nearest).toBeGreaterThan(1.2);
  });
  it('stay where they are while nobody comes', () => { const stones = looseStones(), before = structuredClone(stones); for (let i = 0; i < 100; i++) expect(moveStones(stones, still, DT)).toEqual([]); expect(stones).toEqual(before); });
});
