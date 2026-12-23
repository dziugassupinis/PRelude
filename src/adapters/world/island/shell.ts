// @ts-nocheck -- the shader language of three.js outruns its types
/** A large sea snail's shell that the sea left behind. Picked up, it floats beside the ear, and something warm shines inside. */
import * as THREE from 'three/webgpu';
import { attribute, frontFacing, uniform, vec3, float, mix, smoothstep, sin, positionLocal, abs } from 'three/tsl';
import { ISLAND } from '../../../core/island.ts';
import { smooth } from '../../../core/noise.ts';
import type { Air } from './air.ts';

/** Turns of the spiral, how much each is larger than the one before, points along one turn and around the tube, and metres from tip to mouth. */
const TURNS = 7.5, GROWS = 1.5, ALONG = 56, AROUND = 52, LONG = 0.31;
/** A tube that winds around a line while it grows. Its coil says how many turns are left to the mouth, and where around the tube a point is. */
function spiral(): THREE.BufferGeometry {
  const rows = TURNS * ALONG, position: number[] = [], coil: number[] = [], index: number[] = [], bump = (x: number, wide: number) => Math.exp(-((x / wide) ** 2));
  for (let i = 0; i <= rows; i++) {
    const left = TURNS - i / ALONG, size = GROWS ** -left, /* The tip is closed. */ tube = smooth(0, 0.5, i / ALONG), turn = Math.PI / 2 - left * Math.PI * 2, mouth = smooth(0.13, 0, left), flare = 1 + 0.3 * mouth ** 1.6;
    // Every two thirds of a turn it rested while growing, and left a thick edge.
    const rest = ((left + 0.02) % (2 / 3)), edge = bump(Math.min(rest, 2 / 3 - rest), 0.028) * 0.085 * Number(left > 0.1);
    for (let j = 0; j <= AROUND; j++) {
      const v = j / AROUND * Math.PI * 2, c = Math.cos(v), s = Math.sin(v), out = smooth(-0.25, 0.35, c), knob = bump(v - 0.72, 0.42) * Math.max(0, Math.cos(turn * 4.5)) ** 2 * 0.13 * smooth(5.5, 1.5, left) * (1 - mouth * 0.7);
      const cords = 0.016 * Math.sin(v * 21) * out, ribs = 0.007 * Math.sin(turn * 26) * out, wide = flare * (1 + edge * out + cords + ribs) + knob;
      // The last turn runs out into a channel at its lower end.
      const channel = Math.max(0, -s - 0.3) ** 1.3 * 0.95 * smooth(0.8, 0.05, left), radial = size * tube * (0.31 + 0.37 * c * wide - channel * 0.16), axial = size * (-1.75 + 0.56 * s * wide * tube - channel);
      position.push(radial * Math.cos(turn), radial * Math.sin(turn), axial); coil.push(left, j / AROUND);
    }
  }
  for (let i = 0; i < rows; i++) for (let j = 0; j < AROUND; j++) { const a = i * (AROUND + 1) + j, b = a + 1, c = a + AROUND + 1, d = c + 1; index.push(a, c, b, b, c, d); }
  const shape = new THREE.BufferGeometry().setIndex(index); shape.setAttribute('position', new THREE.Float32BufferAttribute(position, 3)); shape.setAttribute('coil', new THREE.Float32BufferAttribute(coil, 2));
  shape.computeBoundingBox(); const { min, max } = shape.boundingBox!, tall = max.z - min.z; shape.translate(0, 0, -(min.z + max.z) / 2); shape.scale(LONG / tall, LONG / tall, LONG / tall); shape.computeVertexNormals();
  // The first and the last point of each ring are the same place, so they share one normal.
  const n = shape.attributes.normal; for (let i = 0; i <= rows; i++) { const a = i * (AROUND + 1), b = a + AROUND, sum = new THREE.Vector3(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, sum.x, sum.y, sum.z); n.setXYZ(b, sum.x, sum.y, sum.z); }
  return shape;
}
/** Turns the shell so that its mouth looks one way and its tip another. */
const facing = (mouth: readonly [number, number, number], tip: readonly [number, number, number]): THREE.Quaternion => { const x = new THREE.Vector3(...mouth).normalize().negate(), z = new THREE.Vector3(...tip), y = new THREE.Vector3(); z.addScaledVector(x, -z.dot(x)).normalize(); y.crossVectors(z, x); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); };
const LYING = facing([-0.25, 0.75, 0.62], [0.95, 0.12, 0.2]), HELD = facing([-0.8, 0.05, 0.6], [0.18, 0.95, -0.28]);

export function buildShell(air: Air, groundAt: (x: number, z: number) => number) {
  const u = { warm: uniform(0) }, coil = attribute('coil', 'vec2'), left = coil.x, around = coil.y.mul(Math.PI * 2), grain = air.noise(positionLocal.mul(3.1)), fine = air.noise(positionLocal.mul(11));
  // Cream with brown flames in rows, white towards the mouth, and like porcelain inside.
  const rows = sin(around.mul(7).add(grain.r.mul(2))).mul(0.5).add(0.5), flames = smoothstep(0.52, 0.68, sin(left.mul(59).add(sin(around.mul(7)).mul(1.3)).add(grain.g.mul(5))).mul(0.32).add(rows.mul(0.34)).add(fine.g.mul(0.42)));
  const outside = mix(mix(vec3(0.7, 0.53, 0.36), vec3(0.23, 0.085, 0.035), flames.mul(0.88)), vec3(0.8, 0.7, 0.58), smoothstep(0.07, 0.0, left)).mul(fine.b.mul(0.3).add(0.82)), deep = smoothstep(0.02, 0.5, left), inside = mix(vec3(0.86, 0.62, 0.47), vec3(0.62, 0.25, 0.15), deep);
  const look = new THREE.MeshStandardNodeMaterial(); look.side = THREE.DoubleSide;
  air.settle(look, { albedo: frontFacing.select(outside, inside), roughness: frontFacing.select(float(0.34).add(fine.r.mul(0.14)), float(0.2)), ao: frontFacing.select(float(1), deep.oneMinus().mul(0.85).add(0.15)) }, { extra: frontFacing.select(vec3(1, 0.42, 0.13).mul(smoothstep(0.12, 0, abs(left.sub(0.02)))).mul(0.05), vec3(1, 0.5, 0.19).mul(smoothstep(0, 0.42, left)).mul(/* Not where the turns touch, or it shines through the seam. */ smoothstep(0.85, 0.6, left)).mul(3.2)).mul(u.warm) });
  const object = new THREE.Mesh(spiral(), look); object.castShadow = object.receiveShadow = true; object.frustumCulled = false; object.name = 'shell';

  const home = new THREE.Vector3(), turned = LYING.clone(), beside = new THREE.Vector3(), like = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let near = 0, taken = false, clock = 0;
  const lay = (x: number, z: number, yaw: number) => { home.set(x, groundAt(x, z) + 0.052, z); turned.setFromAxisAngle(up, yaw).multiply(LYING); };
  lay(ISLAND.shell.x, ISLAND.shell.z, 0);
  return {
    object, home, u,
    /** Whether anyone has picked it up yet. */ get taken(): boolean { return taken; },
    /** Whether it lies on the ground. */ get lies(): boolean { return near === 0; },
    /** Puts it down in front of the player, wherever that is now. */
    drop(body: { readonly x: number; readonly z: number; readonly yaw: number }): void { const ahead = 0.85, side = 0.34; lay(body.x - Math.sin(body.yaw) * ahead + Math.cos(body.yaw) * side, body.z - Math.cos(body.yaw) * ahead - Math.sin(body.yaw) * side, body.yaw); },
    /** `held` while it is at the ear, `still` is how far time has stopped. */
    update(dt: number, held: boolean, still: number, camera: THREE.PerspectiveCamera, origin: THREE.Vector3): void {
      clock += dt; if (held) taken = true; near = held ? Math.min(1, near + dt / 1.05) : Math.max(0, near - dt / 0.5); u.warm.value = still * (0.82 + 0.18 * Math.sin(clock * 1.7));
      if (near === 0) { object.position.copy(home); object.quaternion.copy(turned); return; }
      // Lifted softly, but let go it falls like anything else.
      const k = held ? near * near * (3 - 2 * near) : 1 - (1 - near) ** 2, high = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.52;
      beside.set(high * Math.min(1.9, camera.aspect) * 0.71, high * -0.3 + Math.sin(clock * 1.2) * 0.004, -0.52).applyQuaternion(camera.quaternion).add(camera.position).sub(origin);
      like.copy(camera.quaternion).multiply(HELD); object.position.lerpVectors(home, beside, k); object.quaternion.slerpQuaternions(turned, like, k);
    },
  };
}
