// @ts-nocheck -- the shader language of three.js outruns its types
import { Fn, vec3, float, abs, max, select, floor, fract, hash, smoothstep, length, texture3D, mix, exp, dot, clamp } from 'three/tsl';
import type { Lumps } from './lumps.ts';

/** A night sky full of stars: a few bright ones, many faint ones, and the band of the Milky Way with its dark clouds. */
export function buildStars(noise: Lumps) {
  /** One layer of stars. The sky is cut into the six sides of a cube, and each side into cells with one star at most. */
  const layer = Fn(([dir, cells, share]) => {
    const a = abs(dir).toConst(), big = max(a.x, max(a.y, a.z)).toConst(), side = select(a.x.equal(big), select(dir.x.greaterThan(0), 0, 1), select(a.y.equal(big), select(dir.y.greaterThan(0), 2, 3), select(dir.z.greaterThan(0), 4, 5))).toConst();
    const at = select(a.x.equal(big), dir.yz, select(a.y.equal(big), dir.xz, dir.xy)).div(big).toConst(), p = at.mul(cells).toConst(), cell = floor(p).toConst(), id = cell.x.add(cell.y.mul(613)).add(float(side).mul(40009)).add(200000).toConst();
    const r = vec3(hash(id), hash(id.add(77003)), hash(id.add(150011))).toConst(), centre = r.xy.mul(0.7).add(0.15), far = length(fract(p).sub(centre)).div(cells).toConst(), power = hash(id.add(230017)).toConst();
    // A star is about one and a half points of the screen wide. Anything smaller would flicker.
    const spot = smoothstep(mix(float(0.00095), float(0.00165), power.pow(8)), 0.0002, far), warm = hash(id.add(310019)), tint = mix(vec3(0.72, 0.83, 1), vec3(1, 0.86, 0.68), warm.mul(warm)).toConst();
    return tint.mul(spot).mul(smoothstep(share.oneMinus(), 1, r.z)).mul(power.pow(26).mul(14).add(power.pow(7).mul(0.6)).add(0.012));
  });
  const POLE = vec3(0.62, 0.52, 0.59).normalize();
  return Fn(([dir]) => {
    const off = dot(dir, POLE).toConst(), band = exp(off.mul(off).mul(-13)).toConst(), cloud = texture3D(noise.box, dir.mul(0.9).add(0.3), 0).toConst(), fine = texture3D(noise.box, dir.mul(2.6).add(0.1), 0).toConst();
    const dark = smoothstep(0.42, 0.66, cloud.g.add(fine.g.sub(0.5).mul(0.5))).mul(exp(off.mul(off).mul(-60))).toConst(), milk = band.mul(clamp(cloud.r.mul(0.9).add(fine.b.mul(0.5)).sub(0.18), 0, 1)).mul(dark.mul(0.85).oneMinus()).toConst();
    const few = layer(dir, float(46), float(0.3)), many = layer(dir.add(vec3(0.0001)), float(104), band.mul(0.5).add(0.14)).mul(0.5);
    return few.add(many).mul(dark.mul(0.6).oneMinus()).add(mix(vec3(0.42, 0.5, 0.78), vec3(0.9, 0.72, 0.6), fine.g).mul(milk).mul(0.05));
  });
}
