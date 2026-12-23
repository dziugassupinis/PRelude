// @ts-nocheck -- the shader language of three.js outruns its types
/** Footprints: a dent with a soft rim, pressed into the ground at each of the last sixty steps. */
import * as THREE from 'three/webgpu';
import { uv, vec2, vec4, float, length, min, smoothstep, mrt } from 'three/tsl';
import type { Settle } from './settle.ts';

const COUNT = 60;
export function buildPrints(settle: Settle, look: { /** Colour inside the dent. */ colour: unknown; /** Colour of the rim, where the ground was pushed up. */ rim?: unknown; dent: number; edge: number; rough?: number }) {
  const object = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.36, 1, 1).rotateX(-Math.PI / 2), new THREE.MeshStandardNodeMaterial(), COUNT), m = object.material;
  const p = uv().sub(0.5).mul(2), heel = length(p.sub(vec2(0, -0.52)).mul(vec2(1.55, 2.3))), sole = length(p.sub(vec2(0.05, 0.3)).mul(vec2(1.2, 1.55))), shape = min(heel, sole), dent = smoothstep(0.98, 0.72, shape), rim = smoothstep(1.4, 1.02, shape).mul(dent.oneMinus());
  settle(m, { albedo: look.rim ? look.colour.mul(dent).add(look.rim.mul(dent.oneMinus())) : look.colour, roughness: float(look.rough ?? 0.75), ao: float(0.6) });
  m.transparent = true; m.depthWrite = false; m.opacityNode = dent.mul(look.dent).add(rim.mul(look.edge)); m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -4; m.mrtNode = mrt({ velocity: vec4(0) });
  object.frustumCulled = false; object.receiveShadow = true; object.renderOrder = 2;
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), yaw = new THREE.Quaternion(), slope = new THREE.Vector3(), nowhere = new THREE.Matrix4().makeScale(0, 0, 0); let next = 0;
  for (let i = 0; i < COUNT; i++) object.setMatrixAt(i, nowhere);
  return {
    object,
    /** Leaves one beside the middle of the body. */
    press(x: number, z: number, heading: number, left: boolean, groundAt: (x: number, z: number) => number): void {
      const side = left ? -0.11 : 0.11, px = x + Math.cos(heading) * side, pz = z - Math.sin(heading) * side;
      slope.set(groundAt(x - 0.1, z) - groundAt(x + 0.1, z), 0.2, groundAt(x, z - 0.1) - groundAt(x, z + 0.1)).normalize(); turn.setFromUnitVectors(up, slope).multiply(yaw.setFromAxisAngle(up, heading));
      object.setMatrixAt(next, matrix.compose(new THREE.Vector3(px, groundAt(x, z) + 0.006, pz), turn, new THREE.Vector3(left ? -1 : 1, 1, 1))); object.instanceMatrix.needsUpdate = true; next = (next + 1) % COUNT;
    },
  };
}
