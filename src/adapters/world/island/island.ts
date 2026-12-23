/** The island: directs walls, light, weather, sea and door along the story. */
import * as THREE from 'three/webgpu';
import { ISLAND, groundAt, islandBounds, islandProgress, islandWeather, pathX } from '../../../core/island.ts';
import { mix, smooth } from '../../../core/noise.ts';
import { TUNING } from '../../../core/tuning.ts';
import { atFeet } from '../../../core/reach.ts';
import { roomBounds } from '../../../core/walk.ts';
import { buildDoor } from '../door.ts';
import { model, surface } from '../load.ts';
import type { Moment, Place } from '../places.ts';
import { release } from '../release.ts';
import { buildRoom } from '../room.ts';
import { buildSkylight } from '../skylight.ts';
import type { Loan } from '../stage.ts';
import { buildAir } from './air.ts';
import { buildDome } from './dome.ts';
import { buildDuneGrass, buildPalms } from './palms.ts';
import { buildSand } from './sand.ts';
import { buildSea, calmed } from './sea.ts';
import { buildShore } from './shore.ts';
import { fromAbove } from './above.ts';
import { buildShell } from './shell.ts';
import { workOut } from '../ground/shape.ts';
import { lead, lingering } from '../guide.ts';
import { buildWaves } from './waves.ts';
import { wall } from '../mirror.ts';
import { buildWeather } from './weather.ts';

const { length, height, half } = TUNING.room;
/** When each wall begins to fall, in seconds. The one in front goes first, straight into the evening sun. */
const FALLS = { far: 1.5, right: 2.05, left: 2.5, back: 3.0 } as const, FALL = 1.45;
/** Falls like something heavy: slowly at first, then all at once, with one small bounce. */
const fall = (t: number): number => { if (t <= 0) return 0; if (t < 1) return t ** 2.6; const b = t - 1; return b < 0.24 ? 1 - Math.sin(b / 0.24 * Math.PI) * 0.022 : 1; };
/** Seconds of story at which lightning strikes, where, and how strong. The one at 44.5 hits the wreck. */
const STRIKES = [[26.5, 150, -640, 0.45], [30.5, -260, -560, 0.6], [34.6, 60, -480, 0.8], [38.4, -120, -420, 0.8], [41.6, 210, -390, 0.7], [44.5, -23, -99, 1.25], [48.2, 130, -330, 0.9], [51.4, -90, -360, 1], [54.2, 30, -340, 1.1], [57, 170, -300, 1], [59.6, -60, -310, 1.15], [62.2, 20, -320, 1.25]] as const;

export async function buildIsland({ walls, floor, bounce, portal, wisp, halo, breath, lumps }: Loan): Promise<Place> {
  const [shape, ripples, fine, stony, bark, ship, rocksA, rocksB, boulder, cliff, trunk, bush] = await Promise.all([workOut('island'), surface('island/aerial_beach_01'), surface('island/damp_beach_sand'), surface('island/coast_sand_rocks_02'), surface('island/palm_bark'), model('island/ship_pinnace'), model('island/coast_land_rocks_02'), model('island/coast_land_rocks_03'), model('island/coast_rocks_05'), model('island/coastal_cliff_04'), model('island/dead_tree_trunk_02'), model('island/searsia_lucida')]);
  await breath();
  const skylight = buildSkylight(lumps), air = buildAir(skylight, shape, wisp), waves = buildWaves(); await breath();
  const shore = buildShore(air, waves, shape.bed, calmed), sand = buildSand(air, shore, shape, { ripples, fine, stony }), sea = buildSea(air, waves, shore, ripples); await breath();
  const palms = buildPalms(air, bark), grass = buildDuneGrass(air), weather = buildWeather(air), dome = buildDome(air), shell = buildShell(air, groundAt); await breath();
  const room = buildRoom({ walls, floor, bounce, portal, skylight, lamps: air.lamps }, { door: false }), door = buildDoor({ wood: floor, portal, lamps: air.lamps, skylight }, { alone: true });

  const object = new THREE.Group(), outside = new THREE.Group(), doorAt = new THREE.Vector3(ISLAND.door.x, groundAt(ISLAND.door.x, ISLAND.door.z) + 0.05, ISLAND.door.z);
  object.name = 'island'; door.object.position.copy(doorAt);
  const inTheWay: THREE.Object3D[] = [], put = (what: THREE.Object3D, x: number, z: number, options: { sink?: number; turn?: number; size?: number; roll?: number; tip?: number } = {}) => { const { sink = 0, turn = 0, size = 1, roll = 0, tip = 0 } = options; what.position.set(x, groundAt(x, z) - sink, z); what.rotation.set(tip, turn, roll, 'YXZ'); what.scale.setScalar(size); outside.add(what); inTheWay.push(what); return what; };
  air.adopt(rocksA, { runs: 1.6 }); air.adopt(rocksB, { runs: 1.6 }); air.adopt(boulder, { runs: 1.2 }); air.adopt(cliff, { tint: new THREE.Color(0.86, 0.84, 0.82), runs: 7 }); air.adopt(trunk, { tint: new THREE.Color(1.1, 1.05, 1) }); air.adopt(bush, { leaves: true });
  ship.traverse((one) => { if (/sail/i.test(one.name)) one.visible = false; });
  air.adopt(ship, { tint: new THREE.Color(0.5, 0.52, 0.47), soaked: 0.85, rough: 0.9, runs: 2.2 });
  put(ship, ISLAND.ship.x, ISLAND.ship.z, { sink: 3.4, turn: 0.85, roll: 0.42, tip: 0.1 });
  put(rocksA, -15, -36, { sink: 0.35, turn: 0.4, size: 1.15 }); put(rocksB, 15.5, -40, { sink: 0.4, turn: 2.5, size: 1.2 }); put(rocksA.clone(), 14, -72, { sink: 0.4, turn: 1.8, size: 1.3 }); put(rocksB.clone(), -11, -64, { sink: 0.5, turn: 5.2, size: 1.05 }); put(rocksB.clone(), 17, -112, { sink: 0.4, turn: 0.9, size: 1.5 }); put(rocksA.clone(), -8, -124, { sink: 0.5, turn: 3.4, size: 1.35 });
  for (const [x, z, turn, size] of [[-6.5, -50, 0.3, 1], [8.8, -57, 2, 1.4], [-9.5, -84, 4, 1.7], [11.5, -92, 1, 1.5], [2, -118, 3, 0.8], [13, -128, 5, 1.9], [-4.5, -106, 2.2, 1.1], [22, -52, 0.6, 2], [-20, -46, 3.3, 1.8]] as const) put(boulder.clone(), x, z, { sink: 0.22 * size, turn, size });
  put(cliff, -78, -40, { sink: 13, turn: 1.25, size: 2.5 }); put(cliff.clone(), 88, -46, { sink: 13, turn: -1.2, size: 2.6 });
  put(trunk, 6.2, -26, { sink: 0.08, turn: 2.3 });
  for (const [x, z, turn, size] of [[-9, 0.5, 0, 0.8], [9, 2, 2, 0.75], [-16, -8, 4, 0.9], [18, -13, 1, 0.85], [-24, -15, 3, 1], [25, -20, 5, 1], [2, 14, 2, 1.1], [-12, 14, 0.5, 1]] as const) put(bush.clone(), x, z, { sink: 0.1, turn, size });
  outside.add(dome.object, sand.object, sea.object, palms.object, grass.object, weather.object, shell.object, door.object);
  object.add(room.object, outside);

  // The roof hangs on the wall behind, and unfolds with it.
  const { slabs } = room, roofPivot = new THREE.Group();

  const sunAt = skylight.u.sun.value as THREE.Vector3, SUN = new THREE.Color(), light = new THREE.Vector3(0, 1.5, -4.1), landed = new Set<string>();
  /** The colour of low sun after its long way through the air. */
  const mass = 1 / (sunAt.y + 0.506 * (Math.asin(sunAt.y) * 180 / Math.PI + 6.08) ** -1.636);
  SUN.setRGB(...[5.802, 13.558, 33.1].map((ray, i) => Math.exp(-(ray * 8 + 5.2 * 1.2 + [0.65, 1.881, 0.085][i]! * 15) * 1e-3 * mass)) as [number, number, number]);
  const surfaceAt = (x: number, z: number): number => { const y = groundAt(x, z); if (Math.abs(x) < half + 0.1 && z < 0.1 && z > -length - 0.1) return 0; if (landed.has('far') && Math.abs(x) < half && z <= -length && z > -length - height) return Math.max(y, 0.0) ; return y; };
  let stands = false, shake = 0, idle = 0, struck = 0, nextStrike = 0, gone = 0, trembled = false, listened = false, turn = false; const bolt = new THREE.Vector3();
  /** Lightning, and the thunder that follows it to where the player stands. */
  const strike = ({ body, tell }: Moment, x: number, y: number, z: number, size: number) => { weather.strike(x, y, z, size); const dx = x - body.x, dz = z - body.z, far = Math.hypot(dx, dz); tell({ kind: 'thunder', far, side: (dx * Math.cos(body.yaw) - dz * Math.sin(body.yaw)) / far, size }); };

  return {
    id: 'island', object, room, outside, lights: [air.sun, air.sun.target, air.flash, air.flash.target], door, doorAt,
    ground: (x, z) => (Math.abs(x) < half && z > -length - (landed.has('far') ? height : 0) && z < 0 ? 'wood' : groundAt(x, z) < ISLAND.sea + 0.2 ? 'wet sand' : 'sand'),
    bounds: (journey) => {
      // The way is free as soon as the wall ahead is down. The walls at the sides fall a moment later, so nobody may stand under them.
      const { phase, since, door: open } = journey; if (phase === 'inside' || (phase === 'unfolding' && since < FALLS.far + FALL)) return roomBounds(() => false);
      const free = islandBounds(() => open > TUNING.door.free, doorAt), side = half - TUNING.walk.radius; if (phase === 'outside' || since > FALLS.back + FALL) return free;
      return (x, z) => { const [a, b] = free(x, z); return [Math.max(-side, Math.min(side, a)), Math.min(-TUNING.walk.radius, b)]; };
    },
    height: surfaceAt, progress: (_, z) => islandProgress(z),
    update(moment, mood) {
      const { dt, clock, journey, body, camera, origin, calm, tell } = moment, /** The time that passes for everything but the player and the light. */ flows = dt * (1 - journey.still);
      const { story, since, phase } = journey, now = islandWeather(story), opened = phase !== 'inside', { u } = air;
      u.clockBefore.value = u.clock.value; u.clock.value += flows; u.still.value = smooth(0, 1, journey.still); (u.origin.value as THREE.Vector3).copy(origin); u.sea.value = now.sea; u.storm.value = now.storm; u.rain.value = now.rain; u.wind.value = now.wind; u.wet.value += (now.rain - (u.wet.value as number)) * Math.min(1, flows * 0.25);
      Object.assign(skylight.u.storm, { value: now.storm }); skylight.u.cover.value = mix(0.56, 1, smooth(8, 32, story)); skylight.u.haze.value = mix(0.0011, 0.0024, now.storm);
      air.gusts.update(flows, now.wind); waves.u.clock.value += flows; waves.u.storm.value = now.storm;

      // Walls: a tremble, light through the cracks, and down they go.
      if (opened) {
        // Only now, because until then that wall may still be the one with the doorway.
        if (!roofPivot.parent) { roofPivot.position.set(0, height, 0); slabs.backShut.add(roofPivot); slabs.roof.position.set(0, 0, 0); roofPivot.add(slabs.roof); }
        if (!trembled) { trembled = true; tell({ kind: 'tremble' }); }
        const crack = smooth(0.2, 1.4, since), tremble = calm ? 0 : Math.sin(since * 63) * 0.0016 * crack * (1 - smooth(1.4, 1.6, since));
        const angle = (name: keyof typeof FALLS) => { const t = (since - FALLS[name]) / FALL; if (t >= 1 && !landed.has(name)) { landed.add(name); shake = Math.max(shake, 1); tell({ kind: 'wall', side: ({ far: 0, right: 0.8, left: -0.8, back: 0 } as const)[name], heavy: name === 'back' ? 1.15 : 0.9 }); weather.puff(({ far: 0, right: 1, left: 2, back: 3 } as const)[name]); } return crack * 0.012 + tremble + fall(t) * (Math.PI / 2 - 0.012 + ({ far: 0.02, right: 0.015, left: 0.02, back: -0.05 } as const)[name]); };
        slabs.far.rotation.x = -angle('far'); slabs.right.rotation.z = -angle('right'); slabs.left.rotation.z = angle('left'); const back = angle('back'); slabs.backShut.rotation.x = back;
        roofPivot.rotation.x = back * 1.02 - 0.012;
        room.u.open.value = smooth(1.2, 2.4, since); gone += dt;
      } else { room.u.open.value = 0; }
      shake *= Math.exp(-dt * 4.2);

      // Sunlight comes from the evening and leaves with the clouds.
      const clear = (1 - smooth(14, 27, story)) ** 1.4;
      air.sun.color.copy(SUN); air.sun.intensity = 15 * clear * 0.62; /* Shadows this slow only need every second picture, and the trees are many. */ air.sun.shadow.autoUpdate = false; turn = !turn; if (turn && clear > 0.01) air.sun.shadow.needsUpdate = true;
      const step = 68 / 3072 * 8; air.sun.target.position.set(Math.round((origin.x + body.x - Math.sin(body.yaw) * 14) / step) * step, origin.y, Math.round((origin.z + body.z - Math.cos(body.yaw) * 14) / step) * step); air.sun.position.copy(air.sun.target.position).addScaledVector(sunAt, 130);

      // The shell stops everything. One last bolt strikes in front of the player and stays in the sky. Its thunder only comes when time goes on.
      if (journey.listening !== listened) {
        listened = journey.listening; const { yaw } = body, aim = Math.max(-0.5, Math.min(0.5, yaw)) + 0.16;
        if (listened) { bolt.set(body.x - Math.sin(aim) * 330, now.sea, body.z - Math.cos(aim) * 330); weather.strike(bolt.x, bolt.y, bolt.z, 1.1); tell({ kind: 'lift' }); }
        else { shell.drop(body); weather.again(); struck = 0; shake = Math.max(shake, 0.4); const dx = bolt.x - body.x, dz = bolt.z - body.z, far = Math.hypot(dx, dz); tell({ kind: 'drop' }); tell({ kind: 'thunder', far: 150, side: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / far, size: 1.1 }); }
      }
      shell.update(dt, journey.listening, journey.still, camera, origin);

      // Lightning, on time. After the story it goes on by itself.
      while (nextStrike < STRIKES.length && story > STRIKES[nextStrike]![0]) { const [, x, z, size] = STRIKES[nextStrike]!, wreck = x === ISLAND.ship.x; strike(moment, x, wreck ? 21 : now.sea, z, size); if (size > 1) shake = Math.max(shake, 0.5); nextStrike += 1; struck = 0; }
      struck += flows; if (nextStrike === STRIKES.length && struck > 4.2) { struck = 0; strike(moment, Math.sin(u.clock.value as number) * 180, now.sea, -330, 1); }
      weather.update(flows, now, calm);
      const waveAt = mix(-430, -218, smooth(36, 66, story)); sea.update(camera.position.clone().sub(origin), now.wave, waveAt); wall.at.value = origin.z + waveAt; wall.foot.value = origin.y + now.sea; wall.top.value = origin.y + now.sea + now.wave * 46;
      dome.update(camera.position);

      // The light waits in the room, leads across the beach, and slips under the door.
      idle = lingering(idle, dt, Math.hypot(body.vx, body.vz), phase === 'outside');
      let hiding = 1; if (!opened || since < 1.9) light.set(0, 1.5 + smooth(0, 1.6, since) * 0.35 * Number(opened), -4.1);
      else hiding = lead(light, body, doorAt, { pathX, heightAt: (x, z) => Math.max(surfaceAt(x, z), now.sea) + Math.max(0, 5 - gone) * 0.3, far: Math.max(3.2, 10 - Math.max(0, idle - 3) * 0.7), summoned: journey.summoned, clock });
      // It shows the shell to whoever comes near, and then goes on ahead.
      const { home } = shell; if (!shell.taken && !journey.summoned && phase === 'outside' && body.z < home.z + 13 && body.z > home.z - 0.6) light.set(home.x + Math.cos(clock * 1.5) * 0.42, home.y + 0.62 + Math.sin(clock * 0.9) * 0.1, home.z + Math.sin(clock * 1.5) * 0.42);
      wisp.intensity = 7 * mix(1, 0.55, Number(opened)) * mix(0.15, 1, hiding); room.u.orb.value = opened ? 9 * (1 - smooth(1.2, 2.6, since)) : 9; room.u.fill.value = 0.02 * (1 - (room.u.open.value as number));
      halo.value = mix(1, 0.4, Number(opened)); door.u.strip.value = 1 + (1 - hiding) * 1.6;

      Object.assign(mood, {
        exposure: !opened ? 1.05 : mix(mix(1.05, 0.6, smooth(1.4, 3.2, since)), 1.25, smooth(18, 42, story)), adapts: opened && since < 4 ? 1.1 : 2.4, rain: calm ? 0 : now.rain * 0.85 * (1 - journey.still), grade: now.storm, wisp: light, hurry: opened && since < 6 ? 2.2 : 1.3,
        sudden: Math.min(1, weather.flashing * 1.6 + Math.max(0, 0.3 - struck)), shake: shake + now.wave * 0.12 + (opened && since < 1.5 ? 0.22 * smooth(0.1, 1.4, since) : 0),
      });
    },
    prepare(gpu, { dt, journey, body }) {
      skylight.update(gpu, dt * (1 - journey.still), islandWeather(journey.story).wind, journey.phase === 'inside' && journey.time < 0.2);
      if (!stands) { stands = true; const above = fromAbove(gpu, inTheWay, ISLAND.ship); shore.stand(gpu, above.tops, above.at); above.done(); }
      air.gusts.work(gpu, body.x, body.z);
      // The sea already runs while the walls still stand, so the waves have found their way when they fall.
      waves.update(gpu); shore.update(gpu, air.u.clock.value as number, islandWeather(journey.story).wave, body);
    },
    lighten(gpu) { shore.lighten(gpu); },
    near: (body) => (shell.lies && atFeet(body, shell.home) ? { what: 'shell', which: 0 } : null),
    step(body, left) { if (Math.abs(body.x) < half && body.z > -length - height) return; sand.press(body.x, body.z, body.yaw, left, groundAt); },
    summon(body) { const z = Math.max(ISLAND.door.z, body.z - 5.5); doorAt.set(body.x, groundAt(body.x, z) + 0.05, z); door.object.position.copy(doorAt); },
    sun: () => ({ direction: sunAt, power: (1 - islandWeather(0).storm) * (air.sun.intensity / 9.3) }),
    dispose() { air.sun.intensity = air.flash.intensity = 0; air.sun.shadow.autoUpdate = false; release(object, [ripples, fine, stony, bark].flatMap(({ colour, normal, arh }) => [colour, normal, arh])); },
  };
}
