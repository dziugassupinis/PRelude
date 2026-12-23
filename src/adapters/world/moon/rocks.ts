// @ts-nocheck -- the shader language of three.js outruns its types
/** Scans of moon rocks, made one size, so each can lie around a thousand times. */
import * as THREE from 'three/webgpu';
import { texture, vec2, vec3, float, mix, normalMap, normalWorld, smoothstep } from 'three/tsl';
import type { MoonAir } from './air.ts';

export interface Rock { readonly geometry: THREE.BufferGeometry; /** The same stone, lighter or darker. */ readonly look: (pale: number, faint?: number) => THREE.Material }
export function buildRocks(air: MoonAir, scans: readonly THREE.Object3D[]): Rock[] {
  return scans.map((scan) => {
    let mesh!: THREE.Mesh; scan.updateMatrixWorld(true); scan.traverse((one) => { if ((one as THREE.Mesh).isMesh) mesh = one as THREE.Mesh; });
    const { position, normal, uv } = mesh.geometry.attributes, count = position.count, at = new Float32Array(count * 3), out = new Float32Array(count * 3), flat = new Float32Array(count * 2), v = new THREE.Vector3(), turn = new THREE.Matrix3().getNormalMatrix(mesh.matrixWorld);
    for (let i = 0; i < count; i++) { v.fromBufferAttribute(position, i).applyMatrix4(mesh.matrixWorld).toArray(at, i * 3); v.fromBufferAttribute(normal, i).applyMatrix3(turn).normalize().toArray(out, i * 3); flat[i * 2] = uv.getX(i); flat[i * 2 + 1] = uv.getY(i); }
    const geometry = new THREE.BufferGeometry().setIndex(mesh.geometry.index!.clone()); geometry.setAttribute('position', new THREE.BufferAttribute(at, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(out, 3)); geometry.setAttribute('uv', new THREE.BufferAttribute(flat, 2)); geometry.center(); geometry.computeBoundingBox();
    const size = geometry.boundingBox!.getSize(v), one = 2 / Math.max(size.x, size.y, size.z); geometry.scale(one, one, one);
    const { map, normalMap: bumps, aoMap } = mesh.material as THREE.MeshStandardMaterial;
    return { geometry, look: (pale, faint = 0) => { const to = new THREE.MeshStandardNodeMaterial(); if (bumps) to.normalNode = normalMap(texture(bumps), vec2(1.2)); const albedo = texture(map).rgb.dot(vec3(0.3, 0.59, 0.11)).mul(vec3(1.04, 1, 0.95)).mul(pale).mul(mix(float(1), float(1.25), smoothstep(0.4, 0.9, normalWorld.y))); return air.settle(to, { albedo, roughness: float(0.95), ao: aoMap ? texture(aoMap).r : float(1) }, { extra: albedo.mul(air.creatures(normalWorld)).add(faint) }); } };
  });
}
