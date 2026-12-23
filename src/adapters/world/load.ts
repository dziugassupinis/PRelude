/** Fetches scans. Pictures are unpacked off the main thread, so the walk doesn't stutter while the next world arrives. */
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export interface Surface { readonly colour: THREE.Texture; readonly normal: THREE.Texture; /** Ambient shadow, roughness and height. */ readonly arh: THREE.Texture }
const at = (path: string) => `./assets/${path}`;
const pictures = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

export async function picture(path: string, colour = false): Promise<THREE.Texture> {
  const texture = new THREE.Texture(await pictures.loadAsync(at(path)));
  Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, flipY: false, anisotropy: 8, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: colour ? THREE.SRGBColorSpace : THREE.NoColorSpace, needsUpdate: true });
  return texture;
}
export async function surface(name: string): Promise<Surface> {
  const [colour, normal, arh] = await Promise.all([picture(`${name}_colour.webp`, true), picture(`${name}_normal.webp`), picture(`${name}_arh.webp`)]);
  return { colour, normal, arh };
}
export async function model(name: string): Promise<THREE.Group> { return (await models.loadAsync(at(`${name}.glb`))).scene; }
