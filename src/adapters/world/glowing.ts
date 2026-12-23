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
/** The same shapes again, but only in the depth and right in front of the lens. Bright specks that stay in one place need it while the camera moves, or the steady camera drags them along. */
export function marked(vertexNode): THREE.MeshBasicNodeMaterial {
  const material = new THREE.MeshBasicNodeMaterial(); Object.assign(material, { transparent: true, colorWrite: false, depthWrite: true, fog: false, side: THREE.DoubleSide }); material.vertexNode = vec4(vertexNode.xy, 0, vertexNode.w); return material;
}
/** Something see-through that moves leaves no depth, and then the steady camera holds on to points it left behind. This draws only the depth, after everything else. */
export function trace(mesh: THREE.Mesh): THREE.Mesh {
  const material = new THREE.MeshBasicNodeMaterial(); Object.assign(material, { transparent: true, colorWrite: false, depthWrite: true, side: THREE.DoubleSide, fog: false }); material.positionNode = mesh.material.positionNode;
  const twin = new THREE.Mesh(mesh.geometry, material); twin.count = mesh.count; twin.frustumCulled = false; twin.renderOrder = 50; twin.name = `trace of ${mesh.name}`; mesh.add(twin); return mesh;
}
