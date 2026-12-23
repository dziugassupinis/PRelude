import { describe, expect, it } from 'vitest';
import { CHAPTERS, type ChapterId } from '../../src/core/chapters.ts';
import { Journey, type Situation } from '../../src/core/journey.ts';
import { LANDS } from '../../src/core/lands.ts';
import { Lessons } from '../../src/core/lessons.ts';
import { CRATERS, MOON, moonBounds, moonProgress, moonSky } from '../../src/core/moon.ts';
import { groundAt as ridgeAt, MOUNTAIN, SLIDE, mountainBounds, mountainProgress, mountainWeather } from '../../src/core/mountain.ts';
import { TUNING } from '../../src/core/tuning.ts';
import { newBody, step, type Bounds } from '../../src/core/walk.ts';

const far: Situation = { progress: 0, toDoor: 50, facesDoor: false, past: -50, depth: 3, backUnseen: true, nextReady: true, speed: 0 };
/** Walks from the room to the door, with the story going along. Gives the story at the end and how long it took. */
function cross(id: ChapterId, run: boolean, each: (story: number, z: number) => void = () => undefined): { story: number; seconds: number } {
  const land = LANDS[id]!, journey = new Journey(), body = newBody(), bounds: Bounds = id === 'mountain' ? mountainBounds(() => false) : moonBounds(() => false), progress = id === 'mountain' ? mountainProgress : moonProgress, { pace } = TUNING.gait[id as 'mountain' | 'moon']; body.z = -3.2;
  Object.assign(journey, { index: CHAPTERS.findIndex((one) => one.id === id), phase: 'unfolding' }); let seconds = 0;
  for (; seconds < 160 && progress(body.z) < 0.985; seconds += 1 / 60) {
    const aim = body.z - 7; body.yaw = Math.atan2(-(land.pathX(aim) - body.x), 7);
    if (journey.since > 5.3) step(body, { ahead: 1, aside: 0 }, 1 / 60, bounds, pace * (run ? TUNING.walk.run : 1 + (TUNING.walk.run - 1) * journey.hurry));
    journey.update(1 / 60, { ...far, progress: progress(body.z) }); each(journey.story, body.z);
  }
  return { story: journey.story, seconds };
}

describe.each(['mountain', 'moon'] as const)('the %s', (id) => {
  const land = LANDS[id]!;
  it('can be walked from the room to the door without a cliff', () => {
    for (let z = -8; z > land.door.z; z -= 0.5) expect(Math.abs(land.groundAt(land.pathX(z), z) - land.groundAt(land.pathX(z - 0.5), z - 0.5)) / 0.5, `at ${z}`).toBeLessThan(0.75);
  });
  it('leads straight to the door', () => { expect(Math.abs(land.pathX(land.door.z) - land.door.x)).toBeLessThan(0.3); });
  it.each([['a walker', false], ['someone who runs', true]])('takes %s to the door in good time', (_, run) => { const { seconds } = cross(id, run); expect(seconds).toBeGreaterThan(22); expect(seconds).toBeLessThan(80); });
});

describe('the mountain', () => {
  it('goes from the storm through the avalanche into a clear night', () => {
    const at = (story: number) => mountainWeather(story);
    expect(at(6).snow).toBeGreaterThan(0.9); expect(at(SLIDE.breaks - 1).snow).toBeLessThan(0.3); expect(at(SLIDE.hits + 1).white).toBeGreaterThan(0.9);
    expect(at(50)).toMatchObject({ night: 1, aurora: 1 }); expect(at(50).snow).toBeLessThan(0.01); expect(at(50).white).toBe(0);
  });
  it.each([['a walker', false], ['someone who runs', true]])('lets the avalanche pass before %s reaches the door', (_, run) => {
    let hit = 0; const { story } = cross('mountain', run, (now, z) => { if (hit === 0 && now > SLIDE.hits) hit = z; });
    expect(story).toBeGreaterThan(SLIDE.hits + 5); expect(hit).toBeGreaterThan(MOUNTAIN.door.z + 15);
  });
});

describe('the avalanche', () => {
  it('takes the slope away, but nothing under the feet', () => {
    const { groundAt, pathX } = LANDS.mountain!; for (let z = -70; z > MOUNTAIN.door.z; z -= 3) for (const side of [-5.6, -2, 0, 3, 5.6]) expect(ridgeAt(pathX(z) + side, z, true)).toBeCloseTo(groundAt(pathX(z) + side, z), 5);
    expect(ridgeAt(-60, -80, true)).toBeLessThan(MOUNTAIN.clouds); expect(ridgeAt(-60, -80)).toBeGreaterThan(20);
  });
});

describe('the moon', () => {
  it('wakes up in order: Saturn, the jellyfish, the squids, and then the way to the door', () => {
    expect(moonSky(0)).toEqual({ saturn: 0, jellies: 0, squids: 0, path: 0 });
    expect(moonSky(20).saturn).toBeGreaterThan(0.3); expect(moonSky(20).path).toBe(0); expect(moonSky(64)).toEqual({ saturn: 1, jellies: 1, squids: 1, path: 1 });
  });
  it('keeps its large craters off the way', () => { for (const [x, z, r] of CRATERS) if (r > 12) for (let at = -4; at > MOON.door.z; at -= 2) expect(Math.hypot(LANDS.moon!.pathX(at) - x, at - z)).toBeGreaterThan(r * 0.8); });
});

describe('the lessons', () => {
  const teach = (lessons: Lessons, seconds: number, journey: Journey, body = newBody(), running = false) => { for (let t = 0; t < seconds; t += 1 / 60) lessons.update(1 / 60, journey, body, running); return lessons.lesson; };
  it('shows how to walk and look in the first room, until both were tried', () => {
    const lessons = new Lessons(), journey = new Journey(), body = newBody();
    expect(teach(lessons, 0.5, journey)).toBeNull(); journey.time = 2; expect(teach(lessons, 6, journey, body)).toBe('move');
    body.vz = -TUNING.walk.speed; teach(lessons, 2, journey, body); expect(lessons.lesson).toBe('move'); body.yaw = 0.8; expect(teach(lessons, 0.1, journey, body)).toBeNull(); expect(teach(lessons, 3, journey, body)).toBeNull();
  });
  it('tells about running on the beach, once, and not to someone who already runs', () => {
    const journey = new Journey(), body = Object.assign(newBody(), { vz: -TUNING.walk.speed * TUNING.walk.run }); Object.assign(journey, { index: 1, phase: 'outside', time: 9 });
    const slow = new Lessons(); expect(teach(slow, 2, journey)).toBe('run'); expect(teach(slow, 9, journey)).toBeNull(); expect(teach(slow, 5, journey)).toBeNull();
    const fast = new Lessons(); teach(fast, 5, journey, body, true); expect(fast.lesson).toBeNull();
  });
});
