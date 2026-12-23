// @ts-nocheck -- the shader language of three.js outruns its types
/**
 * The night above the storm: a sea of clouds below, northern lights above. Both are followed ray by
 * ray into one wide picture around the player, a sixteenth of it per frame. Stars and the moon are
 * drawn sharp on top of it.
 */
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, uniform, instanceIndex, instancedArray, texture, texture3D, textureStore, uvec2, vec2, vec3, vec4, float, uint, mix, clamp, exp, sqrt, max, min, pow, dot, abs, sign, atan, asin, sin, cos, smoothstep, length, hash, cameraWorldMatrix, uniformArray, acos, normalize } from 'three/tsl';
import { lasting, reached, type Wave } from '../../../core/aurora.ts';
import { smooth } from '../../../core/noise.ts';
import { TUNING } from '../../../core/tuning.ts';
import { scatter } from '../grain.ts';
import { LIGHT } from '../ground/shape.ts';
import type { Lumps } from '../lumps.ts';
import { buildStars } from '../stars.ts';

/** What a touch turns the green into, one after another: rose, gold, blue, violet. In the sky, and as light on the snow. */
const DYES = [[1, 0.09, 0.3], [1, 0.46, 0.05], [0.05, 0.4, 1], [0.5, 0.1, 1]] as const, GREEN = [0.02, 0.1, 0.06] as const;
const WIDE = 3072, TALL = 1280, PI = Math.PI;
/** From a direction to a place in the picture. The horizon is in the middle and gets the most room. */
const placeOf = (dir) => { const rise = asin(clamp(dir.y, -1, 1)).div(PI / 2); return vec2(atan(dir.x, dir.z.negate()).div(2 * PI).add(0.5), sign(rise).mul(sqrt(abs(rise))).mul(0.5).add(0.5)); };

export function buildHeavens(noise: Lumps, disc: THREE.Texture) {
  const u = { clock: uniform(0), aurora: uniform(0), moonAt: uniform(new THREE.Vector3(...LIGHT.mountain)), moonlight: uniform(new THREE.Color(0.74, 0.86, 1)), /** Where the eye is: metres along and across, and above the clouds. */ eye: uniform(new THREE.Vector3(0, 20, 0)), frame: uniform(0, 'uint'), blend: uniform(1), /** Whether any wave runs. */ touched: uniform(0), /** What the northern lights throw on the snow. */ tint: uniform(new THREE.Color(...GREEN)) };
  const starts = Array.from({ length: TUNING.sky.most }, () => new THREE.Vector4(0, 1, 0, 0)), dyes = Array.from({ length: TUNING.sky.most }, () => new THREE.Vector4()), S = uniformArray(starts), D = uniformArray(dyes);
  const map = new THREE.StorageTexture(WIDE, TALL), memory = instancedArray(WIDE * TALL, 'vec4'), stars = buildStars(noise);
  Object.assign(map, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });
  const read = (at) => texture3D(noise.box, at, 0);

  /** Dark blue, paler towards the horizon and around the moon. */
  const night = Fn(([dir]) => { const up = max(dir.y, 0), near = max(dot(dir, u.moonAt), 0).toConst(); return mix(vec3(0.022, 0.04, 0.076), vec3(0.0022, 0.0048, 0.0135), pow(up, 0.36)).add(vec3(u.moonlight).mul(pow(near, 9).mul(0.028).add(pow(near, 90).mul(0.06)))); });

  /** Curtains of light, high up. Thin wandering lines, drawn out upwards. */
  const curtains = Fn(([dir, jitter]) => {
    const sum = vec3(0).toVar(), t = u.clock;
    Loop(32, ({ i }) => {
      const h = float(i).add(jitter.mul(0.8)).div(32).toConst(), high = h.mul(0.62).add(1).toConst(), p = dir.xz.div(dir.y.add(0.2)).mul(high).toConst(), q = vec2(p.x.mul(0.86).add(p.y.mul(0.5)), p.y.mul(0.86).sub(p.x.mul(0.5))).toConst();
      const bend = read(vec3(q.x.mul(0.11), q.y.mul(0.05).add(t.mul(0.0021)), t.mul(0.0043))).r.sub(0.5).mul(3.6).toConst(), swirl = read(vec3(q.x.mul(0.34).add(t.mul(0.004)), 0.37, t.mul(0.007))).r.sub(0.5).mul(0.7).toConst(), across = q.y.add(bend).add(swirl).toConst();
      const line = (middle, wide) => exp(abs(across.sub(middle)).div(wide).negate());
      const thread = line(float(-2.1), float(0.052)).mul(1.5).add(line(float(-1.3), float(0.03)).mul(0.9)).add(line(float(-2.75), float(0.036)).mul(0.8)).add(line(float(0.55), float(0.045)).mul(0.8)).add(exp(abs(across.add(1.9)).mul(-1.1)).mul(0.05)).toConst();
      const rays = pow(read(vec3(q.x.mul(0.9), t.mul(0.011), 0.8)).g.mul(1.1).add(read(vec3(q.x.mul(3.1).add(t.mul(0.03)), 0.2, t.mul(0.02))).b.mul(0.75)), 2.4).mul(1.35).max(0.05), patch = smoothstep(0.32, 0.62, read(vec3(q.mul(0.07), t.mul(0.003))).r).mul(0.85).add(0.15);
      const tall = smoothstep(0, 0.07, h).mul(exp(h.mul(-2.5))).toConst(), tint = mix(mix(vec3(0.1, 1, 0.46), vec3(0.16, 0.7, 0.75), smoothstep(0.1, 0.45, h)), vec3(0.62, 0.16, 0.72), smoothstep(0.35, 0.95, h));
      sum.addAssign(tint.mul(thread).mul(rays).mul(patch).mul(tall));
    });
    return sum.mul(smoothstep(0.03, 0.26, dir.y)).mul(0.25);
  });

  /** Height of the clouds at a place, compared with their level. */
  const lumps = Fn(([p]) => { const wide = read(vec3(p.mul(0.00062), 0.21).add(vec3(0, 0, u.clock.mul(0.0006)))).toConst(), mid = read(vec3(p.x.mul(0.0031).add(u.clock.mul(0.0009)), 0.63, p.y.mul(0.0031))).toConst(), fine = read(vec3(p.x.mul(0.013).add(u.clock.mul(0.002)), 0.17, p.y.mul(0.013))).toConst(); return wide.g.sub(0.45).mul(74).add(mid.g.sub(0.45).mul(34)).add(fine.b.sub(0.45).mul(9)).sub(17); });
  const sea = Fn(([dir, jitter, behind]) => {
    const down = max(dir.y.negate(), 0.0012).toConst(), near = max(u.eye.y.sub(26), 1).div(down).toConst(), far = min(u.eye.y.add(46).div(down), 15000).toConst(), left = float(1).toVar(), glow = vec3(0).toVar(), seen = float(0).toVar();
    const span = far.sub(near).max(1).toConst(), moon = vec3(u.moonlight).mul(0.36), toMoon = max(dot(dir, u.moonAt), 0), silver = pow(toMoon, 5).mul(1.1).add(0.55).toConst(), last = near.toVar();
    Loop(34, ({ i }) => {
      const k = float(i).add(jitter).div(34).toConst(), t = near.add(span.mul(mix(k, k.mul(k), smoothstep(400, 6000, span)))).toConst(), dt = t.sub(last).max(0.5).toConst(); last.assign(t);
      const p = u.eye.xz.add(dir.xz.mul(t)).toConst(), y = u.eye.y.add(dir.y.mul(t)).toConst(), top = lumps(p).toConst(), inside = top.sub(y).toConst();
      If(inside.greaterThan(0), () => {
        const lamp = u.moonAt.xz.normalize(), ahead = lumps(p.add(lamp.mul(26))).toConst(), further = lumps(p.add(lamp.mul(80))).toConst(), open = clamp(top.sub(ahead).div(26).add(0.42), 0, 1).mul(clamp(top.sub(further).div(80).add(0.62), 0, 1)).toConst();
        const light = moon.mul(open.mul(1.5).add(0.06)).mul(silver).add(vec3(0.017, 0.031, 0.062).mul(clamp(inside.div(-46).add(1), 0.35, 1))).add(vec3(u.tint).mul(1.25).mul(u.aurora).mul(clamp(top.div(40).add(0.6), 0.1, 1)).mul(0.5)).toConst();
        const pass = exp(min(inside, 14).mul(dt).mul(-0.012)).toConst(), took = left.mul(pass.oneMinus()).toConst(); glow.addAssign(light.mul(took)); seen.addAssign(t.mul(took)); left.mulAssign(pass);
      });
      If(left.lessThan(0.02), () => { Break(); });
    });
    const away = seen.div(max(left.oneMinus(), 0.001)), veil = exp(away.div(-5200)).toConst();
    return mix(behind, glow.div(max(left.oneMinus(), 0.001)), veil.mul(left.oneMinus()));
  });

  const ORDER = [0, 10, 2, 8, 5, 15, 7, 13, 1, 11, 3, 9, 4, 14, 6, 12];
  const paint = Fn(() => {
    const wide = WIDE / 4, x = instanceIndex.mod(wide).mul(4).add(u.frame.mod(4)), y = instanceIndex.div(wide).mul(4).add(u.frame.div(4)), v = vec2(float(x), float(y)).add(0.5).div(vec2(WIDE, TALL)).toConst(), turn = v.x.sub(0.5).mul(2 * PI).toConst(), s = v.y.mul(2).sub(1).toConst(), rise = s.mul(abs(s)).mul(PI / 2).toConst();
    const dir = vec3(sin(turn).mul(cos(rise)), sin(rise), cos(turn).mul(cos(rise)).negate()).toConst(), place = y.mul(WIDE).add(x).toConst(), jitter = hash(place.add(uint(u.clock.mul(83)).mul(7919))).toConst();
    const now = night(dir).toVar();
    If(dir.y.greaterThan(0.02).and(u.aurora.greaterThan(0.004)), () => { now.addAssign(curtains(dir, jitter).mul(u.aurora)); });
    If(dir.y.lessThan(0.004), () => { now.assign(sea(dir, jitter, now)); });
    const was = memory.element(place), next = mix(was, vec4(now, 1), u.blend).toConst(); was.assign(next); textureStore(map, uvec2(x, y), next).toWriteOnly();
  })().compute(WIDE * TALL / 16, [64]);

  /** Clouds, sky and northern lights in one direction. */
  // Read in four places that move with every picture, because the points of the sky are painted in turns, and that would show as a fine weave.
  const colour = (dir) => { const at = placeOf(dir).add(scatter(u.clock).div(vec2(WIDE, TALL))).toVar(), one = (x: number, y: number) => texture(map, at.add(vec2(x / WIDE, y / TALL)), 0).rgb; return one(-1, -1).add(one(1, -1)).add(one(-1, 1)).add(one(1, 1)).mul(0.25); };
  /** The full moon: NASA's photo on a ball, seven times as large as the real one. */
  const SIZE = 0.056, moon = Fn(([dir]) => {
    // Measured on the flat picture, because a wide lens would pull it into an egg near the edge.
    const axis = (x, y, z) => cameraWorldMatrix.mul(vec4(x, y, z, 0)).xyz, ahead = axis(0, 0, -1).toConst(), depth = dot(u.moonAt, ahead).max(0.05).toConst(), off = dir.div(dot(dir, ahead).max(0.01)).sub(u.moonAt.div(depth)).toConst(), at = vec2(dot(off, axis(-1, 0, 0)), dot(off, axis(0, 1, 0))).mul(depth).div(SIZE).toConst(), r = length(at).toConst(), front = dot(dir, u.moonAt).greaterThan(0);
    const z = sqrt(max(at.x.mul(at.x).add(at.y.mul(at.y)).oneMinus(), 0)).toConst(), tilt = vec2(at.x.mul(0.94).sub(at.y.mul(0.34)), at.y.mul(0.94).add(at.x.mul(0.34))).toConst(), face = texture(disc, vec2(atan(tilt.x.negate(), z).div(2 * PI).add(0.5), asin(clamp(tilt.y, -1, 1)).div(PI).oneMinus().sub(0.5)), 0).rgb;
    return vec4(face.mul(face).mul(vec3(3.5, 3.55, 3.4)).add(0.1).mul(z.mul(0.22).add(0.78)), smoothstep(1.012, 0.985, r).mul(front.select(1, 0)));
  });
  /**
   * The sky while waves of colour run through it. They are too quick for the slow picture, so they come on top of it: what is
   * brighter there than the empty night must be northern lights, and those are bent, lit up and dyed.
   */
  const waving = Fn(([dir]) => {
    const push = vec3(0).toVar(), dye = vec3(0).toVar(), dyed = float(0).toVar(), shine = float(0).toVar(), ragged = read(vec3(dir.xz.mul(0.5), u.clock.mul(0.01))).r.sub(0.45).mul(0.8).add(read(vec3(dir.xz.mul(1.1), 0.3)).r.sub(0.45).mul(0.25)).toConst();
    Loop(TUNING.sky.most, ({ i }) => {
      const start = S.element(i).toConst(), colour = D.element(i).toConst();
      If(start.w.greaterThan(0), () => {
        const near = clamp(dot(dir, start.xyz), -1, 1).toConst(), late = start.w.sub(acos(near)).add(ragged.mul(smoothstep(0, 0.7, start.w))).toConst(), crest = exp(pow(late.sub(0.1).div(mix(float(0.42), float(0.13), smoothstep(0.1, 0, late))), 2).negate()).mul(smoothstep(0, 0.25, start.w)).mul(smoothstep(3.9, 2.2, start.w)).toConst(), behind = smoothstep(-0.06, 0.34, late).mul(colour.w).toConst();
        dye.assign(mix(dye, colour.rgb, behind)); dyed.assign(mix(dyed, 1, behind)); shine.addAssign(crest); push.addAssign(normalize(dir.sub(start.xyz.mul(near)).add(0.0001)).mul(sin(late.mul(11)).mul(crest).mul(0.055)));
      });
    });
    const bent = normalize(dir.add(push)).toConst(), empty = night(bent).toConst(), lights = max(colour(bent).sub(empty), 0).toConst(), bright = dot(lights, vec3(0.32, 0.62, 0.3)).toConst(), high = smoothstep(-0.01, 0.12, dir.y).toConst();
    const now = mix(lights, dye.mul(bright).mul(1.5).add(lights.mul(0.06)), dyed.mul(0.92)).mul(shine.min(1.6).mul(2.4).add(1)).add(dye.mul(shine.min(1)).mul(0.03).mul(u.aurora));
    return mix(colour(dir), empty.add(now), high);
  });
  /** Everything, sharp. For the sky itself. */
  const whole = Fn(([dir]) => {
    const base = vec3(0).toVar(); If(u.touched.greaterThan(0), () => { base.assign(waving(dir)); }).Else(() => { base.assign(colour(dir)); }); const clear = smoothstep(-0.004, 0.05, dir.y).toConst();
    If(clear.greaterThan(0), () => { const near = dot(dir, u.moonAt), m = moon(dir).toConst(); base.addAssign(stars(dir).mul(clear).mul(smoothstep(0.985, 0.9, near).mul(0.8).add(0.2)).mul(m.a.oneMinus()).mul(0.85)); base.assign(mix(base, m.rgb, m.a.mul(clear))); });
    return base;
  });
  let count = 0;
  return {
    u, map, colour, whole,
    /** Shows the waves, and lets them light the snow while they pass overhead. */
    waves(all: readonly Wave[], calm: boolean): void {
      u.touched.value = Number(all.length > 0); const [r, g, b] = GREEN, light = [r, g, b]; let flash = 0;
      for (let i = 0; i < TUNING.sky.most; i++) {
        const wave = all[i]; if (!wave) { starts[i]!.w = 0; continue; }
        const dye = DYES[wave.which % DYES.length]!, front = reached(wave.since), left = lasting(wave.since), late = front - Math.acos(Math.max(-1, Math.min(1, wave.y))), over = smooth(-0.3, 0.5, late) * left; starts[i]!.set(wave.x, wave.y, wave.z, Math.max(0.0001, front)); dyes[i]!.set(...dye, left);
        dye.forEach((much, k) => { light[k] = light[k]! + (much * 0.135 - light[k]!) * over; }); flash += Math.exp(-(((late - 0.1) / 0.6) ** 2)) * Math.min(1, front * 2);
      }
      (u.tint.value as THREE.Color).setRGB(light[0]!, light[1]!, light[2]!).multiplyScalar(1 + Math.min(1.4, flash) * (calm ? 0.8 : 3));
    },
    update(renderer: THREE.WebGPURenderer, all: boolean): void { u.blend.value = all ? 1 : 0.13; for (let i = 0; i < (all ? 16 : 1); i++) { count += 1; u.frame.value = ORDER[count % 16]; renderer.compute(paint); } },
  };
}
export type Heavens = ReturnType<typeof buildHeavens>;
