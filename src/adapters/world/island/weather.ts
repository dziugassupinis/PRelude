// @ts-nocheck -- the shader language of three.js outruns its types
/** What falls and flies: rain that leans in the wind, splashes, lightning, and sand thrown up by falling walls. */
import * as THREE from 'three/webgpu';
import { Fn, uniform, uv, vec2, vec3, vec4, float, hash, instanceIndex, positionGeometry, cameraViewMatrix, cameraProjectionMatrix, cameraPosition, fract, floor, varying, normalize, smoothstep, length, max, sin, mix, instancedDynamicBufferAttribute } from 'three/tsl';
import { chance } from '../../time/luck.ts';
import { glowing, marked } from '../glowing.ts';
import type { Air } from './air.ts';

/** Some drops can only be seen in a gust, or while they hang still, because a drop shows far less than a streak. */
const DROPS = 13000, FALLING = 7000, BOX = vec3(26, 15, 26), SPLASHES = 700, SEGMENTS = 190;
export function buildWeather(air: Air) {
  const { u, skylight, groundAt } = air, object = new THREE.Group(), seed = (n: number) => hash(instanceIndex.add(n * 7919)), quad = () => new THREE.PlaneGeometry(1, 1), sheet = (count, material, order) => { const mesh = new THREE.Mesh(quad(), material); mesh.count = count; mesh.frustumCulled = false; mesh.renderOrder = order; object.add(mesh); return mesh; };
  const light = skylight.ambient(vec3(0, 0.3, -1).normalize()).add(vec3(0.7, 0.8, 1).mul(u.flash.mul(0.3)));

  // --- rain: a box of drops that moves with the camera ---
  const blow = vec3(u.gale.x, 0, u.gale.y).mul(u.wind.mul(0.42)), fall = blow.add(vec3(0, -11.5, 0)), eye = cameraPosition, travelled = uniform(new THREE.Vector3());
  const at = fract(vec3(seed(1), seed(2), seed(3)).add(travelled).sub(eye.div(BOX))).sub(0.5).mul(BOX).add(eye), top = cameraViewMatrix.mul(vec4(at, 1)).xyz, low = cameraViewMatrix.mul(vec4(at.add(fall.mul(/* A drop that stands still is round. */ mix(float(0.024), float(0.0011).add(at.sub(eye).length().mul(0.00012)), u.still))), 1)).xyz, along = normalize(low.xy.sub(top.xy).add(0.00001)), here = top.add(low.sub(top).mul(positionGeometry.y.add(0.5)));
  /** Rain comes in gusts: hardly any, then a wall of it. */
  const gust = air.gusts.gust(at.xz.sub(u.origin.xz)), thick = mix(float(0.55), float(2.7), gust.mul(gust));
  const near = smoothstep(0.4, 1.6, top.z.negate()).mul(smoothstep(13, 8, top.z.negate()));
  const streak = cameraProjectionMatrix.mul(vec4(here.xy.add(vec2(along.y.negate(), along.x).mul(positionGeometry.x).mul(mix(float(0.0032).add(top.z.negate().mul(0.0009)), float(0.0125).add(top.z.negate().mul(0.0014)), u.still))), here.z, 1));
  // Each hanging drop is a small lens: dark in the middle, bright at its lower edge, with one sharp glint.
  const round = uv().sub(0.5).mul(2), away = length(round), pearl = smoothstep(1, 0.8, away).mul(smoothstep(0.35, 0.95, away).mul(0.7).add(smoothstep(0.2, 1, uv().y).mul(0.55)).add(smoothstep(0.42, 0.12, length(round.sub(vec2(-0.3, -0.35)))).mul(3.4)).add(0.12));
  const drops = sheet(DROPS, glowing(streak, vec4(light.mul(u.rain).mul(varying(near.mul(mix(thick, float(1), u.still)).mul(instanceIndex.lessThan(FALLING).select(float(1), max(u.still, gust))))).mul(varying(seed(4)).mul(0.5).add(0.25)).mul(mix(smoothstep(0, 0.4, uv().y).mul(0.95), pearl.mul(9), u.still)), 1)), 6), hanging = sheet(DROPS, marked(streak), 51); hanging.name = 'hanging drops';

  // --- splashes: tiny crowns where drops land, on sand and on water ---
  const beat = u.clock.mul(3.1).add(seed(11)), turn = floor(beat), age = fract(beat), spot = vec2(hash(instanceIndex.add(turn.mul(131))), hash(instanceIndex.add(turn.mul(197)).add(50021))).sub(0.5).mul(17), xz = eye.xz.sub(u.origin.xz).add(spot), ground = max(groundAt(xz), u.sea).add(0.012), base = cameraViewMatrix.mul(vec4(vec3(xz.x, ground, xz.y).add(u.origin), 1)), wide = age.mul(0.085).add(0.02), high = sin(age.mul(Math.PI)).mul(0.075);
  const splashes = sheet(SPLASHES, glowing(cameraProjectionMatrix.mul(vec4(base.xyz.add(vec3(positionGeometry.x.mul(wide).mul(2), positionGeometry.y.add(0.5).mul(high), 0)), 1)), Fn(() => { const p = uv().sub(vec2(0.5, 0)).toConst(), bead = (n: number, x: number, y: number, big: number) => smoothstep(big, big * 0.2, length(p.sub(vec2(varying(seed(n)).sub(0.5).mul(0.34).add(x), varying(seed(n + 1)).mul(0.3).add(y))).mul(vec2(1, 0.62)))), crown = smoothstep(0.1, 0, length(vec2(p.x, p.y.sub(0.12).mul(1.9))).sub(0.3).abs()).mul(0.22); return vec4(light.mul(bead(5, -0.27, 0.32, 0.075).add(bead(7, 0.02, 0.55, 0.09)).add(bead(9, 0.28, 0.26, 0.06)).add(crown)).mul(varying(age.oneMinus().mul(mix(float(0.2), float(1.4), air.gusts.gust(xz))))).mul(u.rain).mul(0.5), 1); })()), 6);

  // --- lightning ---
  const from = new Float32Array(SEGMENTS * 4), to = new Float32Array(SEGMENTS * 4), a = new THREE.InstancedBufferAttribute(from, 4), b = new THREE.InstancedBufferAttribute(to, 4), power = uniform(0);
  const A = instancedDynamicBufferAttribute(a, 'vec4'), B = instancedDynamicBufferAttribute(b, 'vec4'), pa = cameraViewMatrix.mul(vec4(A.xyz.add(u.origin), 1)).xyz, pb = cameraViewMatrix.mul(vec4(B.xyz.add(u.origin), 1)).xyz, dir = normalize(pb.xy.sub(pa.xy).add(0.0001)), p = mix(pa, pb, positionGeometry.y.add(0.5)), broad = mix(A.w, B.w, positionGeometry.y.add(0.5));
  const bolt = sheet(SEGMENTS, glowing(cameraProjectionMatrix.mul(vec4(p.xy.add(vec2(dir.y.negate(), dir.x).mul(positionGeometry.x).mul(broad).mul(7)), p.z, 1)), Fn(() => { const d = uv().x.sub(0.5).abs().mul(2); return vec4(vec3(0.72, 0.8, 1).mul(smoothstep(0.2, 0.05, d).mul(46).add(smoothstep(1, 0, d).pow(3).mul(2.4))).mul(power), 1); })()), 4);
  a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); bolt.visible = false;

  // --- sand thrown up by the walls ---
  const PUFFS = 420, puffs = uniform(new THREE.Vector4(-9, -9, -9, -9)), wall = instanceIndex.mod(4), r = (n: number) => seed(n + 20), since = u.clock.sub(vec4(puffs).element(wall)), life = r(1).mul(1.5).add(1.6), t = since.div(life), s = r(2).sub(0.5);
  const fallen = vec3(-6.4 / 2, 0, 0), spots = [vec3(s.mul(5.4), 0, float(-9.2)), vec3(5.2, 0, s.mul(6.6).sub(3.2)), vec3(-5.2, 0, s.mul(6.6).sub(3.2)), vec3(s.mul(5.4), 0, 5.8)], outward = [vec3(0, 0, -1), vec3(1, 0, 0), vec3(-1, 0, 0), vec3(0, 0, 1)], pick = (list) => list.reduce((sum, one, i) => sum.add(one.mul(wall.equal(i).select(1, 0))), vec3(0)); void fallen;
  const slow = t.oneMinus().clamp(0, 1).pow(2.4).oneMinus(), flying = pick(spots).add(pick(outward).mul(slow).mul(r(3).mul(3.4).add(0.4))).add(vec3(r(4).sub(0.5), 0, r(5).sub(0.5)).mul(slow).mul(1.8)).add(vec3(0, slow.mul(r(6).mul(1.3).add(0.1)), 0)).add(vec3(u.gale.x, 0, u.gale.y).mul(since.max(0)).mul(0.5)), centre = cameraViewMatrix.mul(vec4(flying.add(u.origin), 1)), size = r(7).mul(1).add(0.5).mul(slow.mul(1.7).add(0.3)), showing = smoothstep(0, 0.04, t).mul(smoothstep(1, 0.15, t));
  const dust = sheet(PUFFS, glowing(cameraProjectionMatrix.mul(vec4(centre.xy.add(positionGeometry.xy.mul(size)), centre.z, 1)), Fn(() => { const d = length(uv().sub(0.5)).mul(2), soft = smoothstep(1, 0.05, d.add(air.noise(vec3(uv().mul(0.4).add(varying(r(8))), varying(r(9)))).g.mul(0.7)).sub(0.25)); return vec4(vec3(0.6, 0.47, 0.33).mul(skylight.ambient(vec3(0, 1, 0)).mul(0.9).add(skylight.sunColour().mul(0.11))), 1).mul(soft.mul(varying(showing)).mul(0.2)); })(), { blending: THREE.NormalBlending, premultipliedAlpha: true }), 7);

  /** A crooked line: halved again and again, and each middle pushed aside a little less than the one before. */
  function crooked(start: number[], end: number[], halvings: number, wild: number): number[][] {
    let points = [start, end];
    for (let h = 0, push = wild; h < halvings; h++, push *= 0.56) points = points.flatMap((p, i) => { const q = points[i + 1]; return q ? [p, [(p[0]! + q[0]!) / 2 + (chance() - 0.5) * push, (p[1]! + q[1]!) / 2 + (chance() - 0.5) * push * 0.3, (p[2]! + q[2]!) / 2 + (chance() - 0.5) * push * 0.6]] : [p]; });
    return points;
  }
  /** Draws a bolt from the clouds to a point, with a few arms that lead nowhere. */
  function draw(x: number, y: number, z: number, high: number): void {
    let i = 0; from.fill(0); to.fill(0);
    const lay = (points: number[][], wide: number, thins: number) => { for (let k = 1; k < points.length && i < SEGMENTS; k++, i++) { const w = wide * (1 - k / points.length * thins); from.set([...points[k - 1]!, w], i * 4); to.set([...points[k]!, w], i * 4); } };
    const main = crooked([x + (chance() - 0.5) * high * 0.45, y + high, z], [x, y, z], 6, high * 0.24), wide = high * 0.0021;
    lay(main, wide, 0.3);
    for (let arm = 0; arm < 6; arm++) { const p = main[6 + Math.floor(chance() * 44)]!, down = high * (0.1 + chance() * 0.26); lay(crooked(p, [p[0]! + (chance() - 0.5) * high * 0.55, p[1]! - down, p[2]! + (chance() - 0.5) * high * 0.2], 4, down * 0.4), wide * 0.42, 0.85); }
    a.needsUpdate = b.needsUpdate = true;
  }
  let left = 0, strong = 1; const stands = u.still;
  return {
    object, drops,
    /** Lightning at a place. `size` 1 lights up everything. */
    strike(x: number, y: number, z: number, size: number): void { draw(x, y, z, Math.max(130, Math.hypot(x, z) * 0.75)); left = 0.62; strong = size; skylight.u.flashAt.value.set(x, 90, z).normalize(); air.flash.position.set(x, 160, z).add(u.origin.value); air.flash.target.position.copy(u.origin.value).add(new THREE.Vector3(0, -5, -60)); air.flash.target.updateMatrixWorld(); },
    puff(which: 0 | 1 | 2 | 3): void { puffs.value.setComponent(which, u.clock.value); },
    /** The bolt that stood in the sky strikes for a last time. */ again(): void { left = 0.5; },
    /** `dt` is the time that passes for the rain. While it stands still, so does the last bolt, and glows on softly. */
    update(dt: number, storm: { rain: number; wind: number }, calm: boolean): void {
      const v = travelled.value, g = u.gale.value as THREE.Vector2, blowing = storm.wind * 0.42; v.x += g.x * blowing * dt / 26; v.y -= 11.5 * dt / 15; v.z += g.y * blowing * dt / 26;
      drops.visible = splashes.visible = storm.rain > 0.02; hanging.visible = storm.rain > 0.02 && stands.value > 0.5; dust.visible = u.clock.value - Math.max(...(puffs.value as THREE.Vector4).toArray()) < 4;
      left = Math.max(0, left - dt);
      // A strike flickers two or three times. For people who turned animations off it is one soft glow.
      const f = left / 0.62, flicker = calm ? f * 0.3 : left > 0 ? f ** 1.6 * (0.45 + 0.55 * Math.abs(Math.sin(f * 19))) : 0;
      const glows = stands.value * (calm ? 0.12 : 0.2), lit = Math.max(flicker * strong * (1 - stands.value), glows);
      power.value = Math.max(flicker * strong, stands.value * 0.5); bolt.visible = left > 0.12 || stands.value > 0.01; u.flash.value = lit; skylight.u.flash.value = lit * 1.5; air.flash.intensity = lit * 5.5;
    },
    get flashing(): number { return u.flash.value as number; },
  };
}
export type Weather = ReturnType<typeof buildWeather>;
