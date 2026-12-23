// @ts-nocheck -- the shader language of three.js outruns its types
import * as THREE from 'three/webgpu';
import { texture, vec2, attribute } from 'three/tsl';
import { MAP, type Shape } from './shape.ts';

/** The shape of the ground as a picture, so rain, snow and clouds know where it is. */
export function buildHeights(shape: Shape) {
  const half = new Uint16Array(shape.map.length); for (let i = 0; i < half.length; i++) half[i] = THREE.DataUtils.toHalfFloat(shape.map[i]!);
  const heights = new THREE.DataTexture(half, MAP.size, MAP.size, THREE.RedFormat, THREE.HalfFloatType); Object.assign(heights, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, needsUpdate: true });
  return (xz, level = 0) => texture(heights, xz.sub(vec2(MAP.x, MAP.z)).div(MAP.wide), level).r;
}
export function shapeOf({ position, normal, index, shade }: Pick<Shape, 'position' | 'normal' | 'index' | 'shade'>): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry(); geometry.setIndex(new THREE.BufferAttribute(index, 1)); geometry.setAttribute('position', new THREE.BufferAttribute(position, 3)); geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); geometry.setAttribute('shade', new THREE.BufferAttribute(shade, 1)); geometry.computeBoundingSphere();
  return geometry;
}
/** How much light the hills let through. */
export const shaded = () => attribute('shade', 'float').clamp(0, 1);
