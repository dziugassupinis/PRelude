// @ts-nocheck -- the shader language of three.js outruns its types
/** One small, plain room. Every wall is its own slab, so it can come apart in a different way in every world. */
import * as THREE from 'three/webgpu';
import { attribute, texture, texture3D, uniform, uv, vec2, vec3, vec4, float, sin, normalMap, lights, positionLocal, mix, smoothstep, luminance } from 'three/tsl';
import { TUNING } from '../../core/tuning.ts';
import type { Bounce } from './bounce.ts';
import { contact } from './contact.ts';
import type { Surface } from './load.ts';
import type { Portal } from './portal.ts';
import type { Sky } from './ambience.ts';

const { half, length, height } = TUNING.room, { width: gapWide, height: gapTall } = TUNING.door, THICK = 0.14, /** How bright the scan of the plaster is on average. */ PLASTER = 0.374;
type V = [number, number, number];
interface Panel { u0: number; v0: number; w: number; h: number }

/** Colours of the light that comes from the next room. */
export const GLOW = new THREE.Color(1, 0.66, 0.34);

/** Where the light comes from: the bottom of the door, or the middle of the room. */
const FROM_DOOR: V = [0, 0.25, -length], FROM_ORB: V = [0, 1.5, -4.1];
/** A flat grid that knows how much bounced light arrives at each of its points, and at what slant. `shift` keeps two walls from showing the same stains. */
function panels(list: Panel[], origin: V, u: V, v: V, normal: V, bounce: Bounce, shift: readonly [number, number]): THREE.BufferGeometry {
  const slopes: number[] = [], lean = (p: V, to: V) => { const way = to.map((one, c) => one - p[c]!) as V, along = (axis: V) => way[0] * axis[0] + way[1] * axis[1] + way[2] * axis[2], out = Math.max(along(normal), 0.35 * Math.hypot(...way)); slopes.push(along(u) / out, along(v) / out); };
  const position: number[] = [], normals: number[] = [], uvs: number[] = [], strip: number[] = [], door: number[] = [], orb: number[] = [], index: number[] = [];
  for (const { u0, v0, w, h } of list) {
    const nu = Math.max(2, Math.ceil(w / 0.16)), nv = Math.max(2, Math.ceil(h / 0.16)), base = position.length / 3;
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
      const a = u0 + w * i / nu, b = v0 + h * j / nv, p: V = [origin[0] + u[0] * a + v[0] * b, origin[1] + u[1] * a + v[1] * b, origin[2] + u[2] * a + v[2] * b];
      // Corners get their light from a finger's width inside, or they would be black.
      const inset: V = [Math.max(-half + 0.04, Math.min(half - 0.04, p[0])), Math.max(0.04, Math.min(height - 0.04, p[1])), Math.max(-length + 0.04, Math.min(-0.04, p[2]))].map((value, c) => (Math.abs(normal[c]!) > 0.5 ? p[c]! : value)) as V, light = bounce(inset, normal);
      position.push(...p); normals.push(...normal); uvs.push(a + shift[0], b + shift[1]); lean(inset, FROM_DOOR); lean(inset, FROM_ORB); strip.push(...light.strip); door.push(...light.door); orb.push(...light.orb);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * (nu + 1) + i, b = a + 1, c = a + nu + 1, d = c + 1; index.push(a, b, d, a, d, c); }
  }
  // Turn the triangles so they face the way the normal says.
  const cross = new THREE.Vector3(...u).cross(new THREE.Vector3(...v)).dot(new THREE.Vector3(...normal));
  if (cross < 0) for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2]!, index[i + 1]!];
  const geometry = new THREE.BufferGeometry().setIndex(index), put = (name: string, from: number[], size: number) => geometry.setAttribute(name, new THREE.Float32BufferAttribute(from, size));
  put('position', position, 3); put('normal', normals, 3); put('uv', uvs, 2); put('bounceStrip', strip, 3); put('bounceDoor', door, 3); put('bounceOrb', orb, 3); put('slopes', slopes, 4);
  return geometry;
}

export interface RoomLook { readonly walls: Surface; readonly floor: Surface; readonly bounce: Bounce; readonly portal: Portal; readonly skylight: Sky | null; readonly lamps: THREE.Light[]; /** Ice may grow in here. */ readonly frosty?: boolean }
export function buildRoom(look: RoomLook, options: { door: boolean }) {
  const object = new THREE.Group(), u = { strip: uniform(0), door: uniform(0), orb: uniform(0), fill: uniform(0.004), open: uniform(0), /** 0 dry, 1 covered in ice. */ frost: uniform(0), glow: uniform(GLOW.clone()), /** 1 while it is seen through a door. */ behind: uniform(0) };
  const slopes = attribute('slopes', 'vec4'), arrives = (door, orb) => attribute('bounceStrip', 'vec3').mul(u.strip).add(attribute('bounceDoor', 'vec3').mul(u.door)).mul(door).add(attribute('bounceOrb', 'vec3').mul(u.orb).mul(orb)).mul(u.glow).add(vec3(0.62, 0.78, 1).mul(u.fill)), received = arrives(1, 1);
  /** The same light on a rough wall: what leans towards it gets more, what leans away gets less. */
  const raking = (bumps) => arrives(bumps.dot(slopes.xy).clamp(-0.75, 1.3).add(1), bumps.dot(slopes.zw).clamp(-0.75, 1.3).add(1));

  function skin(surface: Surface, metres: number, tint: THREE.Node, rough: [number, number], bump: number, colourful = 1, stains = 0): THREE.MeshStandardNodeMaterial {
    const material = new THREE.MeshStandardNodeMaterial(), at = uv().div(metres), /* Every second repeat of the plaster is mirrored and moved, so no pair of stains hangs on a wall twice. */ aside = vec2(at.x.negate().add(0.37), at.y.add(0.41)), swap = stains ? smoothstep(-0.25, 0.25, sin(at.x.mul(Math.PI).add(at.y.mul(1.3)).add(0.6))).toVar() : null;
    const twice = (scan, turned = (one) => one) => swap ? mix(texture(scan, at), turned(texture(scan, aside)), swap).toVar() : texture(scan, at), arh = twice(surface.arh), scan = twice(surface.colour).rgb, dents = twice(surface.normal, (one) => vec4(one.x.oneMinus(), one.yzw)), /* The same scan once more, four times as large and blurred, so no stain comes back every two metres. */ old = stains ? luminance(texture(surface.colour, at.yx.mul(0.23).add(0.37)).level(4.5).rgb).div(stains).sub(1).mul(2.4).add(1).clamp(0.65, 1.2) : float(1), dry = mix(vec3(luminance(scan)), scan, colourful).mul(tint).mul(old);
    // Ice grows in feathers, from many places at once.
    const lump = (scale: number, layer: number) => texture3D(look.skylight.noise, vec3(uv().mul(scale), layer), 0), ice = look.frosty ? smoothstep(0, 0.2, u.frost.mul(1.5).sub(lump(0.16, 0.3).g.mul(0.75)).sub(lump(0.55, 0.6).b.mul(0.45)).sub(lump(1.9, 0.1).b.mul(0.22))).toVar() : null, albedo = ice ? mix(dry, vec3(0.74, 0.83, 0.93).mul(lump(2.6, 0.8).b.mul(0.35).add(0.78)), ice.mul(0.88)) : dry;
    material.colorNode = albedo;
    material.roughnessNode = ice ? mix(mix(float(rough[0]), float(rough[1]), arh.g), float(0.38), ice) : mix(float(rough[0]), float(rough[1]), arh.g);
    material.normalNode = normalMap(dents, vec2(bump));
    material.aoNode = arh.r; const corner = contact().toVar();
    const sky = look.skylight ? look.skylight.glow({ albedo, roughness: material.roughnessNode, ao: arh.r.mul(corner) }).mul(u.open) : vec3(0);
    material.emissiveNode = albedo.mul(arh.r.mul(corner)).mul(raking(dents.xy.mul(2).sub(1).mul(bump))).add(sky);
    material.lightsNode = lights(look.lamps);
    material.maskNode = look.portal.through(u.behind);
    material.envNode = vec3(0); material.fog = false;
    return material;
  }
  // Paler where hands and furniture never touched, a little dirtier towards the floor.
  const tired = smoothstep(0, 0.7, positionLocal.y).mul(0.13).add(0.87), plaster = skin(look.walls, 2.4, vec3(1.02, 0.985, 0.93).mul(tired), [0.62, 0.95], 0.9, 1, PLASTER), ceiling = skin(look.walls, 3.1, vec3(1, 0.98, 0.94), [0.8, 1], 0.6, 1, PLASTER);
  const boards = skin(look.floor, 2, vec3(1.0, 0.94, 0.88), [0.2, 0.66], 1, 0.34);
  const raw = new THREE.MeshStandardNodeMaterial();
  raw.colorNode = texture(look.walls.colour, positionLocal.xy.add(positionLocal.zz).div(2)).rgb.mul(vec3(0.62, 0.57, 0.5)); raw.roughnessNode = float(0.95); raw.lightsNode = lights(look.lamps); raw.envNode = vec3(0); raw.fog = false; raw.maskNode = look.portal.through(u.behind);
  if (look.skylight) raw.emissiveNode = look.skylight.glow({ albedo: raw.colorNode, roughness: float(0.95), ao: float(1) }).mul(u.open);

  /** A slab turns around the edge it stands on. */
  function slab(name: string, geometry: THREE.BufferGeometry, material: THREE.Material, hinge: V, back: { size: V; at: V } | null): THREE.Group {
    const group = new THREE.Group(), inner = new THREE.Mesh(geometry.translate(-hinge[0], -hinge[1], -hinge[2]), material);
    group.name = name; group.position.set(...hinge); inner.castShadow = inner.receiveShadow = true; group.add(inner);
    if (back) { const outer = new THREE.Mesh(new THREE.BoxGeometry(...back.size).translate(back.at[0] - hinge[0], back.at[1] - hinge[1], back.at[2] - hinge[2]), raw); outer.castShadow = outer.receiveShadow = true; group.add(outer); }
    object.add(group);
    return group;
  }
  const whole = (w: number, h: number): Panel[] => [{ u0: 0, v0: 0, w, h }], side = (w: number) => (w - gapWide) / 2;
  const holed: Panel[] = [{ u0: 0, v0: 0, w: side(half * 2), h: height }, { u0: side(half * 2) + gapWide, v0: 0, w: side(half * 2), h: height }, { u0: side(half * 2), v0: gapTall, w: gapWide, h: height - gapTall }];
  const x: V = [1, 0, 0], y: V = [0, 1, 0], z: V = [0, 0, 1], w = half * 2, t = THICK, make = (list: Panel[], o: V, a: V, b: V, n: V, shift: readonly [number, number] = [0, 0]) => panels(list, o, a, b, n, look.bounce, shift);
  const floorSlab = slab('floor', make(whole(w, length), [-half, 0, -length], x, z, y), boards, [0, 0, 0], { size: [w + 2 * t, t, length + 2 * t], at: [0, -t / 2 - 0.004, -length / 2] });
  const roof = slab('roof', make(whole(w, length), [-half, height, -length], x, z, [0, -1, 0], [0.7, 1.9]), ceiling, [0, height, 0], { size: [w, t, length], at: [0, height + t / 2 + 0.004, -length / 2] });
  const left = slab('left', make(whole(length, height), [-half, 0, -length], z, y, x, [0.35, 0.2]), plaster, [-half, 0, 0], { size: [t, height, length], at: [-half - t / 2 - 0.004, height / 2, -length / 2] });
  const right = slab('right', make(whole(length, height), [half, 0, -length], z, y, [-1, 0, 0], [7.9, 1.1]), plaster, [half, 0, 0], { size: [t, height, length], at: [half + t / 2 + 0.004, height / 2, -length / 2] });
  const far = slab('far', make(options.door ? holed : whole(w, height), [-half, 0, -length], x, y, z, [4.3, 0.75]), plaster, [0, 0, -length], options.door ? null : { size: [w, height, t], at: [0, height / 2, -length - t / 2 - 0.004] });
  const backOpen = slab('back open', make(holed, [-half, 0, 0], x, y, [0, 0, -1], [11.2, 1.5]), plaster, [0, 0, 0], null);
  const backShut = slab('back shut', make(whole(w, height), [-half, 0, 0], x, y, [0, 0, -1], [11.2, 1.5]), plaster, [0, 0, 0], { size: [w, height, t], at: [0, height / 2, t / 2 + 0.004] });
  backOpen.visible = false;

  // A plain skirting board hides the seam, as in any real room. Its light is worked out like the walls'.
  const skirting = new THREE.MeshStandardNodeMaterial(), paint = vec3(0.6, 0.56, 0.49), tall = 0.13, thin = 0.018;
  skirting.colorNode = paint; skirting.roughnessNode = float(0.42); skirting.lightsNode = lights(look.lamps); skirting.envNode = vec3(0); skirting.fog = false; skirting.maskNode = look.portal.through(u.behind);
  skirting.emissiveNode = paint.mul(received.mul(contact().mul(0.8))).add(look.skylight ? look.skylight.glow({ albedo: paint, roughness: float(0.42), ao: contact().mul(0.8) }).mul(u.open) : vec3(0));
  const board = (to: THREE.Group, o: V, along: V, n: V, w: number) => {
    const at: V = [o[0] + n[0] * thin, o[1], o[2] + n[2] * thin], shift = (geometry: THREE.BufferGeometry) => geometry.translate(-to.position.x, -to.position.y, -to.position.z);
    for (const geometry of [make(whole(w, tall), at, along, y, n), make(whole(w, thin), [o[0], tall, o[2]], along, n, y)]) { const mesh = new THREE.Mesh(shift(geometry), skirting); mesh.receiveShadow = true; to.add(mesh); }
  };
  board(left, [-half, 0, -length], z, x, length); board(right, [half, 0, -length], z, [-1, 0, 0], length);
  for (const [to, at, facing, cut] of [[far, -length, z, options.door], [backShut, 0, [0, 0, -1], false], [backOpen, 0, [0, 0, -1], true]] as [THREE.Group, number, V, boolean][]) {
    const wide = side(w) - 0.1;
    if (cut) { board(to, [-half, 0, at], x, facing, wide); board(to, [half - wide, 0, at], x, facing, wide); } else board(to, [-half, 0, at], x, facing, w);
  }
  /** Behind the door: what is drawn after the hole. */
  const layer = (order: number) => object.traverse((one) => { one.renderOrder = order; });
  return { object, u, slabs: { floor: floorSlab, roof, left, right, far, backOpen, backShut }, layer };
}
export type Room = ReturnType<typeof buildRoom>;
