// @ts-nocheck -- the shader language of three.js outruns its types
/** The ground: rippled dry sand, wet sand that mirrors the sky, stones on the seabed, puddles where the sea was. */
import * as THREE from 'three/webgpu';
import { texture, vec2, vec3, float, mix, smoothstep, clamp, max, min, normalize, cameraViewMatrix, normalWorldGeometry, sin, sub, fract, uv, instancedBufferAttribute, instanceIndex, hash, length, positionLocal, cos, transformNormalToView, vec4, pow, mrt } from 'three/tsl';
import { ISLAND } from '../../../core/island.ts';
import type { Surface } from '../load.ts';
import type { Air } from './air.ts';
import type { Shape } from './shape.ts';

export interface SandLook { readonly ripples: Surface; readonly fine: Surface; readonly stony: Surface }
export function buildSand(air: Air, shape: Shape, look: SandLook) {
  const geometry = new THREE.BufferGeometry(), { u, here, noise } = air;
  geometry.setIndex(new THREE.BufferAttribute(shape.index, 1)); geometry.setAttribute('position', new THREE.BufferAttribute(shape.position, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(shape.normal, 3)); geometry.computeBoundingSphere();
  const at = here.xz, high = here.y, spots = noise(vec3(at.mul(0.013), 0.31)).toVar(), lumps = noise(vec3(at.mul(0.06), 0.73)).toVar();
  const read = (surface: Surface, metres: number, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), p = vec2(at.x.mul(c).sub(at.y.mul(s)), at.x.mul(s).add(at.y.mul(c))).div(metres), n = texture(surface.normal, p).xyz.mul(2).sub(1); return { colour: texture(surface.colour, p).rgb, arh: texture(surface.arh, p).rgb, slope: vec2(n.x.mul(c).add(n.y.mul(s)), n.y.mul(c).sub(n.x.mul(s))) }; };
  const wide = read(look.ripples, 9.5, 0.7), near = read(look.fine, 2.1), stone = read(look.stony, 7);

  /** Everything the sea covered is seabed. It stays soaked. */
  const bed = smoothstep(ISLAND.sea + 0.35, ISLAND.sea - 0.25, high.add(lumps.r.sub(0.5).mul(0.5))), stones = clamp(smoothstep(0.5, 0.62, spots.g.add(lumps.g.sub(0.5).mul(0.35)).add(stone.arh.b.sub(0.5).mul(0.22))).mul(bed.mul(0.8).add(0.25)), 0, 1);
  const lap = smoothstep(0.55, 0.05, high.sub(u.sea)), soaked = clamp(max(max(bed, lap), u.wet.mul(0.92)), 0, 1).toVar();
  const relief = mix(wide.arh.b.mul(0.65).add(near.arh.b.mul(0.35)), stone.arh.b, stones), pool = clamp(smoothstep(0.5, 0.37, relief.mul(0.42).add(lumps.r.mul(0.6)).add(spots.r.mul(0.18))).mul(bed.mul(0.95).add(u.wet.mul(0.5))), 0, 1).mul(smoothstep(0.93, 0.985, normalWorldGeometry.y)).toVar();

  const dry = wide.colour.mul(near.colour.div(0.42).clamp(0.45, 1.6)).mul(vec3(1.2, 1.06, 0.9)), ground = mix(dry, stone.colour.mul(vec3(0.94, 0.95, 0.98)), stones), weed = smoothstep(0.5, 0.68, spots.b.add(lumps.b.mul(0.2)).sub(0.1)).mul(bed).mul(stones);
  // Water darkens sand because light gets trapped in it.
  const albedo = mix(ground, pow(ground, vec3(1.35)).mul(vec3(0.44, 0.44, 0.46)), soaked).mul(mix(vec3(1), vec3(0.42, 0.55, 0.34), weed)).mul(mix(float(1), float(0.5), pool));
  const roughness = mix(mix(mix(wide.arh.g, stone.arh.g, stones).mul(0.25).add(0.72), mix(float(0.36), float(0.5), stones), soaked), float(0.045), pool);
  const slope = mix(wide.slope.mul(0.75).add(near.slope.mul(0.42)), stone.slope.mul(0.95), stones).mul(mix(float(1), float(0.62), soaked));
  // Rain drops rings into the puddles.
  const rings = (() => { const p = at.mul(5.5), cell = p.floor(), id = cell.x.mul(127.1).add(cell.y.mul(311.7)), age = fract(u.clock.mul(1.5).add(hash(id))), d = fract(p).sub(vec2(hash(id.add(3)), hash(id.add(7))).mul(0.5).add(0.25)), r = length(d), wave = sin(r.sub(age.mul(0.42)).mul(62)).mul(smoothstep(0.07, 0, r.sub(age.mul(0.42)).abs())).mul(age.oneMinus()); return d.div(max(r, 0.01)).mul(wave).mul(u.rain).mul(0.34); })();
  const bumps = mix(slope, rings, pool), n = normalWorldGeometry, normal = normalize(vec3(n.x.add(bumps.x), n.y, n.z.sub(bumps.y).add(0)));

  const material = new THREE.MeshStandardNodeMaterial();
  material.normalNode = normalize(cameraViewMatrix.mul(vec4(normal, 0)).xyz);
  air.settle(material, { albedo, roughness, ao: mix(mix(wide.arh.r, stone.arh.r, stones), float(1), pool) });
  const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true; mesh.castShadow = false; mesh.frustumCulled = false; mesh.name = 'sand';

  // --- footprints: a dent with a soft rim, pressed into the last sixty steps ---
  const COUNT = 60, prints = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.36, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial(), COUNT), born = new Float32Array(COUNT).fill(-1);
  { const p = uv().sub(0.5).mul(2), heel = length(p.sub(vec2(0, -0.52)).mul(vec2(1.55, 2.3))), sole = length(p.sub(vec2(0.05, 0.3)).mul(vec2(1.2, 1.55))), shape = min(heel, sole), dent = smoothstep(0.98, 0.72, shape), rim = smoothstep(1.4, 1.02, shape).mul(dent.oneMinus()), m = prints.material;
    const colour = mix(vec3(0.2, 0.155, 0.11), vec3(0.05, 0.045, 0.04), soaked);
    air.settle(m, { albedo: colour, roughness: float(0.75), ao: float(0.6) });
    m.transparent = true; m.depthWrite = false; m.opacityNode = dent.mul(0.62).add(rim.mul(0.14)); m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4;
    m.mrtNode = mrt({ velocity: vec4(0) }); }
  prints.frustumCulled = false; prints.count = COUNT; prints.receiveShadow = true; prints.renderOrder = 2;
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), yaw = new THREE.Quaternion(), nowhere = new THREE.Matrix4().makeScale(0, 0, 0); let nextPrint = 0;
  for (let i = 0; i < COUNT; i++) prints.setMatrixAt(i, nowhere);
  return {
    object: new THREE.Group().add(mesh, prints),
    /** Leaves a footprint. */
    press(x: number, y: number, z: number, heading: number, left: boolean, normalAt: THREE.Vector3): void {
      const side = left ? -0.11 : 0.11, px = x + Math.cos(heading) * side, pz = z - Math.sin(heading) * side;
      turn.setFromUnitVectors(up, normalAt).multiply(yaw.setFromAxisAngle(up, heading));
      prints.setMatrixAt(nextPrint, matrix.compose(new THREE.Vector3(px, y + 0.006, pz), turn, new THREE.Vector3(left ? -1 : 1, 1, 1))); prints.instanceMatrix.needsUpdate = true; born[nextPrint] = 1; nextPrint = (nextPrint + 1) % COUNT;
    },
  };
}
