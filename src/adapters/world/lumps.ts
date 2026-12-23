// @ts-nocheck -- the shader language of three.js outruns its types
import * as THREE from 'three/webgpu';
import { Fn, Loop, instanceIndex, textureStore, uvec3, vec3, vec4, float, mix, clamp, max, min, dot, fract, floor, sqrt, hash } from 'three/tsl';

const NOISE = 96;
/** Lumpy noise that repeats, for clouds, snow, dust and everything else that isn't smooth. R is billowing, the others are finer and finer. */
export function buildLumps() {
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
export type Lumps = ReturnType<typeof buildLumps>;
