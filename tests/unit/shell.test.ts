import { describe, expect, it } from 'vitest';
import { Visit, type Surroundings } from '../../src/app/visit.ts';
import { ISLAND, groundAt, pathX } from '../../src/core/island.ts';
import type { Situation } from '../../src/core/journey.ts';
import { atFeet } from '../../src/core/reach.ts';
import { arrange, nextBar, partAt } from '../../src/core/score.ts';
import { TUNING } from '../../src/core/tuning.ts';

const far: Situation = { progress: 0, toDoor: 60, facesDoor: false, past: -60, depth: 70, backUnseen: true, nextReady: true, speed: 3 }, quiet = { ahead: 0, aside: 0 }, { longest, stops, runs } = TUNING.shell;
function onTheBeach(now: () => Situation = () => far, story = 34) {
  const around: Surroundings = { situation: now, bounds: () => (x, z) => [x, z], near: () => ({ what: 'shell', which: 0 }) }, visit = new Visit(null, around); visit.start(); Object.assign(visit.journey, { index: 1, phase: 'outside', since: 9, story });
  return { visit, journey: visit.journey, pass: (seconds: number, run = false) => { for (let t = 0; t < seconds; t += 1 / 60) visit.update(1 / 60, { ...quiet, run }); } };
}

describe('the shell', () => {
  it('lies on the seabed, a step beside the way', () => { const { x, z } = ISLAND.shell; expect(groundAt(x, z)).toBeLessThan(ISLAND.sea); expect(Math.abs(x - pathX(z))).toBeLessThan(1.8); });
  it('is found without looking down, but only in front', () => {
    const { shell } = ISLAND; expect(atFeet({ x: pathX(-71), z: -71, yaw: 0 }, shell)).toBe(true); expect(atFeet({ x: pathX(-75), z: -75, yaw: 0 }, shell)).toBe(false); expect(atFeet({ x: 0, z: -60, yaw: 0 }, shell)).toBe(false);
  });
  it('stops the story, and lets it go on afterwards', () => {
    const { visit, journey, pass } = onTheBeach(); expect(visit.within).toBe('shell'); expect(visit.touch()).toEqual([{ type: 'touched', what: 'shell', which: 0 }]);
    pass(stops + 0.1); expect(journey.still).toBe(1); const { story } = journey; pass(5); expect(journey.story).toBe(story); expect(visit.within).toBeNull();
    expect(visit.touch()).toEqual([]); pass(runs + 0.1); expect(journey.still).toBe(0); pass(1); expect(journey.story).toBeGreaterThan(story + 0.9);
  });
  it('is put down by itself, or by whoever starts to run', () => {
    const alone = onTheBeach(); alone.visit.touch(); alone.pass(longest - 0.5); expect(alone.journey.listening).toBe(true); alone.pass(0.7); expect(alone.journey.listening).toBe(false);
    const runner = onTheBeach(); runner.visit.touch(); runner.pass(2); runner.pass(0.1, true); expect(runner.journey.listening).toBe(false);
    const came = onTheBeach(); came.pass(1, true); came.visit.touch(); came.pass(2, true); expect(came.journey.listening).toBe(true);
  });
  it('holds even the wave', () => { const { visit, journey, pass } = onTheBeach(undefined, 58); expect(journey.hurry).toBe(1); visit.touch(); pass(stops + 0.1); expect(journey.hurry).toBe(0); });
  it('never keeps anyone from the door', () => {
    let now = far; const { visit, journey, pass } = onTheBeach(() => now); visit.touch(); pass(2); now = { ...far, toDoor: 2, facesDoor: true };
    expect(visit.within).toBe('door'); expect(visit.touch().map(({ type }) => type)).toEqual(['knocked', 'opening']); expect(journey.listening).toBe(false);
  });
  it('plays the piece from its beginning', () => {
    const now = { phase: 'outside', since: 20, story: 34, time: 30, opening: false }; expect(partAt('island', { ...now, listening: true })).toBe('shell'); expect(partAt('island', now)).toBe('dark'); expect(partAt('island', { ...now, listening: true, opening: true })).toBeNull();
    expect(nextBar('shell', 14)).toBe(0); expect(arrange('shell', 0, 1, 1).map(({ midi }) => midi).slice(0, 8)).toEqual([60, 64, 67, 72, 76, 67, 72, 76]);
  });
});
