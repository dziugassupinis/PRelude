/** The moon: directs the drifting walls, Saturn, the squids, the jellyfish and the last door along the story. */
import * as THREE from 'three/webgpu';
import { MOON, groundAt, moonBounds, moonProgress, moonSky, pathX } from '../../../core/moon.ts';
import { mix, smooth } from '../../../core/noise.ts';
import { reachable } from '../../../core/reach.ts';
import { TUNING } from '../../../core/tuning.ts';
import { roomBounds } from '../../../core/walk.ts';
import { buildDoor } from '../door.ts';
import { workOut } from '../ground/shape.ts';
import { lead, lingering } from '../guide.ts';
import { model, surfaceLater } from '../load.ts';
import type { Place } from '../places.ts';
import { release } from '../release.ts';
import { buildRoom } from '../room.ts';
import type { Loan } from '../stage.ts';
import { GLOWS, buildMoonAir } from './air.ts';
import { buildDust } from './dust.ts';
import { buildJellies } from './jellies.ts';
import { buildLoose } from './loose.ts';
import { buildRocks } from './rocks.ts';
import { buildDeepSky } from './sky.ts';
import { buildSquids } from './squids.ts';

const { length, height, half } = TUNING.room;
/** Nothing is torn here. The walls let go and drift off, each in its own direction: when, how fast, and how they turn. */
const ADRIFT = {
  roof: { at: 0.5, middle: [0, height, -length / 2], way: [0.1, 0.42, -0.06], turn: [0.05, 0.02, 0.07] }, far: { at: 1.1, middle: [0, height / 2, -length], way: [0.05, 0.5, -0.5], turn: [0.13, 0.02, -0.03] },
  left: { at: 1.5, middle: [-half, height / 2, -length / 2], way: [-0.46, 0.2, -0.08], turn: [0.02, -0.03, 0.09] }, right: { at: 1.9, middle: [half, height / 2, -length / 2], way: [0.44, 0.24, 0.04], turn: [-0.03, 0.04, -0.08] }, back: { at: 2.3, middle: [0, height / 2, 0], way: [-0.04, 0.22, 0.5], turn: [-0.1, 0.02, 0.03] },
} as const;
/** By now there is room to walk under the last wall. */
const FREE = 4.8;

export async function buildMoon({ walls, floor, bounce, portal, wisp, halo, breath, lumps }: Loan): Promise<Place> {
  const wide = surfaceLater('moon/moon_03', [128, 126, 122, 255]), near = surfaceLater('moon/moon_dusted_05', [128, 126, 122, 255]), pits = surfaceLater('moon/moon_meteor_01', [128, 126, 122, 255]);
  const [shape, boulder, ...scans] = await Promise.all([workOut('moon'), model('island/coast_rocks_05'), model('moon/moon_rock_03'), model('moon/moon_rock_05'), model('moon/moon_rock_07')]);
  await breath();
  const air = buildMoonAir(lumps, shape, wisp), sky = buildDeepSky(lumps); await breath();
  const rocks = buildRocks(air, scans), dust = buildDust(air, shape, { wide, near, pits }, rocks), loose = buildLoose(air, rocks); await breath();
  const squids = buildSquids(air), jellies = buildJellies(air); await breath();
  const room = buildRoom({ walls, floor, bounce, portal, skylight: air.sky, lamps: air.lamps }, { door: false }), door = buildDoor({ wood: floor, portal, lamps: air.lamps, skylight: air.sky }, { alone: true });

  const object = new THREE.Group(), outside = new THREE.Group(), doorAt = new THREE.Vector3(MOON.door.x, groundAt(MOON.door.x, MOON.door.z) + 0.05, MOON.door.z); object.name = 'moon'; door.object.position.copy(doorAt); air.dusted(boulder);
  for (const [x, z, sink, turn, size] of [[-7.6, -14, 0.6, 1, 1.5], [8.6, -21, 0.62, 2.2, 1.1], [15, -39, 0.6, 4.4, 3.4], [-10.5, -44, 0.62, 0.3, 1.7], [9.5, -57, 0.62, 5.6, 1.3], [-12, -66, 0.6, 3, 2.6], [18, -88, 0.6, 4, 4.2], [-9.4, -96, 0.62, 5, 1.5], [10.2, -112, 0.62, 0.4, 1.9], [-12.6, -127, 0.62, 2.6, 2.2], [7.2, -139, 0.62, 1.5, 1.4], [-30, -30, 0.6, 2, 5], [34, -140, 0.6, 0.9, 6]] as const) { const one = boulder.clone(); one.position.set(x, groundAt(x, z) - sink * size, z); one.rotation.y = turn; one.scale.setScalar(size); outside.add(one); }
  outside.add(sky.object, dust.object, loose.object, squids.object, jellies.object, door.object); object.add(room.object, outside);

  const { slabs } = room, adrift = { roof: slabs.roof, far: slabs.far, left: slabs.left, right: slabs.right, back: slabs.backShut }, homes = new Map(Object.entries(adrift).map(([name, one]) => [name, one.position.clone()]));
  const pivot = new THREE.Vector3(), turned = new THREE.Quaternion(), angles = new THREE.Euler(), eyes = new THREE.Vector3(), light = new THREE.Vector3(0, 1.5, -4.1), told = new Set<string>();
  const surfaceAt = (x: number, z: number): number => (Math.abs(x) < half + 0.1 && z < 0.1 && z > -length - 0.1 ? 0 : groundAt(x, z));
  let idle = 0, last = -1, shake = 0;
  /** A slab lets go with a soft jolt, and nothing ever stops it. */
  function drift(name: keyof typeof adrift, since: number): boolean {
    const slab = adrift[name], how = ADRIFT[name], t = Math.max(0, since - how.at), home = homes.get(name)!; slab.visible = t < 55;
    // It gathers speed for five seconds, then keeps it.
    const gone = t < 5 ? t * t * 0.2 : 5 + (t - 5) * 2, spun = gone * 0.5; pivot.fromArray(how.middle); turned.setFromEuler(angles.set(how.turn[0] * spun, how.turn[1] * spun, how.turn[2] * spun));
    slab.quaternion.copy(turned); slab.position.copy(home).sub(pivot).applyQuaternion(turned).add(pivot); slab.position.x += how.way[0] * gone; slab.position.y += how.way[1] * gone; slab.position.z += how.way[2] * gone; return t > 0;
  }
  /** The nearest and brightest creatures light the ground. Each fades out before another takes its place. */
  const lamps = [...jellies.all.map((one) => ({ at: one.now, tint: one.tint, power: () => one.glow * 2.6 })), ...squids.all.map(({ mesh, u, tint }) => ({ at: mesh.position, tint, power: () => (mesh.visible ? (u.power.value as number) * 95 : 0) }))].map((one) => ({ ...one, score: 0 }));
  function shine(x: number, y: number, z: number): void {
    for (const one of lamps) one.score = one.power() / ((one.at.x - x) ** 2 + (one.at.y - y) ** 2 + (one.at.z - z) ** 2 + 6);
    lamps.sort((a, b) => b.score - a.score); const least = lamps[GLOWS]!.score;
    for (let i = 0; i < GLOWS; i++) { const one = lamps[i]!, much = one.score > 0 ? 1 - least / one.score : 0; air.places[i]!.set(one.at.x, one.at.y, one.at.z, one.power() * Math.min(1, much * 2)); air.tints[i]!.set(one.tint[0], one.tint[1], one.tint[2], 0); }
  }

  return {
    id: 'moon', object, room, outside, lights: [air.sun, air.sun.target], door, doorAt, spring: 2.6,
    ground: (x, z) => (surfaceAt(x, z) === 0 ? 'wood' : 'dust'),
    bounds: ({ phase, since, door: open }) => (phase === 'inside' || (phase === 'unfolding' && since < FREE) ? roomBounds(() => false) : moonBounds(() => open > TUNING.door.free, doorAt)),
    height: surfaceAt, progress: (_, z) => moonProgress(z),
    update({ dt, journey, body, camera, origin, tell }, mood) {
      const { story, since, phase } = journey, now = moonSky(story), opened = phase !== 'inside', eye = surfaceAt(body.x, body.z) + TUNING.walk.eye, open = opened ? smooth(0.6, 3.4, since) : 0, jumped = Math.abs(story - last) > 1; last = story;
      air.u.clock.value += dt; sky.u.clock.value += dt; (air.u.origin.value as THREE.Vector3).copy(origin);
      sky.rise(now.saturn); sky.update(camera.position); squids.update(dt, now.squids, jumped); const reached = jellies.update(dt, now, jumped, body); shine(body.x, eye, body.z - 5);

      // Hard sun from the right, and Saturn, whose light is wide and golden.
      const golden = now.saturn, { u } = air.sky; air.sun.intensity = 3.1 * open; air.sun.shadow.autoUpdate = opened; air.follow(origin.x + body.x - Math.sin(body.yaw) * 7, origin.y + eye - 1.6, origin.z + body.z - Math.cos(body.yaw) * 7);
      (u.from.value as THREE.Vector3).copy(sky.u.saturn.value as THREE.Vector3); (u.glow.value as THREE.Color).setRGB(0.15, 0.112, 0.07).multiplyScalar(golden); (u.high.value as THREE.Color).setRGB(0.009, 0.011, 0.017); (u.side.value as THREE.Color).setRGB(0.011 + 0.013 * golden, 0.012 + 0.009 * golden, 0.017 + 0.004 * golden); (u.low.value as THREE.Color).setRGB(0.03, 0.028, 0.026);

      room.u.open.value = open;
      if (opened) { if (!told.has('tremble')) { told.add('tremble'); tell({ kind: 'adrift' }); } for (const name of Object.keys(adrift) as (keyof typeof adrift)[]) if (drift(name, since) && !told.has(name)) { told.add(name); shake = 0.22; } }
      // Each squid calls from far away, above the player, and once more when it leaves. A jellyfish rings when it finds its place.
      const sideOf = (at: { readonly x: number; readonly z: number }) => { const dx = at.x - body.x, dz = at.z - body.z; return (dx * Math.cos(body.yaw) - dz * Math.sin(body.yaw)) / (Math.hypot(dx, dz) + 0.01); };
      if (!jumped && phase === 'outside') {
        for (const [i, one] of squids.all.entries()) for (const when of [0.06, 0.4, 0.74]) { const name = `call ${i} ${when}`; if (now.squids > one.late + when * 0.8 && !told.has(name)) { told.add(name); tell({ kind: 'call', far: one.mesh.position.distanceTo(eyes.set(body.x, eye, body.z)), side: sideOf(one.mesh.position) * 0.7, size: one.size / 1.5 }); } }
        for (const [i, one] of jellies.all.entries()) if (one.lined > 0.97 && !told.has(`chime ${i}`)) { told.add(`chime ${i}`); if (i % 2 === 0) tell({ kind: 'chime', side: sideOf(one.now) * 0.8, which: i / 2, loud: 0.4 }); }
      }
      for (const { which, order } of reached) tell({ kind: 'chime', side: sideOf(jellies.all[which]!.now) * 0.8, which: order, loud: order === 0 ? 1 : 0.42 - order * 0.004 });
      if (phase === 'outside') for (const { which, hard, landed } of loose.update(dt, body)) { const one = loose.stones[which]!; tell({ kind: 'knock', side: sideOf(one) * 0.6, far: Math.hypot(one.x - body.x, one.z - body.z), hard, landed }); }
      shake *= Math.exp(-dt * 2.6); dust.float(opened ? since : 0);

      idle = lingering(idle, dt, Math.hypot(body.vx, body.vz), phase === 'outside');
      let shown = 1; if (!opened || since < 2.4) light.set(0, 1.5 + 0.5 * smooth(0, 2.4, opened ? since : 0), -4.1); else shown = lead(light, body, doorAt, { pathX, heightAt: surfaceAt, far: Math.max(3.4, 9.5 - Math.max(0, idle - 3) * 0.7), summoned: journey.summoned, clock: air.u.clock.value as number });
      wisp.intensity = 7 * mix(1, 0.75, open) * mix(0.15, 1, shown); room.u.orb.value = 9 * (1 - smooth(1.2, 3.2, opened ? since : 0)); room.u.fill.value = 0.02 * (1 - open); halo.value = mix(1, 0.75, open); door.u.strip.value = 1 + (1 - shown) * 1.6;
      Object.assign(mood, { exposure: mix(1.05, 1.3, open), adapts: 2, rain: 0, grade: 0.05, wisp: light, hurry: 1, shake, white: 0, frost: 0 });
    },
    step(body, left) { if (surfaceAt(body.x, body.z) !== 0) dust.press(body.x, body.z, body.yaw, left, groundAt); },
    near(body) { const which = reachable(body, surfaceAt(body.x, body.z) + TUNING.walk.eye, jellies.all.map(({ now }) => now)); return which === null ? null : { what: 'friend', which }; },
    touched(which) { jellies.touch(which); },
    summon(body) { const z = Math.max(MOON.door.z, body.z - 5.5); doorAt.set(body.x, groundAt(body.x, z) + 0.05, z); door.object.position.copy(doorAt); },
    dispose() { air.sun.intensity = 0; air.sun.shadow.autoUpdate = false; release(object, [wide, near, pits].flatMap(({ colour, normal, arh }) => [colour, normal, arh])); },
  };
}
