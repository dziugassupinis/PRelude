// @ts-nocheck -- the shader language of three.js outruns its types
/** The dark green door. It stands in a wall or all by itself, and opens away from the player. */
import * as THREE from 'three/webgpu';
import { texture, uniform, uv, vec2, vec3, float, normalMap, lights, mix, smoothstep, positionLocal, normalWorld } from 'three/tsl';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { TUNING } from '../../core/tuning.ts';
import { contact } from './contact.ts';
import type { Surface } from './load.ts';
import type { Portal } from './portal.ts';
import { GLOW } from './room.ts';
import type { Sky } from './ambience.ts';

const { width: W, height: H } = TUNING.door, GAP = 0.012, DEEP = 0.045;
const ease = (t: number) => { const s = Math.max(0, Math.min(1, t)); return s * s * s * (s * (s * 6 - 15) + 10); };

/** One face of the leaf: rails around two raised panels, as deep as a carpenter would cut them. */
function face(w: number, h: number, sign: 1 | -1): THREE.BufferGeometry {
  const nx = 92, ny = 208, geometry = new THREE.PlaneGeometry(w, h, nx, ny), at = geometry.attributes.position!, boxes = [[0.115, 0.2, w - 0.115, 0.82], [0.115, 1.0, w - 0.115, h - 0.13]] as const;
  const soft = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  for (let i = 0; i < at.count; i++) {
    const x = at.getX(i) + w / 2, y = at.getY(i) + h / 2;
    let depth = 0;
    for (const [x0, y0, x1, y1] of boxes) { const inside = Math.min(x - x0, x1 - x, y - y0, y1 - y); if (inside > 0) depth = Math.max(depth, soft(0, 0.012, inside) * 0.013 - soft(0.012, 0.02, inside) * 0.004 - soft(0.045, 0.085, inside) * 0.0075); }
    at.setZ(i, -depth);
  }
  geometry.computeVertexNormals();
  return sign > 0 ? geometry : geometry.rotateY(Math.PI);
}

export interface DoorLook { readonly wood: Surface; readonly portal: Portal; readonly lamps: THREE.Light[]; readonly skylight: Sky | null }
export function buildDoor(look: DoorLook, options: { alone: boolean }) {
  const object = new THREE.Group(), leaf = new THREE.Group(), u = { fill: uniform(0.004), glow: uniform(1), strip: uniform(1) };
  const finish = (material: THREE.MeshStandardNodeMaterial, albedo, roughness, behind: boolean) => {
    material.colorNode = albedo; material.roughnessNode = roughness; material.envNode = vec3(0); material.lightsNode = lights(look.lamps); material.fog = false;
    material.emissiveNode = look.skylight ? look.skylight.glow({ albedo, roughness, ao: contact(), metal: material.metalnessNode }) : albedo.mul(contact()).mul(vec3(0.8, 0.82, 1)).mul(u.fill).mul(normalWorld.y.mul(0.75).add(normalWorld.x.mul(0.45)).add(0.6).max(0.05));
    if (behind) material.maskNode = look.portal.through(float(1), true);
    return material;
  };
  const grain = uv().mul(vec2(0.42, 1)), paint = (behind: boolean) => {
    const material = new THREE.MeshStandardNodeMaterial(), arh = texture(look.wood.arh, grain.yx), worn = smoothstep(0.5, 0.86, arh.b.add(smoothstep(0.35, 0, positionLocal.y.add(H / 2)).mul(0.16)));
    material.normalNode = normalMap(texture(look.wood.normal, grain.yx), vec2(0.4));
    return finish(material, mix(vec3(0.022, 0.165, 0.09), vec3(0.013, 0.092, 0.052), worn), mix(float(0.3), float(0.5), arh.g), behind);
  };
  const leafPaint = paint(true), trim = paint(false), brass = finish(Object.assign(new THREE.MeshStandardNodeMaterial(), { metalnessNode: float(1) }), vec3(0.72, 0.48, 0.2), float(0.27), true);

  const w = W - 0.008, h = H - GAP - 0.004, front = face(w, h, 1).translate(0, 0, DEEP / 2), rear = face(w, h, -1).translate(0, 0, -DEEP / 2);
  const rim = [new THREE.BoxGeometry(0.002, h, DEEP).translate(-w / 2, 0, 0), new THREE.BoxGeometry(0.002, h, DEEP).translate(w / 2, 0, 0), new THREE.BoxGeometry(w, 0.002, DEEP).translate(0, h / 2, 0), new THREE.BoxGeometry(w, 0.002, DEEP).translate(0, -h / 2, 0)];
  const wood = new THREE.Mesh(mergeGeometries([front, rear, ...rim])!, leafPaint);
  const knob = (sign: number) => [new THREE.CylinderGeometry(0.026, 0.026, 0.008, 32).rotateX(Math.PI / 2).translate(0, 0, sign * (DEEP / 2 + 0.004)), new THREE.CylinderGeometry(0.0095, 0.0095, 0.05, 20).rotateX(Math.PI / 2).translate(0, 0, sign * (DEEP / 2 + 0.028)), new THREE.CapsuleGeometry(0.0095, 0.105, 8, 20).rotateZ(Math.PI / 2).translate(-0.052, 0, sign * (DEEP / 2 + 0.052))];
  const lever = new THREE.Mesh(mergeGeometries([...knob(1), ...knob(-1)])!, brass);
  lever.position.set(w / 2 - 0.062, 1.02 - h / 2, 0);
  leaf.position.set(-w / 2, GAP + h / 2, -DEEP / 2 - 0.006); wood.position.x = w / 2; lever.position.x += w / 2;
  wood.castShadow = wood.receiveShadow = lever.castShadow = true;
  leaf.add(wood, lever);

  // The frame: a lining in the opening, and boards around it on both sides.
  const wide = 0.085, deep = options.alone ? 0.2 : 0.16, parts = [new THREE.BoxGeometry(0.03, H, deep).translate(-W / 2 - 0.015, H / 2, 0), new THREE.BoxGeometry(0.03, H, deep).translate(W / 2 + 0.015, H / 2, 0), new THREE.BoxGeometry(W + 0.06, 0.03, deep).translate(0, H + 0.015, 0)];
  for (const z of options.alone ? [deep / 2, -deep / 2] : [0.012]) parts.push(new THREE.BoxGeometry(wide, H + wide, 0.024).translate(-W / 2 - 0.008 - wide / 2, (H + wide) / 2, z), new THREE.BoxGeometry(wide, H + wide, 0.024).translate(W / 2 + 0.008 + wide / 2, (H + wide) / 2, z), new THREE.BoxGeometry(W + 0.016, wide, 0.024).translate(0, H + 0.008 + wide / 2, z));
  if (options.alone) parts.push(new THREE.BoxGeometry(W + 0.3, 0.05, 0.44).translate(0, -0.024, 0));
  const frame = new THREE.Mesh(mergeGeometries(parts.map((part) => part.toNonIndexed()))!, trim);
  frame.castShadow = frame.receiveShadow = true;

  // Light under the door, bright enough to bloom.
  const shine = new THREE.MeshBasicNodeMaterial(); shine.colorNode = uniform(GLOW.clone()).mul(u.strip).mul(5.5); shine.fog = false;
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.01, GAP).translate(0, GAP / 2, -0.03), shine);
  object.add(leaf, frame, strip);
  leaf.traverse((one) => { one.renderOrder = 11; }); strip.renderOrder = 11;

  return {
    object, leaf, u,
    /** 0 shut, 1 open. First the handle, then the leaf. */
    pose(open: number): void {
      lever.rotation.z = Math.sin(Math.min(1, open * 5) * Math.PI) * 0.62;
      leaf.rotation.y = ease((open - 0.12) / 0.88) * 1.82;
      strip.visible = open < 0.3;
    },
    /** How much of the doorway lets light through. */
    gap: (open: number): number => 1 - Math.max(0, Math.cos(ease((open - 0.12) / 0.88) * 1.82)),
  };
}
export type Door = ReturnType<typeof buildDoor>;
