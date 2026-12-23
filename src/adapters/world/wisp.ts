// @ts-nocheck -- the shader language of three.js outruns its types
/** The light that leads the way: a small, very bright heart, a soft halo, and sparks that follow it. */
import * as THREE from 'three/webgpu';
import { uniform, uv, vec3, vec4, length, smoothstep, sin, instanceIndex, hash, positionGeometry, cameraProjectionMatrix, cameraViewMatrix, varying, pow, fract } from 'three/tsl';
import { glowing } from './glowing.ts';
import { GLOW } from './room.ts';

const SPARKS = 90;
export function buildWisp() {
  const object = new THREE.Group(), at = new THREE.Vector3(), goal = new THREE.Vector3(), speed = new THREE.Vector3(), pull = new THREE.Vector3();
  const u = { at: uniform(new THREE.Vector3()), power: uniform(1), size: uniform(1), clock: uniform(0), tail: uniform(new THREE.Vector3()) }, glow = uniform(GLOW.clone());
  const sprite = (count: number, place, size, colour) => {
    const centre = cameraViewMatrix.mul(vec4(place, 1)), material = glowing(cameraProjectionMatrix.mul(vec4(centre.xy.add(positionGeometry.xy.mul(size)), centre.z, 1)), colour);
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material); mesh.count = count; mesh.frustumCulled = false; mesh.renderOrder = 20; object.add(mesh);
    return mesh;
  };
  const d = length(uv().sub(0.5)).mul(2), breathe = sin(u.clock.mul(2.1)).mul(0.06).add(1);
  sprite(1, u.at, u.size.mul(1.5), vec4(vec3(glow).mul(pow(smoothstep(1, 0, d), 3.2).mul(0.85).add(smoothstep(0.085, 0.045, d).mul(42)).add(pow(smoothstep(0.4, 0, d), 3).mul(3))).mul(u.power).mul(breathe), 1));
  const r = (n: number) => hash(instanceIndex.add(n * 1013)), age = fract(u.clock.mul(r(1).mul(0.22).add(0.16)).add(r(2)));
  const drift = vec3(r(3).sub(0.5), r(4).sub(0.35), r(5).sub(0.5)).mul(age.mul(1.5).add(0.16)).add(vec3(sin(u.clock.mul(1.3).add(r(6).mul(40))), sin(u.clock.mul(1.7).add(r(7).mul(40))), sin(u.clock.add(r(8).mul(40)))).mul(0.05));
  sprite(SPARKS, u.at.sub(u.tail.mul(age)).add(drift.mul(u.size)), u.size.mul(r(9).mul(0.009).add(0.004)), vec4(vec3(glow).mul(smoothstep(1, 0.1, d)).mul(varying(age.oneMinus().mul(smoothstep(0, 0.1, age)))).mul(u.power).mul(9), 1));
  // The heart and the sparks also leave their mark in the depth, right in front of the lens. Otherwise the steady camera keeps a row of old lights on rough ground.
  const mark = (count: number, place, size) => { const centre = cameraViewMatrix.mul(vec4(place, 1)), flat = cameraProjectionMatrix.mul(vec4(centre.xy.add(positionGeometry.xy.mul(size)), centre.z, 1)), material = new THREE.MeshBasicNodeMaterial(); Object.assign(material, { transparent: true, colorWrite: false, depthWrite: true, fog: false }); material.vertexNode = vec4(flat.xy, 0, flat.w); const mesh = new THREE.Mesh(new THREE.CircleGeometry(0.5, 12), material); mesh.count = count; mesh.frustumCulled = false; mesh.renderOrder = 51; object.add(mesh); };
  mark(1, u.at, u.size.mul(0.42)); mark(SPARKS, u.at.sub(u.tail.mul(age)).add(drift.mul(u.size)), u.size.mul(r(9).mul(0.009).add(0.006)));
  const lamp = new THREE.PointLight(GLOW, 0, 0, 2);
  return {
    object, lamp, at, u,
    /** Floats towards a place like something alive: quick to leave, slow to arrive. */
    seek(x: number, y: number, z: number): void { goal.set(x, y, z); },
    jump(x: number, y: number, z: number): void { goal.set(x, y, z); at.copy(goal); speed.set(0, 0, 0); },
    update(dt: number, hurry = 1): void {
      u.clock.value += dt;
      const t = u.clock.value; pull.copy(goal); pull.x += Math.sin(t * 0.9) * 0.1; pull.y += Math.sin(t * 1.3) * 0.07; pull.z += Math.cos(t * 0.7) * 0.1;
      pull.sub(at).multiplyScalar(2.4 * hurry).addScaledVector(speed, -2.6 * Math.sqrt(hurry)); speed.addScaledVector(pull, dt).clampLength(0, 26); at.addScaledVector(speed, dt);
      u.at.value.copy(at); u.tail.value.copy(speed).multiplyScalar(0.35); lamp.position.copy(at);
    },
  };
}
export type Wisp = ReturnType<typeof buildWisp>;
