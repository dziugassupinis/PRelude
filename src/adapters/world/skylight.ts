// @ts-nocheck -- the shader language of three.js outruns its types
/**
 * The sky, and the light it gives. Air and clouds are followed ray by ray into one wide picture of
 * the sky, a sixteenth of it per frame. Blurred copies of that picture light everything else, so
 * the ground always matches the weather.
 */
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, uniform, instanceIndex, instancedArray, texture, texture3D, textureStore, uvec2, uvec3, vec2, vec3, vec4, float, uint, mix, clamp, exp, sqrt, max, min, pow, dot, normalize, abs, atan, asin, sin, cos, fract, smoothstep, floor, reflect, cross, select, normalWorld, cameraPosition, positionWorld, hash } from 'three/tsl';

export const SKY_WIDE = 2560, SKY_TALL = 640;
const NOISE = 96, ENV_WIDE = 96, ENV_TALL = 48, ROUGH = [0.12, 0.35, 0.65], BANDS = 4, EARTH = 6371, PI = Math.PI;

/** From a direction to a place in the picture of the sky. Straight ahead, -z, is in the middle, and the horizon gets the most room. */
export const skyAt = (dir) => vec2(atan(dir.x, dir.z.negate()).div(2 * PI).add(0.5), sqrt(asin(clamp(dir.y, 0, 1)).div(PI / 2)));

/** Lumpy noise that repeats, for the clouds. R is billowing, the others are finer and finer. */
function cloudNoise() {
  const box = new THREE.Storage3DTexture(NOISE, NOISE, NOISE);
  Object.assign(box, { format: THREE.RGBAFormat, type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, wrapR: THREE.RepeatWrapping, generateMipmaps: false });
  const hash3 = Fn(([cell, size]) => { const c = cell.add(size).mod(size), n = c.x.mul(157).add(c.y.mul(113)).add(c.z.mul(271)).add(size.mul(31)).toConst(); return vec3(hash(n), hash(n.add(7919)), hash(n.add(15773))); });
  const worley = Fn(([p, size]) => {
    const cell = floor(p.mul(size)).toConst(), inside = fract(p.mul(size)).toConst(), near = float(1).toVar();
    Loop({ start: -1, end: 1, type: 'int', condition: '<=', name: 'a' }, ({ a }) => { Loop({ start: -1, end: 1, type: 'int', condition: '<=', name: 'b' }, ({ b }) => { Loop({ start: -1, end: 1, type: 'int', condition: '<=', name: 'c' }, ({ c }) => { const o = vec3(float(a), float(b), float(c)).toConst(), d = o.add(hash3(cell.add(o), size)).sub(inside).toConst(); near.assign(min(near, dot(d, d))); }); }); });
    return sqrt(near).oneMinus().clamp(0, 1);
  });
  const value = Fn(([p, size]) => {
    const cell = floor(p.mul(size)).toConst(), f = fract(p.mul(size)).toConst(), u = f.mul(f).mul(f.mul(-2).add(3)).toConst(), h = (x, y, z) => hash3(cell.add(vec3(x, y, z)), size).x;
    return mix(mix(mix(h(0, 0, 0), h(1, 0, 0), u.x), mix(h(0, 1, 0), h(1, 1, 0), u.x), u.y), mix(mix(h(0, 0, 1), h(1, 0, 1), u.x), mix(h(0, 1, 1), h(1, 1, 1), u.x), u.y), u.z);
  });
  const fill = Fn(() => {
    const i = instanceIndex, at = uvec3(i.mod(NOISE), i.div(NOISE).mod(NOISE), i.div(NOISE * NOISE)), p = vec3(at).add(0.5).div(NOISE).toConst();
    const soft = value(p, float(4)).mul(0.5).add(value(p, float(8)).mul(0.28)).add(value(p, float(16)).mul(0.14)).add(value(p, float(32)).mul(0.08)).toConst();
    const w4 = worley(p, float(4)).toConst(), w8 = worley(p, float(8)).toConst(), w16 = worley(p, float(16)).toConst(), w24 = worley(p, float(24)).toConst();
    const lumps = w4.mul(0.625).add(w8.mul(0.25)).add(w16.mul(0.125)).toConst();
    textureStore(box, at, vec4(clamp(soft.sub(lumps.oneMinus()).div(max(lumps, 0.001)).mul(0.6).add(lumps.mul(0.5)), 0, 1), lumps, w8.mul(0.625).add(w16.mul(0.25)).add(w24.mul(0.125)), w24)).toWriteOnly();
  })().compute(NOISE ** 3, [64]);
  return { box, fill };
}

export function buildSkylight() {
  const u = {
    sun: uniform(new THREE.Vector3(0.36, 0.118, -0.92).normalize()), /** Strength of the sun outside the air. */ power: uniform(15), clock: uniform(0),
    /** 0 to 1: how much of the sky the clouds take, how thick and low they are. */ cover: uniform(0.5), storm: uniform(0), drift: uniform(new THREE.Vector2()),
    frame: uniform(0, 'uint'), blend: uniform(1), ground: uniform(new THREE.Color(0.28, 0.22, 0.15)),
    /** Lightning: where it is, and how bright. */ flashAt: uniform(new THREE.Vector3(0, 0.2, -1)), flash: uniform(0),
    /** Air close to the ground: how thick, and how far the haze lifts. */ haze: uniform(0.0016),
  };
  const map = new THREE.StorageTexture(SKY_WIDE, SKY_TALL), env = new THREE.StorageTexture(ENV_WIDE, ENV_TALL * BANDS), noise = cloudNoise(), memory = instancedArray(SKY_WIDE * SKY_TALL, 'vec4');
  for (const one of [map, env]) Object.assign(one, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false });

  const RAYLEIGH = vec3(5.802e-3, 13.558e-3, 33.1e-3), MIE = float(5.2e-3), OZONE = vec3(0.65e-3, 1.881e-3, 0.085e-3);
  /** How much air lies towards a direction, compared with straight up. */
  const airmass = Fn(([up]) => { const degrees = asin(clamp(up, -0.02, 1)).mul(180 / PI).toConst(); return float(1).div(max(up, 0).add(pow(degrees.add(6.08), -1.636).mul(0.506))); });
  /** Sunlight that is left at a height, in kilometres. */
  const sunlight = Fn(([high, up]) => { const m = airmass(up).toConst(); return exp(RAYLEIGH.mul(exp(high.div(-8)).mul(8)).add(MIE.mul(exp(high.div(-1.2)).mul(1.2))).add(OZONE.mul(15)).mul(m).negate()).mul(smoothstep(-0.06, 0.02, up)); });
  const lobe = Fn(([c, g]) => { const g2 = g.mul(g); return float(1 / (4 * PI)).mul(g2.oneMinus()).div(pow(g2.add(1).sub(g.mul(c).mul(2)), 1.5)); });
  /** Kilometres to a shell of air at a height, seen from the ground. */
  const shell = (up, high) => { const b = up.mul(EARTH); return sqrt(b.mul(b).add(float(2 * EARTH).mul(high)).add(high.mul(high))).sub(b); };

  const air = Fn(([dir]) => {
    const c = dot(dir, u.sun).toConst(), end = min(shell(dir.y, float(60)), 700).toConst(), sum = vec3(0).toVar(), depth = vec3(0).toVar(), last = float(0).toVar(), up = u.sun.y;
    const phaseR = c.mul(c).add(1).mul(3 / (16 * PI)).toConst(), phaseM = mix(lobe(c, float(0.76)), lobe(c, float(0.2)), 0.25).toConst();
    Loop(18, ({ i }) => {
      const t = pow(float(i).add(1).div(18), 2.2).mul(end).toConst(), dt = t.sub(last).toConst(), mid = t.add(last).mul(0.5).toConst(); last.assign(t);
      const high = mid.mul(dir.y).add(mid.mul(mid).div(2 * EARTH)).toConst(), r = exp(high.div(-8)).toConst(), m = exp(high.div(-1.2)).mul(u.storm.mul(1.5).add(1)).toConst();
      depth.addAssign(RAYLEIGH.mul(r).add(MIE.mul(m).mul(1.1)).add(OZONE.mul(max(abs(high.sub(25)).div(15).oneMinus(), 0))).mul(dt));
      const light = sunlight(high, up).toConst(), scatter = RAYLEIGH.mul(r).mul(phaseR).add(MIE.mul(m).mul(phaseM)), again = RAYLEIGH.mul(r).add(MIE.mul(m)).mul(0.055);
      sum.addAssign(exp(depth.negate()).mul(light.mul(scatter).add(sunlight(float(6), up.add(0.1)).mul(again).mul(0.55))).mul(dt));
    });
    return sum.mul(u.power);
  });

  const low = mix(float(1.15), float(0.75), u.storm), top = mix(float(2.9), float(4.6), u.storm);
  const thickness = Fn(([p, high, fine]) => {
    const h = clamp(high.sub(low).div(top.sub(low)), 0, 1).toConst(), drift = vec3(u.drift.x, u.clock.mul(0.002), u.drift.y);
    const at = p.add(drift).toConst(), big = texture3D(noise.box, at.mul(0.034), 0).toConst(), weather = texture3D(noise.box, vec3(at.x, 0.4, at.z).mul(vec3(0.0085, 1, 0.0085)), 0).g.toConst();
    const profile = smoothstep(0, mix(float(0.09), float(0.03), u.storm), h).mul(smoothstep(1, mix(float(0.25), float(0.55), u.storm), h)).toConst(), cover = clamp(u.cover.add(weather.sub(0.52).mul(1.1)), 0, 1).toConst();
    const base = clamp(big.r.mul(0.55).add(big.g.mul(0.45)).mul(profile).sub(cover.oneMinus().mul(0.88)).div(max(cover.mul(0.88).add(0.12), 0.05)).add(u.storm.mul(profile).mul(0.2)), 0, 1).toVar();
    If(fine.greaterThan(0.5).and(base.greaterThan(0)), () => { const small = texture3D(noise.box, at.mul(0.21).add(vec3(u.clock.mul(0.004), 0, 0)), 0).toConst(), edge = mix(small.b, small.b.oneMinus(), clamp(h.mul(4), 0, 1)).mul(0.36).mul(base.oneMinus()); base.assign(clamp(base.sub(edge).div(edge.oneMinus()), 0, 1)); });
    return base.mul(mix(float(11), float(15), u.storm));
  });

  /** Colour in rgb. The rest says how much cloud there is for lightning to light up. */
  const look = Fn(([dir, jitter]) => {
    const behind = air(dir).toVar(), t0 = shell(dir.y, low).toConst(), t1 = min(shell(dir.y, top), t0.add(26)).toConst(), size = t1.sub(t0).div(44).toConst();
    const left = float(1).toVar(), glow = vec3(0).toVar(), c = dot(dir, u.sun).toConst(), far = float(0).toVar(), weight = float(0).toVar();
    const phase = mix(max(lobe(c, float(0.78)).mul(0.9), lobe(c, float(0.28))), float(0.1), u.storm.mul(0.75)).add(0.018).toConst(), sun = sunlight(float(2.2), u.sun.y.add(0.035)).mul(u.power).mul(mix(float(1), float(0.02), u.storm)).toConst();
    const above = mix(vec3(0.2, 0.27, 0.42), vec3(0.27, 0.35, 0.43), u.storm).mul(u.power.mul(0.048)).toConst(), below = mix(vec3(0.33, 0.25, 0.22), vec3(0.1, 0.142, 0.165), u.storm).mul(u.power.mul(0.034)).toConst();
    Loop(44, ({ i }) => {
      const t = t0.add(size.mul(float(i).add(jitter))).toConst(), p = dir.mul(t).toConst(), high = p.y.add(t.mul(t).div(2 * EARTH)).toConst(), here = thickness(p, high, float(1)).toConst();
      If(here.greaterThan(0.002), () => {
        const deep = float(0).toVar();
        Loop(5, ({ i: j }) => { const s = pow(float(j).add(0.6), 1.7).mul(0.085).toConst(); deep.addAssign(thickness(p.add(u.sun.mul(s)), high.add(u.sun.y.mul(s)), float(0)).mul(float(j).mul(0.09).add(0.07))); });
        const h = clamp(high.sub(low).div(top.sub(low)), 0, 1), lit = exp(deep.negate()).add(exp(deep.mul(-0.22)).mul(0.32)).add(exp(deep.mul(-0.06)).mul(0.07)), powder = exp(here.mul(-1.6)).oneMinus().mul(0.75).add(0.25);
        const light = sun.mul(lit).mul(phase).mul(powder).mul(4.4).add(mix(below, above, h)).toConst(), pass = exp(here.mul(size).mul(-1.25)).toConst(), took = left.mul(pass.oneMinus()).toConst();
        glow.addAssign(light.mul(took)); far.addAssign(t.mul(took)); weight.addAssign(took); left.mulAssign(pass);
      });
      If(left.lessThan(0.012), () => { Break(); });
    });
    const away = far.div(max(weight, 0.0001)).toConst(), veil = exp(away.mul(mix(float(-0.022), float(-0.05), u.storm))).toConst(), haze = behind.mul(mix(float(1), float(0.14), u.storm)).add(vec3(0.1, 0.14, 0.165).mul(u.storm)).toConst();
    const cloud = glow.mul(veil).add(haze.mul(weight).mul(veil.oneMinus())).toConst();
    return vec4(behind.mul(mix(float(1), float(0.12), u.storm)).mul(left).add(cloud), weight.mul(veil));
  });

  // --- the picture: every frame another sixteenth of its points ---
  const ORDER = [0, 10, 2, 8, 5, 15, 7, 13, 1, 11, 3, 9, 4, 14, 6, 12];
  const paint = Fn(() => {
    const wide = SKY_WIDE / 4, x = instanceIndex.mod(wide).mul(4).add(u.frame.mod(4)), y = instanceIndex.div(wide).mul(4).add(u.frame.div(4)), at = uvec2(x, y).toConst(), v = vec2(at).add(0.5).div(vec2(SKY_WIDE, SKY_TALL)).toConst();
    const turn = v.x.sub(0.5).mul(2 * PI).toConst(), rise = v.y.mul(v.y).mul(PI / 2).max(0.0008).toConst(), dir = vec3(sin(turn).mul(cos(rise)), sin(rise), cos(turn).mul(cos(rise)).negate()).toConst();
    const place = y.mul(SKY_WIDE).add(x).toConst(), was = memory.element(place), now = look(dir, hash(place.add(uint(u.clock.mul(97)).mul(7919)))).toConst(), next = mix(was, now, u.blend).toConst();
    was.assign(next);
    textureStore(map, at, next).toWriteOnly();
  })().compute(SKY_WIDE * SKY_TALL / 16, [64]);
  const lit = (dir) => { const sky = texture(map, skyAt(dir), 0); return sky.rgb.add(vec3(0.62, 0.7, 1).mul(u.flash).mul(sky.a).mul(pow(max(dot(dir, u.flashAt), 0), 22).mul(1.15).add(0.07))); };

  // --- blurred copies: three kinds of gloss, and light from everywhere ---
  const blur = Fn(() => {
    const x = instanceIndex.mod(ENV_WIDE), y = instanceIndex.div(ENV_WIDE), band = y.div(ENV_TALL).toConst(), v = vec2(float(x).add(0.5).div(ENV_WIDE), float(y.mod(ENV_TALL)).add(0.5).div(ENV_TALL)).toConst();
    const turn = v.x.sub(0.5).mul(2 * PI).toConst(), rise = v.y.sub(0.5).mul(PI).toConst(), n = vec3(sin(turn).mul(cos(rise)), sin(rise), cos(turn).mul(cos(rise)).negate()).toConst();
    const side = normalize(cross(select(abs(n.y).greaterThan(0.95), vec3(1, 0, 0), vec3(0, 1, 0)), n)).toConst(), up = cross(n, side).toConst(), sum = vec3(0).toVar(), total = float(0).toVar();
    const rough = select(band.equal(0), float(ROUGH[0]), select(band.equal(1), float(ROUGH[1]), float(ROUGH[2]))).toConst(), a = rough.mul(rough).toConst(), a2 = a.mul(a).toConst();
    Loop(72, ({ i }) => {
      const e = vec2(float(i).add(0.5).div(72), fract(float(i).mul(0.61803399))).toConst(), angle = e.y.mul(2 * PI).toConst();
      const flat = sqrt(e.x.oneMinus()).toConst(), gloss = sqrt(e.x.oneMinus().div(e.x.mul(a2.sub(1)).add(1))).toConst(), even = band.equal(3), cosine = select(even, flat, gloss.mul(gloss).mul(2).sub(1)).toConst(), sine = sqrt(max(cosine.mul(cosine).oneMinus(), 0)).toConst();
      const dir = side.mul(cos(angle).mul(sine)).add(up.mul(sin(angle).mul(sine))).add(n.mul(cosine)).toConst(), weight = select(even, float(1), max(cosine, 0)).toConst();
      const above = lit(normalize(vec3(dir.x, max(dir.y, 0.012), dir.z))), floorLight = texture(map, vec2(0.5, 0.75), 0).rgb.add(texture(map, vec2(0.12, 0.8), 0).rgb).mul(0.5).mul(vec3(u.ground));
      sum.addAssign(mix(floorLight, above, smoothstep(-0.05, 0.02, dir.y)).mul(weight)); total.addAssign(weight);
    });
    textureStore(env, uvec2(x, y), vec4(sum.div(max(total, 0.001)), 1)).toWriteOnly();
  })().compute(ENV_WIDE * ENV_TALL * BANDS, [64]);

  const fromEnv = (dir, band) => { const v = clamp(asin(clamp(dir.y, -1, 1)).div(PI).add(0.5), 0.5 / ENV_TALL, 1 - 0.5 / ENV_TALL); return texture(env, vec2(atan(dir.x, dir.z.negate()).div(2 * PI).add(0.5), v.add(band).div(BANDS)), 0).rgb; };
  const mirrored = (dir, rough) => { const r = clamp(rough, ROUGH[0], ROUGH[2]).toConst(); return mix(mix(fromEnv(dir, 0), fromEnv(dir, 1), smoothstep(ROUGH[0], ROUGH[1], r)), fromEnv(dir, 2), smoothstep(ROUGH[1], ROUGH[2], r)); };

  let count = 0, ready = false;
  const api = {
    u, map, noise: noise.box,
    /** The sky itself, without the sun's disc. */ colour: lit,
    /** The sun's disc, dimmed by whatever cloud is in front of it. It is so bright that thin spots would let it through in the worst storm, so the storm puts it out. */
    disc: Fn(([dir]) => { const c = dot(dir, u.sun), clear = pow(texture(map, skyAt(dir), 0).a.oneMinus().clamp(0, 1), 3); return sunlight(float(0), u.sun.y).mul(u.power).mul(smoothstep(0.99985, 0.99992, c).mul(60).add(pow(max(c, 0), 2600).mul(0.7))).mul(clear).mul(pow(smoothstep(0.35, 0.9, u.storm).oneMinus(), 2)); }),
    /** Colour of the sunlight that reaches the ground. */ sunColour: () => sunlight(float(0), u.sun.y).mul(u.power),
    ambient: (normal = normalWorld) => fromEnv(normal, 3), mirrored,
    /** Everything the sky adds to a surface: soft light and reflections. */
    glow: Fn(([albedo, roughness, ao, metal]) => {
      const n = normalWorld.toConst(), v = normalize(cameraPosition.sub(positionWorld)).toConst(), facing = clamp(dot(n, v), 0.02, 1).toConst(), f0 = mix(vec3(0.04), albedo, metal).toConst();
      const r = vec4(-1, -0.0275, -0.572, 0.022).mul(roughness).add(vec4(1, 0.0425, 1.04, -0.04)).toConst(), a = min(r.x.mul(r.x), exp(facing.mul(-9.28 * 0.6931))).mul(r.x).add(r.y).toConst(), scale = vec2(-1.04, 1.04).mul(a).add(r.zw).toConst();
      return albedo.mul(metal.oneMinus()).mul(fromEnv(n, 3)).mul(ao).add(mirrored(reflect(v.negate(), n), roughness).mul(f0.mul(scale.x).add(scale.y)).mul(min(ao, facing.add(ao).pow(roughness.mul(8).add(1)).sub(1).add(ao).clamp(0, 1))));
    }),
    /** Works the sky out. `all` fills the whole picture at once, for the first look and after a jump. */
    update(renderer: THREE.WebGPURenderer, dt: number, wind: number, all = false): void {
      if (!ready) { renderer.compute(noise.fill); ready = true; all = true; }
      u.clock.value += dt; u.drift.value.x -= dt * wind * 0.0016; u.drift.value.y += dt * wind * 0.0042;
      u.blend.value = all ? 1 : 0.42;
      for (let i = 0; i < (all ? 16 : 1); i++) { count += 1; u.frame.value = ORDER[count % 16]; renderer.compute(paint); }
      if (all || count % 2 === 0) renderer.compute(blur);
    },
  };
  const { glow } = api;
  api.glow = ({ albedo, roughness, ao = float(1), metal = float(0) }) => glow(vec3(albedo), float(roughness), float(ao), float(metal ?? 0));
  return api;
}
export type Skylight = ReturnType<typeof buildSkylight>;
