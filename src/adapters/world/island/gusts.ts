// @ts-nocheck -- the shader language of three.js outruns its types
/**
 * One field of gusts for the whole island. It lies over the bay like a map and moves with the wind. Where it is strong, the rain is thicker,
 * the sea is darker, and grass and palms bend further.
 * Rain hangs from the clouds like curtains, so how much of it lies between the eye and a place depends only on the direction and the distance.
 * That is worked out once per picture into a small round map, and everything looks it up there.
 */
import * as THREE from 'three/webgpu';
import { Fn, Loop, atan, cos, exp, float, instanceIndex, log, max, mix, sin, smoothstep, texture, texture3D, textureStore, uniform, uvec2, vec2, vec3, vec4 } from 'three/tsl';
import type { Skylight } from '../skylight.ts';

const TURNS = 384, RINGS = 48, NEAR = 5, FAR = 900;
/** Metres until the field repeats. */
const WIDE = 260;
export function buildGusts(skylight: Skylight, u) {
  const w = { /** How far the gusts have travelled, now and a picture ago. */ drift: uniform(new THREE.Vector2()), before: uniform(new THREE.Vector2()), eye: uniform(new THREE.Vector2()) };
  /** 0 in a lull, 1 in the middle of a gust. Half of the noise lies under 0.47 and a quarter over 0.54, so about a third of the bay is in a gust. */
  const gust = (xz, drift = w.drift) => { const n = texture3D(skylight.noise, vec3(xz.sub(drift).div(WIDE), 0.62), 0).toConst(); return smoothstep(0.4, 0.59, n.g.mul(0.8).add(n.b.mul(0.2))); };
  /** Whole showers, a few hundred metres wide, with the gusts inside them. */
  const shower = (xz) => smoothstep(0.39, 0.57, texture3D(skylight.noise, vec3(xz.sub(w.drift.mul(0.8)).div(WIDE * 5.3), 0.17), 0).g);
  const map = Object.assign(new THREE.StorageTexture(TURNS, RINGS), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const steep = Math.log(FAR / NEAR), away = (k) => exp(k.mul(steep)).mul(NEAR);
  const gather = Fn(() => {
    const turn = float(instanceIndex).add(0.5).div(TURNS).sub(0.5).mul(2 * Math.PI).toConst(), dir = vec2(sin(turn), cos(turn).negate()).toConst(), sum = float(0).toVar(), was = float(0).toVar();
    Loop(RINGS, ({ i }) => {
      const far = away(float(i).add(0.5).div(RINGS)).toConst(), spot = w.eye.add(dir.mul(far.add(was).mul(0.5))).toConst(), /* Far away single gusts run into each other. */ here = mix(gust(spot).pow(2), float(0.3), smoothstep(120, 420, far)).mul(shower(spot).mul(1.6).add(0.12)).toConst();
      sum.addAssign(here.mul(far.sub(was))); was.assign(far);
      textureStore(map, uvec2(instanceIndex, i), vec4(sum, here, 0, 1)).toWriteOnly();
    });
  })().compute(TURNS, [64]);
  let built = false;
  return {
    w, gust,
    /** Metres of thick rain between the eye and a place that lies in this direction, this far away. */
    rain: (dir, far) => texture(map, vec2(atan(dir.x, dir.z.negate()).div(2 * Math.PI).add(0.5), log(max(far, NEAR).div(NEAR)).div(steep)), 0).r.mul(smoothstep(0, NEAR, far)),
    /** `flows` is the time that passes for the weather. */
    update(flows: number, wind: number): void { w.before.value.copy(w.drift.value); (w.drift.value as THREE.Vector2).addScaledVector(u.gale.value as THREE.Vector2, flows * (wind * 0.62 + 1)); },
    work(renderer: THREE.WebGPURenderer, x: number, z: number): void { w.eye.value.set(x, z); /* Once before it rains too, so that nothing has to be built when it starts. */ if (!built || u.rain.value > 0.001) { built = true; renderer.compute(gather); } },
  };
}
export type Gusts = ReturnType<typeof buildGusts>;
