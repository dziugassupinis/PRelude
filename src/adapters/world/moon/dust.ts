// @ts-nocheck -- the shader language of three.js outruns its types
/** The ground: grey dust, hard shadows, and bootprints that would stay for a million years. And the bits of plaster that float away with the walls. */
import * as THREE from 'three/webgpu';
import { texture, vec2, vec3, vec4, float, mix, smoothstep, normalize, cameraViewMatrix, normalWorldGeometry, cameraPosition, positionWorld } from 'three/tsl';
import { smooth } from '../../../core/noise.ts';
import { TUNING } from '../../../core/tuning.ts';
import { MOON, groundAt, pathX } from '../../../core/moon.ts';
import { chance } from '../../time/luck.ts';
import { shaded, shapeOf } from '../ground/heights.ts';
import { LIGHT, type Shape } from '../ground/shape.ts';
import type { Surface } from '../load.ts';
import { buildPrints } from '../prints.ts';
import type { MoonAir } from './air.ts';
import type { Rock } from './rocks.ts';

export function buildDust(air: MoonAir, shape: Shape, look: { readonly wide: Surface; readonly near: Surface; readonly pits: Surface }, rocks: readonly Rock[]) {
  const { here, noise, settle } = air, at = here.xz, n = normalWorldGeometry;
  const read = (surface: Surface, metres: number, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), p = vec2(at.x.mul(c).sub(at.y.mul(s)), at.x.mul(s).add(at.y.mul(c))).div(metres), v = texture(surface.normal, p).xyz.mul(2).sub(1); return { colour: texture(surface.colour, p).rgb, arh: texture(surface.arh, p).rgb, slope: vec2(v.x.mul(c).add(v.y.mul(s)), v.y.mul(c).sub(v.x.mul(s))) }; };
  /** The finest dents only show in front of the feet. Far away they would turn into a rough carpet. */ const away = cameraPosition.sub(positionWorld).length(), close = smoothstep(14, 2, away), middle = smoothstep(60, 12, away);
  const huge = read(look.pits, 47, 2.3), big = read(look.pits, 14, 0.9), wide = read(look.wide, 3.7, 0.3), near = read(look.near, 0.9, 1.7), stain = noise(vec3(at.mul(0.011), 0.4)), spots = noise(vec3(at.mul(0.07), 0.8));
  const slope = huge.slope.mul(0.55).add(big.slope.mul(0.8)).add(wide.slope.mul(middle.mul(0.27).add(0.08))).add(near.slope.mul(close.mul(0.26))), normal = normalize(vec3(n.x.add(slope.x), n.y, n.z.sub(slope.y)));
  const albedo = vec3(0.27, 0.262, 0.25).mul(mix(float(0.62), float(1.3), smoothstep(0.25, 0.7, stain.g))).mul(spots.b.mul(0.35).add(0.85)).mul(wide.arh.b.mul(0.5).add(0.75)).mul(near.arh.r.mul(0.35).add(0.68)), ao = big.arh.r.mul(wide.arh.r).mul(near.arh.r);
  const material = new THREE.MeshStandardNodeMaterial(); material.normalNode = normalize(cameraViewMatrix.mul(vec4(normal, 0)).xyz);
  settle(material, { albedo, roughness: float(0.96), ao }, { shade: shaded(), extra: albedo.mul(ao).mul(air.creatures(normal)) });
  const ground = new THREE.Mesh(shapeOf(shape), material); ground.receiveShadow = true; ground.castShadow = true; ground.frustumCulled = false; ground.name = 'moon dust';
  const prints = buildPrints(settle, { albedo, normal, roughness: float(0.96), ao, options: { extra: albedo.mul(ao).mul(air.creatures(normal)) } }, { depth: 0.035, rim: 0.012, crumbs: 0.018, inside: vec3(0.72), lamp: vec3(...LIGHT.moon), noise });

  // --- stones: a few large ones, very many small ones, each with a long shadow ---
  const STONES = 1500, stones = rocks.map((rock) => { const mesh = new THREE.InstancedMesh(rock.geometry, rock.look(0.8), STONES / rocks.length); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'stones'; return mesh; });
  { const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), spot = new THREE.Vector3(), size = new THREE.Vector3(); for (let i = 0; i < STONES; i++) { let x: number, z: number; do { z = 8 - chance() * 172; const wide = 2.2 + chance() ** 1.8 * 44; x = pathX(Math.max(MOON.door.z, Math.min(-3, z))) + (chance() < 0.5 ? -wide : wide); } while ((Math.abs(x) < 3.6 && z > -8.5 && z < 1.5) || Math.hypot(x - MOON.door.x, z - MOON.door.z) < 3); const s = 0.018 + chance() ** 9 * 0.4 * smooth(2.4, 7, Math.abs(x - pathX(z))) + chance() ** 4 * 0.07; turn.setFromEuler(new THREE.Euler(chance() * 0.7, chance() * 7, chance() * 0.7)); stones[i % stones.length]!.setMatrixAt(Math.floor(i / stones.length), matrix.compose(spot.set(x, groundAt(x, z) + s * 0.22, z), turn, size.setScalar(s))); } }

  // --- plaster: chips that come off the walls and never fall ---
  const COUNT = 170, { half, length, height } = TUNING.room, chips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.06, 0.012, 0.045), settle(new THREE.MeshStandardNodeMaterial(), { albedo: vec3(0.62, 0.57, 0.5), roughness: float(0.9) }), COUNT); chips.frustumCulled = false; chips.castShadow = true;
  const from = Array.from({ length: COUNT }, () => { const side = Math.floor(chance() * 4), a = chance(), y = chance() * height, x = side < 2 ? (side * 2 - 1) * half * 0.97 : (a * 2 - 1) * half, z = side < 2 ? -a * length : side === 2 ? -length * 0.98 : -0.1; return { at: side === 3 ? new THREE.Vector3((a * 2 - 1) * half, height * 0.98, -chance() * length) : new THREE.Vector3(x, y, z), way: new THREE.Vector3(x * 0.05 + (chance() - 0.5) * 0.16, 0.06 + chance() * 0.2, (z + length / 2) * 0.03 + (chance() - 0.5) * 0.16), spin: new THREE.Vector3(chance() - 0.5, chance() - 0.5, chance() - 0.5).multiplyScalar(1.6), size: 0.35 + chance() ** 3 * 2.4, late: chance() * 1.6 }; });
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), angles = new THREE.Euler(), place = new THREE.Vector3(), scale = new THREE.Vector3();
  return {
    object: new THREE.Group().add(ground, ...stones, chips, prints.object), press: prints.press,
    /** Seconds since the walls let go. */
    float(since: number): void { chips.visible = since > 0.2 && since < 60; if (!chips.visible) return; for (const [i, one] of from.entries()) { const t = Math.max(0, since - 0.4 - one.late); place.copy(one.at).addScaledVector(one.way, t * (1 + t * 0.05)); turn.setFromEuler(angles.set(one.spin.x * t, one.spin.y * t, one.spin.z * t)); chips.setMatrixAt(i, matrix.compose(place, turn, scale.setScalar(t > 0 ? one.size * Math.min(1, t * 3) : 0))); } chips.instanceMatrix.needsUpdate = true; },
  };
}
