import { describe, expect, it } from 'vitest';
import { lasting, reached, Waves } from '../../src/core/aurora.ts';
import { TUNING } from '../../src/core/tuning.ts';

const { stays, fades, most, lowest } = TUNING.sky;

describe('waves in the northern lights', () => {
  it('begin where the player looks, but never below the lights', () => {
    const waves = new Waves(), up = waves.touch({ yaw: 0, pitch: 0.8 }), left = waves.touch({ yaw: Math.PI / 2, pitch: -0.1 });
    expect(up.z).toBeCloseTo(-Math.cos(0.8)); expect(up.y).toBeCloseTo(Math.sin(0.8)); expect(left.x).toBeCloseTo(-Math.cos(lowest)); expect(left.y).toBeCloseTo(Math.sin(lowest)); expect(Math.hypot(left.x, left.y, left.z)).toBeCloseTo(1);
  });
  it('cross the whole sky before their colour fades', () => { expect(reached(stays)).toBeGreaterThan(Math.PI); expect(lasting(stays)).toBe(1); expect(lasting(stays + fades)).toBe(0); });
  it('paint over each other, and the sky turns green again in the end', () => {
    const waves = new Waves(); for (let i = 0; i < most + 3; i++) { waves.touch({ yaw: 0, pitch: 0.4 }); waves.update(TUNING.touch.again); }
    expect(waves.all).toHaveLength(most); expect(waves.all.map(({ which }) => which)).toEqual([3, 4, 5, 6, 7, 8]); expect(waves.all[0]!.since).toBeGreaterThan(waves.all.at(-1)!.since);
    waves.update(stays + fades); expect(waves.all).toHaveLength(0);
  });
});
