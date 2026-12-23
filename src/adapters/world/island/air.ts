// @ts-nocheck -- the shader language of three.js outruns its types
/** What every part of the island shares: its lights, its haze, the height of the ground, and how scans become part of the scene. */
import * as THREE from 'three/webgpu';
import { Fn, uniform, texture, vec2, vec3, vec4, float, exp, normalize, length, positionWorld, cameraPosition, max, clamp, lights, mix, smoothstep, fog, normalMap, texture3D, normalWorld, dot, positionViewDirection, output } from 'three/tsl';
import type { Skylight } from '../skylight.ts';
import { MAP, type Shape } from './shape.ts';

export type Air = ReturnType<typeof buildAir>;
export function buildAir(skylight: Skylight, shape: Shape, wispLamp: THREE.PointLight) {
  const u = { sea: uniform(-2.2), storm: uniform(0), rain: uniform(0), wind: uniform(4), clock: uniform(0), /** Where the wind goes. */ gale: uniform(new THREE.Vector2(0.18, 1).normalize()), origin: uniform(new THREE.Vector3()), /** How wet the open ground is. */ wet: uniform(0), flash: uniform(0) };
  const sun = new THREE.DirectionalLight('#ffffff', 3), flash = new THREE.DirectionalLight('#c6d4ff', 0);
  sun.castShadow = true; sun.shadow.mapSize.set(3072, 3072); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.2;
  Object.assign(sun.shadow.camera, { left: -34, right: 34, top: 30, bottom: -30, near: 10, far: 260 });
  const lamps = [sun, flash, wispLamp];

  const half = new Uint16Array(shape.map.length); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(shape.map[i]!);
  const heights = new THREE.DataTexture(half, MAP.size, MAP.size, THREE.RedFormat, THREE.HalfFloatType);
  Object.assign(heights, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  /** Place counted from the start of the island. */ const here = positionWorld.sub(u.origin);
  const groundAt = (xz, level = 0) => texture(heights, xz.sub(vec2(MAP.x, MAP.z)).div(MAP.wide), level).r;

  /** How much of a thing the haze leaves, and the colour it gives instead. */
  const veil = Fn(([at]) => {
    const way = at.sub(cameraPosition).toConst(), far = length(way).toConst(), dir = way.div(max(far, 0.001)).toConst(), thick = skylight.u.haze.mul(u.rain.mul(1.1).add(1)).toConst();
    const amount = exp(far.mul(thick).negate()).oneMinus().toConst();
    return vec4(skylight.mirrored(normalize(vec3(dir.x, max(dir.y, 0.03), dir.z)), float(0.35)).mul(mix(float(1), float(0.82), u.rain)), amount);
  });
  const hazy = (colour, at = positionWorld) => { const v = veil(at).toConst(); return mix(colour, v.rgb, v.a); };

  /** Gives a surface the light of this place. */
  function settle(material: THREE.MeshStandardNodeMaterial, { albedo, roughness, ao = float(1), metal = float(0) }, options: { extra?: unknown } = {}): THREE.MeshStandardNodeMaterial {
    material.colorNode = albedo; material.roughnessNode = roughness; material.metalnessNode = metal; material.envNode = vec3(0); material.lightsNode = lights(lamps); material.fog = false;
    let sky = skylight.glow({ albedo, roughness, ao, metal });
    if (options.extra) sky = sky.add(options.extra);
    material.emissiveNode = sky;
    // Haze goes over everything, sunlight included.
    material.outputNode = Fn(() => { const v = veil(positionWorld).toConst(); return vec4(mix(output.rgb, v.rgb, v.a), output.a); })();
    return material;
  }
  /** Turns a scan into a part of the island: same light, same haze, and wet when it rains. */
  function adopt(group: THREE.Object3D, look: { tint?: THREE.Color; soaked?: number; leaves?: boolean; rough?: number } = {}): THREE.Object3D {
    const known = new Map<THREE.Material, THREE.Material>();
    group.traverse((one) => {
      const mesh = one as THREE.Mesh; if (!mesh.isMesh) return;
      const from = mesh.material as THREE.MeshStandardMaterial;
      let to = known.get(from) as THREE.MeshStandardNodeMaterial | undefined;
      if (!to) {
        to = look.leaves ? new THREE.MeshSSSNodeMaterial() : new THREE.MeshStandardNodeMaterial();
        const soak = max(float(look.soaked ?? 0), u.wet).toVar(), base = (from.map ? texture(from.map) : vec4(vec3(from.color), 1)), porous = mix(float(1), float(0.5), soak), albedo = base.rgb.mul(vec3(look.tint ?? new THREE.Color(1, 1, 1))).mul(porous);
        const rough = (from.roughnessMap ? texture(from.roughnessMap).g : float(from.roughness)).mul(look.rough ?? 1).mul(mix(float(1), float(0.42), soak)).clamp(0.08, 1);
        if (from.normalMap) to.normalNode = normalMap(texture(from.normalMap), vec2(1));
        if (look.leaves) { to.thicknessColorNode = albedo.mul(vec3(1.5, 1.6, 0.5)); to.thicknessDistortionNode = float(0.35); to.thicknessAmbientNode = float(0.02); to.thicknessAttenuationNode = float(1); to.thicknessPowerNode = float(3); to.thicknessScaleNode = float(2.2); }
        settle(to, { albedo, roughness: rough, ao: from.aoMap ? texture(from.aoMap).r : float(1), metal: float(0) });
        if (from.alphaTest > 0 || from.transparent) { to.opacityNode = base.a; to.alphaTest = 0.45; to.side = THREE.DoubleSide; } else to.side = from.side;
        known.set(from, to);
      }
      mesh.material = to; mesh.castShadow = mesh.receiveShadow = true;
    });
    return group;
  }
  const noise = (at) => texture3D(skylight.noise, at, 0);
  return { u, sun, flash, lamps, skylight, here, groundAt, veil, hazy, settle, adopt, noise };
}
