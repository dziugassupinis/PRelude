// @ts-nocheck -- the shader language of three.js outruns its types
/** Three squids as large as whales. Their skin is clear, light runs through it in waves, and their arms trail behind them like slow flags. */
import * as THREE from 'three/webgpu';
import { Fn, uniform, attribute, vec2, vec3, vec4, float, sin, cos, mix, smoothstep, pow, abs, dot, normalize, positionPrevious, varying, fract, exp, normalView, positionViewDirection } from 'three/tsl';
import { mix as blend, smooth } from '../../../core/noise.ts';
import { trace } from '../glowing.ts';
import type { MoonAir } from './air.ts';

type V = [number, number, number];
/** Builds the resting body. It swims with its pointed end first, towards -z. `limb` says: how far along, which part, its own rhythm, and which way it points from the middle. */
function body(): THREE.BufferGeometry {
  const position: number[] = [], normal: number[] = [], limb: number[] = [], index: number[] = [];
  const point = (p: V, n: V, l: [number, number, number, number]) => { position.push(...p); normal.push(...n); limb.push(...l); return position.length / 3 - 1; };
  const weave = (base: number, along: number, around: number) => { for (let j = 0; j < along; j++) for (let i = 0; i < around; i++) { const a = base + j * (around + 1) + i, b = a + 1, c = a + around + 1, d = c + 1; index.push(a, c, b, b, c, d); } };
  const wide = (s: number) => 1.62 * Math.sin(Math.min(1, s * 1.3) * Math.PI / 2) ** 0.8 * (1 - 0.2 * smooth(0.75, 1, s)) + 0.02;
  // Mantle and head, one smooth shape with a collar between them.
  { const along = 90, around = 40, base = position.length / 3, r = (s: number) => (s < 0.8 ? wide(s / 0.8) : blend(1.02, 0.78, smooth(0.8, 1, s)) + 0.2 * Math.sin((s - 0.8) / 0.2 * Math.PI)); for (let j = 0; j <= along; j++) for (let i = 0; i <= around; i++) { const s = j / along, a = i / around * Math.PI * 2, z = -9 + s * 13.2, e = 0.004, tilt = -(r(Math.min(1, s + e)) - r(Math.max(0, s - e))) / (2 * e * 13.2), size = Math.hypot(1, tilt); point([Math.cos(a) * r(s) * 1.07, Math.sin(a) * r(s) * 0.92, z], [Math.cos(a) / size, Math.sin(a) / size, tilt / size], [s, 0, 0, a]); } weave(base, along, around); }
  // Two wide fins at the pointed end.
  for (const side of [-1, 1]) { const along = 44, out = 16, base = position.length / 3; for (let j = 0; j <= along; j++) for (let i = 0; i <= out; i++) { const a = j / along, b = i / out, z = -8.7 + a * 7.4; point([side * (wide((z + 9) / 10.56) * 0.9 + b * 3.3 * Math.sin(Math.PI * Math.min(1, a * 1.02)) ** 0.75), 0.12, z + b * 0.9], [0, 1, 0], [a, 1, b, side]); } weave(base, along, out); }
  // Eight arms, and two long ones with a paddle at the end.
  for (let k = 0; k < 10; k++) { const long = k >= 8, turn = long ? (k === 8 ? 0.15 : Math.PI - 0.15) : (k + 0.5) / 8 * Math.PI * 2, size = long ? 17 : 8.6 + (k % 3) * 0.8, along = long ? 90 : 52, around = 9, base = position.length / 3; for (let j = 0; j <= along; j++) for (let i = 0; i <= around; i++) { const l = j / along, a = i / around * Math.PI * 2, r = long ? 0.1 + 0.02 * (1 - l) + 0.26 * smooth(0.8, 0.9, l) * (1 - smooth(0.93, 1, l)) : 0.27 * (1 - l) ** 0.85 + 0.012; point([Math.cos(turn) * 0.62 + Math.cos(a) * r, Math.sin(turn) * 0.56 + Math.sin(a) * r, 3.9 + l * size], [Math.cos(a), Math.sin(a), 0], [l, long ? 3 : 2, k, turn]); } weave(base, along, around); }
  // Eyes.
  for (const side of [-1, 1]) { const base = position.length / 3, N = 14; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const a = j / N * Math.PI, b = i / N * Math.PI * 2, n: V = [Math.sin(a) * Math.cos(b), Math.cos(a), Math.sin(a) * Math.sin(b)]; point([side * 0.98 + n[0] * 0.36, 0.05 + n[1] * 0.42, 2.85 + n[2] * 0.42], n, [0, 4, 0, side]); } weave(base, N, N); }
  const geometry = new THREE.BufferGeometry().setIndex(index); for (const [name, from, size] of [['position', position, 3], ['normal', normal, 3], ['limb', limb, 4]] as const) geometry.setAttribute(name, new THREE.Float32BufferAttribute(from, size)); return geometry;
}
/** Where each one swims, as points it passes: from behind, close over the player's head, then away towards Saturn. */
const WAYS: readonly { readonly size: number; readonly late: number; readonly tint: V; readonly core: V; readonly path: readonly V[] }[] = [
  { size: 1.5, late: 0, tint: [0.1, 0.62, 0.95], core: [1, 0.42, 0.2], path: [[46, 40, 78], [22, 24, 6], [-3, 15.5, -58], [-20, 25, -128], [-34, 58, -250], [-26, 108, -470]] },
  { size: 1.05, late: 0.1, tint: [0.42, 0.3, 1], core: [1, 0.3, 0.55], path: [[-66, 42, 50], [-40, 25, -26], [-15, 19, -86], [9, 30, -152], [28, 64, -280], [16, 116, -490]] },
  { size: 0.86, late: 0.2, tint: [0.08, 0.85, 0.72], core: [0.9, 0.62, 0.2], path: [[82, 26, -8], [44, 17, -58], [15, 17.5, -100], [-9, 29, -168], [-24, 62, -300], [-46, 112, -510]] },
];

export function buildSquids(air: MoonAir) {
  const { noise } = air, geometry = body(), object = new THREE.Group(), clock = uniform(0), before = uniform(0);
  const all = WAYS.map(({ size, tint, core, path, late }, k) => {
    const u = { beat: uniform(0), power: uniform(0) }, limb = attribute('limb', 'vec4'), own = (time) => time.mul(1 / size ** 0.6).add(k * 7.3), t = own(clock), l = limb.x, part = limb.y, p = attribute('position', 'vec3'), is = (n: number) => abs(part.sub(n)).lessThan(0.5);
    const bent = (t) => {
      const at = p.toVar(), sway = pow(l, 1.45).toConst(), beat = limb.z.mul(1.9).add(limb.w).toConst();
      // The mantle breathes, fins roll in waves, arms follow late.
      const breathe = sin(t.mul(1.5).sub(at.z.mul(0.32))).mul(0.055).add(1); at.assign(is(0).select(vec3(at.xy.mul(breathe), at.z), at));
      at.assign(is(1).select(at.add(vec3(0, sin(l.mul(7.5).sub(t.mul(2.3))).mul(limb.z.pow(1.3)).mul(0.95).add(limb.z.mul(limb.z).mul(0.35)), 0)), at));
      const long = is(3).select(float(2.3), float(1)).toConst(), splay = sin(l.mul(Math.PI)).mul(is(3).select(0.5, 1.15)), arms = vec3(cos(limb.w).mul(splay).add(sin(l.mul(4.6).sub(t.mul(1.25)).add(beat)).mul(sway).mul(long)), sin(limb.w).mul(splay).add(cos(l.mul(3.7).sub(t.mul(1.05)).add(beat.mul(1.4))).mul(sway).mul(long).mul(0.85)), sin(l.mul(2.8).sub(t.mul(0.8)).add(beat)).mul(sway).mul(0.8));
      at.assign(is(2).or(is(3)).select(at.add(arms), at));
      at.y.addAssign(sin(at.z.mul(0.19).sub(t.mul(0.85))).mul(0.42)); at.x.addAssign(sin(at.z.mul(0.13).sub(t.mul(0.6))).mul(0.3));
      return at;
    }, place = Fn(() => { positionPrevious.assign(bent(own(before))); return bent(t); })();
    const material = new THREE.MeshBasicNodeMaterial(); Object.assign(material, { side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false, blending: THREE.NormalBlending, premultipliedAlpha: true }); material.positionNode = place; material.colorNode = vec3(0);
    const rest = varying(p), kind = varying(limb.y), far = varying(limb.x), extra = varying(limb.zw), I = (n: number) => abs(kind.sub(n)).lessThan(0.5).select(1, 0), T = vec3(...tint), C = vec3(...core);
    material.outputNode = Fn(() => {
      const facing = abs(dot(normalize(normalView), positionViewDirection)).toConst(), rim = pow(facing.oneMinus(), 2.4).toConst(), mantle = float(I(0)).toConst(), fin = float(I(1)).toConst(), arm = float(I(2)).add(I(3)).toConst(), eye = float(I(4)).toConst(), run = rest.z.mul(0.42).add(t.mul(2.1)).toConst();
      const skin = noise(rest.mul(0.16).add(vec3(0, 0, k * 0.37))).toConst(), fine = noise(rest.mul(0.62)).toConst(), cells = smoothstep(0.5, 0.72, fine.b.add(skin.b.sub(0.45).mul(0.6))).toConst();
      // Waves of light run from the head to the tip, broken up by the pattern of the skin.
      const wave = pow(sin(run.add(skin.g.mul(5))).mul(0.5).add(0.5), 3).toConst(), pulse = u.beat.mul(exp(abs(fract(t.mul(0.16)).mul(20).sub(12).add(rest.z)).mul(-0.42))).toConst();
      const inside = exp(pow(rest.z.add(1.2).div(3.4), 2).negate()).mul(pow(facing, 2.6)).mul(mantle).toConst(), nerve = pow(facing, 7).mul(smoothstep(-8.5, -5, rest.z)).mul(mantle);
      const dots = smoothstep(0.32, 0.1, vec2(fract(far.mul(26)).sub(0.5), 0).length()).mul(pow(facing, 3)).mul(arm).mul(smoothstep(1, 0.7, far)), veins = smoothstep(0.4, 0.05, abs(fract(far.mul(24)).sub(0.5))).mul(fin).mul(extra.x.oneMinus());
      // The skin changes its colour with the angle, like oil on water.
      const sheen = mix(T, T.zxy.mul(0.55).add(T.mul(0.45)), smoothstep(0.75, 0.2, facing).mul(skin.b.mul(0.9).add(0.2))).toConst(), pen = exp(abs(rest.x).mul(-26)).mul(mantle).mul(smoothstep(-8.6, -7, rest.z)).mul(smoothstep(1.6, 0, rest.z));
      // Eyes like those of a real squid: a silver ring, and a dark pupil that looks sideways.
      const look = abs(rest.x).sub(0.98).div(0.36), pupil = smoothstep(0.72, 0.8, look), iris = smoothstep(0.25, 0.6, look).mul(pupil.oneMinus());
      const light = sheen.mul(rim.mul(0.62).add(0.02)).add(sheen.mul(pen).mul(0.5)).add(T.mul(cells).mul(wave.mul(0.8).add(0.05)).mul(mantle.mul(0.8).add(fin.mul(0.7)).add(arm.mul(0.35)))).add(C.mul(inside.mul(skin.g.mul(0.9).add(0.12)).add(nerve.mul(0.12)))).add(mix(T, vec3(0.8, 0.95, 1), 0.5).mul(dots.mul(wave.mul(1.4).add(0.35)))).add(T.mul(veins).mul(0.16)).add(mix(T, vec3(1), 0.4).mul(pulse).mul(0.9)).add(vec3(1, 0.9, 0.7).mul(eye).mul(iris.mul(1.5).add(0.05).add(pupil.mul(0.01))));
      const thick = rim.mul(0.4).add(0.06).add(inside.mul(0.1)).add(cells.mul(0.1)).add(eye.mul(0.9)).mul(mix(float(1), extra.x.oneMinus().mul(0.6).add(0.15), fin)).mul(mix(float(1), far.oneMinus().mul(0.7).add(0.3), arm)).clamp(0, 0.9);
      return vec4(light.mul(mix(float(1), extra.x.oneMinus().mul(0.75).add(0.25), fin)).mul(u.power), thick.mul(u.power.clamp(0, 1)));
    })();
    const mesh = new THREE.Mesh(geometry, material); mesh.scale.setScalar(size); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'squid'; trace(mesh); object.add(mesh);
    return { mesh, u, late, size, tint, curve: new THREE.CatmullRomCurve3(path.map((one) => new THREE.Vector3(...one)), false, 'centripetal') };
  });
  const ahead = new THREE.Vector3(), middle = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), look = new THREE.Matrix4(), turn = new THREE.Quaternion();
  return {
    object, all,
    /** `far` goes from 0 to 1 along the whole way. */
    update(dt: number, far: number, jumped: boolean): void {
      before.value = clock.value; clock.value += dt;
      for (const { mesh, u, late, curve } of all) {
        const t = Math.max(0, Math.min(0.999, (far - late) / 0.8)); mesh.visible = far > late; u.power.value = smooth(0, 0.08, t) * 0.8; u.beat.value = smooth(0.1, 0.3, t);
        curve.getPoint(t, mesh.position); const drift = smooth(0.9, 1, t) * 14; mesh.position.x += Math.sin(clock.value * 0.11 + late * 40) * drift; mesh.position.y += Math.sin(clock.value * 0.17 + late * 20) * (0.6 + drift * 0.4);
        curve.getTangent(Math.min(0.99, t), ahead); /* Pointed end first, the arms trail behind. The body is built along -z. */ look.lookAt(middle, ahead, up); turn.setFromRotationMatrix(look); if (mesh.userData.turned && !jumped) mesh.quaternion.slerp(turn, Math.min(1, dt * 0.9)); else { mesh.quaternion.copy(turn); mesh.userData.turned = true; }
      }
    },
  };
}
export type Squids = ReturnType<typeof buildSquids>;
