// @ts-nocheck -- the shader language of three.js outruns its types
/** The ground: grey dust, hard shadows, and bootprints that would stay for a million years. And the bits of plaster that float away with the walls. */
import * as THREE from 'three/webgpu';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { texture, vec2, vec3, vec4, float, mix, smoothstep, normalize, cameraViewMatrix, normalWorld, normalWorldGeometry } from 'three/tsl';
import { smooth } from '../../../core/noise.ts';
import { TUNING } from '../../../core/tuning.ts';
import { MOON, groundAt, pathX } from '../../../core/moon.ts';
import { chance } from '../../time/luck.ts';
import { shaded, shapeOf } from '../ground/heights.ts';
import type { Shape } from '../ground/shape.ts';
import type { Surface } from '../load.ts';
import { buildPrints } from '../prints.ts';
import type { MoonAir } from './air.ts';

export function buildDust(air: MoonAir, shape: Shape, look: { readonly wide: Surface; readonly near: Surface }) {
  const { here, noise, settle } = air, at = here.xz, n = normalWorldGeometry;
  const read = (surface: Surface, metres: number, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), p = vec2(at.x.mul(c).sub(at.y.mul(s)), at.x.mul(s).add(at.y.mul(c))).div(metres), v = texture(surface.normal, p).xyz.mul(2).sub(1); return { colour: texture(surface.colour, p).rgb, arh: texture(surface.arh, p).rgb, slope: vec2(v.x.mul(c).add(v.y.mul(s)), v.y.mul(c).sub(v.x.mul(s))) }; };
  const big = read(look.wide, 13, 0.9), wide = read(look.wide, 3.7, 0.3), near = read(look.near, 0.9, 1.7), stain = noise(vec3(at.mul(0.011), 0.4)), spots = noise(vec3(at.mul(0.07), 0.8));
  const slope = big.slope.mul(0.8).add(wide.slope.mul(0.5)).add(near.slope.mul(0.32)), normal = normalize(vec3(n.x.add(slope.x), n.y, n.z.sub(slope.y)));
  const albedo = vec3(0.2, 0.195, 0.188).mul(mix(float(0.72), float(1.35), smoothstep(0.25, 0.7, stain.g))).mul(spots.b.mul(0.35).add(0.85)).mul(wide.arh.b.mul(0.5).add(0.75)).mul(near.arh.r.mul(0.35).add(0.68)), ao = big.arh.r.mul(wide.arh.r).mul(near.arh.r);
  const material = new THREE.MeshStandardNodeMaterial(); material.normalNode = normalize(cameraViewMatrix.mul(vec4(normal, 0)).xyz);
  settle(material, { albedo, roughness: float(0.96), ao }, { shade: shaded(), extra: albedo.mul(ao).mul(air.creatures(normal)) });
  const ground = new THREE.Mesh(shapeOf(shape), material); ground.receiveShadow = true; ground.castShadow = true; ground.frustumCulled = false; ground.name = 'moon dust';
  const prints = buildPrints(settle, { colour: vec3(0.055, 0.054, 0.053), rim: vec3(0.3, 0.29, 0.28), dent: 0.7, edge: 0.32, rough: 0.95 });

  // --- stones: a few large ones, very many small ones, each with a long shadow ---
  const STONES = 1500, raw = new THREE.IcosahedronGeometry(1, 3).deleteAttribute('normal').deleteAttribute('uv'), rough = mergeVertices(raw), corners = rough.attributes.position; for (let i = 0; i < corners.count; i++) { const x = corners.getX(i), y = corners.getY(i), z = corners.getZ(i), d = 1 + 0.26 * Math.sin(x * 3.1 + 1) * Math.cos(z * 2.7) + 0.13 * Math.sin(y * 6.3 + x * 5.1) + 0.07 * Math.sin(z * 11 + y * 9) + 0.045 * Math.sin(x * 19 + z * 7) * Math.sin(y * 17); corners.setXYZ(i, x * d, y * d * 0.72, z * d * 0.86); } rough.computeVertexNormals();
  const grit = noise(vec3(here.mul(0.9))).b, stones = new THREE.InstancedMesh(rough, settle(new THREE.MeshStandardNodeMaterial(), { albedo: vec3(0.19, 0.184, 0.176).mul(grit.add(0.5)), roughness: float(0.95) }, { extra: vec3(0.15).mul(air.creatures(normalWorld)) }), STONES); stones.castShadow = stones.receiveShadow = true; stones.frustumCulled = false; stones.name = 'stones';
  { const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), spot = new THREE.Vector3(), size = new THREE.Vector3(); for (let i = 0; i < STONES; i++) { let x: number, z: number; do { z = 8 - chance() * 172; const wide = 2.2 + chance() ** 1.8 * 44; x = pathX(Math.max(MOON.door.z, Math.min(-3, z))) + (chance() < 0.5 ? -wide : wide); } while ((Math.abs(x) < 3.6 && z > -8.5 && z < 1.5) || Math.hypot(x - MOON.door.x, z - MOON.door.z) < 3); const s = 0.018 + chance() ** 9 * 0.4 * smooth(2.4, 7, Math.abs(x - pathX(z))) + chance() ** 4 * 0.07; turn.setFromEuler(new THREE.Euler(chance() * 0.7, chance() * 7, chance() * 0.7)); stones.setMatrixAt(i, matrix.compose(spot.set(x, groundAt(x, z) + s * 0.22, z), turn, size.setScalar(s))); } }

  // --- plaster: chips that come off the walls and never fall ---
  const COUNT = 170, { half, length, height } = TUNING.room, chips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.012, 0.045), settle(new THREE.MeshStandardNodeMaterial(), { albedo: vec3(0.62, 0.57, 0.5), roughness: float(0.9) }), COUNT); chips.frustumCulled = false; chips.castShadow = true;
  const from = Array.from({ length: COUNT }, () => { const side = Math.floor(chance() * 4), a = chance(), y = chance() * height, x = side < 2 ? (side * 2 - 1) * half * 0.97 : (a * 2 - 1) * half, z = side < 2 ? -a * length : side === 2 ? -length * 0.98 : -0.1; return { at: side === 3 ? new THREE.Vector3((a * 2 - 1) * half, height * 0.98, -chance() * length) : new THREE.Vector3(x, y, z), way: new THREE.Vector3(x * 0.05 + (chance() - 0.5) * 0.16, 0.06 + chance() * 0.2, (z + length / 2) * 0.03 + (chance() - 0.5) * 0.16), spin: new THREE.Vector3(chance() - 0.5, chance() - 0.5, chance() - 0.5).multiplyScalar(1.6), size: 0.35 + chance() ** 3 * 2.4, late: chance() * 1.6 }; });
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), angles = new THREE.Euler(), place = new THREE.Vector3(), scale = new THREE.Vector3();
  return {
    object: new THREE.Group().add(ground, stones, chips, prints.object), press: prints.press, /** The same stone, for those that lie loose. */ stone: rough,
    /** Seconds since the walls let go. */
    float(since: number): void { chips.visible = since > 0.2 && since < 60; if (!chips.visible) return; for (const [i, one] of from.entries()) { const t = Math.max(0, since - 0.4 - one.late); place.copy(one.at).addScaledVector(one.way, t * (1 + t * 0.05)); turn.setFromEuler(angles.set(one.spin.x * t, one.spin.y * t, one.spin.z * t)); chips.setMatrixAt(i, matrix.compose(place, turn, scale.setScalar(t > 0 ? one.size * Math.min(1, t * 3) : 0))); } chips.instanceMatrix.needsUpdate = true; },
  };
}
