/** The mountain: directs frost, wind, snow, avalanche, night and door along the story. */
import * as THREE from 'three/webgpu';
import { MOUNTAIN, SLIDE, groundAt, mountainBounds, mountainProgress, mountainWeather, pathX } from '../../../core/mountain.ts';
import { mix, smooth } from '../../../core/noise.ts';
import { Waves } from '../../../core/aurora.ts';
import { TUNING } from '../../../core/tuning.ts';
import { roomBounds } from '../../../core/walk.ts';
import { buildDoor } from '../door.ts';
import { workOut, workOutPeaks } from '../ground/shape.ts';
import { lead, lingering } from '../guide.ts';
import { model, pictureLater, surfaceLater } from '../load.ts';
import type { Place } from '../places.ts';
import { release } from '../release.ts';
import { buildRoom } from '../room.ts';
import type { Loan } from '../stage.ts';
import { buildMountainAir } from './air.ts';
import { buildFlakes } from './flakes.ts';
import { buildHeavens } from './heavens.ts';
import { buildSnow, buildVault } from './snow.ts';

const { length, height, half } = TUNING.room;
/**
 * The wind comes from the left. It takes the roof first, then one wall after the other. Seconds, the edge that holds longest, the way it bends, and how far it drifts to the back.
 * Nothing may pass through the player: the walls ahead and behind swing outwards, and the left one flips up around its top edge and flies off over everyone's head.
 */
const TORN = { roof: { at: 1.5, pivot: [half, height, -length / 2], axis: [0, 0, -1], drift: 2.2, side: 0.2 }, right: { at: 2.3, pivot: [half, 0, 0], axis: [0, 0, -1], drift: 2.2, side: 0.9 }, far: { at: 2.75, pivot: [half, 0, -length], axis: [-0.5, -1, 0], drift: -2.2, side: 0.4 }, left: { at: 3.15, pivot: [-half, height, 0], axis: [0.1, 0, -1], drift: 2.2, side: -0.7 }, back: { at: 3.5, pivot: [half, 0, 0], axis: [0.6, 1, 0], drift: 2.2, side: 0.3 } } as const;
/** Nobody may leave before the last wall is gone. */
const FREE = 4.1;

export async function buildMountain({ walls, floor, bounce, portal, wisp, halo, breath, lumps }: Loan): Promise<Place> {
  const snowy = { snow: surfaceLater('mountain/snow_02', [226, 231, 240, 255]), rock: surfaceLater('mountain/rock_face_03', [128, 110, 90, 255]) }, disc = pictureLater('mountain/moon_nasa.webp', [120, 120, 118, 255], true);
  const [shape, later, ring, cliff, boulder] = await Promise.all([workOut('mountain'), workOut('mountain', true), workOutPeaks(), model('island/coastal_cliff_04'), model('island/coast_rocks_05')]);
  await breath();
  const heavens = buildHeavens(lumps, disc), air = buildMountainAir(lumps, shape, wisp, heavens); await breath();
  const snow = buildSnow(air, shape, later, ring, snowy), vault = buildVault(air); await breath();
  const flakes = buildFlakes(air); await breath();
  const room = buildRoom({ walls, floor, bounce, portal, skylight: air.sky, lamps: air.lamps, frosty: true }, { door: false }), door = buildDoor({ wood: floor, portal, lamps: air.lamps, skylight: air.sky }, { alone: true });

  const object = new THREE.Group(), outside = new THREE.Group(), doorAt = new THREE.Vector3(MOUNTAIN.door.x, groundAt(MOUNTAIN.door.x, MOUNTAIN.door.z) + 0.05, MOUNTAIN.door.z); object.name = 'mountain'; door.object.position.copy(doorAt);
  /** What only stands in the storm. */ const storm: THREE.Object3D[] = [];
  for (const one of [cliff, boulder]) air.snowed(one);
  const put = (what: THREE.Object3D, x: number, z: number, sink: number, turn: number, size: number) => { what.position.set(x, groundAt(x, z) - sink * size, z); what.rotation.y = turn; what.scale.setScalar(size); outside.add(what); };
  for (const [which, x, z, sink, turn, size] of [[cliff, -40, -16, 8, 1.9, 1.8], [cliff, 27, -30, 11, -1.4, 1.4], [boulder, -7.4, -11, 0.62, 1, 1.7], [boulder, 7.6, -37, 0.62, 2, 1.5], [boulder, -9.4, -30, 0.62, 4.4, 2.6], [boulder, -8.6, -57, 0.62, 0.3, 2.1], [boulder, 7.2, -66, 0.62, 5.6, 1.6], [boulder, -7.4, -86, 0.62, 3, 2.2], [boulder, 7.9, -99, 0.62, 4, 1.8], [boulder, -3.2, -118, 0.62, 5, 1.2], [boulder, 9.2, -124, 0.62, 0.4, 2], [boulder, -2.6, -137, 0.62, 2.6, 1.5], [boulder, 7.8, -138, 0.62, 1.5, 1.7]] as const) { const one = which.clone(); put(one, x, z, sink, turn, size); if (which === cliff) storm.push(one); }
  outside.add(vault.object, snow.object, flakes.object, door.object); object.add(room.object, outside);

  const { slabs } = room, torn = { roof: slabs.roof, right: slabs.right, far: slabs.far, left: slabs.left, back: slabs.backShut }, homes = new Map(Object.entries(torn).map(([name, one]) => [name, one.position.clone()]));
  const pivot = new THREE.Vector3(), axis = new THREE.Vector3(), bent = new THREE.Quaternion(), tumble = new THREE.Quaternion(), wild = new THREE.Vector3(0.5, 0.3, 0.8).normalize(), light = new THREE.Vector3(0, 1.5, -4.1), told = new Set<string>(), high = new THREE.Color(), low = new THREE.Color();
  const surfaceAt = (x: number, z: number): number => (Math.abs(x) < half + 0.1 && z < 0.1 && z > -length - 0.1 ? 0 : groundAt(x, z));
  let shake = 0, idle = 0, painted = false, lights = 0, sung = 0; const waves = new Waves(); /** How many run right now. For tests. */ object.userData.waves = () => waves.all.length;
  const paint = (colour: { value: unknown }, day: number, night: readonly [number, number, number], dayColour: readonly [number, number, number]) => { (colour.value as THREE.Color).copy(high.setRGB(...dayColour)).multiplyScalar(day).add(low.setRGB(...night)); };

  /** Bends a slab around the edge that holds it, until that gives way too and the wind has it. */
  function tear(name: keyof typeof torn, since: number, calm: boolean): boolean {
    const slab = torn[name], how = TORN[name], t = since - how.at, home = homes.get(name)!; slab.visible = t < 2.6; if (!slab.visible) return true;
    const rattle = calm ? 0 : Math.sin(since * 71 + how.at * 9) * 0.004 * smooth(how.at - 1.1, how.at, since), flown = Math.max(0, t - 0.32), angle = rattle + (t > 0 ? 3.4 * Math.min(t, 0.5) ** 2 + 2.4 * Math.max(0, t - 0.5) : 0);
    pivot.fromArray(how.pivot); bent.setFromAxisAngle(axis.fromArray(how.axis).normalize(), angle).multiply(tumble.setFromAxisAngle(wild, flown * flown * 1.1));
    slab.quaternion.copy(bent); slab.position.copy(home).sub(pivot).applyQuaternion(bent).add(pivot); slab.position.x += flown ** 1.8 * 12; slab.position.y += flown ** 1.5 * (name === 'roof' ? 3.6 : 4.8); slab.position.z += flown ** 1.8 * how.drift;
    return t > 0;
  }

  return {
    id: 'mountain', object, room, outside, lights: [air.moon, air.moon.target], door, doorAt,
    ground: (x, z) => (surfaceAt(x, z) === 0 ? 'wood' : 'snow'),
    bounds: ({ phase, since, door: open }) => (phase === 'inside' || (phase === 'unfolding' && since < FREE) ? roomBounds(() => false) : mountainBounds(() => open > TUNING.door.free, doorAt)),
    height: surfaceAt, progress: (_, z) => mountainProgress(z),
    update({ dt, journey, body, camera, origin, calm, tell }, mood) {
      const { story, since, phase, time } = journey, now = mountainWeather(story), opened = phase !== 'inside', { u } = air, night = now.night > 0.5, eye = surfaceAt(body.x, body.z) + TUNING.walk.eye;
      const inside = opened ? smooth(1.4, 3, since) : 0;
      u.clock.value += dt; heavens.u.clock.value += dt; (u.origin.value as THREE.Vector3).copy(origin); u.snow.value = now.snow; u.wind.value = now.wind; u.haze.value = now.haze * mix(0.05, 1, inside); u.night.value = Number(night); heavens.u.aurora.value = now.aurora * (0.86 + 0.14 * Math.sin((u.clock.value as number) * 0.37));
      // The clouds are still close when the white clears, then they sink.
      (heavens.u.eye.value as THREE.Vector3).set(body.x, eye - MOUNTAIN.clouds - 9 * (1 - smooth(SLIDE.hits + 2, SLIDE.hits + 13, story)), body.z);

      // Each touch of the sky sends a wave of colour through the northern lights.
      lights = phase === 'outside' ? now.aurora : 0; waves.update(dt); heavens.waves(waves.all, calm); for (const { which, x, z } of waves.all) if (which >= sung) { sung = which + 1; tell({ kind: 'aurora', which, side: x * Math.cos(body.yaw) - z * Math.sin(body.yaw) }); }
      const { r, g, b } = heavens.u.tint.value as THREE.Color;

      // Light: grey from everywhere in the storm, then the moon, the snow and the northern lights.
      const day = night ? 0 : mix(1, 0.62, smooth(SLIDE.lull, SLIDE.lull + 5, story)), green = now.aurora * Number(night), dark = Number(night);
      paint(air.sky.u.high, day, [0.013 * dark + 0.26 * r * green, 0.024 * dark + 0.26 * g * green, 0.056 * dark + 0.26 * b * green], [0.36, 0.44, 0.55]); paint(air.sky.u.side, day, [0.024 * dark + 0.1 * (r - 0.02) * green, 0.041 * dark + 0.1 * g * green, 0.08 * dark + 0.11 * b * green], [0.2, 0.26, 0.35]); paint(air.sky.u.low, day, [0.026 * dark, 0.04 * dark + 0.012 * green, 0.075 * dark], [0.3, 0.35, 0.42]); paint(air.sky.u.glow, 0, [0.05 * dark, 0.062 * dark, 0.08 * dark], [0.62, 0.64, 0.66]);
      /* In the storm the clouds are a little brighter on one side, or the snow would have no shape. */ if (night) (air.sky.u.from.value as THREE.Vector3).copy(heavens.u.moonAt.value as THREE.Vector3); else (air.sky.u.from.value as THREE.Vector3).set(0.8, 0.42, -0.35).normalize(); (u.upper.value as THREE.Color).setRGB(0.55, 0.62, 0.71).multiplyScalar(day); (u.lower.value as THREE.Color).setRGB(0.33, 0.38, 0.45).multiplyScalar(day);
      air.moon.intensity = dark * 3.3; air.moon.shadow.autoUpdate = night; air.follow(origin.x + body.x - Math.sin(body.yaw) * 7, origin.y + eye - 1.6, origin.z + body.z - Math.cos(body.yaw) * 7);

      // The room: ice grows while the walls still stand, then the wind takes them.
      room.u.frost.value = smooth(0.2, 3.2, time) * 0.62 + 0.75 * smooth(0, 3.2, opened ? since : 0); room.u.open.value = opened ? smooth(1.4, 2.3, since) : 0;
      if (opened) {
        if (!told.has('tremble')) { told.add('tremble'); tell({ kind: 'freeze' }); }
        for (const name of Object.keys(torn) as (keyof typeof torn)[]) if (tear(name, since, calm) && !told.has(name)) { told.add(name); shake = Math.max(shake, 0.9); tell({ kind: 'rip', side: TORN[name].side, heavy: name === 'roof' ? 1.2 : 0.85 }); }
      }
      if (story > SLIDE.breaks && !told.has('crack')) { told.add('crack'); shake = 0.7; tell({ kind: 'crack', side: -0.7 }); }
      shake *= Math.exp(-dt * 3.4);
      // In the thick of the storm a footprint is gone after some twenty seconds, under the avalanche at once.
      snow.fill(dt * (now.snow * 0.05 + now.white * 2));
      flakes.update(dt, body, camera, opened ? 1 : smooth(1, 3, time));
      // Slowly at first, then faster and faster.
      const k = now.slide ** 1.12; u.sliding.value = Number(now.slide > 0 && story < SLIDE.hits + 0.9); if (now.slide <= 0) { u.aim.value = body.z - 16; u.level.value = eye + 3; } u.front.value = -205 + k * 222; u.size.value = 19 + 8 * k; vault.update(camera.position); snow.turn(night); for (const one of storm) one.visible = !night;

      // The light keeps close in the storm. In the clear night it goes further ahead.
      idle = lingering(idle, dt, Math.hypot(body.vx, body.vz), phase === 'outside'); const far = mix(mix(5.6, 9, smooth(SLIDE.lull, SLIDE.lull + 4, story)), 10.5, now.night);
      let shown = 1; if (!opened || since < 2) light.set(0, 1.5, -4.1); else shown = lead(light, body, doorAt, { pathX, heightAt: surfaceAt, far: Math.max(3.2, far - Math.max(0, idle - 3) * 0.7), summoned: journey.summoned, clock: u.clock.value as number });
      wisp.intensity = 7 * mix(1, 0.6, inside) * mix(0.15, 1, shown); room.u.orb.value = 9 * (1 - smooth(1.3, 2.4, opened ? since : 0)); room.u.fill.value = 0.02 * (1 - (room.u.open.value as number)); halo.value = mix(1, night ? 0.5 : 1.25, inside); door.u.strip.value = 1 + (1 - shown) * 1.6;

      const roar = smooth(0.12, 1, now.slide) ** 1.6 * (1 - smooth(SLIDE.hits + 0.5, SLIDE.hits + 3, story));
      Object.assign(mood, { corners: night || story < SLIDE.breaks,
        exposure: !opened ? 1.05 : night ? 1.55 : mix(mix(1.05, 0.88, inside), 1.12, smooth(SLIDE.lull, SLIDE.lull + 5, story)), adapts: night ? 3 : 1.4, rain: 0, grade: night ? 0.25 : mix(0.2, 0.75, inside), wisp: light, hurry: opened && since < 6 ? 2.4 : 1.3, white: now.white, frost: calm ? 0 : (opened ? smooth(1.8, 5, since) : 0) * mix(0.16, 0.85, now.snow) * (1 - 0.75 * now.night),
        sudden: now.white * (1 - now.white) * 2, shake: shake + roar * 0.95 + (opened && since < 5 ? 0.34 * smooth(0.2, 1.4, since) * (1 - smooth(3.6, 5, since)) : 0) + now.snow * 0.05 * inside,
      });
    },
    prepare(gpu, { dt, journey }) {
      const { story } = journey; air.powder.work(gpu, dt, journey.chapter.id === 'mountain' && story < SLIDE.hits + 0.9 ? mountainWeather(story).slide : 0, air.u.front.value as number);
      if (!painted || (journey.chapter.id === 'mountain' && journey.story > SLIDE.breaks)) { heavens.update(gpu, !painted); painted = true; }
    },
    lighten(gpu) { air.powder.lighten(gpu); },
    step(body, left) { if (surfaceAt(body.x, body.z) !== 0) snow.press(body.x, body.z, body.yaw, left, groundAt); },
    near: ({ pitch }) => (lights > TUNING.sky.from && pitch > TUNING.sky.down ? { what: 'sky', which: 0 } : null),
    touched(_, body) { waves.touch(body); },
    summon(body) { const z = Math.max(MOUNTAIN.door.z, body.z - 5.5); doorAt.set(body.x, groundAt(body.x, z) + 0.05, z); door.object.position.copy(doorAt); },
    sun: () => ({ direction: heavens.u.moonAt.value as THREE.Vector3, power: (air.u.night.value as number) * 0.35 }),
    dispose() { air.moon.intensity = 0; air.moon.shadow.autoUpdate = false; release(object, [snowy.snow, snowy.rock].flatMap(({ colour, normal, arh }) => [colour, normal, arh])); },
  };
}
