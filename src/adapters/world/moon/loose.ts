// @ts-nocheck -- the shader language of three.js outruns its types
/** Loose stones on the way. Whoever walks into one sends it off in a long, slow curve, with a little dust. */
import * as THREE from 'three/webgpu';
import { uniform, uniformArray, vec3, vec4, hash, instanceIndex, positionGeometry, cameraViewMatrix, cameraProjectionMatrix, smoothstep, varying, sin, cos } from 'three/tsl';
import type { Body } from '../../../core/walk.ts';
import { groundAt } from '../../../core/moon.ts';
import { looseStones, moveStones, type Knock } from '../../../core/stones.ts';
import { glowing, marked } from '../glowing.ts';
import type { MoonAir } from './air.ts';
import type { Rock } from './rocks.ts';

const CLOUDS = 10, GRAINS = 170;
export function buildLoose(air: MoonAir, rocks: readonly Rock[]) {
  // Paler than the ground, so they can still be seen in front of the black sky.
  const stones = looseStones(), object = new THREE.Group(), kinds = rocks.map((rock) => { const mesh = new THREE.InstancedMesh(rock.geometry, rock.look(1.5, 0.008), Math.ceil(stones.length / rocks.length)); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.name = 'loose stones'; object.add(mesh); return mesh; });
  // They lie flat, each turned its own way, until somebody kicks them.
  const lying = stones.map(({ turned, axis }) => ({ turned, axis })), up = new THREE.Vector3(0, 1, 0), flat = new THREE.Quaternion();
  const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), roll = new THREE.Vector3(), at = new THREE.Vector3(), size = new THREE.Vector3();
  const pose = (i: number) => { const one = stones[i]!, mesh = kinds[i % kinds.length]!; roll.set(Math.sin(one.axis), 0.25, -Math.cos(one.axis)).normalize(); mesh.setMatrixAt(Math.floor(i / kinds.length), matrix.compose(at.set(one.x, one.y, one.z), turn.setFromAxisAngle(roll, one.turned - lying[i]!.turned).multiply(flat.setFromAxisAngle(up, lying[i]!.axis)), size.setScalar(one.size))); mesh.instanceMatrix.needsUpdate = true; };
  stones.forEach((_, i) => { pose(i); });

  // --- dust: with no air each grain flies its own clean curve and falls back ---
  const from = Array.from({ length: CLOUDS }, () => new THREE.Vector4(0, -99, 0, -99)), aim = Array.from({ length: CLOUDS }, () => new THREE.Vector4()), F = uniformArray(from), A = uniformArray(aim), clock = uniform(0), r = (n: number) => hash(instanceIndex.add(n * 1543));
  const which = instanceIndex.mod(CLOUDS), start = F.element(which), way = A.element(which), t = clock.sub(start.w), wild = r(1).sub(0.5).mul(r(6)).mul(2.6), fast = r(2).pow(1.4).mul(4.4).add(0.9), turned = vec3(way.x.mul(cos(wild)).sub(way.z.mul(sin(wild))), 0, way.x.mul(sin(wild)).add(way.z.mul(cos(wild)))), rises = r(3).mul(1.5).add(0.15).mul(way.w);
  const place = start.xyz.add(turned.mul(fast.mul(way.w)).mul(t)).add(vec3(0, rises.mul(t).sub(t.mul(t).mul(0.42)), 0)), centre = cameraViewMatrix.mul(vec4(place.add(air.u.origin), 1)), /* Never smaller than what the camera can hold on to. */ wide = r(4).mul(0.008).add(0.005).max(centre.z.mul(-0.0017)), shown = smoothstep(0, 0.03, t).mul(smoothstep(-0.03, 0.0, place.y.sub(start.y))).mul(smoothstep(3.2, 2, t));
  const drawn = cameraProjectionMatrix.mul(vec4(centre.xy.add(positionGeometry.xy.mul(wide.mul(varying(shown)))), centre.z, 1)), grains = new THREE.Group(); object.add(grains);
  const sheet = (material, order: number) => { const one = new THREE.Mesh(new THREE.CircleGeometry(0.5, 8), material); one.count = CLOUDS * GRAINS; one.frustumCulled = false; one.renderOrder = order; one.name = 'grains'; grains.add(one); };
  sheet(glowing(drawn, vec4(vec3(0.62, 0.6, 0.56).mul(varying(r(5)).mul(0.7).add(0.5)), 1), { blending: THREE.NormalBlending, premultipliedAlpha: true }), 7); sheet(marked(drawn), 51);
  let next = 0, quiet = 9;
  return {
    object, stones,
    /** Gives what was kicked, and what came down. */
    update(dt: number, body: Body): Knock[] {
      clock.value += dt; quiet += dt; const knocks = moveStones(stones, body, dt); for (const [i, one] of stones.entries()) if (one.moving || knocks.length) pose(i);
      for (const { which: i, hard, landed } of knocks) { const one = stones[i]!, speed = Math.hypot(one.vx, one.vz) + 0.01; from[next]!.set(one.x, groundAt(one.x, one.z) + 0.01, one.z, clock.value); aim[next]!.set(one.vx / speed, 0, one.vz / speed, (landed ? 0.35 : 0.6) + hard * 0.5); next = (next + 1) % CLOUDS; quiet = 0; }
      grains.visible = quiet < 3.4; return knocks;
    },
  };
}
