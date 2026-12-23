// @ts-nocheck -- the shader language of three.js outruns its types
/** What the camera adds: a steady, sharp picture from a smaller one, glow, sun rays, rain on the glass, film colours. */
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, pass, mrt, output, velocity, uniform, screenUV, vec2, vec3, vec4, float, mix, smoothstep, max, min, hash, screenCoordinate, renderOutput, clamp, luminance, length, fract, floor, sin, abs, texture3D } from 'three/tsl';
import { buildContact } from './contact.ts';
import type { Lumps } from './lumps.ts';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { taau } from 'three/addons/tsl/display/TAAUNode.js';

export function buildLens(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, lumps: Lumps) {
  const pipeline = new THREE.RenderPipeline(renderer), picture = pass(scene, camera, { samples: 0 });
  // Motion counts only where something solid was drawn. Rain and sparks leave it alone.
  picture.setMRT(mrt({ output, velocity: vec4(velocity, 0, 1) }).setBlendMode('velocity', new THREE.BlendMode(THREE.NormalBlending)));
  const steady = taau(picture.getTextureNode('output'), picture.getTextureNode('depth'), picture.getTextureNode('velocity'), camera), sharp = steady.getTextureNode();
  // How much each new picture counts. A flash of lightning needs far more than a quiet evening.
  const fresh = uniform(0.05); steady.currentFrameWeight = fresh;
  // Counted in the length of the whole view, which is nine kilometres here. The usual value would call nearly everything the same distance.
  steady.depthThreshold = 0.0003;
  const glow = bloom(sharp, 0.11, 0.65, 1.3), soft = glow.getTextureNode();
  const u = { sunAt: uniform(new THREE.Vector2(0.5, 0.6)), rays: uniform(0), rain: uniform(0), clock: uniform(0), aspect: uniform(1.6), white: uniform(0), frost: uniform(0), black: uniform(0), flash: uniform(new THREE.Color(0, 0, 0)), grade: uniform(0), crisp: uniform(0.5), fresh };
  const grain = hash(screenCoordinate.x.add(screenCoordinate.y.mul(1973)).add(u.clock.mul(60).floor().mod(1024).mul(7919)));

  /** Drops on the glass: some sit still and dry, some run down. Gives how far the picture is bent. */
  const drops = Fn(([at]) => {
    const bend = vec2(0).toVar();
    const still = (scale, seed) => {
      const p = at.mul(vec2(u.aspect, 1)).mul(scale).toConst(), cell = floor(p).toConst(), id = cell.x.mul(127.1).add(cell.y.mul(311.7)).add(seed).toConst(), r = vec3(hash(id), hash(id.add(17)), hash(id.add(43))).toConst();
      const life = fract(u.clock.mul(0.09).add(r.z)).toConst(), centre = r.xy.mul(0.56).add(0.22), d = fract(p).sub(centre).toConst(), size = r.z.mul(0.1).add(0.05).mul(smoothstep(0, 0.04, life)).mul(smoothstep(1, 0.35, life)).mul(smoothstep(0.55, 0.5, r.x.mul(u.rain.oneMinus()).add(r.y.mul(0.42)))).toConst();
      bend.addAssign(d.mul(smoothstep(size, size.mul(0.2), length(d.mul(vec2(1, r.x.mul(0.35).add(0.75))).add(sin(d.yx.mul(31).add(r.xy.mul(20))).mul(0.012))))).mul(-1.5 / scale * 3));
    };
    still(5.5, 3); still(12, 91);
    const p = at.mul(vec2(u.aspect.mul(7), 1.6)).toConst(), column = floor(p.x).toConst(), r = hash(column.add(5)).toConst(), fall = p.y.add(u.clock.mul(r.mul(0.16).add(0.1)).negate()).add(r.mul(9)).toConst(), id = column.mul(57).add(floor(fall).mul(131)).toConst(), here = fract(vec2(p.x, fall)).toConst();
    const sway = sin(at.y.mul(23).add(r.mul(40))).mul(0.12).add(0.5).add(hash(id).sub(0.5).mul(0.3)).toConst(), d = here.sub(vec2(sway, 0.72)).mul(vec2(1, 2.8)).toConst(), wet = smoothstep(0.62, 0.7, hash(id.add(9)).mul(u.rain)).toConst();
    bend.addAssign(d.mul(smoothstep(0.14, 0.05, length(d))).mul(wet).mul(-0.9));
    const trail = smoothstep(0.07, 0.02, abs(here.x.sub(sway))).mul(smoothstep(0.7, 0.62, here.y)).mul(smoothstep(0.05, 0.5, here.y)).mul(wet);
    bend.x.addAssign(here.x.sub(sway).mul(trail).mul(-0.35));
    return bend.mul(smoothstep(0, 0.25, u.rain)).mul(0.36);
  });

  const composed = Fn(() => {
    const at = screenUV.toVar(), corner = length(screenUV.sub(0.5).mul(vec2(1.05, 1.12))).toConst();
    If(u.rain.greaterThan(0.01), () => { at.addAssign(drops(screenUV)); });
    // Ice grows in from the corners, and bends what is behind it.
    const ice = float(0).toVar(), grown = float(0).toVar();
    If(u.frost.greaterThan(0.01), () => { const p = screenUV.sub(0.5).mul(vec2(u.aspect, 1)).toConst(), a = texture3D(lumps.box, vec3(p.mul(0.5), 0.31), 0).toConst(), b = texture3D(lumps.box, vec3(p.mul(1.7), 0.77), 0).toConst(); grown.assign(a.g.mul(0.3).add(b.b.mul(0.34))); ice.assign(smoothstep(0.66, 1.02, corner.mul(1.12).add(grown).sub(u.frost.oneMinus().mul(0.55)))); at.addAssign(vec2(b.g.sub(0.45), b.a.sub(0.45)).mul(ice).mul(0.016)); });
    const texel = vec2(1).div(vec2(sharp.size(0))).toConst(), look = (x, y) => { const c = sharp.sample(at.add(texel.mul(vec2(x, y)))).level(0).rgb.toConst(); return c.div(max(max(c.r, c.g), c.b).add(1)).toConst(); }, colour = look(0, 0).toVar();
    // Upscaling softens. This brings the edges back, but never beyond their neighbours.
    const n = look(0, 1), s = look(0, -1), e = look(1, 0), w = look(-1, 0);
    const small = min(colour, min(min(n, s), min(e, w))).toConst(), large = max(colour, max(max(n, s), max(e, w))).toConst();
    colour.assign(clamp(colour.add(colour.mul(4).sub(n).sub(s).sub(e).sub(w).mul(u.crisp.mul(0.35))), small.mul(0.985), large.mul(1.015).min(0.995)));
    colour.divAssign(max(max(colour.r, colour.g), colour.b).oneMinus().max(0.004));
    colour.addAssign(glow.sample(at).rgb);
    If(u.rays.greaterThan(0.01), () => {
      const walk = u.sunAt.sub(at).div(14).mul(0.9).toConst(), light = vec3(0).toVar(), spot = at.add(walk.mul(grain)).toVar(), weight = float(1).toVar();
      Loop(14, () => { light.addAssign(min(soft.sample(clamp(spot, 0.002, 0.998)).level(0).rgb, 3).mul(weight)); spot.addAssign(walk); weight.mulAssign(0.9); });
      colour.addAssign(light.mul(u.rays).mul(0.05));
    });
    colour.assign(mix(colour, colour.mul(0.7).add(vec3(luminance(colour)).mul(0.5)).add(vec3(0.05, 0.062, 0.078).mul(grown.mul(2))), ice.mul(0.62)));
    colour.addAssign(vec3(u.flash));
    colour.mulAssign(smoothstep(1.05, 0.2, corner).mul(0.5).add(0.5));
    // Film: cool shadows, warm lights, and less colour in the storm.
    const grey = luminance(colour).toConst();
    colour.assign(max(mix(vec3(grey), colour, mix(float(1.04), float(0.92), u.grade)), 0));
    colour.mulAssign(mix(mix(vec3(0.95, 0.99, 1.07), vec3(0.88, 1.0, 1.08), u.grade), vec3(1.02, 1, 0.97), smoothstep(0.02, 0.6, grey)));
    colour.assign(mix(colour, vec3(2.5, 2.75, 3.05), smoothstep(0, 1, u.white)));
    return vec4(colour.mul(u.black.oneMinus()), 1);
  })();
  pipeline.outputColorTransform = false;
  // Read now, because three.js switches both off while it draws.
  const { toneMapping, outputColorSpace } = renderer;
  /** A print from the film: deeper blacks, richer colour. */
  const print = Fn(() => { const c = renderOutput(composed, toneMapping, outputColorSpace).rgb.clamp(0, 1).toConst(), steep = mix(c, c.mul(c).mul(c.mul(-2).add(3)), 0.5).toConst(), grey = luminance(steep).toConst(); return vec4(mix(vec3(grey), steep, 1.22).add(grain.sub(0.5).mul(0.013)), 1); });
  pipeline.outputNode = print();
  const corners = buildContact(picture, sharp, camera);
  return { pipeline, picture, steady, u, corners, /** `corners` can go where the air is so thick that nobody sees them. */ render(clear = true): void { pipeline.render(); corners.update(renderer, clear); } };
}
