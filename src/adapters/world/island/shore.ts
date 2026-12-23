// @ts-nocheck -- the shader language of three.js outruns its types
/**
 * The living shore: water that really flows. A grid over the whole bay keeps how deep the water is and how fast it runs.
 * Four times per picture water runs downhill, takes its own speed along, and gathers or thins out where it goes.
 * Waves get steep and break by themselves, run up the sand, turn, flow around stones and legs, and stay behind in hollows.
 * Further out the open sea of `waves.ts` pushes at this water. Speeds sit on the edges between cells, depths in their middle,
 * and speed is carried so that nothing gets lost where the water jumps (after Stelling and Duinmeijer, 2003).
 */
import * as THREE from 'three/webgpu';
import { Fn, abs, clamp, cos, exp, float, instanceIndex, instancedArray, length, log, max, min, mix, select, sin, smoothstep, sqrt, texture, textureStore, uniform, uniformArray, uint, uvec2, vec2, vec3, vec4 } from 'three/tsl';
import type { Body } from '../../../core/walk.ts';
import { SHORE } from '../ground/shape.ts';
import type { Air } from './air.ts';
import { SPANS, type Waves } from './waves.ts';

const G = 9.81, STEPS = 4, TREADS = 6;
/** Still water this deep belongs to the shore, and from the second number on to the open sea. */
const TAKES = [1.5, 3] as const;

/** Long waves from far away. They come in at the same angle everywhere, some a little stronger than others. */
/** The great wave draws the water towards itself, so the shore in front of it gets quiet. */
export const calms = uniform(1);
export const swell = (air: Air, xz) => { const one = (long: number, takes: number, high: number, slant: number, late: number) => sin(xz.y.add(xz.x.mul(slant)).mul(2 * Math.PI / long).sub(air.u.clock.mul(2 * Math.PI / takes)).add(late)).mul(high); return one(47, 8.9, 0.15, 0.1, 0).add(one(36, 7.1, 0.11, -0.07, 2.1)).mul(air.u.storm.mul(0.5).add(1)).mul(calms); };

/** One size of the simulation. The small one, for slower computers, has cells twice as wide, so a quarter as many. */
function buildGrid(air: Air, waves: Waves, u, ground: Float32Array, size: 1 | 2, open) {
  const N = SHORE.across / size, M = SHORE.along / size, COUNT = N * M, steps = STEPS / size, floor = new Float32Array(COUNT);
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) floor[j * N + i] = ground[(j * size + (size >> 1)) * SHORE.across + i * size + (size >> 1)]!;
  const bed = instancedArray(floor, 'float'), /** The ground without the stones that stand on it. */ bare = instancedArray(floor.slice(), 'float'), depth = [0, 1].map(() => instancedArray(COUNT, 'float')), speed = [0, 1].map(() => instancedArray(COUNT, 'vec2')), /** Foam, how far the pattern of the foam was carried, and how fresh it is. */ skin = instancedArray(COUNT * 2, 'vec4'), wet = instancedArray(COUNT, 'float');
  const picture = (name: string) => Object.assign(new THREE.StorageTexture(N, M), { name, type: THREE.HalfFloatType, format: THREE.RGBAFormat, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter, generateMipmaps: false });
  /** Height over the sea, depth, foam, wetness. Then the slope, and how far the pattern of the foam was carried. Then how fast it runs, and where it is breaking right now. */
  const seen = [picture('shore'), picture('shore slope'), picture('shore speed')];

  const cell = (first = uint(0)) => { const at = instanceIndex.add(first).toConst(), i = at.mod(N).toConst(), j = at.div(N).toConst(); return { at, i, j, left: select(i.greaterThan(0), at.sub(1), at).toConst(), right: select(i.lessThan(N - 1), at.add(1), at).toConst(), near: select(j.greaterThan(0), at.sub(N), at).toConst(), far: select(j.lessThan(M - 1), at.add(N), at).toConst() }; };
  const along = (i) => float(i).add(0.5).mul(size).sub(SHORE.across / 2).div(SHORE.bend), grow = (q) => exp(q).add(exp(q.negate())).mul(0.5), /** Width of a cell, and its length. */ wide = (i, half = 0) => grow(along(i).add(half * size / SHORE.bend)).mul(SHORE.cell * size), LONG = SHORE.deep * size;
  const place = (i, j) => { const q = along(i).toConst(); return vec2(exp(q).sub(exp(q.negate())).mul(0.5 * SHORE.cell * SHORE.bend), float(SHORE.near).sub(float(j).add(0.5).mul(LONG))); };
  /** How much of this place belongs to the open sea, and how high that stands here. */
  const outer = (floorHere) => smoothstep(TAKES[0], TAKES[1], u.sea.sub(floorHere));
  const sea = (xz, floorHere) => u.sea.add(open(xz, u.sea.sub(floorHere)));

  /** Dry beach and deep sea have nothing to work out. Only the rows between them do: from this cell on. */
  const from0 = uniform(0, 'uint'), deepest = Array.from({ length: M }, (_, j) => { let low = Infinity, high = -Infinity; for (let i = 0; i < N; i++) { const x = SHORE.cell * SHORE.bend * Math.sinh(((i + 0.5) * size - SHORE.across / 2) / SHORE.bend); if (Math.abs(x) > 66) continue; const b = floor[j * N + i]!; low = Math.min(low, b); high = Math.max(high, b); } return { low, high }; });
  const rows = (dry: number, sea: number) => { let a = 0, b = M; while (a < M - 8 && deepest[a]!.low > dry) a++; while (b > a + 8 && deepest[b - 1]!.high < sea - TAKES[1] - 0.8) b--; a = Math.max(0, a - 4); b = Math.min(M, b + 4); from0.value = a * N; return [((b - a) * N) / 64, 1, 1]; };
  const flow = (from: number) => Fn(() => {
    const { at, i, j, left, right, near, far } = cell(from0), H = depth[from], V = speed[from], h = H.element(at).toConst(), hr = H.element(right).toConst(), hf = H.element(far).toConst(), hl = H.element(left).toConst(), hn = H.element(near).toConst(), b = bed.element(at).toConst(), br = bed.element(right).toConst(), bf = bed.element(far).toConst();
    const v = V.element(at).toConst(), vl = V.element(left).toConst(), vr = V.element(right).toConst(), vn = V.element(near).toConst(), vf = V.element(far).toConst(), dt = u.dt, wideHere = wide(i, 0.5).toConst(), top = b.add(h).toConst();
    // Water that flows into a cell brings its speed along, water that leaves takes nothing with it.
    const carry = (own, before, after, qBefore, qAfter, hb, d) => min(qAfter, 0).mul(after.sub(own)).add(max(qBefore, 0).mul(own.sub(before))).div(max(hb, 0.02).mul(d)), q = (s, a, c) => s.mul(select(s.greaterThan(0), a, c));
    const qx = q(v.x, h, hr).toConst(), qy = q(v.y, h, hf).toConst(), side = v.y.add(vr.y).add(vn.y).add(V.element(select(j.greaterThan(0), right.sub(N), right)).y).mul(0.25).toConst(), aside = v.x.add(vf.x).add(vl.x).add(V.element(select(i.greaterThan(0), far.sub(1), far)).x).mul(0.25).toConst();
    const turnX = select(side.greaterThan(0), side.mul(v.x.sub(vn.x)), side.mul(vf.x.sub(v.x))).div(LONG), turnY = select(aside.greaterThan(0), aside.mul(v.y.sub(vl.y)), aside.mul(vr.y.sub(v.y))).div(wideHere);
    const x = v.x.sub(dt.mul(carry(v.x, vl.x, vr.x, q(vl.x, hl, h).add(qx).mul(0.5), qx.add(vr.x.mul(hr)).mul(0.5), h.add(hr).mul(0.5), wideHere).add(turnX).add(br.add(hr).sub(top).mul(G).div(wideHere)))).toVar();
    const y = v.y.sub(dt.mul(carry(v.y, vn.y, vf.y, q(vn.y, hn, h).add(qy).mul(0.5), qy.add(vf.y.mul(hf)).mul(0.5), h.add(hf).mul(0.5), LONG).add(turnY).add(bf.add(hf).sub(top).mul(G).div(LONG)))).toVar();
    // A little of the neighbours' speed, so that no single cell trembles.
    x.addAssign(vn.x.add(vf.x).add(vl.x).add(vr.x).mul(0.25).sub(v.x).mul(dt.mul(3))); y.addAssign(vn.y.add(vf.y).add(vl.y).add(vr.y).mul(0.25).sub(v.y).mul(dt.mul(3)));
    // Over a step only the water above it can flow. The ground holds thin water more than deep water.
    const openX = max(top, br.add(hr)).sub(max(b, br)).toConst(), openY = max(top, bf.add(hf)).sub(max(b, bf)).toConst(), fast = length(vec2(x, y)).toConst(), rub = (deep) => dt.mul(fast.mul(0.012).add(0.0035)).div(max(deep, 0.015)).add(1);
    x.divAssign(rub(openX)); y.divAssign(rub(openY));
    const xz = place(i, j).toConst(), out = outer(b).toConst(), high = sea(xz, b).sub(u.sea).toConst();
    // The open sea moves its water towards the shore under every crest and back under every trough.
    y.assign(mix(y, high.mul(sqrt(G / 3)).negate(), out.mul(dt.mul(14)).min(1)));
    // Legs drag the water along.
    const leg = xz.sub(u.foot.xy).toConst(), d = length(leg).toConst(), stands = smoothstep(0.5, 0.16, d).mul(0.4).mul(u.wades).toConst(), pushed = u.foot.zw.mul(0.6).toConst();
    x.assign(mix(x, pushed.x, stands)); y.assign(mix(y, pushed.y.negate(), stands));
    const most = float(0.23).div(max(dt, 0.0001)).toConst();
    speed[1 - from].element(at).assign(vec2(select(openX.greaterThan(0.0015).and(i.lessThan(N - 1)), clamp(x, wideHere.mul(most).negate(), wideHere.mul(most)), 0), select(openY.greaterThan(0.0015).and(j.lessThan(M - 1)), clamp(y, most.mul(-LONG), most.mul(LONG)), 0)));
  })().computeKernel([64]);

  const fill = (from: number) => Fn(() => {
    const { at, i, j, left, right, near, far } = cell(from0), H = depth[from], V = speed[1 - from], h = H.element(at).toConst(), v = V.element(at).toConst(), vl = select(i.greaterThan(0), V.element(left).x, 0).toConst(), vn = select(j.greaterThan(0), V.element(near).y, 0).toConst(), b = bed.element(at).toConst();
    const goes = (s, a, c) => s.mul(select(s.greaterThan(0), a, c)), now = h.sub(u.dt.mul(goes(v.x, h, H.element(right)).sub(goes(vl, H.element(left), h)).div(wide(i)).add(goes(v.y, h, H.element(far)).sub(goes(vn, H.element(near), h)).div(LONG)))).max(0).toVar();
    // When the sea pulls back faster than water can run, the story helps: what stands too high above the sea sinks away, but a thin sheet stays and finds the hollows by itself.
    now.subAssign(max(now.sub(max(u.sea.add(0.3).sub(b), 0.09)), 0).mul(u.dt.mul(u.falls).min(1)));
    // Wet sand swallows what is left above the sea, so a film doesn't run down the seabed for minutes. Only fresh waves cover it again.
    now.subAssign(u.dt.mul(0.011).mul(smoothstep(0.05, 0.5, b.sub(u.sea))));
    now.assign(max(now, 0));
    const out = outer(b).toConst(); now.assign(mix(now, max(sea(place(i, j), b).sub(b), 0), select(out.greaterThan(0.98), 1, out.mul(out).mul(u.dt.mul(16)).min(1))));
    depth[1 - from].element(at).assign(now);
  })().computeKernel([64]);

  /** Once per picture: foam, wet sand, and everything the picture needs. */
  const show = Fn(() => {
    const { at, i, j, left, right, near, far } = cell(), H = depth[0], V = speed[0], h = H.element(at).toConst(), b = bed.element(at).toConst(), v = V.element(at).toConst(), vl = V.element(left).x.toConst(), vn = V.element(near).y.toConst(), run = vec2(v.x.add(vl), v.y.add(vn)).mul(0.5).toConst(), w = wide(i).toConst(), dt = u.passed, old = u.turn.mul(COUNT).toConst(), fresh = u.turn.oneMinus().mul(COUNT).toConst();
    // Where this water was a moment ago.
    const from = vec2(float(i), float(j)).sub(run.mul(dt).div(vec2(w, LONG))).clamp(vec2(0), vec2(N - 1.001, M - 1.001)).toConst(), c = from.floor().toConst(), f = from.sub(c).toConst(), base = c.y.toUint().mul(N).add(c.x.toUint()).add(old).toConst(), was = mix(mix(skin.element(base), skin.element(base.add(1)), f.x), mix(skin.element(base.add(N)), skin.element(base.add(N + 1)), f.x), f.y).toConst();
    // A wave breaks where water runs into slower water in front of it. The thin edge that runs up the sand foams too.
    const squeezed = v.x.sub(vl).div(w).add(v.y.sub(vn).div(LONG)).negate().toConst(), fast = length(run).toConst(), top = b.add(h).toConst(), dry = min(min(H.element(left), H.element(right)), min(H.element(near), H.element(far))).toConst();
    const breaks = smoothstep(0.75, 2.6, squeezed).mul(smoothstep(0.04, 0.16, h)).toConst(), edge = smoothstep(0.004, 0.001, dry).mul(smoothstep(0.2, 0.9, fast)).mul(smoothstep(0.003, 0.02, h)).mul(0.75).toConst(), wild = smoothstep(1.3, 2.6, fast.div(sqrt(max(h, 0.03).mul(G)))).mul(smoothstep(1.2, 2.6, fast)).mul(smoothstep(0.03, 0.12, h)).mul(0.22).toConst(), born = max(max(breaks, edge), wild).mul(/* Someone who wades makes ripples and only a little foam. */ smoothstep(0.7, 1.7, length(place(i, j).sub(u.foot.xy))).mul(0.93).add(0.07)).toConst();
    const stays = select(h.greaterThan(0.004), mix(float(2.8), float(3.4), u.storm).mul(smoothstep(0, 0.25, h).mul(0.65).add(0.35)), float(1.1)), foam = clamp(max(was.x.mul(exp(dt.div(stays).negate())), mix(was.x, float(1), born.mul(dt).mul(9).min(1))), 0, 1).toConst(), carried = was.yz.add(vec2(run.x, run.y.negate()).mul(dt)).mul(exp(dt.div(-3.2))).toConst();
    skin.element(fresh.add(at)).assign(vec4(foam, carried, max(was.w.mul(exp(dt.mul(-2.4))), breaks)));
    const soaked = select(h.greaterThan(0.003), float(1), wet.element(at).mul(exp(dt.div(-26)))).toConst(); wet.element(at).assign(soaked);
    // Sand that sticks out of the water is no slope of the water.
    const level = (k) => { const hk = H.element(k).toConst(), bk = bed.element(k).toConst(); return select(hk.greaterThan(0.002), bk.add(hk), min(top, bk)); }, lean = vec2(level(right).sub(level(left)).div(w.mul(2)), level(near).sub(level(far)).div(2 * LONG)).toConst();
    // Water doesn't climb a stone, it only gets it wet.
    const plain = bare.element(at).toConst(), stone = b.greaterThan(plain.add(0.01)).and(h.lessThan(0.12)).toConst();
    textureStore(seen[0], uvec2(i, j), vec4(select(stone, plain, top).sub(u.sea), select(stone, 0, h), foam, soaked)).toWriteOnly(); textureStore(seen[1], uvec2(i, j), vec4(lean, carried)).toWriteOnly(); textureStore(seen[2], uvec2(i, j), vec4(run.x, run.y.negate(), max(was.w.mul(exp(dt.mul(-2.4))), breaks), 0)).toWriteOnly();
  })().compute(COUNT, [64]);

  /** A quiet start. Everything the sea ever covered is wet and carries a thin sheet of water, which then finds its hollows. */
  const begin = Fn(() => {
    const at = instanceIndex, b = bed.element(at).toConst(), under = smoothstep(u.first.add(0.05), u.first.sub(0.1), b), h = max(u.sea.sub(b), under.mul(0.02)).max(0).toConst();
    for (const one of depth) one.element(at).assign(h); for (const one of speed) one.element(at).assign(vec2(0)); skin.element(at).assign(vec4(0)); skin.element(at.add(COUNT)).assign(vec4(0)); wet.element(at).assign(under);
  })().compute(COUNT, [64]);
  /** Goes on where the other size stood. */
  const follow = (other) => Fn(() => { const at = instanceIndex, uv = vec2(float(at.mod(N)).add(0.5).div(N), float(at.div(N)).add(0.5).div(M)), was = texture(other[0], uv, 0).toConst(), h = select(was.y.greaterThan(0.002), was.x.add(u.sea).sub(bed.element(at)), 0).max(0).toConst(); for (const one of depth) one.element(at).assign(h); for (const one of speed) one.element(at).assign(vec2(0)); skin.element(at).assign(vec4(was.z, 0, 0, 0)); skin.element(at.add(COUNT)).assign(vec4(was.z, 0, 0, 0)); wet.element(at).assign(was.w); })().compute(COUNT, [64]);
  /** Raises the ground to the tops of whatever stands on it. `tops` is a picture from above. */
  const settle = (tops, place01) => Fn(() => { const at = instanceIndex, top = texture(tops, place01(place(at.mod(N), at.div(N))), 0).toConst(), b = bed.element(at); b.assign(select(top.a.greaterThan(0.5).and(top.r.greaterThan(b.add(0.06))), top.r, b)); })().compute(COUNT, [64]);
  const once = Array.from({ length: steps }, (_, i) => [flow(i % 2), fill(i % 2)]).flat();
  return { seen, begin, show, once, steps, rows, follow, settle, cells: COUNT };
}

export function buildShore(air: Air, waves: Waves, ground: Float32Array, calmed) {
  const u = { dt: uniform(0), passed: uniform(0), sea: air.u.sea, storm: air.u.storm, /** Where the sea stood at first. */ first: uniform(-2.2), /** How quickly the rest of the water follows the falling sea. */ falls: uniform(0), turn: uniform(0, 'uint'), /** Where the foot in front is, and how fast the body goes. */ foot: uniform(new THREE.Vector4(0, 99, 0, 0)), /** How hard it just came down. */ wades: uniform(0) };
  const open = (xz, still) => { const keep = calmed(still, float(0)); return texture(waves.moves[0], xz.div(SPANS[0]), 0).y.mul(keep[0]).add(texture(waves.moves[1], xz.div(SPANS[1]), 1).y.mul(keep[1])).add(swell(air, xz)); };
  const fine = buildGrid(air, waves, u, ground, 1, open), coarse = buildGrid(air, waves, u, ground, 2, open), take = coarse.follow(fine.seen); /** Where feet came down, when, and how hard. */ const treads = uniformArray(Array.from({ length: TREADS }, () => new THREE.Vector4(0, 0, -99, 0))); let steps = 0, /** Above this height no water is left. */ dry = 9, grid = fine, before = -1, level = Infinity, begun = false;
  const high = texture(fine.seen[0]), slope = texture(fine.seen[1]), speed = texture(fine.seen[2]);
  const uvOf = (xz) => { const t = xz.x.div(SHORE.cell * SHORE.bend).toConst(); return vec2(log(t.add(sqrt(t.mul(t).add(1)))).mul(SHORE.bend / SHORE.across).add(0.5), float(SHORE.near).sub(xz.y).div(SHORE.deep * SHORE.along)); };
  return {
    u, grids: [fine, coarse],
    /** How much this place belongs to the shore and not to the open sea. `still` is how deep the water would be without waves. */
    takes: (xz, still) => smoothstep(TAKES[1], TAKES[0], still).mul(smoothstep(66, 56, abs(xz.x))).mul(smoothstep(SHORE.near, SHORE.near - 3, xz.y)).mul(smoothstep(SHORE.near - SHORE.deep * SHORE.along, SHORE.near - SHORE.deep * SHORE.along + 6, xz.y)),
    /** Height over the sea, depth, foam, wetness. */ at: (xz) => high.sample(uvOf(xz)).level(0), /** Slope in x and z, and how far the pattern of the foam was carried. */ lean: (xz) => slope.sample(uvOf(xz)).level(0), /** Metres per second in x and z, and where it is breaking right now. */ runs: (xz) => speed.sample(uvOf(xz)).level(0),
    /** Rings that spread from every footstep, too small for the cells: their slope in x and z, and how much they gather the light under them. */
    rings: Fn(([xz]) => {
      const sum = vec3(0).toVar();
      for (let i = 0; i < TREADS; i++) { const one = treads.element(i), to = xz.sub(one.xy).toConst(), d = max(length(to), 0.02).toConst(), age = air.u.clock.sub(one.z).toConst(), off = d.sub(age.mul(1.35)).toConst(), wide = age.mul(0.16).add(0.14).toConst(), high = exp(off.mul(off).div(wide.mul(wide)).negate()).mul(exp(age.div(-1.7))).mul(one.w).mul(smoothstep(0, 0.12, age)).div(sqrt(d.add(0.25))).toConst(), wave = off.mul(2 * Math.PI / 0.34).toConst(); sum.addAssign(vec3(to.div(d).mul(cos(wave)), sin(wave)).mul(high)); }
      return sum;
    }),
    /** From now on with a quarter of the cells. */ lighten(renderer: THREE.WebGPURenderer): void { if (grid === coarse) return; renderer.compute(take); grid = coarse; [high.value, slope.value, speed.value] = coarse.seen; },
    /** Stones and the wreck stand in the way of the water. */
    stand(renderer: THREE.WebGPURenderer, tops: THREE.Texture, place01): void { for (const one of [fine, coarse]) renderer.compute(one.settle(tops, place01)); /* Built now, so that nothing has to be built when a slow computer needs it. */ renderer.compute(coarse.begin); renderer.compute(coarse.once, coarse.rows(9, -2)); renderer.compute(coarse.show); renderer.compute(take); },
    /** `clock` is the time of the weather, which may stand still. */
    update(renderer: THREE.WebGPURenderer, clock: number, wave: number, { x, z, vx, vz, yaw, stride }: Body): void {
      const now = u.sea.value as number, dt = Math.max(0, Math.min(0.05, clock - before)), leapt = !begun || Math.abs(now - level) > 0.4; before = clock;
      calms.value = 1 - 0.85 * Math.min(1, wave * 1.6);
      u.falls.value = dt > 0 && !leapt ? Math.min(5, Math.max(0, (level - now) / dt) * 4) : 0; level = now;
      const side = Math.floor(stride) % 2 ? 0.13 : -0.13, ahead = 0.18; u.foot.value.set(x + Math.cos(yaw) * side - Math.sin(yaw) * ahead, z - Math.sin(yaw) * side - Math.cos(yaw) * ahead, vx, vz); u.wades.value = 1 - stride % 1;
      if (Math.floor(stride) !== steps && dt > 0) { steps = Math.floor(stride); (treads.array[Math.abs(steps) % TREADS] as THREE.Vector4).set(u.foot.value.x, u.foot.value.y, clock, Math.min(1.5, 0.5 + Math.hypot(vx, vz) * 0.22)); }
      dry = leapt ? now + 7 : Math.max(now + 2.6, dry + (now + 2.6 - dry) * Math.min(1, dt / 9));
      const run = (seconds: number) => {
        // Half the steps are enough as long as the pictures come quickly.
        const steps = seconds > 1 / 50 ? grid.steps : Math.max(2, grid.steps / 2); u.passed.value = seconds; u.dt.value = seconds / steps; u.turn.value = 1 - (u.turn.value as number);
        renderer.compute(grid.once.slice(0, steps * 2), grid.rows(dry, now)); renderer.compute(grid.show);
      };
      if (leapt) { begun = true; renderer.compute(grid.begin); for (let i = 0; i < 90; i++) run(1 / 40); return; }
      if (dt > 0) run(dt);
    },
  };
}
export type Shore = ReturnType<typeof buildShore>;
