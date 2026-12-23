// @ts-nocheck -- the shader language of three.js outruns its types
/** Footprints: real dents with steep walls, a crumbled rim and the tread of a boot, at each of the last sixty steps. The eye looks into them, and the lamp casts shadows in them. */
import * as THREE from 'three/webgpu';
import { Break, Fn, If, Loop, cameraPosition, cameraViewMatrix, clamp, cos, cross, dot, exp, float, instancedDynamicBufferAttribute, length, max, min, mix, mrt, normalLocal, normalize, positionGeometry, positionWorld, sin, smoothstep, time, uniform, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { grain } from './grain.ts';
import type { Settle } from './settle.ts';

const COUNT = 60, /** Metres. */ WIDE = 0.36, LONG = 0.56;
interface Ground { /** What the ground looks like there, so a dent is made of it. */ albedo: unknown; /** Which way it faces, small bumps included. */ normal: unknown; roughness: unknown; ao?: unknown; options?: Record<string, unknown> }
interface Tread { /** Metres. */ depth: number; rim: number; /** How much the edge crumbles. */ crumbs: number; /** What the ground inside is multiplied with: pressed snow is blue, dug up sand is wet. */ inside: unknown; /** Where the light comes from. */ lamp: unknown; noise: unknown; /** 0 where no print can be. */ shows?: unknown }

export function buildPrints(settle: Settle, ground: Ground, { depth, rim, crumbs, inside, lamp, noise, shows = float(1) }: Tread) {
  const A = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4); for (const one of [A, B]) one.setUsage(THREE.DynamicDrawUsage);
  /** Where it is and which way it points; then how the ground leans there, when it was made, and which foot: half the size of `foot` is 0 for none. */
  const spot = instancedDynamicBufferAttribute(A, 'vec4'), lean = instancedDynamicBufferAttribute(B, 'vec4'), /** How much has fallen or blown into them so far, 1 fills a print. */ fallen = uniform(0);
  const flat = varyingProperty('vec4', 'vPrint'), toRight = varyingProperty('vec3', 'vPrintRight'), toFront = varyingProperty('vec3', 'vPrintFront'), above = varyingProperty('vec3', 'vPrintUp');
  const material = new THREE.MeshStandardNodeMaterial();
  material.positionNode = Fn(() => {
    const foot = lean.w.sign().toConst(), up = normalize(vec3(lean.x, 1, lean.y)).toConst(), ahead = vec3(sin(spot.w).negate(), 0, cos(spot.w).negate()).toConst(), right = normalize(cross(ahead, up)).toConst(), front = cross(up, right).toConst(), p = positionGeometry.xy.mul(foot.abs()).toConst();
    normalLocal.assign(up); toRight.assign(right.mul(foot)); toFront.assign(front); above.assign(up); flat.assign(vec4(p.x.mul(foot), p.y, clamp(fallen.sub(lean.z).oneMinus(), 0, 1), lean.w.abs().mul(9.7)));
    return spot.xyz.add(right.mul(p.x)).add(front.mul(p.y)).add(up.mul(0.008));
  })();

  /** How far a place is from the edge of the sole, less than 0 inside. Heel and sole are two rounds that melt into each other. */
  const edge = (p) => { const sole = length(p.sub(vec2(0.004, 0.056)).div(vec2(0.05, 0.1))).sub(1).mul(0.05).toConst(), heel = length(p.sub(vec2(-0.003, -0.1)).div(vec2(0.036, 0.046))).sub(1).mul(0.036).toConst(), h = clamp(heel.sub(sole).div(0.05).mul(0.5).add(0.5), 0, 1).toConst(); return mix(heel, sole, h).sub(h.mul(h.oneMinus()).mul(0.05)); };
  /** Height of the dented ground, and how far from the edge. */
  const relief = Fn(([p]) => {
    const lumps = noise(vec3(p.mul(2.7).add(flat.w), 0.3)).toConst(), d = edge(p).add(lumps.b.sub(0.42).mul(crumbs)).toConst(), left = flat.z, down = smoothstep(0.012, -0.012, d).toConst();
    const bars = smoothstep(-0.2, 0.5, sin(p.y.mul(250).add(p.x.abs().mul(90)))).mul(smoothstep(-0.006, -0.018, d)).toConst(), heap = exp(d.sub(0.016).div(0.019).pow2().negate()).mul(lumps.g.mul(1.5)).mul(down.oneMinus()).toConst();
    return vec2(down.mul(depth).mul(bars.mul(0.16).sub(1)).add(heap.mul(rim)).add(lumps.a.sub(0.4).mul(crumbs * 0.12)).mul(left), d);
  });
  /** What a look down there meets: where, how high that is, and how far from the edge. */
  const found = Fn(() => {
    const way = normalize(cameraPosition.sub(positionWorld)).toConst(), eye = vec3(dot(way, toRight), dot(way, toFront), max(dot(way, above), 0.16)).toConst(), slant = eye.xy.div(eye.z).toConst(), high = rim * 1.1, step = (high + depth) / 14, h = grain(time).mul(step).add(high).toVar(), p = vec2(0).toVar(), over = float(0).toVar(), got = vec2(0).toVar();
    Loop(16, () => { p.assign(flat.xy.add(slant.mul(h))); got.assign(relief(p)); If(got.x.greaterThanEqual(h), () => { /* Back to where the look went through. */ const under = got.x.sub(h).toConst(); h.addAssign(under.div(under.add(over).max(0.0001)).mul(step)); p.assign(flat.xy.add(slant.mul(h))); got.assign(relief(p)); Break(); }); over.assign(h.sub(got.x)); h.subAssign(step); });
    return vec4(p, got);
  })().toVar();
  /** How the ground leans there, to the right and to the front, and how much of the lamp gets down to it. */
  const lies = Fn(() => {
    const e = 0.004, p = found.xy, a = relief(p.add(vec2(e, 0))).x.sub(relief(p.sub(vec2(e, 0))).x).div(2 * e).toConst(), b = relief(p.add(vec2(0, e))).x.sub(relief(p.sub(vec2(0, e))).x).div(2 * e).toConst(), sun = vec3(dot(lamp, toRight), dot(lamp, toFront), max(dot(lamp, above), 0.12)).toConst(), pass = float(1).toVar();
    for (const t of [0.12, 0.28, 0.5, 0.75, 1]) { const rise = float(rim + depth).mul(t).toConst(); pass.assign(min(pass, smoothstep(0.004, -0.002, relief(p.add(sun.xy.div(sun.z).mul(rise))).x.sub(found.z.add(rise)).add(0.002)))); }
    return vec3(a, b, pass);
  })().toVar();
  const seen = smoothstep(0.052, 0.03, found.w).mul(smoothstep(0, 0.12, flat.z)).mul(shows), deep = clamp(found.z.negate().div(depth), 0, 1);
  material.normalNode = normalize(cameraViewMatrix.mul(vec4(normalize(vec3(ground.normal).sub(toRight.mul(lies.x)).sub(toFront.mul(lies.y))), 0)).xyz);
  settle(material, { albedo: vec3(ground.albedo).mul(mix(vec3(1), vec3(inside), deep)), roughness: ground.roughness, /* Less sky gets into a hole. */ ao: float(ground.ao ?? 1).mul(mix(float(1), float(0.5), deep)) }, { ...ground.options, shade: lies.z });
  Object.assign(material, { transparent: true, depthWrite: false, opacityNode: seen, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, mrtNode: mrt({ velocity: vec4(0) }) });
  const object = new THREE.Mesh(new THREE.PlaneGeometry(WIDE, LONG), material); Object.assign(object, { count: COUNT, frustumCulled: false, receiveShadow: true, renderOrder: 2, name: 'prints' });
  let next = 0, made = 0;
  return {
    object,
    /** Leaves one beside the middle of the body. */
    press(x: number, z: number, heading: number, left: boolean, groundAt: (x: number, z: number) => number): void {
      const side = left ? -0.11 : 0.11, px = x + Math.cos(heading) * side, pz = z - Math.sin(heading) * side; made++;
      A.setXYZW(next, px, groundAt(px, pz), pz, heading + (left ? 0.09 : -0.09)); B.setXYZW(next, (groundAt(px - 0.1, pz) - groundAt(px + 0.1, pz)) / 0.2, (groundAt(px, pz - 0.1) - groundAt(px, pz + 0.1)) / 0.2, fallen.value as number, (left ? -1 : 1) * (1 + (made * 0.618 % 1) * 0.06)); A.needsUpdate = B.needsUpdate = true; next = (next + 1) % COUNT;
    },
    /** Snow or dust blows into all of them. 1 fills them. */ fill(share: number): void { fallen.value += share; },
  };
}
