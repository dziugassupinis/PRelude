// @ts-nocheck -- the shader language of three.js outruns its types
/** What everything on the mountain shares: moonlight, soft light, and the air, which is thick with snow at first and clear as glass later. */
import * as THREE from 'three/webgpu';
import { Fn, If, Loop, Break, cameraPosition, cameraViewMatrix, exp, float, floor, fract, length, max, min, mix, mrt, normalMap, normalWorld, positionWorld, property, select, smoothstep, texture, texture3D, time, uniform, vec2, vec3, vec4, velocity } from 'three/tsl';
import { MOUNTAIN } from '../../../core/mountain.ts';
import { buildAmbience } from '../ambience.ts';
import { grain } from '../grain.ts';
import { buildHeights } from '../ground/heights.ts';
import { LIGHT, type Shape } from '../ground/shape.ts';
import type { Lumps } from '../lumps.ts';
import { settler } from '../settle.ts';
import type { Heavens } from './heavens.ts';
import { buildPowder } from './powder.ts';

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
  const powder = buildPowder(noise, u.front);
  /** A place, seen from the front of the avalanche: how far ahead, how high over the slope, and across. */
  const ridden = (p) => vec3(along(p).sub(u.front), p.y.sub(max(groundAt(p.xz), u.level)), across(p)).div(u.size.div(27));
  /** What the picture has to know about the avalanche in front of a point: how it moves over the screen, and how much of the point it hides. */
  const drifts = property('vec4', 'cloudDrifts');
  /** The boxes are metres wide. Finer curls come from noise that eats into the edges. It rides on the flow for a second, then starts again, while a second one is halfway. */
  const curls = Fn(([at, some]) => {
    const v = powder.runs(at).toConst(), turn = powder.u.clock.div(1.1).toConst(), sum = float(0).toVar();
    for (const half of [0, 0.5]) { const age = fract(turn.add(half)).toConst(), q = at.sub(v.mul(age.sub(0.5).mul(1.1))).add(floor(turn.add(half)).mul(vec3(17.3, 5.1, 9.7))).toConst(); sum.addAssign(noise(q.mul(0.037)).g.mul(0.5).add(noise(q.mul(0.113).add(0.4)).b.mul(0.5)).mul(age.sub(0.5).abs().mul(-2).add(1))); }
    return smoothstep(0.6, 0.3, sum).mul(mix(float(0.3), float(0.62), smoothstep(0, 0.8, some)));
  });
  /** What the avalanche adds along a line of sight: its colour, and how much still gets through. */
  const cloud = Fn(([from, dir, far]) => {
    const left = float(1).toVar(), glow = vec3(0).toVar(), edge = u.front.add(36).toConst(), pace = dir.xz.dot(DOWN).toConst(), start = select(along(from).greaterThan(edge), select(pace.lessThan(-0.001), edge.sub(along(from)).div(pace.min(-0.001)), float(1e5)), float(0)).toConst(), end = min(far, start.add(230)).toConst(), deep = float(0).toVar();
    If(end.greaterThan(start.add(0.5)), () => {
      // Long steps through clear air, short ones as soon as there is powder.
      const t = start.add(grain(time).mul(start.mul(0.03).add(3.5))).toVar(), inside = float(0).toVar();
      Loop(54, () => {
        If(t.greaterThan(end).or(left.lessThan(0.03)), () => { Break(); });
        const p = from.add(dir.mul(t)).toConst(), at = ridden(p).toConst(), some = powder.at(at).toConst(), long = t.mul(0.03).add(3.5).toConst(), short = t.mul(0.006).add(0.8).toConst();
        If(some.x.greaterThan(0.03).and(inside.lessThan(0.5)), () => { /* Just came in: back to where it may have begun. */ inside.assign(1); t.subAssign(long.sub(short).mul(0.8)); })
          .ElseIf(some.x.greaterThan(0.03), () => {
            const eaten = curls(at, some.x).toConst(), here = some.x.sub(eaten).mul(2.8).clamp(0, 1).toConst();
            const lit = some.y.mul(0.95).add(0.05).mul(/* Folds are darker. */ smoothstep(0.75, 0.05, eaten).mul(0.62).add(0.38)).add(here.oneMinus().mul(0.08)).clamp(0, 1), light = mix(vec3(u.lower).mul(0.5), vec3(u.upper).mul(2.5), lit).toConst(), haze = exp(t.mul(u.haze).negate()).toConst();
            const pass = exp(here.mul(short).mul(-0.42)).toConst(), took = left.mul(pass.oneMinus()).toConst(); glow.addAssign(mix(thick(dir), light, haze).mul(took)); left.mulAssign(pass); deep.addAssign(t.mul(took)); t.addAssign(short);
          }).Else(() => { inside.assign(0); t.addAssign(long); });
      });
      If(left.lessThan(0.03), () => { left.assign(0); });
      // Where that piece of cloud was in the last picture, or the steady camera would smear it.
      If(left.lessThan(0.97), () => {
        const p = from.add(dir.mul(deep.div(left.oneMinus()))).toConst(), v = powder.runs(ridden(p)).toConst(), speed = v.x.add(powder.u.ride).toConst(), before = p.sub(vec3(DOWN.x.mul(speed).sub(DOWN.y.mul(v.z)), v.y, DOWN.y.mul(speed).add(DOWN.x.mul(v.z))).mul(powder.u.dt)).toConst();
        const now2 = velocity.currentProjectionMatrix.mul(cameraViewMatrix).mul(vec4(p.add(u.origin), 1)).toConst(), was = velocity.previousProjectionMatrix.mul(velocity.previousCameraViewMatrix).mul(vec4(before.add(u.origin), 1)).toConst();
        drifts.assign(vec4(now2.xy.div(now2.w).sub(was.xy.div(was.w)), /* Where the ground still shines through, it counts. */ smoothstep(0.35, 0.95, left.oneMinus()), 1));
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
  /** Tells the steady camera how the avalanche in front of a surface moves. */
  const moves = <M extends THREE.NodeMaterial>(material: M): M => { material.mrtNode = mrt({ velocity: vec4(mix(velocity, drifts.xy, drifts.z), 0, 1) }); return material; };
  const plain = settler(sky, lamps, veil), settle = (material, look, options) => moves(plain(material, look, options));
  /** Turns a scanned rock into one that stands in the snow: grey and dark, with snow on everything that faces up. */
  function snowed(group: THREE.Object3D): THREE.Object3D {
    const known = new Map<THREE.Material, THREE.Material>();
    group.traverse((one) => {
      const mesh = one as THREE.Mesh; if (!mesh.isMesh) return; const from = mesh.material as THREE.MeshStandardMaterial; let to = known.get(from);
      if (!to) {
        to = new THREE.MeshStandardNodeMaterial(); if (from.normalMap) to.normalNode = normalMap(texture(from.normalMap), vec2(1));
        const base = texture(from.map).rgb, grey = vec3(base.dot(vec3(0.3, 0.59, 0.11))).mul(vec3(0.62, 0.66, 0.74)), lies = smoothstep(0.42, 0.72, normalWorld.y.add(noise(here.mul(0.55)).b.sub(0.5).mul(0.5))).toVar();
        settle(to, { albedo: mix(grey, vec3(0.8, 0.85, 0.92), lies), roughness: mix(float(0.75), float(0.6), lies), ao: (from.aoMap ? texture(from.aoMap).r : float(1)).mul(0.85) }); known.set(from, to);
      }
      mesh.material = to; mesh.castShadow = mesh.receiveShadow = true;
    });
    return group;
  }
  const at = new THREE.Vector3(...LIGHT.mountain);
  return { u, cloud, powder, moves, sky, moon, lamps, here, groundAt, noise, thick, veil, settle, snowed, heavens, /** Keeps the moon's sharp shadows around the player. */ follow(x: number, y: number, z: number): void { const step = 40 / 2048 * 8; moon.target.position.set(Math.round(x / step) * step, y, Math.round(z / step) * step); moon.position.copy(moon.target.position).addScaledVector(at, 70); } };
}
export type MountainAir = ReturnType<typeof buildMountainAir>;
