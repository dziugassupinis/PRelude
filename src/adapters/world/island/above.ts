// @ts-nocheck -- the shader language of three.js outruns its types
/** A picture of stones and wreck from straight above that shows how high they are, so the water knows what is in its way. */
import * as THREE from 'three/webgpu';
import { Discard, Fn, If, length, positionWorld, vec2, vec4 } from 'three/tsl';
import { SHORE } from '../ground/shape.ts';

const HALF = 70, SIZE = 2048;
export function fromAbove(renderer: THREE.WebGPURenderer, things: readonly THREE.Object3D[], ship: { readonly x: number; readonly z: number }) {
  const long = SHORE.deep * SHORE.along, middle = SHORE.near - long / 2, camera = new THREE.OrthographicCamera(-HALF, HALF, long / 2, -long / 2, 0.1, 80), scene = new THREE.Scene(), target = new THREE.RenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  camera.position.set(0, 30, middle); camera.up.set(0, 0, -1); camera.lookAt(0, 0, middle); for (const one of things) scene.add(one.clone());
  const material = new THREE.MeshBasicNodeMaterial(); material.side = THREE.DoubleSide;
  // Of the wreck only the hull counts. Masts and ropes hang over the water, but don't stand in it.
  material.fragmentNode = Fn(() => { If(positionWorld.y.greaterThan(-1).and(length(positionWorld.xz.sub(vec2(ship.x, ship.z))).lessThan(17)), () => { Discard(); }); return vec4(positionWorld.y, 0, 0, 1); })();
  scene.overrideMaterial = material;
  const own = renderer.getRenderTarget(), colour = renderer.getClearColor(new THREE.Color()), alpha = renderer.getClearAlpha(); renderer.setClearColor(0x000000, 0); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera); renderer.setRenderTarget(own); renderer.setClearColor(colour, alpha);
  return { tops: target.texture, /** From a place on the island to a point of the picture. */ at: (xz) => vec2(xz.x.div(2 * HALF).add(0.5), xz.y.sub(middle - long / 2).div(long)), done(): void { material.dispose(); setTimeout(() => target.dispose(), 4000); } };
}
