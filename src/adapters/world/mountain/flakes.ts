// @ts-nocheck -- the shader language of three.js outruns its types
/** What flies: snow that streaks past in the storm and hardly moves after it, and breath in the cold. */
import * as THREE from 'three/webgpu';
import { Fn, uv, vec2, vec3, vec4, float, hash, instanceIndex, positionGeometry, cameraViewMatrix, cameraProjectionMatrix, cameraPosition, fract, varying, smoothstep, length, max, sin, cos, mix, exp, instancedDynamicBufferAttribute } from 'three/tsl';
import { chance } from '../../time/luck.ts';
import { glowing } from '../glowing.ts';
import type { MountainAir } from './air.ts';

const FLAKES = 16_000, BOX = vec3(20, 11, 20);
export function buildFlakes(air: MountainAir) {
  const { u, noise } = air, object = new THREE.Group(), seed = (n: number) => hash(instanceIndex.add(n * 7919)), sheet = (count, material, order) => { const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material); mesh.count = count; mesh.frustumCulled = false; mesh.renderOrder = order; object.add(mesh); return mesh; };

  // --- flakes: a box around the camera. Fast ones are drawn as short lines ---
  const eye = cameraPosition, whirl = vec3(sin(u.clock.mul(1.7).add(seed(5).mul(40))), sin(u.clock.mul(2.3).add(seed(6).mul(40))), cos(u.clock.mul(1.9).add(seed(7).mul(40)))).mul(0.16), speed = seed(8).mul(0.5).add(0.75);
  const at = fract(vec3(seed(1), seed(2), seed(3)).add(u.blown.mul(speed).sub(eye).div(BOX))).sub(0.5).mul(BOX).add(eye).add(whirl), velocity = vec3(u.gale).mul(u.wind.mul(speed)).add(vec3(0, -0.7, 0)), a = cameraViewMatrix.mul(vec4(at, 1)).xyz, b = cameraViewMatrix.mul(vec4(at.add(velocity.mul(0.016)), 1)).xyz, along = b.xy.sub(a.xy).add(vec2(0.00001, 0)), long = length(along), dir = along.div(long), size = seed(4).pow(2).mul(0.017).add(0.0065).mul(mix(float(1), float(0.62), u.night));
  const near = smoothstep(0.35, 1.3, a.z.negate()).mul(smoothstep(11, 6, a.z.negate())), p = positionGeometry, spot = a.xy.add(dir.mul(p.y.mul(long.add(size)))).add(vec2(dir.y.negate(), dir.x).mul(p.x).mul(size));
  const share = varying(smoothstep(seed(9).sub(0.05), seed(9).add(0.05), max(u.snow, u.night.mul(0.3)))), twinkle = varying(mix(float(1), sin(u.clock.mul(seed(10).mul(5).add(2)).add(seed(11).mul(50))).max(0).pow(6).mul(2.6).add(0.12), u.night));
  const flakes = sheet(FLAKES, glowing(cameraProjectionMatrix.mul(vec4(spot, a.z, 1)), Fn(() => { const d = length(uv().sub(0.5)).mul(2); return vec4(mix(vec3(u.upper).mul(2.3), vec3(0.62, 0.78, 1).mul(0.5), u.night), 1).mul(smoothstep(1, 0.25, d).mul(varying(near)).mul(share).mul(twinkle).mul(0.8)); })(), { blending: THREE.NormalBlending, premultipliedAlpha: true }), 6);

  // --- breath: a few soft puffs in front of the mouth, carried off by the wind ---
  const MOST = 36, from = new Float32Array(MOST * 4).fill(-99), way = new Float32Array(MOST * 4), F = new THREE.InstancedBufferAttribute(from, 4), W = new THREE.InstancedBufferAttribute(way, 4); F.setUsage(THREE.DynamicDrawUsage); W.setUsage(THREE.DynamicDrawUsage);
  const f = instancedDynamicBufferAttribute(F, 'vec4'), w = instancedDynamicBufferAttribute(W, 'vec4'), old = u.clock.sub(f.w), life = old.div(1.7).clamp(0, 1), slow = exp(old.mul(-2.6)).oneMinus().div(2.6), place = f.xyz.add(w.xyz.mul(slow)).add(vec3(u.gale).mul(u.wind.mul(0.16)).mul(old.mul(old))).add(vec3(0, old.mul(0.07), 0)), c = cameraViewMatrix.mul(vec4(place, 1)), broad = life.mul(0.3).add(0.05);
  const breath = sheet(MOST, glowing(cameraProjectionMatrix.mul(vec4(c.xy.add(positionGeometry.xy.mul(broad)), c.z, 1)), Fn(() => { const d = length(uv().sub(0.5)).mul(2), soft = smoothstep(1, 0, d.add(noise(vec3(uv().mul(0.35), varying(w.w)).add(u.clock.mul(0.05))).g.sub(0.4).mul(0.9))); return vec4(mix(vec3(u.upper).mul(1.3), vec3(0.16, 0.2, 0.28), u.night), 1).mul(soft.mul(varying(smoothstep(0, 0.12, life).mul(smoothstep(1, 0.2, life)))).mul(0.085)); })(), { blending: THREE.NormalBlending, premultipliedAlpha: true }), 7);
  let next = 0, lungs = 0; const ahead = new THREE.Vector3(), mouth = new THREE.Vector3();

  return {
    object, flakes,
    update(dt: number, body: { x: number; z: number; vx: number; vz: number }, camera: THREE.Camera, cold: number): void {
      (u.blown.value as THREE.Vector3).addScaledVector(u.gale.value as THREE.Vector3, u.wind.value * dt); (u.blown.value as THREE.Vector3).y -= 0.7 * dt;
      const effort = Math.min(1.6, Math.hypot(body.vx, body.vz) / 3), before = lungs % 1; lungs += dt * (0.27 + 0.16 * effort);
      const now = lungs % 1; breath.visible = cold > 0.02;
      // Breathing out takes the last third.
      if (cold > 0.02 && now > 0.62 && Math.floor(now * 26) !== Math.floor(before * 26)) { camera.getWorldDirection(ahead); mouth.copy(camera.position).addScaledVector(ahead, 0.24); mouth.y -= 0.13; from.set([mouth.x, mouth.y, mouth.z, u.clock.value], next * 4); way.set([ahead.x * 0.95 + body.vx + (chance() - 0.5) * 0.16, ahead.y * 0.6 - 0.12, ahead.z * 0.95 + body.vz + (chance() - 0.5) * 0.16, chance() * 9], next * 4); F.needsUpdate = W.needsUpdate = true; next = (next + 1) % MOST; }
    },
  };
}
