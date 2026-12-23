// @ts-nocheck -- the shader language of three.js outruns its types
/** The sky behind everything. */
import * as THREE from 'three/webgpu';
import { Fn, positionWorld, cameraPosition, normalize, vec3, vec4, max } from 'three/tsl';
import type { Skylight } from '../skylight.ts';

export function buildDome(skylight: Skylight) {
  const material = new THREE.MeshBasicNodeMaterial(); Object.assign(material, { side: THREE.BackSide, depthWrite: false, fog: false });
  material.colorNode = vec3(0);
  material.outputNode = Fn(() => { const dir = normalize(positionWorld.sub(cameraPosition)).toVar(); dir.y.assign(max(dir.y, 0.0005)); const d = normalize(dir).toConst(); return vec4(skylight.colour(d).add(skylight.disc(d)), 1); })();
  const object = new THREE.Mesh(new THREE.SphereGeometry(7000, 48, 32), material); object.frustumCulled = false; /* Last of the solid things, so nothing is worked out that the ground hides. */ object.renderOrder = 1; object.name = 'sky';
  return { object, update(at: THREE.Vector3): void { object.parent!.worldToLocal(object.position.copy(at)); } };
}
