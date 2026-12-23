import { describe, expect, it } from 'vitest';
import { Visit, type Surroundings } from '../../src/app/visit.ts';
import type { Situation } from '../../src/core/journey.ts';
import { reachable } from '../../src/core/reach.ts';
import { Ripples } from '../../src/core/ripple.ts';
import { TUNING } from '../../src/core/tuning.ts';

const eye = TUNING.walk.eye, body = { x: 0, z: 0, yaw: 0, pitch: 0 };

describe('touching what floats', () => {
  it('reaches only what is near and in view', () => {
    expect(reachable(body, eye, [{ x: 0.4, y: 2, z: -3 }])).toBe(0);
    expect(reachable(body, eye, [{ x: 0, y: 2, z: -11 }])).toBeNull(); expect(reachable(body, eye, [{ x: 0, y: 2, z: 3 }])).toBeNull(); expect(reachable(body, eye, [{ x: 3, y: 2, z: -0.5 }])).toBeNull();
    expect(reachable({ ...body, yaw: -Math.PI / 2 }, eye, [{ x: 3, y: 2, z: -0.5 }])).toBe(0);
  });
  it('takes the one closest to the middle of the view', () => { expect(reachable(body, eye, [{ x: 1, y: 2, z: -3 }, { x: 0.1, y: 2, z: -3.6 }])).toBe(1); });
  it('runs through all of them, once each, from near to far', () => {
    const ripples = new Ripples(Array.from({ length: 20 }, (_, i) => ({ x: i % 2, z: -i * 2.5 }))), seen: number[] = []; ripples.start(8);
    expect(ripples.update(0.001)).toEqual([{ which: 8, order: 0 }]); for (let t = 0; t < 4; t += 1 / 60) seen.push(...ripples.update(1 / 60).map(({ which }) => which));
    expect(new Set(seen).size).toBe(19); expect(seen).toHaveLength(19); for (let i = 1; i < seen.length; i++) expect(Math.abs(seen[i]! - 8)).toBeGreaterThanOrEqual(Math.abs(seen[i - 1]! - 8) - 1);
    expect(ripples.update(9)).toEqual([]);
  });
});

describe('a touch', () => {
  const far: Situation = { progress: 0.8, toDoor: 30, facesDoor: false, past: -30, depth: 3, backUnseen: true, nextReady: true, speed: 0 };
  const visit = (now: Situation, friend: number | null) => { const around: Surroundings = { situation: () => now, bounds: () => (x, z) => [x, z], near: () => (friend === null ? null : { what: 'friend', which: friend }) }, one = new Visit(null, around); one.start(); Object.assign(one.journey, { index: 3, phase: 'outside' }); return one; };
  it('goes to the door first, and to an animal otherwise', () => {
    const atDoor = { ...far, toDoor: 1.5, facesDoor: true };
    expect(visit(atDoor, 4).within).toBe('door'); expect(visit(atDoor, 4).touch().map(({ type }) => type)).toEqual(['knocked', 'opening']);
    expect(visit(far, 4).within).toBe('friend'); expect(visit(far, 4).touch()).toEqual([{ type: 'touched', what: 'friend', which: 4 }]); expect(visit(far, null).touch()).toEqual([]);
  });
  it('needs a short rest between two', () => { const one = visit(far, 2); expect(one.touch()).toHaveLength(1); expect(one.touch()).toHaveLength(0); one.update(TUNING.touch.again + 0.01, { ahead: 0, aside: 0 }); expect(one.touch()).toHaveLength(1); });
  it('is explained until it was done once, or long enough', () => {
    const { lessons } = visit(far, 2); expect(lessons.offer(1, 'friend')).toBe(true); expect(lessons.offer(1, null)).toBe(false); expect(lessons.offer(TUNING.touch.shown, 'friend')).toBe(false); expect(lessons.offer(1, 'shell')).toBe(true);
    const quick = visit(far, 2); quick.touch(); expect(quick.lessons.offer(0.1, 'friend')).toBe(false);
  });
});
