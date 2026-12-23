/** The whole picture: which places are on stage, the camera, the guiding light, and how the eye gets used to the dark. */
import * as THREE from 'three/webgpu';
import { RectAreaLightTexturesLib } from 'three/addons/lights/RectAreaLightTexturesLib.js';
import { CHAPTERS, type ChapterId } from '../../core/chapters.ts';
import type { Journey, JourneyEvent, Situation } from '../../core/journey.ts';
import { TUNING } from '../../core/tuning.ts';
import type { Body, Bounds } from '../../core/walk.ts';
import { bakeBounce } from './bounce.ts';
import { buildLens } from './lens.ts';
import { fetchLater, surface } from './load.ts';
import { buildLumps, type Lumps } from './lumps.ts';
import { light } from './mirror.ts';
import type { Noise } from '../../ports/ears.ts';
import type { Mood, Moment, Place } from './places.ts';
import { buildFirst, buildLast } from './plain.ts';
import { buildPortal } from './portal.ts';
import type { RoomLook } from './room.ts';
import { buildWisp } from './wisp.ts';

export type Stage = Awaited<ReturnType<typeof buildStage>>;
export interface Loan extends Omit<RoomLook, 'skylight' | 'lamps'> { readonly renderer: THREE.WebGPURenderer; readonly scene: THREE.Scene; readonly wisp: THREE.PointLight; /** How bright the light itself looks. */ readonly halo: { value: number }; readonly breath: () => Promise<void>; readonly lumps: Lumps }
/** Lets the picture move on between two pieces of work. */
const breath = () => new Promise<void>((done) => { requestAnimationFrame(() => { setTimeout(done, 0); }); });

export async function buildStage(host: HTMLElement, options: { calm: boolean; onLost: () => void; sharpest: number }) {
  const renderer = new THREE.WebGPURenderer({ antialias: false, powerPreference: 'high-performance' });
  await renderer.init();
  if ((renderer.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend !== true) { renderer.dispose(); throw new Error('WebGPU is missing'); }
  renderer.onDeviceLost = options.onLost;
  renderer.toneMapping = THREE.AgXToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  THREE.RectAreaLightNode.setLTC(RectAreaLightTexturesLib.init());

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, 0.08, 9000), portal = buildPortal(), wisp = buildWisp(), lumps = buildLumps(), lens = buildLens(renderer, scene, camera, lumps);
  renderer.compute(lumps.fill);
  const [walls, floor] = await Promise.all([surface('room/painted_plaster_wall'), surface('room/wood_floor_worn')]), bounce = bakeBounce();
  const loan: Loan = { walls, floor, bounce, portal, renderer, scene, wisp: wisp.lamp, halo: wisp.u.power as unknown as { value: number }, breath, lumps };
  scene.background = new THREE.Color(0, 0, 0);
  scene.add(portal.object, wisp.object, wisp.lamp);

  const BUILD: Record<ChapterId, () => Promise<Place>> = { room: async () => buildFirst(loan, wisp.lamp), island: async () => (await import('./island/island.ts')).buildIsland(loan), mountain: async () => (await import('./mountain/mountain.ts')).buildMountain(loan), moon: async () => (await import('./moon/moon.ts')).buildMoon(loan), end: async () => buildLast(loan, wisp.lamp) };
  const places = new Map<number, Place>(), coming = new Map<number, Promise<void>>(), origins: THREE.Vector3[] = [new THREE.Vector3()], before: Place[] = [];
  /** Every world begins at the door of the one before. */
  const settle = (index: number) => { const last = places.get(index - 1), at = index === 0 ? origins[0]! : (origins[index] ??= new THREE.Vector3()).copy(origins[index - 1]!).add(last!.doorAt); places.get(index)!.object.position.copy(at); return at; };
  function fetchPlace(index: number): Promise<void> {
    if (index >= CHAPTERS.length) return Promise.resolve();
    let one = coming.get(index);
    if (!one) {
      one = BUILD[CHAPTERS[index]!.id]().then(async (place) => {
        place.object.visible = false; scene.add(place.object, ...place.lights); places.set(index, place);
      });
      coming.set(index, one);
    }
    return one;
  }

  let lensFov = 62, sharpness = options.sharpest, scale = 1, exposure = 1.2, clock = 0, sway = 0, bob = 0, breathing = 0, swing = 0, shutting = false, opens = TUNING.door.opens as number, lift = 0, running = 0, lightened = false;
  function resize(): void { renderer.setPixelRatio(Math.min(devicePixelRatio, sharpness)); renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; lensFov = camera.aspect > 1.4 ? 62 : 70; camera.fov = lensFov; camera.updateProjectionMatrix(); lens.u.aspect.value = camera.aspect; lens.picture.setResolutionScale(scale); }
  addEventListener('resize', resize); resize(); host.append(renderer.domElement);

  const mood: Mood = { corners: true, exposure: 1, adapts: 1, rain: 0, grade: 0, wisp: null, hurry: 1, shake: 0, sudden: 0, white: 0, frost: 0 }, p = new THREE.Vector3(), ahead = new THREE.Vector3(), v = new THREE.Vector3();
  const current = (journey: Journey) => places.get(journey.index)!;
  let noises: Noise[] = []; const tell = (noise: Noise) => { noises.push(noise); };
  const api = {
    renderer, scene, camera, lens, wisp, portal, places, origins, mood,
    canvas: renderer.domElement,
    fetchPlace, bounds: (journey: Journey): Bounds => current(journey).bounds(journey),
    /** What could be heard since the last call. */
    heard(): Noise[] { const all = noises; noises = []; return all; },
    isReady: (index: number) => places.has(index),
    ground(journey: Journey, body: Body): string { const { ground } = current(journey); return typeof ground === 'function' ? ground(body.x, body.z) : ground; },
    situation(journey: Journey, body: Body): Situation {
      const place = current(journey), dx = place.doorAt.x - body.x, dz = place.doorAt.z - body.z, away = Math.hypot(dx, dz), aheadX = -Math.sin(body.yaw), aheadZ = -Math.cos(body.yaw);
      const back = Math.max(0.01, Math.hypot(body.x, body.z)), hidden = Math.atan2(TUNING.door.width, back) + THREE.MathUtils.degToRad(camera.fov * camera.aspect * 0.5);
      return { progress: place.progress(body.x, body.z), toDoor: away, facesDoor: away < 0.4 || (dx * aheadX + dz * aheadZ) / away > 0.55, past: Math.abs(dx) < 0.7 ? dz : -9, depth: -body.z, backUnseen: Math.acos(Math.max(-1, Math.min(1, -(aheadX * body.x + aheadZ * body.z) / back))) > hidden, nextReady: api.isReady(journey.index + 1), speed: Math.hypot(body.vx, body.vz) };
    },
    near(journey: Journey, body: Body) { return journey.phase === 'outside' ? current(journey).near?.(body) ?? null : null; },
    touched(journey: Journey, which: number, body: Body): void { current(journey).touched?.(which, body); },
    step(journey: Journey, body: Body): void { current(journey).step?.(body, Math.floor(body.stride) % 2 === 0); },
    /** The player stepped into the next world. The body's place is now counted from the new threshold. */
    react(event: JourneyEvent, journey: Journey, body: Body): void {
      if (event.type === 'opening') { opens = event.fast ? TUNING.door.fast.opens : TUNING.door.opens; const next = places.get(journey.index + 1)!, now = current(journey); settle(journey.index + 1); next.object.visible = true; if (next.outside) next.outside.visible = false; next.room.layer(11); next.room.u.behind.value = 1; portal.set(p.copy(origins[journey.index]!).add(now.doorAt).clone()); const home = origins[journey.index + 1]!; wisp.jump(home.x, home.y + 1.45, home.z - 3.9); }
      if (event.type === 'crossed') {
        const last = places.get(journey.index - 1)!, now = current(journey);
        body.x -= last.doorAt.x; body.z -= last.doorAt.z;
        // The eye stays at the height it had, and settles from there.
        lift += origins[journey.index - 1]!.y - origins[journey.index]!.y;
        portal.set(null); now.room.layer(0); now.room.u.behind.value = 0; now.room.slabs.backOpen.visible = true; now.room.slabs.backShut.visible = false; before.push(last); shutting = false;
      }
      if (event.type === 'sealed') { const { slabs } = current(journey).room; slabs.backOpen.visible = false; slabs.backShut.visible = true; for (const one of before.splice(0)) { one.object.visible = false; setTimeout(() => one.dispose(), 1500); } }
      if (event.type === 'summoned') current(journey).summon?.(body);
      if (event.type === 'unfolding') { const { outside } = current(journey); if (outside) outside.visible = true; }
    },
    update(dt: number, journey: Journey, body: Body): void {
      clock += dt;
      const place = current(journey), origin = settle(journey.index), now: Moment = { dt, clock, journey, body, camera, origin, calm: options.calm, tell };
      place.object.visible = true;
      place.door?.pose(journey.door);
      // The door behind goes on from where it is: first all the way open, then shut once there is room.
      if (before.length === 0) swing = journey.door;
      else { const wasOpen = swing > 0; if (body.z < -1.05) shutting = true; swing = shutting ? Math.max(0, swing - dt / 1.3) : Math.min(1, swing + dt / opens); for (const one of before) one.door?.pose(swing); if (wasOpen && swing === 0) tell({ kind: 'shut' }); }

      // The camera: eyes at head height that follow the ground, a small sway with each step, a breath in between.
      const speed = Math.hypot(body.vx, body.vz) / TUNING.walk.speed, ground = place.height(body.x, body.z), quiet = options.calm ? 0.25 : 1;
      lift += (ground - lift) * (1 - Math.exp(-dt * 9)); bob += (Math.min(1.5, speed) - bob) * (1 - Math.exp(-dt * 5));
      // Running widens the view a little, the way one stops seeing the edges.
      const wide = options.calm ? 0 : Math.max(0, Math.min(1, (speed - 1.05) / 0.5)); running += (wide - running) * (1 - Math.exp(-dt * 2.2)); const fov = lensFov + running * 5; if (Math.abs(camera.fov - fov) > 0.01) { camera.fov = fov; camera.updateProjectionMatrix(); } breathing += dt * 1.35;
      const foot = body.stride * Math.PI, spring = journey.phase === 'outside' ? place.spring ?? 1 : 1, up = Math.abs(Math.sin(foot)) ** (spring > 1.5 ? 1.7 : 1) * 0.032 * spring * bob * quiet + Math.sin(breathing) * 0.0045 * quiet, side = Math.sin(foot) * 0.018 * bob * quiet;
      const jolt = mood.shake * (options.calm ? 0.15 : 1), sx = (Math.sin(clock * 41) + Math.sin(clock * 27.3)) * 0.5 * jolt, sy = (Math.sin(clock * 37.7) + Math.sin(clock * 23.1)) * 0.5 * jolt;
      sway += ((body.vx * Math.cos(body.yaw) - body.vz * Math.sin(body.yaw)) * -0.0045 * quiet - sway) * (1 - Math.exp(-dt * 4));
      camera.position.set(origin.x + body.x + Math.cos(body.yaw) * side, origin.y + lift + TUNING.walk.eye + up + sy * 0.02, origin.z + body.z - Math.sin(body.yaw) * side);
      camera.rotation.set(body.pitch + sy * 0.008 + Math.sin(foot * 2) * 0.0011 * bob * quiet, body.yaw + sx * 0.008, sway + sx * 0.005 + Math.sin(foot) * 0.0016 * bob * quiet, 'YXZ');
      camera.updateMatrixWorld();

      wisp.u.power.value = 1; mood.white = mood.frost = 0; mood.corners = true;
      place.update(now, mood);
      const next = places.get(journey.index + 1);
      if (next?.object.visible) { next.room.u.orb.value = 9; next.room.u.fill.value = 0.02; wisp.lamp.intensity = 7; }
      if (mood.wisp) { p.copy(origin).add(mood.wisp); wisp.seek(p.x, p.y, p.z); }
      wisp.object.visible = mood.wisp !== null || next?.object.visible === true;
      if (!wisp.object.visible) wisp.lamp.intensity = 0;
      wisp.update(dt, mood.hurry); light.at.value.copy(wisp.at); light.power.value = wisp.object.visible ? wisp.u.power.value : 0;
      // A step from the doorway the hole would be cut by the lens, so the outside goes before that. And once the eye is past the door, nothing could be seen through it any more: the picture would be black.
      if (journey.opening) { const near = camera.position.z - origin.z - place.doorAt.z < 0.16; if (place.outside) place.outside.visible = !near; if (near) portal.set(null); }

      exposure += (mood.exposure - exposure) * (1 - Math.exp(-dt / mood.adapts * 1.6));
      renderer.toneMappingExposure = exposure;
      lens.u.clock.value = clock; lens.u.rain.value += (mood.rain - lens.u.rain.value) * (1 - Math.exp(-dt * 0.8)); lens.u.grade.value += (mood.grade - lens.u.grade.value) * (1 - Math.exp(-dt * 0.7));
      (lens.u.flash.value as THREE.Color).multiplyScalar(Math.exp(-dt * 7));
      lens.u.white.value += (mood.white - lens.u.white.value) * (1 - Math.exp(-dt * 7)); lens.u.frost.value += (mood.frost - lens.u.frost.value) * (1 - Math.exp(-dt * 0.9));
      const shining = place.outside?.visible ? place.sun?.() : undefined;
      if (shining) api.rays(shining.direction, shining.power); else lens.u.rays.value = 0;
      lens.u.fresh.value = 0.05 + mood.sudden * 0.55; mood.sudden = 0;
      place.prepare?.(renderer, now);
    },
    /** Where the sun is in the picture, for its rays. */
    rays(direction: THREE.Vector3, power: number): void { v.copy(direction).multiplyScalar(4000).add(camera.position).project(camera); (lens.u.sunAt.value as THREE.Vector2).set(v.x * 0.5 + 0.5, 0.5 - v.y * 0.5); camera.getWorldDirection(ahead); lens.u.rays.value = ahead.dot(direction) > 0.2 ? power * Math.max(0, 1 - Math.max(Math.abs(v.x), Math.abs(v.y)) / 2.4) : 0; },
    /**
     * Builds every world and draws all of it once, behind the spinner. What the graphics card has to
     * build later would stop the walk for a moment. `scripts/smooth.ts` lists anything that slipped through.
     */
    async prepare(journey: Journey, body: Body): Promise<void> {
      await Promise.all(CHAPTERS.map((_, index) => fetchPlace(index)));
      for (let index = 0; index < CHAPTERS.length; index++) settle(index);
      const hidden: THREE.Object3D[] = [], culled: THREE.Object3D[] = [];
      const showAll = () => scene.traverse((one) => { if (!one.visible) { hidden.push(one); one.visible = true; } if (one.frustumCulled) { culled.push(one); one.frustumCulled = false; } });
      const now: Moment = { dt: 1 / 60, clock, journey, body, camera, origin: origins[0]!, calm: options.calm, tell: () => undefined };
      for (const place of places.values()) { place.prepare?.(renderer, now); await breath(); }
      showAll();
      await lens.picture.compileAsync(renderer); await breath();
      for (let i = 0; i < 2; i++) { showAll(); lens.render(); await breath(); }
      await (renderer.backend as unknown as { device: GPUDevice }).device.queue.onSubmittedWorkDone();
      for (const one of hidden) one.visible = false; for (const one of culled) one.frustumCulled = true;
    },
    /** After a jump: the places before are gone, and the light is where it belongs. */
    jumped(journey: Journey): void { for (let i = 1; i <= journey.index; i++) settle(i); before.length = 0; portal.set(null); const at = origins[journey.index]!; wisp.jump(at.x, at.y + 1.5, at.z - 4.1); },
    /** Fetches the pictures of the worlds that come later. */
    fetchLater: () => fetchLater((texture) => { renderer.initTexture(texture); }),
    render(): void { lens.render(mood.corners); },
    /** How many of the picture's points are really drawn. The rest is worked out from the frames before. */
    get scale(): number { return scale; }, set scale(value: number) { scale = value; lens.picture.setResolutionScale(scale); },
    get exposure(): number { return exposure; }, set exposure(value: number) { exposure = value; },
    /** Smaller simulations, in this world and in those to come. */
    lighten(): void { for (const place of places.values()) place.lighten?.(renderer); },
    /** Called whenever the picture can't keep up. Simulations go first, because nobody sees that they got coarser. */
    soften(): void { if (!lightened) { lightened = true; api.lighten(); } if (scale > 0.55) api.scale = Math.max(0.55, scale - 0.09); else { sharpness = Math.max(0.8, sharpness * 0.85); resize(); } },
  };
  return api;
}
