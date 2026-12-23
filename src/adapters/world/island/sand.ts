// @ts-nocheck -- the shader language of three.js outruns its types
/** The ground: rippled dry sand, wet sand that mirrors the sky, stones on the seabed, puddles where the sea was. */
import * as THREE from 'three/webgpu';
import { Fn, If, cameraPosition, cameraViewMatrix, clamp, float, floor, fract, hash, length, max, mix, normalWorldGeometry, normalize, positionWorld, pow, sin, smoothstep, texture, vec2, vec3, vec4, dFdx, dFdy, mat3 } from 'three/tsl';
import { ISLAND } from '../../../core/island.ts';
import type { Surface } from '../load.ts';
import type { Air } from './air.ts';
import type { Shore } from './shore.ts';
import type { Shape } from '../ground/shape.ts';
import { buildPrints } from '../prints.ts';

export interface SandLook { readonly ripples: Surface; readonly fine: Surface; readonly stony: Surface }
export function buildSand(air: Air, shore: Shore, shape: Shape, look: SandLook) {
  const geometry = new THREE.BufferGeometry(), { u, here, noise } = air;
  geometry.setIndex(new THREE.BufferAttribute(shape.index, 1)); geometry.setAttribute('position', new THREE.BufferAttribute(shape.position, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(shape.normal, 3)); geometry.computeBoundingSphere();
  const at = here.xz, high = here.y, spots = noise(vec3(at.mul(0.013), 0.31)).toVar(), lumps = noise(vec3(at.mul(0.06), 0.73)).toVar();
  const read = (surface: Surface, metres: number, turn = 0) => { const c = Math.cos(turn), s = Math.sin(turn), p = vec2(at.x.mul(c).sub(at.y.mul(s)), at.x.mul(s).add(at.y.mul(c))).div(metres), n = texture(surface.normal, p).xyz.mul(2).sub(1); return { colour: texture(surface.colour, p).rgb, arh: texture(surface.arh, p).rgb, slope: vec2(n.x.mul(c).add(n.y.mul(s)), n.y.mul(c).sub(n.x.mul(s))) }; };
  // One picture of ripples side by side looks like corduroy. So the wind bends them, two sizes and directions take turns in patches, and between them lies smooth sand.
  const bent = at.add(vec2(spots.a, spots.b).sub(0.47).mul(1.9)).add(vec2(lumps.b, lumps.a).sub(0.47).mul(0.12)).toVar(), patches = noise(vec3(at.mul(0.031), 0.12)).toVar(), rippled = smoothstep(0.57, 0.4, patches.b.add(lumps.g.sub(0.47).mul(0.3))).mul(0.88).add(0.12).toVar(), dx = dFdx(bent).toVar(), dy = dFdy(bent).toVar();
  /** Colour, then light, roughness and height, then the slope. Each kind is only looked up where it can be seen. */
  const ripples = Fn(() => {
    const turns = smoothstep(0.43, 0.53, patches.r).toConst(), sum = mat3(vec3(0), vec3(0), vec3(0)).toVar();
    for (const [metres, turn, share, away] of [[9.5, 0.7, turns, 0], [7.6, 1.05, turns.oneMinus(), 31.7]]) If(share.greaterThan(0.01), () => {
      const c = Math.cos(turn), s = Math.sin(turn), spin = (v) => vec2(v.x.mul(c).sub(v.y.mul(s)), v.x.mul(s).add(v.y.mul(c))).div(metres).toConst(), p = spin(bent.add(away)), px = spin(dx), py = spin(dy), get = (map) => texture(map, p).grad(px, py).xyz, n = get(look.ripples.normal).mul(2).sub(1).toConst();
      sum.addAssign(mat3(get(look.ripples.colour), get(look.ripples.arh), vec3(n.x.mul(c).add(n.y.mul(s)), n.y.mul(c).sub(n.x.mul(s)), 0)).mul(share));
    });
    return sum;
  })().toVar(), flat = (value, middle) => mix(middle, value, rippled.mul(0.65).add(0.35));
  const wide = { colour: flat(ripples.element(0), vec3(0.285, 0.24, 0.195)), arh: flat(ripples.element(1), vec3(0.8, 0.61, 0.52)), slope: ripples.element(2).xy.mul(rippled) }, near = read(look.fine, 2.1), /** Single grains, for whoever looks at the ground in front of the feet. */ grains = read(look.fine, 0.47, 1.2), close = smoothstep(7, 1.5, length(cameraPosition.sub(positionWorld))), stone = read(look.stony, 7);

  /** Everything the sea covered is seabed. It stays soaked. */
  const bed = smoothstep(ISLAND.sea + 0.35, ISLAND.sea - 0.25, high.add(lumps.r.sub(0.5).mul(0.5))), stones = clamp(smoothstep(0.5, 0.62, spots.g.add(lumps.g.sub(0.5).mul(0.35)).add(stone.arh.b.sub(0.5).mul(0.22))).mul(bed.mul(0.8).add(0.25)), 0, 1);
  /** The living shore knows where water was a moment ago, and how fast that dries. */
  const live = shore.at(at).toVar(), known = shore.takes(at, float(0)).toVar(), lap = mix(smoothstep(0.55, 0.05, high.sub(u.sea)), live.w, known), soaked = clamp(max(max(bed, lap), u.wet.mul(0.92)), 0, 1).toVar();
  const relief = mix(wide.arh.b.mul(0.65).add(near.arh.b.mul(0.35)), stone.arh.b, stones), pool = clamp(smoothstep(0.5, 0.37, relief.mul(0.42).add(lumps.r.mul(0.6)).add(spots.r.mul(0.18))).mul(bed.mul(0.95).add(u.wet.mul(0.5))), 0, 1).mul(smoothstep(0.93, 0.985, normalWorldGeometry.y)).toVar();

  const dry = wide.colour.mul(near.colour.div(0.42).clamp(0.45, 1.6)).mul(vec3(1.14, 1.05, 0.94)).mul(mix(float(1), grains.arh.b.mul(0.5).add(0.76), close)), ground = mix(dry, stone.colour.mul(vec3(0.94, 0.95, 0.98)), stones), weed = smoothstep(0.5, 0.68, spots.b.add(lumps.b.mul(0.2)).sub(0.1)).mul(bed).mul(stones);
  // Water darkens sand because light gets trapped in it.
  const albedo = mix(ground, pow(ground, vec3(1.35)).mul(vec3(0.44, 0.44, 0.46)), soaked).mul(mix(vec3(1), vec3(0.42, 0.55, 0.34), weed)).mul(mix(float(1), float(0.5), pool));
  const roughness = mix(mix(mix(wide.arh.g, stone.arh.g, stones).mul(0.25).add(0.72), mix(float(0.36), float(0.5), stones), soaked), float(0.045), pool);
  const slope = mix(wide.slope.mul(0.75).add(near.slope.mul(0.42)).add(grains.slope.mul(close.mul(0.5))), stone.slope.mul(0.95), stones).mul(mix(float(1), float(0.62), soaked));
  // Rain drops rings into the puddles. Two kinds, turned against each other, and every drop falls somewhere else, or they would stand in rows.
  const rings = Fn(() => {
    const sum = vec2(0).toVar();
    If(pool.mul(u.rain).greaterThan(0.02), () => { for (const [size, turn, pace, seed] of [[4.3, 0.5, 1.3, 0], [7.1, 2.1, 1.7, 57]]) {
      const c = Math.cos(turn), s = Math.sin(turn), p = vec2(at.x.mul(c).sub(at.y.mul(s)), at.x.mul(s).add(at.y.mul(c))).mul(size).toConst(), cell = p.floor().toConst(), id = cell.x.mul(127.1).add(cell.y.mul(311.7)).add(seed).toConst(), beat = u.clock.mul(pace).add(hash(id).mul(7)).toConst(), age = fract(beat).toConst(), one = id.add(floor(beat).mul(17.7)).toConst();
      const d = fract(p).sub(vec2(hash(one.add(3)), hash(one.add(7))).mul(0.44).add(0.28)).toConst(), r = length(d).toConst(), off = r.sub(age.mul(0.3)).toConst(), falls = smoothstep(0.35, 0.5, hash(one.add(11)).mul(air.gusts.gust(at).mul(0.7).add(0.65))).toConst();
      const wave = sin(off.mul(68)).mul(smoothstep(0.075, 0, off.abs())).mul(age.oneMinus()).mul(smoothstep(0.5, 0.4, r)).mul(falls), way = d.div(max(r, 0.01)); sum.addAssign(vec2(way.x.mul(c).add(way.y.mul(s)), way.y.mul(c).sub(way.x.mul(s))).mul(wave));
    } });
    return sum.mul(u.rain).mul(0.34);
  })();
  const bumps = mix(slope, rings, pool), /* Water lies level, whatever is under it. */ n = mix(normalWorldGeometry, vec3(0, 1, 0), pool), normal = normalize(vec3(n.x.add(bumps.x), n.y, n.z.sub(bumps.y).add(0)));

  const material = new THREE.MeshStandardNodeMaterial();
  material.normalNode = normalize(cameraViewMatrix.mul(vec4(normal, 0)).xyz);
  air.settle(material, { albedo, roughness, ao: mix(mix(wide.arh.r, stone.arh.r, stones), float(1), pool) }, { /* Wet sand mirrors too dully for anyone to tell, and searching there would cost half a millisecond. */ wet: pool.mul(smoothstep(-0.02, 0.05, high.sub(u.sea))).mul(smoothstep(0.03, 0.01, live.y.mul(known))) });
  const mesh = new THREE.Mesh(geometry, material); mesh.receiveShadow = true; mesh.castShadow = false; mesh.frustumCulled = false; mesh.name = 'sand';

  const prints = buildPrints(air.settle, { albedo, normal, roughness, ao: mix(wide.arh.r, stone.arh.r, stones) }, { depth: 0.028, rim: 0.01, crumbs: 0.016, /* The sand below is wetter. */ inside: mix(vec3(0.55, 0.5, 0.46), vec3(0.8), soaked), lamp: air.skylight.u.sun, noise, shows: pool.oneMinus().mul(stones.oneMinus()) });
  return { object: new THREE.Group().add(mesh, prints.object), press: prints.press };
}
