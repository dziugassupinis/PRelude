// @ts-nocheck -- the shader language of three.js outruns its types
/** Palms and dune grass, grown in code. The wind pushes them in the shader: a sway in the evening, bent over in the storm. */
import * as THREE from 'three/webgpu';
import { Fn, attribute, instancedBufferAttribute, texture, vec3, vec4, float, mix, sin, cos, normalize, length, positionGeometry, varyingProperty, cameraViewMatrix, faceDirection, uv, max, smoothstep, hash, dot, positionPrevious } from 'three/tsl';
import { groundAt, pathX } from '../../../core/island.ts';
import { noise } from '../../../core/noise.ts';
import type { Surface } from '../load.ts';
import type { Air } from './air.ts';

const random = (seed: number) => () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
const GOLDEN = 2.399963;

/** One tree: a ringed trunk that leans, and a crown of feathered fronds from fresh to dry. */
function growPalm(seed: number): { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry } {
  const r = random(seed), tall = 7.4 + r() * 3.4, lean = 1.1 + r() * 2.1, curve = 1.7 + r() * 0.7, spine = (t: number) => new THREE.Vector3(lean * t ** curve, tall * t, Math.sin(t * 2.4) * 0.22), rings = 60, sides = 14;
  const at: number[] = [], normal: number[] = [], uvs: number[] = [], index: number[] = [];
  for (let j = 0; j <= rings; j++) { const t = j / rings, c = spine(t), scar = (j % 3 === 0 ? 0.012 : 0), wide = 0.135 + 0.17 * Math.exp(-t * 13) - t * 0.035 + scar; for (let k = 0; k <= sides; k++) { const a = k / sides * Math.PI * 2, nx = Math.cos(a), nz = Math.sin(a); at.push(c.x + nx * wide, c.y - 0.4 * (1 - t) ** 8, c.z + nz * wide); normal.push(nx, 0.05, nz); uvs.push(k / sides * 1.2, t * tall / 1.5); } }
  for (let j = 0; j < rings; j++) for (let k = 0; k < sides; k++) { const a = j * (sides + 1) + k, b = a + 1, c = a + sides + 1, d = c + 1; index.push(a, c, d, a, d, b); }
  const trunk = new THREE.BufferGeometry().setIndex(index); trunk.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); trunk.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3)); trunk.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2)); trunk.setAttribute('tint', new THREE.Float32BufferAttribute(new Float32Array(at.length), 3)); trunk.setAttribute('flex', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 0 ? at[i - i % 3 + 1]! / tall : 0)), 3));

  const P: number[] = [], Nn: number[] = [], C: number[] = [], F: number[] = [], I: number[] = [], top = spine(1), up = new THREE.Vector3(0, 1, 0), p = new THREE.Vector3(), side = new THREE.Vector3(), out = new THREE.Vector3(), flat = new THREE.Vector3();
  const put = (v: THREE.Vector3, n: THREE.Vector3, colour: readonly number[], along: number, phase: number) => { P.push(v.x, v.y, v.z); Nn.push(n.x, n.y, n.z); C.push(...colour); F.push(1, along, phase); return P.length / 3 - 1; };
  const FRONDS = 27;
  for (let f = 0; f < FRONDS; f++) {
    const age = f / (FRONDS - 1), turn = f * GOLDEN + r() * 0.3, long = (3.4 + r() * 1.2) * (0.66 + 0.34 * Math.min(1, age * 3)), rise = 1.32 - age * 1.75 + (r() - 0.5) * 0.16, droop = 0.85 + age * 0.5 + r() * 0.3, phase = r(), dry = age > 0.9 ? 0.9 : age > 0.8 ? 0.35 : 0;
    const fresh = [0.055 + 0.05 * (1 - age), 0.135 + 0.055 * (1 - age), 0.018], old = [0.2, 0.125, 0.05], colour = fresh.map((value, i) => value + (old[i]! - value) * dry), bone = [0.24, 0.25, 0.07].map((value, i) => value + (old[i]! - value) * dry);
    side.set(-Math.sin(turn), 0, Math.cos(turn));
    const line: THREE.Vector3[] = [], dirs: THREE.Vector3[] = []; p.copy(top).add(new THREE.Vector3(Math.cos(turn) * 0.09, -age * 0.32, Math.sin(turn) * 0.09));
    for (let s = 0; s <= 30; s++) { const t = s / 30, e = rise - droop * t ** 1.35; out.set(Math.cos(turn) * Math.cos(e), Math.sin(e), Math.sin(turn) * Math.cos(e)); line.push(p.clone()); dirs.push(out.clone()); p.addScaledVector(out, long / 30); }
    for (let s = 0; s < 30; s += 2) { const a = line[s]!, b = line[s + 2]!, d = dirs[s]!, wa = Math.max(0.009, 0.028 * (1 - s / 32)), wb = Math.max(0.009, 0.028 * (1 - (s + 2) / 32)); flat.crossVectors(side, d).normalize(); const i = [put(a.clone().addScaledVector(side, wa), flat, bone, s / 30, phase), put(a.clone().addScaledVector(side, -wa), flat, bone, s / 30, phase), put(b.clone().addScaledVector(side, wb), flat, bone, (s + 2) / 30, phase), put(b.clone().addScaledVector(side, -wb), flat, bone, (s + 2) / 30, phase)]; I.push(i[0]!, i[2]!, i[3]!, i[0]!, i[3]!, i[1]!); }
    const PAIRS = 54;
    for (let l = 0; l < PAIRS; l++) for (const hand of [-1, 1]) {
      const t = 0.09 + (l + r() * 0.5) / PAIRS * 0.9, s = Math.min(29.99, t * 30), a = line[Math.floor(s)]!, d = dirs[Math.floor(s)]!, from = a.clone().addScaledVector(d, (s % 1) * long / 30), size = (0.2 + Math.sin(Math.min(1, t * 1.08) ** 0.72 * Math.PI) * 0.56) * (0.9 + r() * 0.2) * (dry > 0.5 ? 0.75 : 1);
      flat.crossVectors(side, d).normalize(); if (flat.y < 0) flat.negate();
      const forward = 0.5 + t * 0.65, fall = 0.2 + age * 0.55 + r() * 0.24, aim = side.clone().multiplyScalar(hand * Math.cos(forward)).addScaledVector(d, Math.sin(forward)).addScaledVector(up, -fall).addScaledVector(flat, 0.28).normalize(), tip = aim.clone().addScaledVector(up, -0.5 - r() * 0.35).normalize(), edge = new THREE.Vector3().crossVectors(aim, flat).normalize(), n = new THREE.Vector3().crossVectors(edge, aim).normalize(); if (n.y < 0) n.negate();
      const wide = 0.024 + 0.008 * r(), mid = from.clone().addScaledVector(aim, size * 0.52), end = mid.clone().addScaledVector(tip, size * 0.48), light = 0.82 + r() * 0.36, c = colour.map((value) => value * light), ct = c.map((value, i) => value * 0.8 + [0.17, 0.15, 0.03][i]! * 0.28), ph = phase + l * 0.021 + hand * 0.3;
      const v = [put(from.clone().addScaledVector(edge, wide * 0.5), n, c, t, ph), put(from.clone().addScaledVector(edge, -wide * 0.5), n, c, t, ph), put(mid.clone().addScaledVector(edge, wide), n, c, t + 0.06, ph), put(mid.clone().addScaledVector(edge, -wide), n, c, t + 0.06, ph), put(end, n, ct, t + 0.14, ph)];
      I.push(v[0]!, v[2]!, v[3]!, v[0]!, v[3]!, v[1]!, v[2]!, v[4]!, v[3]!);
    }
  }
  const crown = new THREE.BufferGeometry().setIndex(I); crown.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); crown.setAttribute('normal', new THREE.Float32BufferAttribute(Nn, 3)); crown.setAttribute('tint', new THREE.Float32BufferAttribute(C, 3)); crown.setAttribute('flex', new THREE.Float32BufferAttribute(F, 3));
  crown.userData.top = top; crown.userData.tall = tall;
  return { trunk, crown };
}

/** Where the trees stand: groups on both sides of the way, never on it, and never in front of the first view. */
const SPOTS: readonly (readonly [x: number, z: number, lean: number, size: number])[] = [
  [-8.5, -8, -1.1, 1], [-11.5, -12, -0.7, 0.86], [-10, -4.5, -2.4, 1.08], [9.5, -9.5, -1.9, 1.05], [12.5, -6, -0.5, 0.9], [13.5, -14, -1.4, 1], [-15.5, -18, -1.2, 1.1], [-14, -24, -1.7, 0.92], [15, -22, -1.6, 1.12], [18.5, -18, -0.9, 0.95], [-19, -11, -0.6, 1], [20, -9, -2.2, 1.02],
  [-22, -20, -1.5, 0.9], [23, -26, -1.3, 1], [-7.5, 6, 0.4, 1.05], [6.5, 7, 2.6, 0.95], [-13, 9, 1.2, 1.1], [14, 10, 0.2, 1], [-20, 3, -2.9, 0.92], [21, 2, 1.9, 1.08], [-28, -9, -1, 1.1], [29, -14, -1.8, 0.96], [-27, -28, -1.2, 1], [30, -30, -1.6, 1.05], [-36, -17, -0.8, 1], [37, -22, -1.3, 1.1], [0.5, 12, 1.6, 1], [-4, 17, 2.2, 1.12], [8, 19, 0.9, 1], [27, 12, 0.3, 1.05], [-27, 13, -0.4, 1],
];

export function buildPalms(air: Air, bark: Surface) {
  const object = new THREE.Group(), { u } = air, KINDS = 3;
  for (let kind = 0; kind < KINDS; kind++) {
    const { trunk, crown } = growPalm(101 + kind * 77), mine = SPOTS.filter((_, i) => i % KINDS === kind), where = new Float32Array(mine.length * 4), how = new Float32Array(mine.length * 4);
    mine.forEach(([x, z, lean, size], i) => { where.set([x, groundAt(x, z) - 0.12, z, size], i * 4); how.set([Math.cos(-lean), Math.sin(-lean), (i * 0.37 + kind * 0.21) % 1, 0], i * 4); });
    const { top, tall } = crown.userData as { top: THREE.Vector3; tall: number };
    for (const [geometry, leaves] of [[trunk, false], [crown, true]] as const) {
      const place = instancedBufferAttribute(new THREE.InstancedBufferAttribute(where, 4), 'vec4'), pose = instancedBufferAttribute(new THREE.InstancedBufferAttribute(how, 4), 'vec4'), flex = attribute('flex', 'vec3'), facing = varyingProperty('vec3', 'vFacing');
      const turned = (v) => vec3(v.x.mul(pose.x).add(v.z.mul(pose.y)), v.y, v.z.mul(pose.x).sub(v.x.mul(pose.y)));
      const material = leaves ? new THREE.MeshSSSNodeMaterial() : new THREE.MeshStandardNodeMaterial();
      /** Where a point of the tree is at a time. */
      const swayed = (clock) => {
        const force = u.wind.div(24).toConst(), gust = sin(clock.mul(0.9).add(place.x.mul(0.11)).add(place.z.mul(0.07))).mul(0.3).add(sin(clock.mul(2.3).add(pose.z.mul(20))).mul(0.16)).add(0.78).toConst(), gale = vec3(u.gale.x, 0, u.gale.y).toConst();
        const raw = leaves ? positionGeometry.sub(vec3(top.x, top.y, top.z)) : positionGeometry, up = (leaves ? float(1) : flex.x).toConst(), sway = gale.mul(force.mul(force).mul(gust).mul(3.1).add(sin(clock.mul(0.8).add(pose.z.mul(9))).mul(0.07))).mul(up.mul(up)).toConst();
        const stem = turned(leaves ? vec3(top.x, top.y, top.z) : raw).add(sway).sub(vec3(0, dot(sway, sway).mul(0.055), 0)).toConst();
        if (!leaves) return stem.mul(place.w).add(place.xyz);
        // The wind turns each frond towards where it blows, further out more so, and never stretches it.
        const arm = turned(raw).toConst(), size = max(length(arm), 0.001).toConst(), loose = flex.y.mul(0.75).add(0.3).toConst(), flutter = sin(clock.mul(mix(float(2.2), float(13), force)).add(flex.z.mul(41))).mul(force.mul(0.12).add(0.018)).mul(flex.y).toConst();
        const pushed = normalize(arm.div(size).add(gale.mul(force.mul(1.75).mul(gust).mul(loose).add(flutter))).add(vec3(0, flutter.mul(1.2).add(force.mul(0.16)), 0))).mul(size);
        return stem.add(pushed).mul(place.w).add(place.xyz);
      };
      // The steady camera has to know where each leaf was a picture ago, or it throws away what it has gathered and the edges turn into steps.
      material.positionNode = Fn(() => { facing.assign(turned(attribute('normal', 'vec3'))); positionPrevious.assign(swayed(u.clockBefore)); return swayed(u.clock); })();
      const n = leaves ? normalize(facing).mul(faceDirection) : normalize(facing);
      material.normalNode = normalize(cameraViewMatrix.mul(vec4(n, 0)).xyz);
      if (leaves) {
        const albedo = attribute('tint', 'vec3').mul(mix(float(1), float(0.72), u.wet));
        air.settle(material, { albedo, roughness: mix(float(0.42), float(0.24), u.wet), ao: float(0.8) });
        material.thicknessColorNode = albedo.mul(vec3(1.15, 1.3, 0.55)); material.thicknessDistortionNode = float(0.4); material.thicknessAmbientNode = float(0.12); material.thicknessAttenuationNode = float(1); material.thicknessPowerNode = float(2.4); material.thicknessScaleNode = float(1.5); material.side = THREE.DoubleSide;
      } else {
        const at = uv(), arh = texture(bark.arh, at); air.settle(material, { albedo: texture(bark.colour, at).rgb.mul(vec3(1.7, 1.55, 1.4)).mul(mix(float(1), float(0.5), u.wet)), roughness: mix(arh.g, float(0.4), u.wet.mul(0.8)), ao: arh.r });
      }
      const mesh = new THREE.Mesh(geometry, material); mesh.count = mine.length; mesh.frustumCulled = false; mesh.castShadow = mesh.receiveShadow = true; mesh.name = leaves ? 'palm leaves' : 'palm trunks'; object.add(mesh);
      void tall;
    }
  }
  return { object };
}

/** Marram grass on the dunes: tufts of long, bent blades. */
export function buildDuneGrass(air: Air) {
  const { u } = air, r = random(9), at: number[] = [], bend: number[] = [], index: number[] = [], BLADES = 17, STEPS = 4;
  for (let b = 0; b < BLADES; b++) {
    const a = r() * Math.PI * 2, x = Math.cos(a) * r() * 0.13, z = Math.sin(a) * r() * 0.13, tall = 0.42 + r() * 0.55, lean = 0.12 + r() * 0.42, cx = Math.cos(a), cz = Math.sin(a), wide = 0.0045 + r() * 0.0035;
    for (let s = 0; s <= STEPS; s++) { const t = s / STEPS, w = wide * (1 - t * 0.9), px = x + cx * lean * t * t * tall, pz = z + cz * lean * t * t * tall, y = tall * (t - 0.18 * lean * t * t); at.push(px - cz * w, y, pz + cx * w, px + cz * w, y, pz - cx * w); bend.push(t, tall, b / BLADES, t, tall, b / BLADES); if (s) { const i = at.length / 3; index.push(i - 4, i - 2, i - 1, i - 4, i - 1, i - 3); } }
  }
  const geometry = new THREE.BufferGeometry().setIndex(index); geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); geometry.setAttribute('bend', new THREE.Float32BufferAttribute(bend, 3)); geometry.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(at.length), 3));
  const places: number[] = [];
  for (let i = 0; i < 26000 && places.length < 4 * 3400; i++) { const x = (r() - 0.5) * 95, z = 26 - r() * 58, away = Math.abs(x - pathX(z)); if (away < 3.2 || Math.hypot(x, z + 3.2) < 5.4 || noise(x * 0.16, z * 0.16 + 4) + noise(x * 0.5, z * 0.5) * 0.4 < 0.62 - Math.min(0.62, away * 0.016) + Math.max(0, (-14 - z) * 0.035)) continue; places.push(x, groundAt(x, z) - 0.03, z, 0.75 + r() * 0.6); }
  const place = instancedBufferAttribute(new THREE.InstancedBufferAttribute(new Float32Array(places), 4), 'vec4'), flex = attribute('bend', 'vec3'), seed = hash(place.x.mul(91.7).add(place.z.mul(37.3)).abs()), up = varyingProperty('float', 'vUp'), dry = varyingProperty('float', 'vDry'), facing = varyingProperty('vec3', 'vGrass');
  const material = new THREE.MeshSSSNodeMaterial();
  material.positionNode = Fn(() => {
    const angle = seed.mul(6.283), c = cos(angle).toConst(), s = sin(angle).toConst(), p = positionGeometry, turned = vec3(p.x.mul(c).add(p.z.mul(s)), p.y, p.z.mul(c).sub(p.x.mul(s))).mul(place.w).toConst(), force = u.wind.div(24).toConst();
    const gust = air.gusts.gust(place.xz).mul(1.05).add(0.3).add(sin(u.clock.mul(2.1).add(place.x.mul(0.35)).sub(place.z.mul(0.42))).mul(0.16)).add(sin(u.clock.mul(mix(float(3), float(15), force)).add(flex.z.mul(31)).add(seed.mul(17))).mul(0.12)).toConst(), push = force.mul(gust).mul(1.7).add(0.05).mul(flex.x.mul(flex.x)).toConst(), size = max(length(turned), 0.001).toConst();
    up.assign(flex.x); dry.assign(hash(seed.mul(977).add(flex.z.mul(57)))); facing.assign(normalize(vec3(c.mul(0.5), 0.9, s.mul(0.5))));
    const now = normalize(turned.div(size).add(vec3(u.gale.x, 0, u.gale.y).mul(push))).mul(size).add(place.xyz).toConst(); positionPrevious.assign(now); return now;
  })();
  material.normalNode = normalize(cameraViewMatrix.mul(vec4(normalize(facing), 0)).xyz);
  const albedo = mix(vec3(0.1, 0.12, 0.03), mix(vec3(0.34, 0.28, 0.13), vec3(0.17, 0.19, 0.055), dry), smoothstep(0, 0.7, up)).mul(mix(float(0.55), float(1), up)).mul(mix(float(1), float(0.7), u.wet));
  air.settle(material, { albedo, roughness: float(0.6), ao: up.mul(0.7).add(0.3) });
  material.thicknessColorNode = albedo.mul(1.7); material.thicknessDistortionNode = float(0.3); material.thicknessAmbientNode = float(0.1); material.thicknessAttenuationNode = float(1); material.thicknessPowerNode = float(2); material.thicknessScaleNode = float(1.2); material.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(geometry, material); mesh.count = places.length / 4; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.name = 'dune grass';
  return { object: mesh };
}
