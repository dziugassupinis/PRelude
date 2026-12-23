// @ts-nocheck -- the shader language of three.js outruns its types
/** Jellyfish that rise out of the craters, wander about, and then line up on both sides of the way to the last door. */
import * as THREE from 'three/webgpu';
import { Fn, uniform, uniformArray, attribute, instanceIndex, vec2, vec3, vec4, float, sin, cos, mix, smoothstep, pow, abs, exp, normalize, cross, varying, positionViewDirection, positionView, positionPrevious, dFdx, dFdy } from 'three/tsl';
import { CRATERS, MOON, groundAt, pathX, type MoonSky } from '../../../core/moon.ts';
import { mix as blend, smooth } from '../../../core/noise.ts';
import { Ripples } from '../../../core/ripple.ts';
import { chance } from '../../time/luck.ts';
import { trace } from '../glowing.ts';
import type { MoonAir } from './air.ts';

type V = [number, number, number];
const COUNT = 46, TINTS: readonly V[] = [[0.16, 0.7, 1], [0.55, 0.36, 1], [1, 0.36, 0.72], [0.14, 0.95, 0.8], [1, 0.6, 0.28]];
/** One animal, its bell one unit wide. `limb` says: how far along, which part, the angle, and across the ribbon or its own number. */
function body(): THREE.BufferGeometry {
  const position: number[] = [], limb: number[] = [], index: number[] = [];
  const point = (p: V, l: [number, number, number, number]) => { position.push(...p); limb.push(...l); };
  const weave = (base: number, along: number, around: number) => { for (let j = 0; j < along; j++) for (let i = 0; i < around; i++) { const a = base + j * (around + 1) + i, b = a + 1, c = a + around + 1, d = c + 1; index.push(a, c, b, b, c, d); } };
  // The bell and, a little smaller, its inside.
  for (const inner of [0, 1]) { const along = 20, around = 48, base = position.length / 3; for (let j = 0; j <= along; j++) for (let i = 0; i <= around; i++) { const l = j / along, a = i / around * Math.PI * 2, t = l * 1.78, r = Math.sin(t) * (inner ? 0.8 : 1), y = Math.cos(t) * (inner ? 0.5 : 0.78); point([Math.cos(a) * r, y, Math.sin(a) * r], [l, inner, a, 0]); } weave(base, along, around); }
  // Four ruffled arms in the middle.
  for (let k = 0; k < 4; k++) { const along = 110, base = position.length / 3, a = k / 4 * Math.PI * 2 + 0.4; for (let j = 0; j <= along; j++) for (let i = 0; i <= 6; i++) { const l = j / along; point([Math.cos(a) * 0.13, 0.1 - l * 2.5, Math.sin(a) * 0.13], [l, 2, a, i / 3 - 1]); } weave(base, along, 6); }
  // Fine tentacles from the rim.
  for (let k = 0; k < 22; k++) { const along = 24, base = position.length / 3, a = k / 22 * Math.PI * 2; for (let j = 0; j <= along; j++) for (let i = 0; i <= 1; i++) { const l = j / along; point([Math.cos(a) * 0.95, -0.17 - l * (2.7 + (k * 7 % 5) * 0.32), Math.sin(a) * 0.95], [l, 3, a, i * 2 - 1]); } weave(base, along, 1); }
  const geometry = new THREE.BufferGeometry().setIndex(index); geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); geometry.setAttribute('limb', new THREE.Float32BufferAttribute(limb, 4)); return geometry;
}

export function buildJellies(air: MoonAir) {
  const { noise } = air, vectors = () => Array.from({ length: COUNT }, () => new THREE.Vector4(0, -99, 0, 0)), at = vectors(), was = vectors(), up = vectors(), wasUp = vectors(), tint = vectors();
  const AT = uniformArray(at), WAS = uniformArray(was), UP = uniformArray(up), WASUP = uniformArray(wasUp), TINT = uniformArray(tint), id = instanceIndex, wave = uniform(0);
  // Each keeps its own ways: where it comes from, how it wanders, and its place beside the path.
  const rows = COUNT / 2, all = Array.from({ length: COUNT }, (_, i) => {
    const [cx, cz, wide] = CRATERS[i % 5 < 3 ? 0 : i % 5 === 3 ? 1 : 3]!, a = chance() * Math.PI * 2, r = Math.sqrt(chance()) * wide * 0.72, side = i % 2 ? 1 : -1, row = Math.floor(i / 2), z = blend(-86, MOON.door.z + 2.4, row / (rows - 1)), near = row / (rows - 1);
    const lane = new THREE.Vector3(pathX(z) + side * (blend(2.9, 2.05, near) + (row % 3) * 0.25), 0, z); lane.y = groundAt(lane.x, z) + 1.9 + (row % 2) * 0.75 + near * 0.5;
    return { home: new THREE.Vector3(cx + Math.cos(a) * r, 0, cz + Math.sin(a) * r), high: 5 + chance() ** 1.6 * 24, lane, size: 0.42 + chance() ** 2 * 1.25, small: 0.36 + chance() * 0.16, wakes: chance(), turns: chance() * Math.PI * 2, joins: (1 - near) * 0.42 + chance() * 0.16, rate: 0.75 + chance() * 0.4, beat: chance() * Math.PI * 2, tint: TINTS[Math.floor(chance() ** 1.3 * TINTS.length)]!, now: new THREE.Vector3(), speed: new THREE.Vector3(), glow: 0, /** 1 at its place beside the way. */ lined: 0, /** 1 when the light reaches it, then less and less. */ flash: 0 };
  }), ripples = new Ripples(all.map((one) => one.lane));

  const geometry = body(), limb = attribute('limb', 'vec4'), p = attribute('position', 'vec3'), l = limb.x, part = limb.y, is = (n: number) => abs(part.sub(n)).lessThan(0.5);
  /** Where a point of the body is, for a given beat of the heart. */
  const bent = (spot, stand) => {
    const beat = stand.w.toConst(), squeeze = pow(sin(beat).mul(0.5).add(0.5), 1.7).toConst(), q = p.toVar(), out = vec3(cos(limb.z), 0, sin(limb.z)).toConst(), side = vec3(sin(limb.z).negate(), 0, cos(limb.z)).toConst();
    const rim = l.mul(l), late = sin(beat.sub(l.mul(3.2)).sub(0.5)).toConst(), own = limb.z.mul(5).add(float(id).mul(1.7)).toConst(), slow = beat.mul(0.31).toConst();
    // The bell closes and lifts, its rim follows a moment later.
    const bell = vec3(p.x, p.y, p.z).mul(vec3(1).sub(vec3(0.3, -0.16, 0.3).mul(squeeze.mul(rim.mul(0.75).add(0.25))))).add(out.mul(sin(limb.z.mul(16)).mul(0.028).mul(rim))).sub(vec3(0, squeeze.mul(rim).mul(0.16), 0));
    const ruffle = sin(l.mul(31).add(own).sub(beat.mul(0.7))).add(sin(l.mul(53).add(own.mul(2)).sub(beat.mul(0.9))).mul(0.4)).mul(0.075).mul(limb.w).mul(abs(limb.w)), arm = p.add(side.mul(limb.w.mul(0.17).mul(sin(l.mul(2.6).add(0.45)).max(0.05)))).add(out.mul(ruffle.add(l.mul(0.2)))).add(vec3(sin(l.mul(3.1).sub(slow.mul(2.2)).add(own.mul(0.13))), late.mul(0.14), cos(l.mul(2.7).sub(slow.mul(1.9)).add(own.mul(0.11)))).mul(l.mul(0.42)));
    const pull = squeeze.mul(-0.26).mul(l.mul(-2.2).exp()), string = p.add(out.mul(pull.add(l.mul(l).mul(0.25)).add(late.mul(0.11).mul(l)))).add(vec3(sin(l.mul(4.4).sub(slow.mul(2.4)).add(own)), late.mul(0.2), cos(l.mul(3.8).sub(slow.mul(2)).add(own))).mul(l.mul(0.3))).add(side.mul(limb.w.mul(0.011)));
    q.assign(is(2).select(arm, is(3).select(string, bell)));
    // The body leans the way it swims.
    const y = normalize(stand.xyz).toConst(), x = normalize(cross(y, vec3(0.13, 0, 1))).toConst(), z = cross(x, y);
    return x.mul(q.x).add(y.mul(q.y)).add(z.mul(q.z)).mul(spot.w).add(spot.xyz);
  };
  const material = new THREE.MeshBasicNodeMaterial(); Object.assign(material, { side: THREE.DoubleSide, transparent: true, depthWrite: false, fog: false, premultipliedAlpha: true }); material.colorNode = vec3(0);
  material.positionNode = Fn(() => { positionPrevious.assign(bent(WAS.element(id), WASUP.element(id))); return bent(AT.element(id), UP.element(id)); })();
  const far = varying(l), kind = varying(part), round = varying(vec2(cos(limb.z), sin(limb.z))), wide = varying(limb.w), tone = varying(TINT.element(id)), own = varying(float(id).mul(0.137)), heart = varying(UP.element(id).w), I = (n: number) => abs(kind.sub(n)).lessThan(0.5).select(1, 0);
  material.outputNode = Fn(() => {
    // The shape is bent on the graphics card, so the way it faces is read from its neighbours on the screen.
    const n = normalize(cross(dFdx(positionView), dFdy(positionView))).toConst(), facing = abs(n.dot(positionViewDirection)).toConst(), rim = pow(facing.oneMinus(), 2.2).toConst(), bell = float(I(0)).toConst(), inner = float(I(1)).toConst(), arm = float(I(2)).toConst(), string = float(I(3)).toConst(), T = tone.xyz.toConst(), pale = mix(T, vec3(1), 0.45).toConst();
    const turn = round.y.atan(round.x).toConst(), veins = pow(abs(cos(turn.mul(8))), 14).mul(smoothstep(0.12, 0.4, far)).mul(smoothstep(1.02, 0.7, far)).toConst(), clover = smoothstep(0.1, 0.03, abs(far.sub(cos(turn.mul(4)).mul(0.07).add(0.24)))).toConst(), edge = smoothstep(0.84, 0.99, far).toConst(), cloud = noise(vec3(round.mul(far).mul(0.35), own)).g.toConst();
    const beat = sin(heart.sub(far.mul(2.4))).mul(0.5).add(0.5).toConst(), ripple = wave.mul(exp(abs(beat.sub(0.9)).mul(-7)));
    const light = T.mul(bell).mul(rim.mul(0.75).add(0.05).add(cloud.mul(0.09)).add(veins.mul(0.2)).add(edge.mul(beat.mul(0.5).add(0.25)))).add(pale.mul(clover).mul(bell.mul(0.5).add(inner.mul(0.3)))).add(T.mul(inner).mul(rim.mul(0.24).add(exp(far.mul(-3.6)).mul(0.75)).add(0.03)))
      .add(mix(T, pale, 0.6).mul(arm).mul(far.oneMinus().mul(0.26).add(0.04)).mul(pow(abs(wide), 3).mul(1.5).add(0.35)).mul(rim.mul(0.8).add(0.6))).add(T.mul(string).mul(far.oneMinus().mul(0.5).add(pow(sin(far.mul(46).add(heart.mul(-1))).mul(0.5).add(0.5), 9).mul(0.8)))).mul(ripple.add(1));
    const thick = bell.mul(rim.mul(0.3).add(0.07).add(edge.mul(0.12))).add(inner.mul(0.08)).add(arm.mul(0.16)).add(string.mul(0.1));
    return vec4(light.mul(tone.w), thick.mul(tone.w.clamp(0, 1)));
  })();
  const object = new THREE.Mesh(geometry, material); object.count = COUNT; object.frustumCulled = false; object.renderOrder = 6; object.name = 'jellyfish'; trace(object);
  /** How many shine from a touch right now. For tests. */ object.userData.lit = () => all.filter(({ flash }) => flash > 0.02).length;
  const free = new THREE.Vector3(), goal = new THREE.Vector3(), lean = new THREE.Vector3(); let clock = 0, fresh = true;

  return {
    object, all,
    /** Light runs from this one through the whole avenue. */ touch(which: number): void { ripples.start(which); },
    /** Gives the animals that the light reached. */
    update(dt: number, sky: MoonSky, jumped: boolean, body: { readonly x: number; readonly z: number }): { which: number; order: number }[] {
      clock += dt; if (jumped) fresh = true; wave.value = sky.path * 0.8; const reached = ripples.update(dt).filter(({ which }) => all[which]!.lined > 0.5); for (const { which, order } of reached) all[which]!.flash = Math.max(all[which]!.flash, 1 - order * 0.008);
      for (const [i, one] of all.entries()) {
        const awake = smooth(one.wakes * 0.6, one.wakes * 0.6 + 0.4, sky.jellies), lined = smooth(one.joins, one.joins + 0.42, sky.path), t = clock * 0.05 + one.turns, floor = groundAt(one.home.x, one.home.z);
        free.set(one.home.x + Math.sin(t * 2.1) * 7 + Math.sin(t * 5.3) * 1.6, floor - 3 + awake * (one.high + 3) + Math.sin(t * 6.1) * 1.2, one.home.z + Math.cos(t * 1.7) * 7 + Math.cos(t * 4.7) * 1.6);
        goal.copy(one.lane); goal.x += Math.sin(t * 7.3) * 0.16; goal.y += Math.sin(t * 9.1) * 0.2 + Math.sin(lined * Math.PI) * 5; free.lerp(goal, lined);
        // They make way for whoever comes close, and rise a little.
        { const side = Math.sign(one.lane.x - pathX(one.lane.z)), dx = free.x - body.x + side * 0.5, dz = free.z - body.z, away = Math.hypot(dx, dz) + 0.001, room = away > 2.3 ? 0 : (2.3 - away) * smooth(8, 4.5, free.y - groundAt(free.x, free.z)); free.x += dx / away * room; free.z += dz / away * room * 0.6; free.y += room * 0.35; }
        was[i]!.copy(at[i]!); wasUp[i]!.copy(up[i]!);
        one.beat += dt * one.rate * 2 * (1 + Math.sin(lined * Math.PI) * 0.7 + one.flash * 2.2); one.flash *= Math.exp(-dt * 1.5); free.y += (one.flash - one.flash ** 4) * 0.7; free.y -= Math.cos(one.beat) * 0.13 * one.size;
        if (fresh) one.speed.set(0, 0, 0); else if (dt > 0) one.speed.lerp(lean.subVectors(free, one.now).divideScalar(dt), Math.min(1, dt * 1.5));
        one.now.copy(free); one.lined = lined; lean.copy(one.speed).multiplyScalar(0.3); lean.y = Math.max(0, lean.y * 0.4) + 1; lean.normalize();
        at[i]!.set(free.x, free.y, free.z, blend(one.size, one.small, lined)); up[i]!.set(lean.x, lean.y, lean.z, one.beat); one.glow = awake * blend(0.85, 1.25, lined) * (1 + one.flash * 2.6); tint[i]!.set(...one.tint, one.glow);
        if (fresh) { was[i]!.copy(at[i]!); wasUp[i]!.copy(up[i]!); }
      }
      fresh = false; return reached;
    },
  };
}
export type Jellies = ReturnType<typeof buildJellies>;
