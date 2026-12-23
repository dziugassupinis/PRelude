// @ts-nocheck -- the shader language of three.js outruns its types
/** What everything on the moon shares: hard sunlight, the soft shine of Saturn, and the light of the creatures. There is no air. */
import * as THREE from 'three/webgpu';
import { Fn, Loop, uniform, uniformArray, vec2, vec3, vec4, float, max, dot, mix, smoothstep, positionWorld, normalWorld, texture3D, texture, normalMap } from 'three/tsl';
import { buildAmbience } from '../ambience.ts';
import { buildHeights } from '../ground/heights.ts';
import { LIGHT, type Shape } from '../ground/shape.ts';
import type { Lumps } from '../lumps.ts';
import { settler } from '../settle.ts';

export const GLOWS = 10;
export function buildMoonAir(lumps: Lumps, shape: Shape, wispLamp: THREE.PointLight) {
  const u = { clock: uniform(0), origin: uniform(new THREE.Vector3()) }, sky = buildAmbience(lumps), sun = new THREE.DirectionalLight('#fff4e6', 0), dust = new THREE.Vector3(...LIGHT.moon);
  sun.castShadow = true; sun.shadow.mapSize.set(3072, 3072); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 1.6; Object.assign(sun.shadow.camera, { left: -27, right: 27, top: 24, bottom: -24, near: 5, far: 170 });
  const lamps = [sun, wispLamp], here = positionWorld.sub(u.origin), noise = (at) => texture3D(lumps.box, at, 0), settle = settler(sky, lamps, Fn(() => vec4(0)));
  // The nearest creatures, as soft lamps: place and strength, then colour.
  const places = Array.from({ length: GLOWS }, () => new THREE.Vector4(0, -99, 0, 0)), tints = Array.from({ length: GLOWS }, () => new THREE.Vector4()), P = uniformArray(places), T = uniformArray(tints);
  const creatures = Fn(([n]) => { const sum = vec3(0).toVar(); Loop(GLOWS, ({ i }) => { const at = P.element(i), way = at.xyz.sub(here).toConst(), far2 = dot(way, way).add(0.5).toConst(); sum.addAssign(T.element(i).xyz.mul(at.w).mul(max(dot(n, way.div(far2.sqrt())), 0).mul(0.8).add(0.2)).div(far2)); }); return sum; });
  /** Scanned rock in the colours of the moon. */
  function dusted(group: THREE.Object3D): THREE.Object3D {
    const known = new Map<THREE.Material, THREE.Material>();
    group.traverse((one) => {
      const mesh = one as THREE.Mesh; if (!mesh.isMesh) return; const from = mesh.material as THREE.MeshStandardMaterial; let to = known.get(from);
      if (!to) { to = new THREE.MeshStandardNodeMaterial(); if (from.normalMap) to.normalNode = normalMap(texture(from.normalMap), vec2(1)); const albedo = vec3(texture(from.map).rgb.dot(vec3(0.3, 0.59, 0.11))).mul(0.62).add(0.07).mul(mix(vec3(1), vec3(1.18, 1.14, 1.08), smoothstep(0.55, 0.85, normalWorld.y))); settle(to, { albedo, roughness: float(0.95), ao: from.aoMap ? texture(from.aoMap).r : float(1) }, { extra: albedo.mul(creatures(normalWorld)) }); known.set(from, to); }
      mesh.material = to; mesh.castShadow = mesh.receiveShadow = true;
    });
    return group;
  }
  return { u, sky, sun, lamps, here, noise, groundAt: buildHeights(shape), settle, creatures, dusted, places, tints, follow(x: number, y: number, z: number): void { const step = 54 / 3072 * 8; sun.target.position.set(Math.round(x / step) * step, y, Math.round(z / step) * step); sun.position.copy(sun.target.position).addScaledVector(dust, 80); } };
}
export type MoonAir = ReturnType<typeof buildMoonAir>;
