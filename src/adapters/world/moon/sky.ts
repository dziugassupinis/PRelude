// @ts-nocheck -- the shader language of three.js outruns its types
/** Black sky without air: stars, the sun, two small moons, and Saturn. The planet is worked out for every point of the screen, so its rings stay sharp at any size. */
import * as THREE from 'three/webgpu';
import { Fn, If, mrt, velocity, cameraProjectionMatrix, cameraViewMatrix, uniform, texture, texture3D, vec2, vec3, vec4, float, mix, dot, sqrt, max, abs, pow, length, smoothstep, normalize, positionWorld, cameraPosition, clamp, exp, log2 } from 'three/tsl';
import { hills, mix as blend, smooth } from '../../../core/noise.ts';
import { LIGHT } from '../ground/shape.ts';
import type { Lumps } from '../lumps.ts';
import { buildStars } from '../stars.ts';

/** Distance to Saturn, counted in its own radii. Closer than any real moon, for a sky one never forgets. */
const FAR = 4.5, FLAT = 0.902, INNER = 1.1, OUTER = 2.32, WIDE = 2048;
/** The rings from the inside out, as measured by Cassini: the faint D and C rings, the bright B ring, the dark division, and the A ring with its fine gap. Colour and thickness. */
function ringPicture(): THREE.DataTexture {
  const data = new Uint8Array(WIDE * 4);
  for (let i = 0; i < WIDE; i++) {
    const r = INNER + (OUTER - INNER) * i / WIDE, fine = hills(r * 38, 1.5, 4) + 0.6 * hills(r * 190, 4.5, 2), band = (a: number, b: number, soft: number) => smooth(a, a + soft, r) * (1 - smooth(b - soft, b, r));
    const c = band(1.239, 1.527, 0.004) * (0.13 + 0.13 * smooth(1.3, 1.52, r) + 0.12 * fine), b = band(1.527, 1.95, 0.006) * (0.74 + 0.22 * smooth(1.6, 1.72, r) + 0.26 * fine), gap = band(1.95, 2.027, 0.004) * (0.1 + 0.1 * Math.max(0, fine)), a = band(2.027, 2.269, 0.004) * (0.62 + 0.08 * fine) * (1 - band(2.211, 2.2175, 0.0012) * 0.95) * (1 - band(2.262, 2.2646, 0.0006) * 0.8), thick = Math.max(0, Math.min(0.97, band(1.11, 1.236, 0.03) * 0.025 + c + b + gap + a));
    const bright = c > 0.01 ? 0.5 : gap > 0.01 ? 0.55 : a > 0.01 ? 0.78 : 0.86 + 0.34 * fine, warm = smooth(1.5, 1.8, r) * (1 - smooth(1.93, 1.98, r));
    data.set([blend(0.84, 1, warm) * bright, blend(0.8, 0.9, warm) * bright, blend(0.76, 0.73, warm) * bright, thick].map((v) => Math.max(0, Math.min(255, v * 235))), i * 4); data[i * 4 + 3] = thick * 255;
  }
  const picture = new THREE.DataTexture(data, WIDE, 1); Object.assign(picture, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, needsUpdate: true }); return picture;
}
/** The planet's bands from pole to pole: cream, gold and tan, all of them pale. */
function bandPicture(): THREE.DataTexture {
  const size = 512, data = new Uint8Array(size * 4), CREAM = [0.93, 0.82, 0.62], TAN = [0.76, 0.58, 0.38], GREY = [0.6, 0.57, 0.5];
  for (let i = 0; i < size; i++) { const lat = i / size * 2 - 1, wave = 0.5 + 0.5 * Math.sin(lat * 23 + 1.2 * Math.sin(lat * 9)) * 0.8 + 0.5 * hills(lat * 14, 2.5, 4), pole = smooth(0.62, 0.97, Math.abs(lat)); for (let c = 0; c < 3; c++) data[i * 4 + c] = 255 * Math.max(0, Math.min(1, blend(blend(TAN[c]!, CREAM[c]!, Math.max(0, Math.min(1, wave * 0.75 + 0.2 + 0.25 * Math.exp(-lat * lat * 60)))), GREY[c]!, pole * 0.75))); data[i * 4 + 3] = 255; }
  const picture = new THREE.DataTexture(data, size, 1); Object.assign(picture, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true, colorSpace: THREE.SRGBColorSpace }); return picture;
}
const toward = (turn: number, rise: number) => { const a = turn * Math.PI / 180, e = rise * Math.PI / 180; return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)); };

export function buildDeepSky(noise: Lumps) {
  const rings = ringPicture(), bands = bandPicture(), stars = buildStars(noise), SUN = vec3(...LIGHT.moon), home = toward(-7, 21);
  // The axis stays where it is while the planet rises: tipped to the side, and enough towards us to look down on the rings.
  const right = new THREE.Vector3().crossVectors(home, new THREE.Vector3(0, 1, 0)).normalize(), top = new THREE.Vector3().crossVectors(right, home), tip = 17 * Math.PI / 180, roll = 21 * Math.PI / 180;
  const axis = home.clone().multiplyScalar(-Math.sin(tip)).addScaledVector(top, Math.cos(tip) * Math.cos(roll)).addScaledVector(right, Math.cos(tip) * Math.sin(roll)).normalize();
  const u = { saturn: uniform(home.clone()), before: uniform(home.clone()), axis: uniform(axis), clock: uniform(0), eye: uniform(0.0007) };
  const ringAt = (r, spread) => texture(rings, vec2(r.sub(INNER).div(OUTER - INNER), 0.5)).level(clamp(log2(spread.mul(WIDE / (OUTER - INNER))), 0, 8)).mul(smoothstep(INNER, INNER + 0.01, r)).mul(smoothstep(OUTER, OUTER - 0.01, r));

  /** Saturn in one direction: colour, and how much of the sky it hides. */
  const saturn = Fn(([dir]) => {
    const out = vec4(0).toVar(), centre = u.saturn.mul(FAR).toConst(), N = u.axis;
    If(dot(dir, u.saturn).greaterThan(0.8), () => {
      // A ball that is flat at the poles is a round one in a space that is stretched along the axis.
      const squeeze = (v) => v.add(N.mul(dot(v, N)).mul(1 / FLAT - 1)), d = squeeze(dir).toConst(), c = squeeze(centre).toConst(), a = dot(d, d).toConst(), b = dot(d, c).toConst(), h = b.mul(b).sub(a.mul(dot(c, c).sub(1))).toConst(), hit = b.sub(sqrt(max(h, 0))).div(a).toConst(), edge = smoothstep(-0.0012, 0.0012, h.div(a)).toConst();
      const globe = vec3(0).toVar();
      If(edge.greaterThan(0), () => {
        const p = dir.mul(hit).sub(centre).toConst(), high = dot(p, N).toConst(), n = normalize(p.add(N.mul(high.mul(1 / (FLAT * FLAT) - 1)))).toConst(), lat = clamp(high.div(FLAT), -1, 1).toConst();
        const wisps = texture3D(noise.box, vec3(p.x.mul(0.35).add(u.clock.mul(0.0008)), lat.mul(3.2), p.z.mul(0.35)), 0).g.sub(0.45).mul(0.035), base = texture(bands, vec2(lat.add(wisps).mul(0.5).add(0.5), 0.5)).level(0).rgb, day = dot(n, SUN).toConst(), limb = max(dot(n, dir.negate()), 0).toConst();
        // The rings throw their shadow on the clouds.
        const up = high.negate().div(dot(SUN, N)).toConst(), s = length(p.add(SUN.mul(up))).toConst(), shade = up.greaterThan(0).select(ringAt(s, float(0.012)).a.mul(0.86).oneMinus(), 1);
        globe.assign(base.mul(smoothstep(-0.1, 0.32, day).mul(max(day, 0).mul(0.75).add(0.25))).mul(shade).mul(pow(limb, 0.42).mul(0.85).add(0.15)).mul(2.1).add(vec3(0.5, 0.36, 0.2).mul(pow(limb.oneMinus(), 4)).mul(smoothstep(-0.25, 0.3, day)).mul(0.34)).add(base.mul(0.011)));
      });
      const slope = dot(dir, N).toConst(), t = dot(centre, N).div(slope).toConst(), q = dir.mul(t).sub(centre).toConst(), r = length(q).toConst(), ring = ringAt(r, t.mul(u.eye).div(max(abs(slope), 0.02))).toConst();
      const behind = dot(q, SUN).toConst(), off = length(squeeze(q.sub(SUN.mul(behind)))).toConst(), dark = smoothstep(0.975, 1.03, off).max(smoothstep(-0.02, 0.05, behind)).toConst(), glint = pow(max(dot(dir, SUN), 0), 2).mul(0.5).add(1);
      const lit = ring.rgb.mul(1.16).mul(dark.mul(0.985).add(0.015)).mul(glint).toConst(), here = ring.a.mul(t.greaterThan(0).select(1, 0)).toConst(), front = t.lessThan(hit).or(edge.lessThan(0.5)).select(1, 0).toConst();
      const seen = here.mul(mix(edge.oneMinus(), float(1), front)).toConst();
      out.assign(vec4(mix(globe.mul(edge), lit, seen), max(edge, seen)));
    });
    return out;
  });
  /** A small moon: a ball with spots, lit from the side. */
  const ball = (dir, at: THREE.Vector3, size: number, colour: [number, number, number], seed: number) => { const c = vec3(...at.toArray()), side = normalize(vec3(c.z.negate(), 0, c.x)), up = side.cross(c).negate(), p = vec2(dot(dir, side), dot(dir, up)).div(size), r = length(p), z = sqrt(max(p.dot(p).oneMinus(), 0)), n = side.mul(p.x).add(up.mul(p.y)).sub(c.mul(z)), spots = texture3D(noise.box, vec3(p.mul(0.27), seed), 0).g.mul(0.55).add(texture3D(noise.box, vec3(p.mul(0.9), seed + 0.3), 0).b.mul(0.45)).add(0.35); return vec4(vec3(...colour).mul(spots).mul(max(dot(n, SUN), 0).mul(1.7).add(0.006)), smoothstep(1, 0.965, r).mul(dot(dir, c).greaterThan(0).select(1, 0))); };
  const TITAN = toward(31, 34), ICE = toward(-43, 27), whole = Fn(([dir]) => {
    const sky = stars(dir).mul(0.9).toVar(), one = ball(dir, TITAN, 0.031, [0.95, 0.62, 0.3], 0.2).toConst(), two = ball(dir, ICE, 0.016, [0.8, 0.86, 0.95], 0.7).toConst(), s = saturn(dir).toConst(), c = dot(dir, SUN).toConst();
    sky.assign(mix(sky, one.rgb, one.a)); sky.assign(mix(sky, two.rgb, two.a)); sky.assign(sky.mul(s.a.oneMinus()).add(s.rgb.mul(mix(float(1), float(1), s.a)).mul(s.a)));
    // The sun without air around it: a hard white point.
    return sky.add(vec3(1, 0.97, 0.92).mul(smoothstep(0.99993, 0.99996, c).mul(90).add(pow(max(c, 0), 1800).mul(1.6)).add(exp(c.oneMinus().mul(-60)).mul(0.03))));
  });
  const material = new THREE.MeshBasicNodeMaterial(); Object.assign(material, { side: THREE.BackSide, depthWrite: false, fog: false }); material.colorNode = vec3(0); material.outputNode = Fn(() => vec4(whole(normalize(positionWorld.sub(cameraPosition))), 1))();
  // Saturn moves across the sky, and the steady camera has to know, or its rings get ragged edges.
  material.mrtNode = mrt({ velocity: Fn(() => {
    const dir = normalize(positionWorld.sub(cameraPosition)).toConst(), centre = u.saturn.mul(FAR).toConst(), t = dot(centre, u.axis).div(dot(dir, u.axis)).toConst(), r = length(dir.mul(t).sub(centre)).toConst(), along = dot(dir, centre).toConst(), ball = length(dir.mul(along).sub(centre));
    const mine = dot(dir, u.saturn).greaterThan(0.8).and(ball.lessThan(1.02).or(r.greaterThan(1.2).and(r.lessThan(OUTER + 0.02)).and(t.greaterThan(0)))), was = dir.sub(mine.select(u.saturn.sub(u.before), vec3(0))).toConst();
    const now = cameraProjectionMatrix.mul(vec4(cameraViewMatrix.mul(vec4(dir, 0)).xyz, 1)).toConst(), then = velocity.previousProjectionMatrix.mul(vec4(velocity.previousCameraViewMatrix.mul(vec4(was, 0)).xyz, 1)).toConst();
    return vec4(now.xy.div(now.w).sub(then.xy.div(then.w)), 0, 1);
  })() });
  const object = new THREE.Mesh(new THREE.SphereGeometry(7000, 48, 32), material); Object.assign(object, { frustumCulled: false, renderOrder: 1, name: 'deep sky' });
  return {
    object, u, home,
    /** 0 below the horizon, 1 at its place. */
    rise(much: number): void { (u.before.value as THREE.Vector3).copy(u.saturn.value as THREE.Vector3); (u.saturn.value as THREE.Vector3).copy(toward(-7 - 9 * (1 - much), 21 - 44 * (1 - much))); },
    update(at: THREE.Vector3): void { object.parent!.worldToLocal(object.position.copy(at)); },
  };
}
