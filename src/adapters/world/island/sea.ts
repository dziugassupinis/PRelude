// @ts-nocheck -- the shader language of three.js outruns its types
/** What the sea looks like: clear at the shore, deep blue-green outside, foam where waves break, and the wall of water at the end. */
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, abs, cameraPosition, cameraProjectionMatrix, cameraViewMatrix, clamp, cross, dFdx, dFdy, dot, exp, float, fract, hash, instanceIndex, length, max, min, mix, normalize, positionGeometry, positionLocal, positionPrevious, positionWorld, pow, reflect, refract, sin, smoothstep, step, texture, time, uniform, uv, varying, varyingProperty, vec2, vec3, vec4 } from 'three/tsl';
import { ISLAND, WAVE, type IslandWeather } from '../../../core/island.ts';
import type { Surface } from '../load.ts';
import { glowing } from '../glowing.ts';
import { mirrorOver } from '../mirror.ts';
import type { Air } from './air.ts';
import { ALONG, SHAPES, STAGES, TIP } from './breaker.ts';
import { grain } from '../grain.ts';
import { swell, type Shore } from './shore.ts';
import { SPANS, type Waves } from './waves.ts';

/** Water calms down where it gets shallow, and where it is too far away to see it move. One number per size of wave. */
export const calmed = (depth, far) => [smoothstep(0.1, 7, depth).mul(0.94).add(0.03).mul(smoothstep(2600, 700, far)), smoothstep(0, 2.2, depth).mul(0.85).add(0.1).mul(smoothstep(420, 120, far)), smoothstep(-0.05, 0.6, depth).mul(smoothstep(70, 20, far))];

export function buildSea(air: Air, waves: Waves, shore: Shore, floorLook: Surface) {
  const { u, skylight, here, groundAt, noise } = air, object = new THREE.Group(), w = { rise: uniform(0), falls: uniform(0), at: uniform(-420), eye: uniform(new THREE.Vector2()) };
  const read = (maps, xz, level) => maps.map((map, i) => (level === undefined ? texture(map, xz.div(SPANS[i])) : texture(map, xz.div(SPANS[i]), level)));
  /** Beyond the living shore the edge only breathes: long, slow waves run up the sand and back. */
  const swash = (xz) => sin(u.clock.mul(0.62).add(xz.x.mul(0.09))).mul(0.075).add(sin(u.clock.mul(0.37).add(xz.x.mul(-0.05)).add(1.7)).mul(0.07)).mul(u.storm.mul(1.2).add(1));

  /** Colour of water, whatever its shape. `thin` lets light through from behind. In a `wall` of water nobody sees the ground or a mirror image, so it leaves them out. */
  const water = (wall: boolean) => Fn(([at, normal, depth, foam, thin, gathers]) => {
    const v = normalize(cameraPosition.sub(at)).toConst(), n = normal.toVar(), facing = max(dot(n, v), 0.02).toConst(), far = length(cameraPosition.sub(at)).toConst(), sunDir = skylight.u.sun;
    const fresnel = float(0.02).add(pow(facing.oneMinus(), 5).mul(0.98)).mul(smoothstep(2500, 200, far).mul(0.35).add(0.65)).toConst(), r = reflect(v.negate(), n).toVar(), /* The lower face of a wall mirrors the dark seabed. */ ground = wall ? smoothstep(-0.3, 0.12, r.y).mul(0.62).add(0.38).toConst() : float(1); r.y.assign(abs(r.y).max(0.015));
    const sky = mix(skylight.colour(normalize(r)), skylight.mirrored(normalize(r), float(0.35)), smoothstep(60, 900, far).mul(0.7).add(u.rain.mul(0.25))).toVar(); if (!wall) If(far.lessThan(500).and(foam.lessThan(0.9)), () => { sky.assign(mirrorOver(sky, at, normalize(r), smoothstep(5, 200, far).mul(0.2).add(u.rain.mul(0.12)).add(0.06))); });
    // Gusts roughen the water. Rough water shows higher, darker sky.
    const blown = air.gusts.gust(at.sub(u.origin).xz).mul(smoothstep(5, 14, u.wind)).toConst(); sky.mulAssign(blown.mul(-0.42).add(1.08).mul(ground));
    const ambient = skylight.ambient(vec3(0, 1, 0)).toConst(), sun = skylight.sunColour().mul(u.storm.oneMinus().pow(2)).toConst();
    // Glitter: the sun, broken by waves too small to draw.
    const h = normalize(sunDir.add(v)).toConst(), rough = mix(float(0.05), float(0.14), smoothstep(30, 900, far)).toConst(), a2 = rough.mul(rough).mul(rough).mul(rough).add(0.00002).toConst(), nh = max(dot(n, h), 0).toConst(), d = nh.mul(nh).mul(a2.sub(1)).add(1).toConst(), glitter = min(a2.div(d.mul(d).mul(Math.PI)), 260).mul(0.02).mul(max(dot(n, sunDir), 0)).toConst();
    // What lies under it, seen at a slant, loses red first.
    const bent = refract(v.negate(), n, float(0.75)).toConst(), path = depth.div(max(bent.y.negate(), 0.35)).toConst(), spot = at.sub(u.origin).xz.add(bent.xz.mul(min(depth, 6)).div(max(bent.y.negate(), 0.35))).toConst();
    const bottom = wall ? vec3(0) : pow(texture(floorLook.colour, spot.div(4)).rgb, vec3(1.32)).mul(vec3(0.5, 0.54, 0.55)).toConst(), /* Even a low sun draws its net of light on the ground. */ caustic = wall ? float(0) : pow(noise(vec3(spot.mul(0.16), u.clock.mul(0.05))).g.mul(noise(vec3(spot.mul(0.21).add(3), u.clock.mul(-0.045))).g).mul(1.75), 4).mul(2.2).mul(smoothstep(0, 0.5, depth)).add(0.55).mul(gathers.add(1)).toConst();
    const down = ambient.mul(0.85).mul(gathers.mul(0.45).add(1)).add(sun.mul(max(sunDir.y, 0)).mul(caustic.mul(2))).toConst(), absorb = mix(vec3(0.42, 0.075, 0.05), vec3(0.62, 0.3, 0.27), u.storm).toConst();
    const deep = mix(vec3(0.006, 0.07, 0.085), vec3(0.018, 0.045, 0.046), u.storm).mul(ambient.mul(1.2).add(sun.mul(0.16))).toConst(), under = bottom.mul(down).mul(exp(absorb.mul(path.add(depth)).negate())).add(deep.mul(exp(absorb.mul(path).mul(-0.8)).oneMinus())).toConst();
    const through = mix(vec3(0.02, 0.3, 0.24), vec3(0.03, 0.17, 0.15), u.storm).mul(thin).mul(ambient.mul(0.75).add(sun.mul(pow(max(dot(v.negate(), sunDir), 0), 3)).mul(0.6))).toConst();
    const white = vec3(0.86, 0.9, 0.92).mul(ambient.mul(u.storm.mul(0.35).add(1.1)).add(sun.mul(max(dot(n, sunDir), 0).mul(0.6).add(0.1)))).add(vec3(0.8, 0.88, 1).mul(u.flash.mul(0.25))).toConst();
    const clear = under.add(through).mul(fresnel.oneMinus()).add(sky.mul(fresnel)).add(sun.mul(glitter)).toConst();
    return mix(clear, white, foam);
  });
  /** Bubbly lace that tears apart as the foam gets less. `close` is 0 where bubbles would be finer than the picture, because then they flicker. */
  const lace = Fn(([xz, amount, close]) => {
    const a = noise(vec3(xz.mul(0.24), u.clock.mul(0.022))).toConst(), b = noise(vec3(xz.mul(0.71).add(0.4), u.clock.mul(0.035))).toConst(), wide = a.g.mul(0.5).add(b.g.mul(0.32)).add(b.b.mul(0.18)).toConst(), bubbles = float(0.5).toVar(), web = float(0).toVar(); If(close.greaterThan(0.01), () => { const c = noise(vec3(xz.mul(1.9).add(0.7), u.clock.mul(0.05))).toConst(); bubbles.assign(mix(float(0.5), c.b.mul(0.6).add(c.g.mul(0.4)), close)); }); web.assign(wide.add(bubbles.sub(0.5).mul(0.3))); const thin = amount.oneMinus().mul(0.7).add(0.2).toConst();
    // Even thick foam has hollows and heaps in it.
    return clamp(smoothstep(thin.sub(0.04), thin.add(0.3), web.oneMinus().add(amount.mul(0.18))).mul(smoothstep(0, 0.12, amount)), 0, 1).mul(mix(float(0.68), float(1.05), smoothstep(0.62, 0.3, b.b.mul(0.55).add(a.b.mul(0.45)).add(bubbles.sub(0.5).mul(0.6)))));
  });

  // --- the sheet: a ring of points around the player, dense near and kilometres wide ---
  const RINGS = 330, AHEAD = 420, SPOKES = AHEAD + 70, /** All the way around, but with most spokes ahead, where people look. */ turns = (k: number) => Math.PI * (k <= AHEAD ? (k / AHEAD - 0.5) * 1.36 : 0.68 + ((k - AHEAD) / (SPOKES - AHEAD)) * 0.64), place = new Float32Array((RINGS + 1) * (SPOKES + 1) * 3), index: number[] = [];
  for (let j = 0, i = 0; j <= RINGS; j++) for (let k = 0; k <= SPOKES; k++, i += 3) { const t = j / RINGS, r = 0.01 + t * 34.4 + t ** 3 * 190 + t ** 9 * 6200, a = turns(k); place[i] = Math.sin(a) * r; place[i + 2] = -Math.cos(a) * r; }
  for (let j = 0; j < RINGS; j++) for (let k = 0; k < SPOKES; k++) { const a = j * (SPOKES + 1) + k, b = a + 1, c = a + SPOKES + 1, d = c + 1; index.push(a, b, d, a, d, c); }
  const geometry = new THREE.BufferGeometry().setIndex(index); geometry.setAttribute('position', new THREE.BufferAttribute(place, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(place.length).fill(1), 3));
  const material = new THREE.MeshBasicNodeMaterial(), rest = varyingProperty('vec2', 'vRest');
  material.positionNode = Fn(() => {
    const xz = positionLocal.xz.add(w.eye).toConst(); rest.assign(xz);
    const depth = u.sea.sub(groundAt(xz)).toConst(), far = length(positionLocal.xz).toConst(), keep = calmed(depth, far), moved = vec3(0).toVar();
    read(waves.moves, xz, float(0)).forEach((one, i) => moved.addAssign(one.xyz.mul(keep[i])));
    // The open sea moves too slowly to matter to the steady camera, but that has to know that the sheet follows the player and the water doesn't.
    const own = shore.takes(xz, depth).toConst(), here = shore.at(xz).toConst(), rides = moved.y.add(swell(air, xz).mul(smoothstep(0, 1.5, depth))).add(swash(xz).mul(smoothstep(5, 0.4, depth))), /* A thin sheet of water lies a little over the ground, or the ground would show through it. */ runs = here.x.add(smoothstep(0.12, 0.01, here.y).mul(0.028));
    const now = vec3(xz.x.add(moved.x.mul(own.oneMinus())), u.sea.add(mix(rides, runs, own)), xz.y.add(moved.z.mul(own.oneMinus()))).toConst(), foams = shore.runs(xz).xy.mul(own.mul(smoothstep(0.1, 0.5, here.z)).mul(shore.u.passed)).toConst();
    // Foam near the shore runs fast, so the steady camera has to follow it.
    positionPrevious.assign(now.sub(vec3(foams.x, 0, foams.y))); return now;
  })();
  const shade = Fn(() => {
    const far = length(cameraPosition.sub(positionWorld)).toConst(), still = u.sea.sub(groundAt(rest)).toConst(), own = shore.takes(rest, still).toConst(), live = shore.at(rest).toConst(), dx = dFdx(rest).toConst(), dy = dFdy(rest).toConst(), seen = vec4(0).toVar();
    // Over dry sand the sheet lies there too, but there is nothing to see and nothing to work out.
    const dry = own.greaterThan(0.99).and(live.y.lessThan(0.002)).and(live.z.lessThan(0.1)).toConst(); Discard(dry);
    If(dry.not(), () => {
    const depth = here.y.sub(groundAt(here.xz)).toConst(), keep = calmed(still, far), lean = vec4(0).toVar(), fold = float(0).toVar();
    waves.leans.map((map, i) => texture(map, rest.div(SPANS[i])).grad(dx.div(SPANS[i]), dy.div(SPANS[i]))).forEach((one, i) => lean.addAssign(one.mul(keep[i])));
    waves.moves.map((map, i) => texture(map, rest.div(SPANS[i])).grad(dx.div(SPANS[i]), dy.div(SPANS[i]))).forEach((one, i) => { fold.addAssign(one.w.mul(keep[i]).mul(i === 0 ? 1 : i === 1 ? 0.8 : 0.3)); });
    const slope = vec2(lean.x.div(lean.z.add(1).max(0.3)), lean.y.div(lean.w.add(1).max(0.3))).toConst(), ripple = noise(vec3(rest.mul(1.9), u.clock.mul(0.4))).rg.sub(0.5).mul(u.rain).mul(0.3).mul(smoothstep(45, 8, far)).toConst();
    // Close to the shore the water is the one that really flows. Small ripples ride on it and are carried along.
    const leans = shore.lean(rest).toConst(), pattern = rest.sub(leans.zw.mul(own)).toConst(), small = texture(waves.leans[2], pattern.div(SPANS[2])).grad(dx.div(SPANS[2]), dy.div(SPANS[2])).xy.add(texture(waves.leans[1], pattern.div(SPANS[1])).grad(dx.div(SPANS[1]), dy.div(SPANS[1])).xy.mul(0.35)).mul(smoothstep(0.004, 0.3, live.y).mul(0.75).add(0.12)).mul(smoothstep(140, 45, far)).toConst();
    const rings = vec3(0).toVar(); If(far.lessThan(9).and(live.y.greaterThan(0.01)), () => { rings.assign(shore.rings(rest).mul(smoothstep(9, 6, far)).mul(smoothstep(0.01, 0.08, live.y)).mul(own)); });
    const bank = mix(slope, leans.xy.mul(smoothstep(110, 40, far)).add(small), own).add(rings.xy.mul(0.2)).toConst(), n = normalize(vec3(bank.x.negate().add(ripple.x), 1, bank.y.negate().add(ripple.y))).toConst();
    // Foam on breaking crests, and in bands that roll towards the sand.
    const run = depth.mul(1.25).add(u.clock.mul(0.42)).add(noise(vec3(rest.mul(0.02), 0.2)).r.mul(2.2)).toConst(), band = pow(sin(run.mul(2.2)).mul(0.5).add(0.5), 5).mul(smoothstep(2.6, 0.5, depth)).mul(smoothstep(0.02, 0.3, depth)).toConst(), edge = smoothstep(0.22, 0.015, depth).toConst();
    const torn = noise(vec3(rest.mul(vec2(0.052, 0.083)), 0.35)).toConst(), caps = clamp(pow(clamp(fold, 0, 1), 1.4).mul(smoothstep(0.78, 0.42, torn.g).mul(0.75).add(0.4)), 0, 0.95).toConst(), trails = noise(vec3(rest.mul(vec2(0.11, 0.028)), 0.6)).r.mul(u.storm).mul(0.34).mul(smoothstep(600, 60, far)).toConst(), amount = mix(clamp(max(max(band.mul(0.85), edge.mul(0.75)), max(caps, trails)), 0, 1), pow(live.z, 1.7).mul(0.96), own).toConst(), foam = clamp(lace(pattern, amount, smoothstep(26, 6, far).mul(smoothstep(0.05, 0.012, max(length(dx), length(dy))))).mul(0.94), 0, 1).toConst();
    const colour = water(false)(positionWorld, n, mix(max(depth, 0), live.y, own), foam, mix(clamp(here.y.sub(u.sea).mul(0.34), 0, 1), smoothstep(0.15, 0.9, length(leans.xy)).mul(smoothstep(0.1, 0.6, live.y)).mul(0.24), own), rings.z.mul(0.5)).toConst();
    // Foam stays on the sand for a moment when the water has already gone. Its lace fades into wet ground here, because holes cut out point by point have jagged edges.
    seen.assign(vec4(air.hazy(colour), mix(smoothstep(-0.01, 0.1, depth), max(smoothstep(0.002, 0.03, live.y), smoothstep(0.05, 0.3, live.z)), own)));
    });
    Discard(seen.a.lessThan(grain(time).mul(0.12).add(0.44))); return vec4(seen.rgb, 1);
  });
  // The water comes before the ground, so the ground under it doesn't have to be drawn. Where the sand shines through at its thin edge,
  // the edge is sharp, with just enough grain to soften it. Points left out at random over a wider strip look like sand in the eye.
  Object.assign(material, { transparent: false, depthWrite: true, fog: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, colorNode: vec3(0), outputNode: shade() });
  const sheet = new THREE.Mesh(geometry, material); sheet.frustumCulled = false; sheet.renderOrder = -3; sheet.name = 'sea'; object.add(sheet);

  // --- the great wave: cuts through a real falling wave, one beside the other. Each has fallen a little further than its neighbour ---
  const bytes = Uint8Array.from(atob(SHAPES), (one) => one.charCodeAt(0)), shapes = new THREE.DataTexture(Uint16Array.from(new Int16Array(bytes.buffer), (one) => THREE.DataUtils.toHalfFloat(one / 8192)), ALONG, STAGES, THREE.RGBAFormat, THREE.HalfFloatType);
  shapes.minFilter = shapes.magFilter = THREE.LinearFilter; shapes.needsUpdate = true;
  const HEIGHT = WAVE.height, WIDE = 260, UP = ALONG - 1, wall: number[] = [], wallIndex: number[] = [];
  for (let j = 0; j <= UP; j++) for (let k = 0; k <= WIDE; k++) { const s = k / WIDE * 2 - 1; wall.push((s * 0.35 + s ** 3 * 0.65) * 620, j, 0); }
  for (let j = 0; j < UP; j++) for (let k = 0; k < WIDE; k++) { const a = j * (WIDE + 1) + k, b = a + 1, c = a + WIDE + 1, d = c + 1; wallIndex.push(a, c, d, a, d, b); }
  const points = new THREE.Float32BufferAttribute(wall, 3), blank = new THREE.Float32BufferAttribute(new Float32Array(wall.length), 3);
  /** The rows of points from one to another. The lip is drawn by itself, because only a surface without holes hides what lies behind it before that is worked out. */
  const rows = (from: number, to: number) => { const geometry = new THREE.BufferGeometry().setIndex(wallIndex.slice(from * WIDE * 6, to * WIDE * 6)); geometry.setAttribute('position', points); geometry.setAttribute('normal', blank); return geometry; };
  const side = varyingProperty('vec4', 'vSide'), flows = varyingProperty('vec3', 'vFlows'), besideDoor = (x) => abs(x.sub(ISLAND.door.x));
  const uneven = (x) => sin(x.mul(0.013).add(0.6)).mul(0.09).add(sin(x.mul(0.031).add(u.clock.mul(0.12))).mul(0.055)).add(sin(x.mul(0.083).sub(u.clock.mul(0.3))).mul(0.022)).add(1).mul(smoothstep(620, 210, besideDoor(x)).mul(0.55).add(0.45));
  /** How far the wave has fallen here, from 0 a round swell to 1 the lip has landed. It lands far away first, and never quite above the door. */
  const fallen = (x) => clamp(w.falls.mul(1.3).sub(smoothstep(250, 30, besideDoor(x)).mul(0.44)).add(sin(x.mul(0.023).add(2)).mul(0.045).add(sin(x.mul(0.071)).mul(0.03)).add(sin(x.mul(0.29).add(sin(x.mul(0.113)).mul(2))).mul(0.014)).mul(smoothstep(0.1, 0.6, w.falls))), 0, 1);
  /** One point of the cut: how far ahead, how high, how thick the water is there, how far to the tip of the lip. */
  const cut = (point, stage) => texture(shapes, vec2(point.add(0.5).div(ALONG), stage.mul(STAGES - 1).add(0.5).div(STAGES)), 0);
  const tallAt = (x) => w.rise.mul(HEIGHT).mul(uneven(x)), backAt = (x) => sin(x.mul(0.017).add(1)).mul(9).add(sin(x.mul(0.05).add(u.clock.mul(0.2))).mul(2.5));
  const standsAt = (x, one) => { const tall = tallAt(x); return vec3(x, u.sea.add(one.y.mul(tall)), w.at.add(backAt(x)).add(one.x.mul(max(tall, 6)))); };
  /** Water runs up the face and out through the lip, so what lies on it is told by how far it still has to go. */
  const carried = (x, left) => vec2(x, left.mul(HEIGHT).add(u.clock.mul(5)));
  const bends = Fn(() => {
    const x = positionLocal.x, point = positionLocal.y, stage = fallen(x).toConst(), one = cut(point, stage).toConst(), at = standsAt(x, one).toConst();
    const before = standsAt(x, cut(max(point.sub(1), 0), stage)).toConst(), after = standsAt(x, cut(min(point.add(1), float(UP)), stage)).toConst(), beside = standsAt(x.add(3), cut(point, fallen(x.add(3)))).toConst();
    side.assign(vec4(normalize(cross(after.sub(before), beside.sub(at))), x)); flows.assign(vec3(one.w, one.z.mul(tallAt(x)), stage));
    const sample = carried(x, one.w).toConst(), moved = texture(waves.moves[1], sample.div(SPANS[1]), 0).xyz.mul(1.5).add(texture(waves.moves[0], sample.div(SPANS[0]), 0).xyz.mul(0.5)).toConst();
    const /* Where the lip is thin, both of its sides have to move together, or one shows through the other. */ now = at.add(moved.mul(smoothstep(0.02, 0.2, w.rise)).mul(smoothstep(0.5, 9, flows.y).mul(0.94).add(0.06))).toConst(); positionPrevious.assign(now); return now;
  });
  const looks = (lip: boolean) => Fn(() => {
    const x = side.w, left = flows.x, thick = flows.y, stage = flows.z, sample = carried(x, left).toConst(), l1 = texture(waves.leans[1], sample.div(SPANS[1])).toConst(), l2 = texture(waves.leans[2], sample.div(SPANS[2] * 1.7)).toConst(), base = normalize(side.xyz).toConst(), v = normalize(cameraPosition.sub(positionWorld)).toConst();
    const n = normalize(base.add(vec3(l1.x.add(l2.x.mul(0.55)).mul(-0.75), 0, 0)).add(vec3(0, base.z, base.y.negate()).mul(l1.y.add(l2.y.mul(0.55)).mul(0.75)))).toVar(); n.assign(mix(n, n.negate(), smoothstep(0.02, -0.02, dot(n, v))));
    const high = here.y.sub(u.sea).div(max(w.rise.mul(HEIGHT), 2)).toConst(), long = left.div(7).toConst(), thrown = smoothstep(0.42, 0.6, stage).toConst();
    // Water climbs the face, so its foam is drawn out into long stripes.
    const warp = noise(vec3(x.mul(0.0031), long.mul(0.6), 0.15)).rg.sub(0.5).toConst(), stripes = noise(vec3(x.mul(0.0083).add(warp.x), long.mul(0.8).add(u.clock.mul(0.02)), 0.4)).toConst(), fine = noise(vec3(x.mul(0.043).add(warp.y.mul(2)), long.mul(3.1).add(u.clock.mul(0.06)), 0.8)).toConst(), lacy = noise(vec3(x.mul(0.127), long.mul(9).add(u.clock.mul(0.14)), 0.35)).toConst(), veins = smoothstep(0.52, 0.8, stripes.g.mul(0.45).add(fine.g.mul(0.35)).add(lacy.g.mul(0.3))).toConst();
    // The lip tears into strings of foam from its tip upwards, and boils where it has landed.
    const metres = left.mul(HEIGHT).toConst(), torn = float(0.5).toVar(), spill = float(0).toVar(), root = smoothstep(0.16, 0.02, high).mul(stage.mul(0.5).add(0.5)).toConst();
    if (lip) {
      const strings = noise(vec3(x.mul(0.21).add(warp.x.mul(3)), metres.mul(0.021).add(u.clock.mul(0.11)), 0.21)).toConst(), curd = noise(vec3(x.mul(0.092), metres.mul(0.071).add(u.clock.mul(0.3)), 0.7)).toConst(), beads = noise(vec3(x.mul(0.43), metres.mul(0.19).add(u.clock.mul(0.8)), 0.4)).toConst();
      torn.assign(strings.g.mul(0.45).add(curd.g.mul(0.35)).add(beads.g.mul(0.2))); spill.assign(smoothstep(-0.12, 0.2, exp(metres.div(mix(float(2), float(20), thrown.mul(stage))).negate()).mul(0.62).sub(torn).add(0.24)).mul(smoothstep(0.2, 0.4, stage)).mul(/* Gone before the lip ends. */ smoothstep(1, 0.55, metres.div(stage.mul(65).sub(4).max(4)))));
      // Its edge is ragged: some strings are longer than others.
      Discard(metres.lessThan(torn.sub(0.36).mul(26).mul(thrown).add(grain(time).sub(0.5).mul(0.3)).mul(smoothstep(0.42, 0.5, stage))));
    }
    const foam = clamp(veins.mul(0.42).add(spill).add(root.mul(fine.g.add(0.25))), 0, 1).toConst();
    // Light comes through where the water is thin. Under the lip it is dark.
    const lets = exp(thick.mul(-0.16)).toConst(), under = smoothstep(0, -0.15, dot(base, vec3(0, 1, 0))).mul(thrown).mul(smoothstep(0.1, 0.5, high)).mul(smoothstep(3, 24, metres)).toConst();
    const colour = water(true)(positionWorld, n, float(60), foam, lets.mul(2.4).add(smoothstep(0.3, 0.8, high).mul(0.4)), float(0)).mul(under.mul(0.68).oneMinus()).mul(/* Hollows between the strings are darker. */ mix(float(1), smoothstep(0.66, 0.36, torn).mul(0.62).add(0.5), spill)).add(vec3(0.16, 0.5, 0.46).mul(u.flash).mul(lets).mul(foam.oneMinus()).mul(0.5)).toConst(), v2 = air.veil(positionWorld).toConst();
    return vec4(mix(colour, v2.rgb, v2.a.mul(0.6)), 1);
  });
  const great = new THREE.Group(), /** Where the lip begins, above and below. Further away than its foam ever reaches. */ LIP = [TIP - 22, TIP + 24] as const; great.visible = false; object.add(great);
  for (const [name, geometry, lip] of [['lip', rows(...LIP), true], ['face', rows(LIP[1], UP), false], ['back', rows(0, LIP[0]), false]] as const) {
    const material = new THREE.MeshBasicNodeMaterial(); Object.assign(material, { side: THREE.DoubleSide, fog: false, positionNode: bends(), outputNode: looks(lip)(), colorNode: vec3(0) });
    const mesh = new THREE.Mesh(geometry, material); mesh.frustumCulled = false; mesh.name = `wave ${name}`; great.add(mesh);
  }

  // Spray: some is torn off the crest by the wind, some flies from the tip of the lip, and where that has landed, water bursts up.
  const SPRAY = 1500, r = (n: number) => hash(instanceIndex.add(n * 991)), age = fract(u.clock.mul(r(1).mul(0.12).add(0.12)).add(r(2))), sx = r(3).sub(0.5).mul(620), fell = fallen(sx), tips = step(0.45, r(9)).mul(smoothstep(0.4, 0.55, fell)), lands = smoothstep(0.93, 1, fell).mul(tips);
  const from = Fn(() => {
    const crest = cut(float(TIP - 13), fell).toConst(), tip = cut(float(TIP), fell).toConst(), start = standsAt(sx, mix(crest, tip, tips)).toConst(), blows = vec3(age.mul(r(4).sub(0.5)).mul(16), sin(age.mul(Math.PI)).mul(r(5).mul(9).add(2)).sub(age.mul(age).mul(13)), age.mul(r(6).mul(26).sub(5)).negate()).toConst();
    const drops = vec3(age.mul(r(4).sub(0.5)).mul(10), age.mul(age).mul(-22).add(1), age.mul(r(6)).mul(12)).toConst(), bursts = vec3(age.mul(r(4).sub(0.5)).mul(24), sin(age.mul(Math.PI)).mul(r(5).mul(r(5)).mul(26).add(5)).sub(2), age.mul(r(6)).mul(20).sub(4)).toConst();
    return start.add(mix(blows, mix(drops, bursts, lands), tips)).add(u.origin);
  })(), centre = cameraViewMatrix.mul(vec4(from, 1)), size = r(7).mul(5).add(2.4).mul(age.mul(1.6).add(0.5)).mul(mix(float(0.8), mix(float(0.36), float(3), lands), tips)), /* Falling drops are drawn out into strings. */ falls = tips.mul(lands.oneMinus());
  const mist = glowing(cameraProjectionMatrix.mul(vec4(centre.xy.add(positionGeometry.xy.mul(size).mul(vec2(falls.mul(-0.55).add(1), falls.mul(2.6).add(1)))), centre.z, 1)), Fn(() => { const d = length(uv().sub(0.5)).mul(2), puff = smoothstep(1, 0, d.add(noise(vec3(uv().mul(0.5).add(varying(r(8))), 0.1)).g.mul(0.6)).sub(0.18)); return vec4(skylight.ambient(vec3(0, 1, 0)).mul(1.25), 1).mul(puff.mul(varying(sin(age.mul(Math.PI)))).mul(varying(lands.mul(0.28).add(0.26).add(falls.mul(0.03)))).mul(w.rise)); })(), { blending: THREE.NormalBlending, premultipliedAlpha: true });
  const spray = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mist); spray.count = SPRAY; spray.frustumCulled = false; spray.renderOrder = 5; spray.visible = false; object.add(spray);

  return {
    object, w,
    update(eye: THREE.Vector3, { wave, falls, waveAt }: IslandWeather): void { const rise = wave; w.eye.value.set(eye.x, eye.z); w.rise.value = rise; w.falls.value = falls; w.at.value = waveAt; great.visible = spray.visible = rise > 0.01; },
  };
}
export type Sea = ReturnType<typeof buildSea>;
