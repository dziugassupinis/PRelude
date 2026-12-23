// @ts-nocheck -- the shader language of three.js outruns its types
/** The ground: snow carved by the wind, bare rock where it is too steep, sparkles in the moonlight. And the peaks far away. */
import * as THREE from 'three/webgpu';
import { Fn, If, texture, vec2, vec3, vec4, float, mix, smoothstep, max, normalize, cameraViewMatrix, normalWorldGeometry, normalWorld, positionWorld, cameraPosition, dot, floor, hash, length, fract, pow } from 'three/tsl';
import { LIGHT, type Ring, type Shape } from '../ground/shape.ts';
import { shaded, shapeOf } from '../ground/heights.ts';
import type { Surface } from '../load.ts';
import { buildPrints } from '../prints.ts';
import type { MountainAir } from './air.ts';

const SNOW = vec3(0.83, 0.88, 0.95);
export function buildSnow(air: MountainAir, shape: Shape, later: Shape, ring: Ring, look: { readonly snow: Surface; readonly rock: Surface }) {
  const { u, here, noise, settle, heavens } = air, at = here.xz, n = normalWorldGeometry;
  const read = (surface: Surface, metres: number, turn = 0, from = at) => { const c = Math.cos(turn), s = Math.sin(turn), p = vec2(from.x.mul(c).sub(from.y.mul(s)), from.x.mul(s).add(from.y.mul(c))).div(metres), v = texture(surface.normal, p).xyz.mul(2).sub(1); return { colour: texture(surface.colour, p).rgb, arh: texture(surface.arh, p).rgb, slope: vec2(v.x.mul(c).add(v.y.mul(s)), v.y.mul(c).sub(v.x.mul(s))) }; };
  const wide = read(look.snow, 5.2, 0.5), near = read(look.snow, 1.35, 2.1), facing = n.xz.dot(vec2(0.8, 0.6)).abs(), turned = smoothstep(0.45, 0.6, facing.div(length(n.xz).max(0.001))), steep = mix(here.xz.dot(vec2(0.8, 0.6)), here.xz.dot(vec2(-0.6, 0.8)), turned.greaterThan(0.5).select(1, 0)), stone = read(look.rock, 9, 0, vec2(steep, here.y)), cliffs = texture(look.rock.colour, vec2(steep, here.y).div(41)).g, lumps = noise(vec3(at.mul(0.041), 0.27)).toVar();
  /** Rock comes out where snow can't hold. */
  const bare = smoothstep(0.63, 0.47, n.y.add(lumps.g.sub(0.45).mul(0.42)).add(stone.arh.b.sub(0.5).mul(0.16))).toVar();
  // Snow that blows along the ground in long, fast streaks.
  const run = at.sub(u.blown.xz.mul(1.15)), along = run.x.mul(0.93).add(run.y.mul(0.36)), across = run.y.mul(0.93).sub(run.x.mul(0.36)), streak = smoothstep(0.44, 0.8, noise(vec3(along.mul(0.055), across.mul(0.34), 0.4)).r.add(noise(vec3(along.mul(0.2), across.mul(1.1), 0.1)).r.mul(0.3))).mul(u.snow);
  /* Ridges that the wind has cut, long and low, and waves of drifted snow between them. */ const ridges = (long, narrow, layer) => noise(vec3(at.x.mul(0.93).add(at.y.mul(0.36)).mul(long), at.y.mul(0.93).sub(at.x.mul(0.36)).mul(narrow), layer)), cut = ridges(0.05, 0.5, 0.9), drifts = ridges(0.021, 0.12, 0.35), close = smoothstep(16, 2, length(cameraPosition.sub(positionWorld)));
  const rockColour = vec3(stone.colour.dot(vec3(0.3, 0.59, 0.11))).mul(cliffs.mul(2.1).add(0.12)).mul(vec3(0.4, 0.44, 0.52)), albedo = mix(SNOW.mul(wide.arh.r.mul(0.22).add(0.78)).mul(near.colour.r.mul(0.2).add(0.82)).mul(cut.b.sub(0.45).mul(0.22).add(drifts.r.sub(0.5).mul(0.3)).add(1)).min(0.94), rockColour, bare);
  const carved = vec2(cut.b.sub(0.5).mul(0.42).add(drifts.g.sub(0.45).mul(0.5)), drifts.r.sub(0.5).mul(0.36)), slope = mix(wide.slope.mul(0.44).add(near.slope.mul(close.mul(0.17).add(0.05))).add(carved), stone.slope.mul(1.3), bare), normal = normalize(vec3(n.x.add(slope.x), n.y, n.z.sub(slope.y)));

  /** Tiny flat crystals. Each one shines only from one angle, so they come and go with every step. */
  const sparkle = Fn(() => {
    const way = cameraPosition.sub(positionWorld).toConst(), far = length(way).toConst(), p = at.mul(150).toConst(), cell = floor(p).toConst(), id = cell.x.add(cell.y.mul(1571)).add(5e6).toConst(), tilt = vec3(hash(id), hash(id.add(9973)), hash(id.add(19937))).sub(0.5).toConst();
    const half = normalize(way.div(far).add(vec3(...LIGHT.mountain))).toConst(), face = normalize(tilt.mul(1.25).add(vec3(0, 1, 0))), spot = smoothstep(0.42, 0.1, length(fract(p).sub(0.5)));
    return vec3(0.85, 0.93, 1).mul(pow(max(dot(face, half), 0), 700).mul(spot).mul(smoothstep(11, 2, far)).mul(u.night).mul(46));
  })().mul(bare.oneMinus());

  const material = new THREE.MeshStandardNodeMaterial(); material.normalNode = normalize(cameraViewMatrix.mul(vec4(normal, 0)).xyz);
  settle(material, { albedo, roughness: mix(float(0.62), stone.arh.g, bare), /* The scan is dark in every dent. Snow lets the light through. */ ao: mix(wide.arh.r.sub(0.55).mul(1.6).add(0.8).clamp(0, 1), stone.arh.r, bare) }, { shade: shaded(), extra: sparkle.mul(shaded()).add(vec3(u.upper).mul(streak).mul(0.34)) });
  const ground = new THREE.Mesh(shapeOf(shape), material), ridge = new THREE.Mesh(shapeOf(later), material); for (const one of [ground, ridge]) { one.receiveShadow = true; one.frustumCulled = false; one.name = 'snow'; }

  // --- peaks far away, lit by hand: they get neither shadows nor scans, only shape ---
  const far = new THREE.MeshBasicNodeMaterial(); far.fog = false; far.colorNode = vec3(0);
  far.outputNode = Fn(() => {
    // The scan of a rock face, as large as a cliff. Snow stays on its ledges.
    const p = here.toConst(), v = normalWorld.toConst(), rough = noise(p.mul(0.0085)).toConst(), turned = smoothstep(0.35, 0.65, v.x.abs().div(v.x.abs().add(v.z.abs()).max(0.001))).toConst(), face = (map, metres) => mix(texture(map, vec2(p.x, p.y).div(metres)), texture(map, vec2(p.z, p.y).div(metres)), turned).toConst();
    const large = face(look.rock.arh, 230), small = face(look.rock.arh, 63), grey = face(look.rock.colour, 140).g.div(0.145).toConst(), ledge = large.b.mul(0.6).add(small.b.mul(0.4)).sub(0.58).toConst(), lies = smoothstep(0.44, 0.6, v.y.add(rough.g.sub(0.45).mul(0.2)).add(ledge.mul(1.15))).toConst();
    const bent = normalize(v.add(vec3(ledge, 0, large.b.sub(small.b)).mul(1.1))), lamp = max(dot(bent, vec3(...LIGHT.mountain)), 0).mul(shaded()), base = mix(vec3(0.125, 0.135, 0.165).mul(grey.mul(grey).clamp(0.25, 2.4)), SNOW, lies).toConst();
    const lit = base.mul(vec3(heavens.u.moonlight).mul(lamp).mul(0.86).add(vec3(0.036, 0.06, 0.112)).add(vec3(heavens.u.tint).mul(u.aurora).mul(v.y).mul(0.4)));
    const air2 = air.veil(positionWorld).toConst(); return vec4(mix(lit, air2.rgb, air2.a), 1);
  })();
  const peaks = new THREE.Mesh(shapeOf(ring), far); peaks.frustumCulled = false; peaks.name = 'peaks';

  const prints = buildPrints(settle, { albedo, normal, roughness: float(0.62), ao: wide.arh.r.sub(0.55).mul(1.6).add(0.8).clamp(0, 1), options: { extra: vec3(u.upper).mul(streak).mul(0.34) } }, { depth: 0.085, rim: 0.02, crumbs: 0.03, inside: vec3(0.8, 0.89, 1), lamp: vec3(...LIGHT.mountain), noise, shows: bare.oneMinus() });
  return { object: new THREE.Group().add(ground, ridge, peaks, prints.object), /** Before the avalanche and after it. */ turn(night: boolean): void { ground.visible = !night; ridge.visible = peaks.visible = night; }, press: prints.press, /** The wind blows snow into the footprints. */ fill: prints.fill };
}

/** The sky behind it all: thick air at first, the whole night later. */
export function buildVault(air: MountainAir) {
  const { heavens, u, noise, thick } = air, material = new THREE.MeshBasicNodeMaterial(); Object.assign(material, { side: THREE.BackSide, depthWrite: false, fog: false }); material.colorNode = vec3(0);
  material.outputNode = Fn(() => {
    const dir = normalize(positionWorld.sub(cameraPosition)).toConst(), a = noise(cameraPosition.add(dir.mul(5)).sub(u.blown).mul(vec3(0.05, 0.11, 0.05))).r.mul(0.6).add(noise(cameraPosition.add(dir.mul(14)).sub(u.blown.mul(0.8)).mul(vec3(0.021, 0.05, 0.021))).r.mul(0.75));
    const seen = u.night.greaterThan(0.5).select(heavens.whole(dir), thick(dir).mul(a.sub(0.55).mul(u.snow).mul(0.42).add(1))).toVar();
    If(u.sliding.greaterThan(0.5), () => { const c = air.cloud(cameraPosition.sub(u.origin), dir, float(420)).toConst(); seen.assign(seen.mul(c.a).add(c.rgb)); });
    return vec4(seen, 1);
  })();
  air.moves(material); const object = new THREE.Mesh(new THREE.SphereGeometry(7000, 48, 32), material); object.frustumCulled = false; /* Last of the solid things, so nothing is worked out that the ground hides. */ object.renderOrder = 1; object.name = 'vault';
  return { object, update(at: THREE.Vector3): void { object.parent!.worldToLocal(object.position.copy(at)); } };
}
