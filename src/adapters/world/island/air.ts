// @ts-nocheck -- the shader language of three.js outruns its types
/** What every part of the island shares: its lights, its haze, the height of the ground, and how scans become part of the scene. */
import * as THREE from 'three/webgpu';
import { Fn, cameraPosition, exp, float, length, max, mix, normalMap, normalWorldGeometry, normalize, positionWorld, smoothstep, texture, texture3D, uniform, varying, vec2, vec3, vec4 } from 'three/tsl';
import type { Skylight } from '../skylight.ts';
import { buildHeights } from '../ground/heights.ts';
import type { Shape } from '../ground/shape.ts';
import { settler } from '../settle.ts';
import { buildGusts } from './gusts.ts';

/** How much a metre of thick rain hides. */
export const CURTAIN = 0.0085;
export type Air = ReturnType<typeof buildAir>;
export function buildAir(skylight: Skylight, shape: Shape, wispLamp: THREE.PointLight) {
  const u = { sea: uniform(-2.2), storm: uniform(0), rain: uniform(0), wind: uniform(4), clock: uniform(0), /** The clock of the picture before. */ clockBefore: uniform(0), /** Where the wind goes. */ gale: uniform(new THREE.Vector2(0.18, 1).normalize()), origin: uniform(new THREE.Vector3()), /** How wet the open ground is. */ wet: uniform(0), flash: uniform(0), /** 1 while time stands still. */ still: uniform(0) };
  const sun = new THREE.DirectionalLight('#ffffff', 3), flash = new THREE.DirectionalLight('#c6d4ff', 0);
  sun.castShadow = true; sun.shadow.mapSize.set(3072, 3072); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.2;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 30, bottom: -30, near: 10, far: 260 });
  const lamps = [sun, flash, wispLamp];

  const gusts = buildGusts(skylight, u), groundAt = buildHeights(shape);
  /** Place counted from the start of the island. */ const here = positionWorld.sub(u.origin);

  /** Looked up at the corners of the triangles. The sand already uses all 16 pictures a shader may have, and rain is soft enough. */
  const rained = varying((() => { const way = positionWorld.sub(cameraPosition); return gusts.rain(way, length(way)); })(), 'vRained');
  /** How much of a thing the haze leaves, and the colour it gives instead. */
  const veil = Fn(([at]) => {
    const way = at.sub(cameraPosition).toConst(), far = length(way).toConst(), dir = way.div(max(far, 0.001)).toConst(), amount = exp(far.mul(skylight.u.haze).mul(u.rain.mul(0.8).add(1)).add(rained.mul(u.rain).mul(CURTAIN)).negate()).oneMinus().toConst();
    return vec4(skylight.mirrored(normalize(vec3(dir.x, max(dir.y, 0.03), dir.z)), float(0.35)).mul(mix(float(1), float(0.82), u.rain)), amount);
  });
  const hazy = (colour, at = positionWorld) => { const v = veil(at).toConst(); return mix(colour, v.rgb, v.a); };

  const noise = (at) => texture3D(skylight.noise, at, 0);
  const settle = settler(skylight, lamps, veil);
  /** Turns a scan into a part of the island: same light, same haze, and wet when it rains. */
  function adopt(group: THREE.Object3D, look: { tint?: THREE.Color; soaked?: number; leaves?: boolean; rough?: number; /** Rain water runs down its steep sides, in streams about this many metres apart. */ runs?: number } = {}): THREE.Object3D {
    const known = new Map<THREE.Material, THREE.Material>();
    group.traverse((one) => {
      const mesh = one as THREE.Mesh; if (!mesh.isMesh) return;
      const from = mesh.material as THREE.MeshStandardMaterial;
      let to = known.get(from) as THREE.MeshStandardNodeMaterial | undefined;
      if (!to) {
        to = look.leaves ? new THREE.MeshSSSNodeMaterial() : new THREE.MeshStandardNodeMaterial();
        const soak = max(float(look.soaked ?? 0), u.wet).toVar(), base = (from.map ? texture(from.map) : vec4(vec3(from.color), 1)), porous = mix(float(1), float(0.5), soak); let albedo = base.rgb.mul(vec3(look.tint ?? new THREE.Color(1, 1, 1))).mul(porous);
        let rough = (from.roughnessMap ? texture(from.roughnessMap).g : float(from.roughness)).mul(look.rough ?? 1).mul(mix(float(1), float(0.42), soak)).clamp(0.08, 1);
        if (from.normalMap) to.normalNode = normalMap(texture(from.normalMap), vec2(1));
        if (look.leaves) { to.thicknessColorNode = albedo.mul(vec3(1.5, 1.6, 0.5)); to.thicknessDistortionNode = float(0.35); to.thicknessAmbientNode = float(0.02); to.thicknessAttenuationNode = float(1); to.thicknessPowerNode = float(3); to.thicknessScaleNode = float(2.2); }
        // Water finds its way down between lumps that stay, so the streams stay too, and only what is in them moves.
        const runs = look.runs ? (() => { const p = here.div(look.runs * 6), n = noise(vec3(p.x, p.y.mul(0.09), p.z)), bed = n.b.mul(0.35).add(n.a.mul(0.65)), flows = noise(vec3(p.x.mul(2.2), p.y.mul(0.5).add(u.clock.mul(look.runs > 4 ? 0.085 : 0.16)), p.z.mul(2.2))).g; return smoothstep(0.62, 0.76, bed.add(flows.sub(0.5).mul(0.3))).mul(smoothstep(0.86, 0.5, normalWorldGeometry.y)).mul(u.wet).toVar(); })() : float(0);
        if (look.runs) { albedo = mix(albedo, vec3(0.42, 0.46, 0.48), runs.mul(look.runs > 4 ? 0.62 : 0.3)); rough = mix(rough, float(0.1), runs); }
        settle(to, { albedo, roughness: rough, ao: from.aoMap ? texture(from.aoMap).r : float(1), metal: float(0) });
        if (from.alphaTest > 0 || from.transparent) { to.opacityNode = base.a; to.alphaTest = 0.45; to.side = THREE.DoubleSide; } else to.side = from.side;
        known.set(from, to);
      }
      mesh.material = to; mesh.castShadow = mesh.receiveShadow = true;
    });
    return group;
  }
  return { u, sun, flash, lamps, skylight, gusts, here, groundAt, veil, hazy, settle, adopt, noise };
}
