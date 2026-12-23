// @ts-nocheck -- the shader language of three.js outruns its types
/**
 * A real sea, made of thousands of waves at once. Wind says how strong each wave is, physics says
 * how fast it runs, and a Fourier transform on the graphics card adds them all up, for three
 * sizes of water: swell, waves and ripples.
 */
import * as THREE from 'three/webgpu';
import { Fn, uniform, instancedArray, instanceIndex, textureStore, uvec2, vec2, vec4, float, uint, cos, sin, sqrt, max, mix, select, tanh } from 'three/tsl';

const N = 256, LOG = 8, G = 9.81;
/** Metres each of the three covers before it repeats. Uneven, so the repeats never line up. */
export const SPANS = [263, 47, 8.7] as const;
const COUNT = N * N * SPANS.length;

/** Strength of all waves in a wind, after Pierson and Moskowitz, with most of them running along it. */
function spectrum(wind: number, along: readonly [number, number], chance: () => number, gains: readonly number[]): Float32Array {
  const out = new Float32Array(COUNT * 2), kp = (0.87 * G / wind) ** 2 / G;
  SPANS.forEach((span, c) => {
    const dk = 2 * Math.PI / span, from = c === 0 ? 0 : 2 * Math.PI / SPANS[c]! * 5, to = c === SPANS.length - 1 ? Infinity : 2 * Math.PI / SPANS[c + 1]! * 5;
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const kx = (x < N / 2 ? x : x - N) * dk, ky = (y < N / 2 ? y : y - N) * dk, k = Math.hypot(kx, ky), at = (c * N * N + y * N + x) * 2;
      // Two numbers per wave are drawn even for silent ones, so every wind shares the same sea.
      const size = Math.sqrt(-2 * Math.log(Math.max(1e-7, chance()))), angle = 2 * Math.PI * chance();
      if (k < 1e-5 || k < from || k >= to) continue;
      const cosine = (kx * along[0] + ky * along[1]) / k, spread = (cosine > 0 ? cosine ** 2 : 0.06 * cosine ** 2) * 2 / Math.PI + 0.012, energy = 0.0081 / (2 * k ** 4) * Math.exp(-1.25 * (kp / k) ** 2) * spread, height = Math.sqrt(energy) * dk * 0.7071 * gains[c]!;
      out[at] = size * Math.cos(angle) * height; out[at + 1] = size * Math.sin(angle) * height;
    }
  });
  return out;
}

export function buildWaves() {
  const u = { clock: uniform(0), /** 0 a fair day, 1 a storm. */ storm: uniform(0), choppy: uniform(1.15) };
  let seed = 7; const chance = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; };
  const along = [0.18, 0.984] as const, calm = spectrum(5.2, along, chance, [1.1, 1.25, 1.2]); seed = 7; const wild = spectrum(13.5, along, chance, [1, 1.1, 1.2]);
  const start = new Float32Array(COUNT * 4); for (let i = 0; i < COUNT; i++) start.set([calm[i * 2]!, calm[i * 2 + 1]!, wild[i * 2]!, wild[i * 2 + 1]!], i * 4);
  const seeds = instancedArray(start, 'vec4'), a0 = instancedArray(COUNT, 'vec4'), a1 = instancedArray(COUNT, 'vec4'), b0 = instancedArray(COUNT, 'vec4'), b1 = instancedArray(COUNT, 'vec4');
  const picture = () => Object.assign(new THREE.StorageTexture(N, N), { type: THREE.HalfFloatType, format: THREE.RGBAFormat, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, mipmapsAutoUpdate: true, anisotropy: 8 });
  /** Per size: how far water moves, and how it leans. */
  const moves = SPANS.map(picture), leans = SPANS.map(picture);
  const place = () => { const c = instanceIndex.div(N * N).toConst(), rest = instanceIndex.mod(N * N).toConst(); return { c, x: rest.mod(N).toConst(), y: rest.div(N).toConst() }; };
  const times = (a, b) => vec2(a.x.mul(b.x).sub(a.y.mul(b.y)), a.x.mul(b.y).add(a.y.mul(b.x)));

  const begin = Fn(() => {
    const { c, x, y } = place(), span = select(c.equal(0), float(SPANS[0]), select(c.equal(1), float(SPANS[1]), float(SPANS[2]))).toConst(), dk = float(2 * Math.PI).div(span).toConst();
    const wave = (i) => select(i.lessThan(N / 2), float(i), float(i).sub(N)), k = vec2(wave(x), wave(y)).mul(dk).toConst(), size = max(k.length(), 0.0001).toConst(), w = sqrt(size.mul(G).mul(tanh(size.mul(24).min(12)))).mul(u.clock).toConst();
    const mirror = c.mul(N * N).add(uint(N).sub(y).mod(N).mul(N)).add(uint(N).sub(x).mod(N)), s = seeds.element(instanceIndex).toConst(), m = seeds.element(mirror).toConst(), h0 = mix(s.xy, s.zw, u.storm).toConst(), h1 = mix(m.xy, m.zw, u.storm).toConst(), turn = vec2(cos(w), sin(w)).toConst();
    const h = times(h0, turn).add(times(vec2(h1.x, h1.y.negate()), vec2(turn.x, turn.y.negate()))).toConst(), ih = vec2(h.y.negate(), h.x).toConst(), n = k.div(size).toConst();
    /** Two real pictures travel as one: the first in the real part, the second in the imaginary one. */
    const pair = (a, b) => a.add(vec2(b.y.negate(), b.x));
    a0.element(instanceIndex).assign(vec4(pair(ih.mul(n.x), ih.mul(n.y)), pair(h, h.mul(k.x.mul(n.y)).negate())));
    a1.element(instanceIndex).assign(vec4(pair(ih.mul(k.x), ih.mul(k.y)), pair(h.mul(k.x.mul(n.x)).negate(), h.mul(k.y.mul(n.y)).negate())));
  })().compute(COUNT, [64]);

  const steps = [];
  for (let pass = 0; pass < LOG * 2; pass++) {
    const down = pass >= LOG, size = 2 << (pass % LOG), [from0, from1, to0, to1] = pass % 2 ? [b0, b1, a0, a1] : [a0, a1, b0, b1];
    steps.push(Fn(() => {
      const { c, x, y } = place(), i = down ? y : x, even = i.div(size).mul(size / 2).add(i.mod(size / 2)).toConst(), base = c.mul(N * N).toConst();
      const at = (j) => (down ? base.add(j.mul(N)).add(x) : base.add(y.mul(N)).add(j)), p = at(even).toConst(), q = at(even.add(N / 2)).toConst(), angle = float(i).div(size).mul(2 * Math.PI).toConst(), t = vec2(cos(angle), sin(angle)).toConst();
      const turned = (v) => vec4(times(v.xy, t), times(v.zw, t));
      to0.element(instanceIndex).assign(from0.element(p).add(turned(from0.element(q)))); to1.element(instanceIndex).assign(from1.element(p).add(turned(from1.element(q))));
    })().compute(COUNT, [64]));
  }
  const finish = SPANS.map((_, c) => Fn(() => {
    const i = instanceIndex.add(c * N * N), at = uvec2(instanceIndex.mod(N), instanceIndex.div(N)), one = a0.element(i).toConst(), two = a1.element(i).toConst(), l = u.choppy;
    // Where water is pushed together it folds over, and that is where foam is born.
    const fold = float(1).add(two.z.mul(l)).mul(float(1).add(two.w.mul(l))).sub(one.w.mul(l).mul(one.w.mul(l)));
    textureStore(moves[c], at, vec4(one.x.mul(l), one.z, one.y.mul(l), fold)).toWriteOnly(); textureStore(leans[c], at, vec4(two.x, two.y, two.z.mul(l), two.w.mul(l))).toWriteOnly();
  })().compute(N * N, [64]));
  return { u, moves, leans, update(renderer: THREE.WebGPURenderer): void { renderer.compute([begin, ...steps, ...finish]); } };
}
export type Waves = ReturnType<typeof buildWaves>;
