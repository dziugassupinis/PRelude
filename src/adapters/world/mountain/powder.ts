// @ts-nocheck -- the shader language of three.js outruns its types
/**
 * The powder of the avalanche: air in boxes that really flows. The boxes travel with the front, so the wind of the ride blows towards it,
 * piles up before it and rolls the cloud over. Where the front is, the story says. How it billows, nobody does.
 */
import * as THREE from 'three/webgpu';
import { Fn, clamp, cross, exp, float, floor, instanceIndex, instancedArray, int, length, max, min, mix, select, smoothstep, texture3D, textureStore, uint, uniform, uvec3, vec3, vec4 } from 'three/tsl';

/** Metres: along the way down, up, and across. Across it repeats. And how much of the length lies behind the front. */
const DEEP = 192, HIGH = 64, WIDE = 320, BEHIND = 156;
/** Towards the brightest side of the clouds: along, up, across. */
const LAMP = vec3(0.1, 0.62, -0.78);

function buildBoxes(u, noise, NX: number, NY: number, NZ: number, rounds: number) {
  const COUNT = NX * NY * NZ, cell = DEEP / NX, sizes = vec3(NX, NY, NZ);
  const box = () => Object.assign(new THREE.Storage3DTexture(NX, NY, NZ), { format: THREE.RGBAFormat, type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.ClampToEdgeWrapping, wrapT: THREE.ClampToEdgeWrapping, wrapR: THREE.RepeatWrapping, generateMipmaps: false });
  /** Speed and how much powder. Then the same before it is made to flow around itself. Then what the picture needs: powder, and how much light gets there. */
  const flow = box(), rough = box(), seen = box(), press = instancedArray(COUNT, 'float'), crowds = instancedArray(COUNT, 'float'), swirl = instancedArray(COUNT, 'vec4');
  const X = int(instanceIndex.mod(NX)), Y = int(instanceIndex.div(NX).mod(NY)), Z = int(instanceIndex.div(NX * NY)), corner = uvec3(uint(X), uint(Y), uint(Z)), middle = vec3(float(X), float(Y), float(Z));
  const read = (one, at) => texture3D(one, at.add(0.5).div(sizes), 0), index = (x, y, z) => uint(clamp(x, 0, NX - 1).add(clamp(y, 0, NY - 1).mul(NX)).add(z.add(NZ).mod(NZ).mul(NX * NY)));
  const place = middle.add(0.5).mul(cell).sub(vec3(BEHIND, 0, 0));

  /** The front comes in tongues. */
  const ahead = (c) => noise(vec3(c.mul(3 / WIDE), 0.2, 0.7)).r.sub(0.5).mul(30).add(noise(vec3(c.mul(9 / WIDE), 0.6, 0.1)).r.sub(0.5).mul(17));
  /** Roughly where the cloud is, 0 to 1: round at the front, flat behind it. */
  const outline = (at) => { const behind = ahead(at.z).sub(at.x).toConst(), k = behind.div(40).clamp(0, 1).toConst(), top = k.mul(2).sub(k.mul(k)).max(0).sqrt().mul(smoothstep(170, 50, behind).mul(0.5).add(0.5)).mul(40).toConst(); return { behind, body: smoothstep(0, 9, top.sub(at.y)) }; };
  const begin = Fn(() => {
    const at = place.toConst(), { body } = outline(at), lumps = noise(vec3(at.x.div(64), at.y.div(64), at.z.mul(5 / WIDE))).toConst(), d = body.mul(smoothstep(0.32, 0.5, lumps.g)).mul(u.grown).toConst();
    textureStore(flow, corner, vec4(mix(u.ride.negate(), u.ride.mul(0.1), d), lumps.b.sub(0.42).mul(20).mul(d), 0, d)).toWriteOnly(); textureStore(rough, corner, vec4(0)).toWriteOnly(); textureStore(seen, corner, vec4(d, 1, 0, 0)).toWriteOnly(); press.element(instanceIndex).assign(0);
  })().compute(COUNT, [64]);

  const turns = Fn(() => {
    const m = middle.toConst(), e = (x, y, z) => read(flow, m.add(vec3(x, y, z))).xyz, dx = e(1, 0, 0).sub(e(-1, 0, 0)).toConst(), dy = e(0, 1, 0).sub(e(0, -1, 0)).toConst(), dz = e(0, 0, 1).sub(e(0, 0, -1)).toConst(), w = vec3(dy.z.sub(dz.y), dz.x.sub(dx.z), dx.y.sub(dy.x)).div(2 * cell).toConst();
    swirl.element(instanceIndex).assign(vec4(w, length(w)));
  })().compute(COUNT, [64]);

  /** Looks up between the boxes along a smooth curve. A plain mix would blur the billows away within a second. */
  const curved = (one, at) => {
    const base = floor(at).toConst(), f = at.sub(base).toConst(), f2 = f.mul(f).toConst(), f3 = f2.mul(f).toConst(), w0 = f2.sub(f3.add(f).mul(0.5)).toConst(), w3 = f3.sub(f2).mul(0.5).toConst(), w12 = w0.add(w3).oneMinus().toConst(), c = base.add(f3.mul(-1.5).add(f2.mul(2)).add(f.mul(0.5)).div(w12)).toConst(), a = base.sub(1).toConst(), b = base.add(2).toConst(), flat = w12.x.mul(w12.y).mul(w12.z).toConst();
    const taps = [[c, flat], [vec3(a.x, c.y, c.z), w0.x.mul(w12.y).mul(w12.z)], [vec3(b.x, c.y, c.z), w3.x.mul(w12.y).mul(w12.z)], [vec3(c.x, a.y, c.z), w12.x.mul(w0.y).mul(w12.z)], [vec3(c.x, b.y, c.z), w12.x.mul(w3.y).mul(w12.z)], [vec3(c.x, c.y, a.z), w12.x.mul(w12.y).mul(w0.z)], [vec3(c.x, c.y, b.z), w12.x.mul(w12.y).mul(w3.z)]];
    const sum = vec4(0).toVar(), all = float(0).toVar(), low = vec4(1e3).toVar(), high = vec4(-1e3).toVar(); for (const [where, weight] of taps) { const tap = read(one, where).toConst(); sum.addAssign(tap.mul(weight)); all.addAssign(weight); low.assign(min(low, tap)); high.assign(max(high, tap)); }
    // Never more than its neighbours have, and a little of the plain mix, or noise grows from box to box.
    return mix(read(one, at), clamp(sum.div(all), low, high), u.sharp);
  };
  const go = Fn(() => {
    const m = middle.toConst(), at = place.toConst(), dt = u.dt, was = curved(flow, m.sub(read(flow, m).xyz.mul(dt.div(cell)))).toConst(), v = was.xyz.toVar(), d = was.w.clamp(0, 1.3).toVar(), { behind, body } = outline(at);
    // Small whirls die in boxes this large, so they get back some of their force.
    const s = (x, y, z) => swirl.element(index(X.add(x), Y.add(y), Z.add(z))).w, lean = vec3(s(1, 0, 0).sub(s(-1, 0, 0)), s(0, 1, 0).sub(s(0, -1, 0)), s(0, 0, 1).sub(s(0, 0, -1))).toConst(), w = swirl.element(instanceIndex).xyz.toConst();
    v.addAssign(cross(lean.div(length(lean).max(0.0001)), w).mul(dt.mul(cell).mul(u.wild)).mul(d.min(1)));
    // The sliding snow throws powder up in bursts, which fall behind the front slowly enough to grow into billows.
    const slope = at.x.add(u.passed).toConst(), burst = noise(vec3(slope.div(96), u.clock.mul(0.07), at.z.mul(4 / WIDE))).toConst(), small = noise(vec3(slope.div(41), u.clock.mul(0.16).add(0.5), at.z.mul(9 / WIDE))).toConst(), bed = smoothstep(14, 3, at.y).mul(smoothstep(-2, 12, behind)).toConst(), jets = smoothstep(0.36, 0.64, burst.g.mul(0.6).add(small.g.mul(0.4))).toConst(), pull = bed.mul(dt.mul(6)).min(1).toConst();
    v.assign(mix(v, vec3(u.ride.mul(0.4), jets.mul(1.5).sub(0.35).mul(u.ride), small.b.sub(0.42).mul(u.ride).mul(1.4)), pull)); d.assign(mix(d, max(d, jets.mul(0.6).add(0.6)), pull.mul(u.grown)));
    // The whole cloud churns.
    v.addAssign(noise(vec3(slope.div(120), at.y.div(120).add(u.clock.mul(0.05)), at.z.mul(3 / WIDE))).gbr.sub(vec3(0.46, 0.43, 0.42)).mul(d.min(1)).mul(dt).mul(u.ride).mul(5));
    // Still air comes towards the front as fast as the front runs. Powder is heavy and wants to sink.
    v.assign(mix(v, vec3(u.ride.negate(), 0, 0), smoothstep(0.22, 0, d).mul(dt.mul(1.6)).min(1))); v.y.subAssign(d.mul(dt).mul(4.5));
    // What leaves the outline thins out, so the story keeps hold of the front.
    d.mulAssign(exp(dt.mul(body.oneMinus().mul(1.5).add(0.09)).negate())); v.mulAssign(min(float(48).div(length(v).max(0.01)), 1));
    textureStore(rough, corner, vec4(v, d.mul(smoothstep(NY - 1, NY - 4, m.y)))).toWriteOnly();
  })().compute(COUNT, [64]);

  const crowd = Fn(() => {
    const m = middle.toConst(), e = (x, y, z) => read(rough, m.add(vec3(x, y, z))).xyz, down = e(0, -1, 0).y.toConst();
    crowds.element(instanceIndex).assign(e(1, 0, 0).x.sub(e(-1, 0, 0).x).add(e(0, 1, 0).y.sub(select(Y.equal(0), down.negate(), down))).add(e(0, 0, 1).z.sub(e(0, 0, -1).z)).mul(0.5)); press.element(instanceIndex).mulAssign(0.9);
  })().compute(COUNT, [64]);
  const outside = (x, y) => x.lessThan(0).or(x.greaterThanEqual(NX)).or(y.greaterThanEqual(NY)), pressAt = (x, y, z) => select(outside(x, y), 0, press.element(index(x, y, z)));
  /** Finds the pressure that pushes the air apart where it crowds. Every second box at a time, so neighbours never change together. */
  const even = (which: number) => Fn(() => {
    const y = int(instanceIndex.div(NX / 2).mod(NY)).toConst(), z = int(instanceIndex.div(NX / 2 * NY)).toConst(), x = int(instanceIndex.mod(NX / 2)).mul(2).add(y.add(z).add(which).mod(2)).toConst(), i = index(x, y, z).toConst(), p = press.element(i);
    const sum = pressAt(x.add(1), y, z).add(pressAt(x.sub(1), y, z)).add(pressAt(x, y.add(1), z)).add(pressAt(x, y.sub(1), z)).add(pressAt(x, y, z.add(1))).add(pressAt(x, y, z.sub(1))).toConst();
    p.assign(mix(p, sum.sub(crowds.element(i)).div(6), 1.7));
  })().compute(COUNT / 2, [64]);
  const settle = Fn(() => {
    const m = middle.toConst(), was = read(rough, m).toConst(), v = was.xyz.sub(vec3(pressAt(X.add(1), Y, Z).sub(pressAt(X.sub(1), Y, Z)), pressAt(X, Y.add(1), Z).sub(pressAt(X, Y.sub(1), Z)), pressAt(X, Y, Z.add(1)).sub(pressAt(X, Y, Z.sub(1)))).mul(0.5)).toVar();
    // How much powder lies between here and the bright side of the sky.
    let far = 0, over = float(0); for (const reach of [2.5, 6, 11, 18, 28]) { over = over.add(read(rough, m.add(LAMP.mul((far + reach) / 2 / cell))).w.mul(reach - far)); far = reach; }
    textureStore(flow, corner, vec4(v, was.w)).toWriteOnly(); textureStore(seen, corner, vec4(was.w, exp(over.mul(-0.15)), 0, 0)).toWriteOnly();
  })().compute(COUNT, [64]);
  const both = [even(0), even(1)], step = [turns, go, crowd, ...Array.from({ length: rounds }, () => both).flat(), settle];
  /** Goes on where the other size stood. */
  const follow = (other) => Fn(() => { const at = middle.add(0.5).div(sizes).toConst(), was = texture3D(other.flow, at, 0).toConst(); textureStore(flow, corner, was).toWriteOnly(); textureStore(seen, corner, texture3D(other.seen, at, 0)).toWriteOnly(); press.element(instanceIndex).assign(0); })().compute(COUNT, [64]);
  return { flow, seen, begin, step, follow };
}

export function buildPowder(noise, front) {
  const u = { dt: uniform(0), clock: uniform(0), /** How far the bursts have fallen behind. */ passed: uniform(0), front, /** How fast the front runs, in metres per second. */ ride: uniform(10), /** 0 when the slope breaks, 1 when the cloud has grown. */ grown: uniform(0), /** How much force small whirls get back. */ wild: uniform(0.12), /** How sharp the flow stays. */ sharp: uniform(0.8) };
  const fine = buildBoxes(u, noise, 96, 32, 160, 7), coarse = buildBoxes(u, noise, 48, 16, 80, 6), take = coarse.follow(fine), seen = texture3D(fine.seen), flow = texture3D(fine.flow); let boxes = fine, built = false, runs = false, last = 0;
  /** `at` is along behind and before the front, up, and across, in metres. */
  const uvw = (at) => vec3(at.x.add(BEHIND).div(DEEP), at.y.div(HIGH), at.z.div(WIDE));
  return {
    u, /** Powder, and how much light gets there. */ at: (at) => { const spot = uvw(at).toConst(); return seen.sample(spot).level(0).xy.mul(vec3(smoothstep(1, 0.93, spot.x).mul(smoothstep(1, 0.88, spot.y)), 1, 1).xy); }, /** Metres per second, seen from the front. */ runs: (at) => flow.sample(uvw(at)).level(0).xyz,
    /** `slide` from 0 to 1. The boxes only work in between. */
    work(gpu: THREE.WebGPURenderer, dt: number, slide: number, at: number): void {
      if (!built) { built = true; for (const one of [fine, coarse]) { gpu.compute(one.begin); gpu.compute(one.step); } gpu.compute(take); }
      const goes = slide > 0; if (!goes) { runs = false; last = at; return; }
      u.dt.value = Math.min(dt, 1 / 30); u.clock.value += u.dt.value; if (dt > 0) u.ride.value += (Math.max(9, Math.min(34, (at - last) / dt)) - (u.ride.value as number)) * Math.min(1, dt * 3); last = at; u.grown.value = Math.min(1, slide * 9); u.passed.value += u.dt.value * (u.ride.value as number) * 0.3;
      if (!runs) { runs = true; gpu.compute(boxes.begin); } if (dt > 0) gpu.compute(boxes.step);
    },
    /** From now on with an eighth of the boxes. */ lighten(gpu: THREE.WebGPURenderer): void { if (boxes === coarse) return; gpu.compute(take); boxes = coarse; seen.value = coarse.seen; flow.value = coarse.flow; },
  };
}
export type Powder = ReturnType<typeof buildPowder>;
