// @ts-nocheck -- the shader language of three.js outruns its types
/** Materials for things that only add light, like sparks, rain and halos. They leave no trace in the motion picture, or the steady camera would smear them. */
import * as THREE from 'three/webgpu';
import { mrt, vec4, vec3 } from 'three/tsl';

export function glowing(vertexNode, colour, options: Partial<THREE.Material> = {}): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial();
  Object.assign(material, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, side: THREE.DoubleSide }, options);
  if (vertexNode) material.vertexNode = vertexNode;
  material.colorNode = vec3(0); material.outputNode = colour; material.mrtNode = mrt({ velocity: vec4(0) });
  return material;
}
