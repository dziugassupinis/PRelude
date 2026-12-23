import { describe, expect, it } from 'vitest';
import { CHAPTERS } from '../../src/core/chapters.ts';
import { ISLAND, groundAt, islandBounds, islandHurry, islandProgress, islandWeather, pathX } from '../../src/core/island.ts';
import { Journey, type Situation } from '../../src/core/journey.ts';
import { TUNING } from '../../src/core/tuning.ts';
import { look, newBody, roomBounds, step } from '../../src/core/walk.ts';

const far: Situation = { progress: 0, toDoor: 50, facesDoor: false, past: -50, depth: 3, backUnseen: true, nextReady: true, speed: 0 }, atDoor: Situation = { ...far, toDoor: 1.5, facesDoor: true, past: -1.5 };
const run = (journey: Journey, seconds: number, now: Situation) => { const events = []; for (let t = 0; t < seconds; t += 1 / 60) events.push(...journey.update(1 / 60, now)); return events.map((event) => event.type); };

describe('the journey', () => {
  it('opens a door only for someone who stands at it and looks at it', () => {
    const journey = new Journey();
    expect(journey.touch(far)).toEqual([]);
    expect(journey.touch({ ...atDoor, facesDoor: false })).toEqual([]);
    expect(journey.touch(atDoor).map((event) => event.type)).toEqual(['knocked', 'opening']);
  });

  it('waits behind the door until the next world is ready', () => {
    const journey = new Journey(), loading = { ...atDoor, nextReady: false };
    expect(journey.touch(loading).map((event) => event.type)).toEqual(['knocked']);
    expect(run(journey, 5, loading)).toEqual([]);
    expect(journey.door).toBe(0);
    expect(run(journey, 1, atDoor)).toEqual(['opening']);
  });

  it('opens for a runner in time, so nobody has to stop in front of the wave', () => {
    const journey = new Journey(), speed = TUNING.walk.speed * TUNING.walk.run, { door } = ISLAND, bounds = islandBounds(() => journey.door > TUNING.door.free), body = Object.assign(newBody(), { x: door.x, z: door.z + 14 }); let seconds = 0;
    Object.assign(journey, { index: 1, phase: 'outside', sealed: true, since: 40, story: 60 });
    for (; journey.index === 1 && seconds < 9; seconds += 1 / 60) {
      step(body, { ahead: 1, aside: 0 }, 1 / 60, bounds, TUNING.walk.run); const toDoor = body.z - door.z, now = { ...far, toDoor, facesDoor: true, past: -toDoor, speed: Math.hypot(body.vx, body.vz) };
      if (toDoor < 6) journey.touch(now); journey.update(1 / 60, now);
    }
    expect(journey.index).toBe(2); expect(seconds).toBeLessThan(14 / speed + 0.35);
  });

  it('remembers a press that came a little too early, but not for long', () => {
    const soon = new Journey(), late = new Journey(); soon.touch(far); late.touch(far);
    expect(run(soon, 0.3, far)).toEqual([]); expect(run(soon, 0.3, atDoor)).toEqual(['knocked', 'opening']);
    expect(run(late, 2, far)).toEqual([]); expect(run(late, 1, atDoor)).toEqual([]);
  });

  it('never lets anyone through a door that is still shut', () => {
    const journey = new Journey();
    expect(run(journey, 1, { ...far, past: 0.5 })).toEqual([]);
  });

  it('closes the room behind the player before it comes apart', () => {
    const journey = new Journey();
    journey.touch(atDoor); run(journey, 3, atDoor);
    expect(run(journey, 0.02, { ...atDoor, past: 0.1, backUnseen: false })).toContain('crossed');
    expect(journey.chapter.id).toBe('island');
    expect(run(journey, 8, { ...far, backUnseen: false })).toEqual([]);
    expect(run(journey, 10, far)).toEqual(['sealed', 'unfolding', 'outside']);
  });

  it('tells the story faster to someone who walks ahead', () => {
    const slow = new Journey(), fast = new Journey();
    for (const journey of [slow, fast]) Object.assign(journey, { index: 1, phase: 'outside' });
    run(slow, 10, far); run(fast, 10, { ...far, progress: 0.8 });
    expect(slow.story).toBeCloseTo(10, 0);
    expect(fast.story).toBeGreaterThan(20);
  });

  it('brings the door to whoever lingers, once', () => {
    const journey = new Journey();
    Object.assign(journey, { index: 1, phase: 'outside' });
    expect(run(journey, 200, far)).toEqual(['summoned']);
  });

  it('stays under five minutes, even for someone who waits for every door', () => {
    expect(CHAPTERS.reduce((sum, { limit }) => sum + (Number.isFinite(limit) ? limit : 20), 0)).toBeLessThan(300);
  });
});

describe('walking', () => {
  const walk = (seconds: number, wish = { ahead: 1, aside: 0 }, open = false) => { const body = newBody(); body.z = -3; for (let t = 0; t < seconds; t += 1 / 60) step(body, wish, 1 / 60, roomBounds(() => open)); return body; };
  it('goes where the player looks', () => {
    const body = newBody(); body.z = -3; look(body, 1e3 * (Math.PI / 2 / (1e3 * TUNING.look.perPixel)), 0);
    for (let i = 0; i < 30; i++) step(body, { ahead: 1, aside: 0 }, 1 / 60, roomBounds(() => false));
    expect(body.x).toBeGreaterThan(0.5); expect(body.z).toBeCloseTo(-3, 5);
  });
  it('stops at the wall, and goes through the open door', () => {
    expect(walk(9).z).toBeCloseTo(-TUNING.room.length + TUNING.walk.radius, 5);
    expect(walk(9, undefined, true).z).toBeLessThan(-TUNING.room.length - 0.5);
    expect(walk(9, { ahead: 0, aside: 1 }).x).toBeCloseTo(TUNING.room.half - TUNING.walk.radius, 5);
  });
});

describe('the island', () => {
  it('can be walked from the room to the door without a cliff', () => {
    for (let z = -3; z > ISLAND.door.z; z -= 0.5) expect(Math.abs(groundAt(pathX(z), z) - groundAt(pathX(z - 0.5), z - 0.5)) / 0.5).toBeLessThan(0.6);
  });
  it('has its door on the seabed: under water at first, dry when the player gets there', () => {
    const { x, z } = ISLAND.door;
    expect(groundAt(x, z)).toBeLessThan(islandWeather(0).sea - 3);
    expect(groundAt(x, z)).toBeGreaterThan(islandWeather(36).sea + 0.5);
  });
  it.each([['a walker', false], ['someone who runs all the way', true]])('keeps %s dry, and shows them the whole wave', (_, run) => {
    const journey = new Journey(), body = newBody(); body.z = -3.2;
    Object.assign(journey, { index: 1, phase: 'unfolding' });
    for (let t = 0; t < 120 && islandProgress(body.z) < 0.99; t += 1 / 60) {
      if (journey.since > 3) step(body, { ahead: 1, aside: 0 }, 1 / 60, islandBounds(() => false), run ? TUNING.walk.run : 1 + (TUNING.walk.run - 1) * islandHurry(journey.story));
      journey.update(1 / 60, { ...far, progress: islandProgress(body.z) });
      expect(islandWeather(journey.story).sea, `at ${body.z.toFixed(0)}`).toBeLessThan(groundAt(body.x, body.z) - 0.1);
    }
    expect(islandWeather(journey.story).wave).toBeGreaterThan(0.9);
    expect(islandProgress(body.z)).toBeGreaterThan(0.98);
  });
});

describe('a body', () => {
  it('is eased through a doorway and never thrown', () => {
    const body = Object.assign(newBody(), { x: 0.4, z: -0.05, vz: -TUNING.walk.speed }), bounds = roomBounds(() => false); let last = body.z;
    for (let i = 0; i < 60; i++) { step(body, { ahead: 1, aside: 0 }, 1 / 60, bounds); expect(last - body.z).toBeLessThan(TUNING.walk.speed / 60 + 0.001); last = body.z; }
    expect(body.z).toBeLessThan(-TUNING.walk.radius);
  });

  it('is eased back in when it turns around in the doorway', () => {
    const body = Object.assign(newBody(), { z: -0.05 }), bounds = roomBounds(() => false);
    for (let i = 0; i < 30; i++) { const before = body.z; step(body, { ahead: -1, aside: 0 }, 1 / 60, bounds); expect(Math.abs(before - body.z)).toBeLessThan(0.06); }
    expect(body.z).toBeCloseTo(-TUNING.walk.radius, 1);
  });

  it('takes longer steps when it runs', () => {
    const steps = (pace: number) => { const body = newBody(); for (let i = 0; i < 300; i++) step(body, { ahead: 1, aside: 0 }, 1 / 60, (x, z) => [x, z], pace); return -body.z / body.stride; };
    expect(steps(TUNING.walk.run)).toBeGreaterThan(steps(1) * 1.2);
  });
});
