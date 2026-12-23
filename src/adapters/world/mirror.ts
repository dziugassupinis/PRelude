// @ts-nocheck -- the shader language of three.js outruns its types
/**
 * What water and wet ground reflect besides the sky: rocks, the wreck, the door, a bolt of lightning, the wave.
 * The mirrored ray is followed through the picture before this one. What was outside that picture can't be found, and then the sky has to do.
 * The guiding light has no body that a ray could meet, so its reflection is worked out instead of looked up.
 */
import * as THREE from 'three/webgpu';
import { Break, Fn, If, Loop, abs, clamp, dot, float, fract, int, ivec2, length, max, min, mix, normalize, pow, screenCoordinate, select, smoothstep, texture, uniform, vec2, vec3, vec4 } from 'three/tsl';
import { GLOW } from './room.ts';

/** The most steps along the ray for a clear mirror and for a dull one, and how many points of the small picture each step may skip. With wider steps masts and ropes are only hit by chance, and that is noise which nothing smooths away. */
const CLEAR = 34, DULL = 18, STRIDE = 20, DULL_STRIDE = 34, HALVINGS = 4, blank = (...rgba: number[]) => { const one = new THREE.DataTexture(new Uint8Array(rgba), 1, 1); one.needsUpdate = true; return one; };
/** The picture before: how to get to a point of it, how far away things were in it (in green, and in blue without thin things), its colours, its size, and whether there is one. There is one camera, so there is one of each. */
export const last = { before: uniform(new THREE.Matrix4()), found: texture(blank(255, 0, 0, 255)), colours: texture(blank(0, 0, 0, 255)), size: uniform(new THREE.Vector2(1, 1)), ready: uniform(0), /** New in every picture, so what is worked out in few steps gets a new grain. */ turn: uniform(0) };
export const light = { at: uniform(new THREE.Vector3()), power: uniform(0) };
/** The great wave as a plain wall across the world, for rays that leave the picture: where it stands, and how high its top is. */
export const wall = { at: uniform(-1e4), top: uniform(-1e4), foot: uniform(0) };
/** Beyond this there is only sky. */
const SKY = 6500;

const noise = (seed) => fract(fract(screenCoordinate.xy.add(seed * 17.3).dot(vec2(0.06711056, 0.00583715))).mul(52.9829189).add(last.turn.mul(1 + seed * 0.27)));

/** Takes a place, the mirrored direction and how rough the mirror is, and gives a colour and how sure it is. */
const search = Fn(([from, straight, rough]) => {
  const out = vec4(0).toVar(), blur = rough.mul(rough).toConst(), start = noise(0).toConst(), dir = normalize(straight.add(vec3(start, fract(start.mul(7.13)), fract(start.mul(13.7))).sub(0.5).mul(blur).mul(0.7))).toVar(); dir.y.assign(max(dir.y, 0.004));
  const a = last.before.mul(vec4(from, 1)).toConst(), b = last.before.mul(vec4(dir, 0)).toConst(), flat = (p) => p.xy.div(p.w).mul(vec2(0.5, -0.5)).add(0.5);
  If(last.ready.greaterThan(0.01).and(a.w.greaterThan(0.1)), () => {
    // A ray that runs away from the eye ends at the horizon. One that comes back ends in front of the lens.
    const away = b.w.greaterThan(0.0005).toConst(), end = select(away, b, a.add(b.mul(a.w.sub(0.15).div(max(b.w.negate(), 0.0005))))).toConst(), uv0 = flat(a).toConst(), uv1 = flat(vec4(end.xyz, max(end.w, 0.0005))).toConst(), q0 = float(1).div(a.w).toConst(), q1 = select(away, float(0), float(1 / 0.15)).toConst();
    const way = uv1.sub(uv0).toConst(), room = select(way.greaterThan(0), uv0.oneMinus(), uv0.negate()).div(select(abs(way).lessThan(0.00001), vec2(0.00001), way)).toConst(), most = clamp(min(room.x, room.y), 0, 1).toConst();
    // Along a straight line in the picture, one divided by the distance changes evenly.
    const deep = (s) => float(1).div(max(mix(q0, q1, s), 0.00002)), seen = (s) => last.found.load(ivec2(clamp(uv0.add(way.mul(s)), 0, 0.99999).mul(last.size))).b;
    const low = float(0).toVar(), high = float(0).toVar(), met = float(0).toVar(), was = a.w.toVar(), long = length(way.mul(most).mul(last.size)).toConst(), count = int(select(rough.lessThan(0.25), clamp(long.div(STRIDE), 8, CLEAR), clamp(long.div(DULL_STRIDE), 6, DULL))).toConst(), each = float(1).div(float(count)).toConst();
    Loop({ start: int(0), end: count, type: 'int', condition: '<' }, ({ i }) => {
      const k = float(i).add(start).add(0.15).mul(each).toConst(), s = k.mul(k.mul(0.6).add(0.4)).mul(most).toConst(), w = deep(s).toConst(), d = seen(s).toConst(), behind = w.sub(d).toConst();
      If(behind.greaterThan(w.mul(0.004).add(0.02)).and(behind.lessThan(max(w.sub(was), 0).mul(1.3).add(w.mul(0.03)).add(0.3))).and(d.greaterThan(0.3)), () => { met.assign(1); high.assign(s); Break(); });
      low.assign(s); was.assign(w);
    });
    const edge = (at) => smoothstep(0, 0.07, min(min(at.x, at.y), min(at.x.oneMinus(), at.y.oneMinus())));
    // Nothing in this picture is brighter than a bolt, and one bright point would sparkle in every wave.
    const colour = (at) => { const c = last.colours.sample(at).level(0).rgb.toConst(); return c.mul(min(float(5).div(max(max(c.r, c.g), max(c.b, 0.001))), 1)); };
    If(met.greaterThan(0.5), () => {
      Loop(HALVINGS, () => { const s = low.add(high).mul(0.5).toConst(); If(deep(s).greaterThan(seen(s)), () => { high.assign(s); }).Else(() => { low.assign(s); }); });
      const at = uv0.add(way.mul(high)).toConst(); out.assign(vec4(colour(at), edge(at)));
    }).ElseIf(away.and(most.greaterThan(0.999)), () => {
      // Nothing in the way. The sky of the picture has the lightning and the real clouds in it.
      out.assign(vec4(colour(uv1), edge(uv1).mul(smoothstep(SKY - 1000, SKY, seen(float(1))))));
    });
    out.a.mulAssign(last.ready);
  });
  // How close the ray passes by the light, seen as wide as the mirror is rough.
  const to = light.at.sub(from).toConst(), t = dot(to, dir).toConst(), wide = t.mul(blur.mul(0.5)).toConst(), d = length(to.sub(dir.mul(t))).div(0.75).toConst();
  const halo = pow(smoothstep(1, 0, d), 3.2).mul(0.85).add(smoothstep(float(0.11).add(wide), float(0.03), d).mul(float(34).div(wide.mul(9).add(1).pow(2)))).add(pow(smoothstep(0.4, 0, d), 3).mul(3));
  return vec4(mix(vec3(0), out.rgb, out.a).add(vec3(GLOW).mul(halo).mul(light.power).mul(select(t.greaterThan(0), 1, 0))), out.a);
});
/** Lays what the mirror shows over the sky it would show otherwise. */
export const mirrorOver = (sky, from, dir, rough) => {
  const m = search(from, dir, float(rough)).toConst(), high = from.y.add(dir.y.mul(wall.at.sub(from.z).div(min(dir.z, -0.001)))).sub(wall.foot).div(max(wall.top.sub(wall.foot), 0.01)).toConst(), blocked = smoothstep(1.05, 0.9, high).mul(smoothstep(-0.02, -0.12, dir.z)).mul(smoothstep(0.5, 6, wall.top.sub(wall.foot)));
  return mix(sky, sky.mul(vec3(0.17, 0.27, 0.28)), blocked).mul(m.a.oneMinus()).add(m.rgb);
};
