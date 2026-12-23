/** Fetches scans. Pictures are unpacked off the main thread, so the walk doesn't stutter while the next world arrives. */
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

export interface Surface { readonly colour: THREE.Texture; readonly normal: THREE.Texture; /** Ambient shadow, roughness and height. */ readonly arh: THREE.Texture }
const at = (path: string) => `./assets/${path}`;
const pictures = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const models = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);

const finished = (texture: THREE.Texture, colour: boolean): THREE.Texture => Object.assign(texture, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, flipY: false, anisotropy: 8, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: colour ? THREE.SRGBColorSpace : THREE.NoColorSpace, needsUpdate: true });
export const picture = async (path: string, colour = false): Promise<THREE.Texture> => finished(new THREE.Texture(await pictures.loadAsync(at(path))), colour);
export async function surface(name: string): Promise<Surface> {
  const [colour, normal, arh] = await Promise.all([picture(`${name}_colour.webp`, true), picture(`${name}_normal.webp`), picture(`${name}_arh.webp`)]);
  return { colour, normal, arh };
}
const known = new Map<string, Promise<THREE.Group>>();
/** A scan of a thing. Asking twice gives a second copy of the same shape, which costs no memory. */
export async function model(name: string): Promise<THREE.Group> { let one = known.get(name); if (!one) { one = models.loadAsync(at(`${name}.glb`)).then(({ scene }) => scene); known.set(name, one); void one.then((scene) => { scene.traverse((part) => { const { geometry } = part as THREE.Mesh; if (geometry) geometry.userData.shared = true; }); }, () => undefined); } return (await one).clone(); }

const waiting: (() => Promise<THREE.Texture>)[] = [];
/** A picture that arrives during the walk. Until then it is one plain point, so everything that uses it can be built behind the spinner. */
export function pictureLater(path: string, plain: readonly [number, number, number, number], colour = false): THREE.Texture {
  const stand = new OffscreenCanvas(4, 4), ink = stand.getContext('2d')!; ink.fillStyle = `rgb(${plain[0]} ${plain[1]} ${plain[2]})`; ink.fillRect(0, 0, 4, 4);
  const texture = finished(new THREE.Texture(stand.transferToImageBitmap()), colour);
  waiting.push(async () => { const image = await pictures.loadAsync(at(path)); /* The graphics card keeps the size of the first picture, so that one has to go. */ texture.dispose(); texture.image = image; texture.needsUpdate = true; return texture; });
  return texture;
}
/** `plain` is the colour of the ground seen from far away. */
export const surfaceLater = (name: string, plain: readonly [number, number, number, number]): Surface => ({ colour: pictureLater(`${name}_colour.webp`, plain, true), normal: pictureLater(`${name}_normal.webp`, [128, 128, 255, 255]), arh: pictureLater(`${name}_arh.webp`, [255, 190, 128, 255]) });
/** Fetches everything that was put off, one after another, and hands each to the graphics card in a quiet moment. A picture that fails stays plain. */
export async function fetchLater(upload: (texture: THREE.Texture) => void): Promise<void> { for (const next of waiting.splice(0)) { try { const texture = await next(); await new Promise((done) => { requestAnimationFrame(done); }); upload(texture); } catch (error) { console.warn(error); } await new Promise((done) => { setTimeout(done, 120); }); } }
