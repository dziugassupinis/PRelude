import type * as THREE from 'three/webgpu';

/** Takes a place off the stage and gives its shapes back, a few per picture so nobody notices. Scans that are shared stay. */
export function release(object: THREE.Object3D, textures: readonly THREE.Texture[] = []): void {
  const work: (() => void)[] = []; object.visible = false;
  object.traverse((one) => { const { geometry } = one as THREE.Mesh; if (geometry && geometry.userData.shared !== true) work.push(() => geometry.dispose()); });
  for (const texture of textures) work.push(() => { texture.dispose(); (texture.image as ImageBitmap | null)?.close?.(); });
  const step = () => { work.shift()?.(); if (work.length) requestAnimationFrame(step); else object.removeFromParent(); };
  requestAnimationFrame(step);
}
