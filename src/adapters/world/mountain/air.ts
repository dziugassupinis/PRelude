// @ts-nocheck -- the shader language of three.js outruns its types
/** What everything on the mountain shares: moonlight, soft light, and the air, which is thick with snow at first and clear as glass later. */
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, select, hash, screenCoordinate, uniform, vec3, vec4, float, exp, length, max, min, mix, smoothstep, positionWorld, cameraPosition, texture3D, normalWorld, texture, normalMap, vec2 } from 'three/tsl';
import { MOUNTAIN } from '../../../core/mountain.ts';
import { buildAmbience } from '../ambience.ts';
import { buildHeights } from '../ground/heights.ts';
import { LIGHT, type Shape } from '../ground/shape.ts';
import type { Lumps } from '../lumps.ts';
import { settler } from '../settle.ts';
import type { Heavens } from './heavens.ts';

export function buildMountainAir(lumps: Lumps, shape: Shape, wispLamp: THREE.PointLight, heavens: Heavens) {
  const u = { clock: uniform(0), origin: uniform(new THREE.Vector3()), snow: uniform(1), haze: uniform(0.09), night: uniform(0), aurora: heavens.u.aurora, wind: uniform(20), /** How far the wind has blown, in metres. */ blown: uniform(new THREE.Vector3()), /** Where it blows. */ gale: uniform(new THREE.Vector3(0.93, -0.07, 0.36).normalize()), /** Colours of the thick air: above and below. */ upper: uniform(new THREE.Color(0.52, 0.59, 0.68)), lower: uniform(new THREE.Color(0.31, 0.36, 0.43)),
    /** The avalanche: how far its front has come, how high it is, how far it has rolled, and whether there is one. */ front: uniform(-150), size: uniform(6), rolled: uniform(0), sliding: uniform(0), /** Where the player was when the slope broke. */ aim: uniform(-60), /** It rides at least this high. */ level: uniform(0) };
  const sky = buildAmbience(lumps), moon = new THREE.DirectionalLight('#bcd4ff', 0);
  moon.castShadow = true; moon.shadow.mapSize.set(2048, 2048); moon.shadow.bias = -0.0005; moon.shadow.normalBias = 0.05; moon.shadow.radius = 3; Object.assign(moon.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 5, far: 150 });
  const lamps = [moon, wispLamp], here = positionWorld.sub(u.origin), groundAt = buildHeights(shape), noise = (at) => texture3D(lumps.box, at, 0);

  /** Colour of the thick air in a direction, with gusts of snow in it. */
  const thick = (dir) => mix(vec3(u.lower), vec3(u.upper), smoothstep(-0.35, 0.75, dir.y));
  /** It comes from ahead on the left. Metres along that line, and across it. */
  const DOWN = vec2(0.66, 0.751), along = (p) => p.x.mul(DOWN.x).add(p.z.sub(u.aim).mul(DOWN.y)), across = (p) => p.z.sub(u.aim).mul(DOWN.x).sub(p.x.mul(DOWN.y));
  /** Powder of the avalanche at a place, 0 to 1. Its front comes in tongues, is round, and is made of billows that roll. */
  const powder = Fn(([p, fine]) => {
    const behind = u.front.add(noise(vec3(across(p).mul(0.0085), 0.2, 0.7)).r.sub(0.5).mul(56)).sub(along(p)).toConst(), R = u.size, k = behind.div(R.mul(1.4)).clamp(0, 1).toConst(), top = k.mul(2).sub(k.mul(k)).max(0).sqrt().mul(smoothstep(210, 70, behind).mul(0.75).add(0.25)).mul(1.35).toConst();
    const q = vec3(p.x.sub(u.front.mul(0.72 * 0.66)), p.y.sub(u.rolled), p.z.sub(u.front.mul(0.72 * 0.751))).toConst(), high = p.y.sub(max(groundAt(p.xz), u.level)).div(R).toConst(), body = top.sub(high).sub(behind.negate().max(0).div(R).mul(2.4)).add(noise(q.mul(0.0165)).g.sub(0.44).mul(2.1)).toVar();
    If(fine.greaterThan(0.5).and(body.greaterThan(-0.35)), () => { body.addAssign(noise(q.mul(0.052).add(0.4)).g.sub(0.44).mul(0.95).add(noise(q.mul(0.17).add(0.7)).b.sub(0.42).mul(0.42))); });
    return body.mul(2.6).clamp(0, 1);
  });
  /** What the avalanche adds along a line of sight: its colour, and how much still gets through. */
  const cloud = Fn(([from, dir, far]) => {
    const left = float(1).toVar(), glow = vec3(0).toVar(), edge = u.front.add(42).toConst(), pace = dir.xz.dot(DOWN).toConst(), start = select(along(from).greaterThan(edge), select(pace.lessThan(-0.001), edge.sub(along(from)).div(pace.min(-0.001)), float(1e5)), float(0)).toConst(), end = min(far, start.add(230)).toConst();
    If(end.greaterThan(start.add(0.5)), () => {
      const span = end.sub(start).toConst(), jitter = hash(screenCoordinate.x.add(screenCoordinate.y.mul(2371)).add(u.clock.mul(60).floor().mod(512).mul(7919))).toConst(), last = start.toVar(), lamp = vec3(0.34, 0.86, 0.38).normalize();
      Loop(17, ({ i }) => {
        const n = float(i).add(jitter).div(17).toConst(), t = start.add(span.mul(n.mul(0.45).add(n.mul(n).mul(0.55)))).toConst(), dt = t.sub(last).toConst(), p = from.add(dir.mul(t)).toConst(); last.assign(t);
        const here = powder(p, float(1)).toConst();
        If(here.greaterThan(0.01), () => {
          const over = powder(p.add(lamp.mul(u.size.mul(0.3))), float(0)).toConst(), lit = exp(over.mul(-2.9)).mul(0.8).add(here.oneMinus().mul(0.12)).add(0.06).clamp(0, 1), light = mix(vec3(u.lower).mul(0.62), vec3(u.upper).mul(2.45), lit).toConst(), haze = exp(t.mul(u.haze).negate()).toConst();
          const pass = exp(here.mul(dt).mul(-0.3)).toConst(), took = left.mul(pass.oneMinus()).toConst(); glow.addAssign(mix(thick(dir), light, haze).mul(took)); left.mulAssign(pass);
        });
        If(left.lessThan(0.04), () => { left.assign(0); Break(); });
      });
    });
    return vec4(glow, left);
  });
  const veil = Fn(([at]) => {
    const way = at.sub(cameraPosition).toConst(), far = length(way).toConst(), dir = way.div(max(far, 0.001)).toConst(), y = at.y.sub(u.origin.y).toConst(), out = vec4(0).toVar();
    If(u.night.lessThan(0.5), () => {
      // Two looks into the blowing snow, near and further away, so gusts pass by.
      const a = cameraPosition.add(dir.mul(min(far.mul(0.55), 4.5))).sub(u.blown).toConst(), b = cameraPosition.add(dir.mul(min(far.mul(0.8), 14))).sub(u.blown.mul(0.8)).toConst(), gust = noise(a.mul(vec3(0.05, 0.11, 0.05))).r.mul(0.6).add(noise(b.mul(vec3(0.021, 0.05, 0.021))).r.mul(0.75)).toConst();
      const strong = mix(float(1), gust.mul(2.1).sub(0.32).max(0.12), u.snow).toConst(), low = exp(max(y.sub(groundAt(at.xz.sub(u.origin.xz))), 0).mul(-1.6)).mul(u.snow).mul(0.5);
      const amount = exp(far.mul(u.haze).mul(strong.add(low)).negate()).oneMinus();
      const air = thick(dir).mul(gust.sub(0.55).mul(u.snow).mul(0.42).add(1)).toConst(); out.assign(vec4(air, amount));
      If(u.sliding.greaterThan(0.5), () => { const c = cloud(cameraPosition.sub(u.origin), dir, min(far, 420)).toConst(), all = out.a.oneMinus().mul(c.a).oneMinus().toConst(); out.assign(vec4(c.rgb.add(air.mul(out.a).mul(c.a)).div(max(all, 0.001)), all)); });
    }).Else(() => {
      // Above the clouds the air is empty. Whatever stands in them is covered by them.
      const deep = smoothstep(MOUNTAIN.clouds + 9, MOUNTAIN.clouds - 15, y.add(noise(vec3(at.xz.mul(0.011), u.clock.mul(0.004))).g.sub(0.45).mul(34))).mul(smoothstep(14, 60, far)), amount = exp(far.mul(u.haze).negate()).oneMinus();
      out.assign(mix(vec4(thick(dir), amount), vec4(heavens.colour(dir), 1), max(deep, smoothstep(700, 6500, far).mul(0.55))));
    });
    return out;
  });
  const settle = settler(sky, lamps, veil);
  /** Turns a scanned rock into one that stands in the snow: grey and dark, with snow on everything that faces up. */
  function snowed(group: THREE.Object3D): THREE.Object3D {
    const known = new Map<THREE.Material, THREE.Material>();
    group.traverse((one) => {
      const mesh = one as THREE.Mesh; if (!mesh.isMesh) return; const from = mesh.material as THREE.MeshStandardMaterial; let to = known.get(from);
      if (!to) {
        to = new THREE.MeshStandardNodeMaterial(); if (from.normalMap) to.normalNode = normalMap(texture(from.normalMap), vec2(1));
        const base = texture(from.map).rgb, grey = vec3(base.dot(vec3(0.3, 0.59, 0.11))).mul(vec3(0.62, 0.66, 0.74)), lies = smoothstep(0.42, 0.72, normalWorld.y.add(noise(here.mul(0.55)).b.sub(0.5).mul(0.5))).toVar();
        settle(to, { albedo: mix(grey, vec3(0.8, 0.85, 0.92), lies), roughness: mix(float(0.75), float(0.6), lies), ao: from.aoMap ? texture(from.aoMap).r : float(1) }); known.set(from, to);
      }
      mesh.material = to; mesh.castShadow = mesh.receiveShadow = true;
    });
    return group;
  }
  const at = new THREE.Vector3(...LIGHT.mountain);
  return { u, cloud, sky, moon, lamps, here, groundAt, noise, thick, veil, settle, snowed, heavens, /** Keeps the moon's sharp shadows around the player. */ follow(x: number, y: number, z: number): void { const step = 40 / 2048 * 8; moon.target.position.set(Math.round(x / step) * step, y, Math.round(z / step) * step); moon.position.copy(moon.target.position).addScaledVector(at, 70); } };
}
export type MountainAir = ReturnType<typeof buildMountainAir>;
