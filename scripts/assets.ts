/**
 * Fetches the free scans, makes them small enough for a browser and writes them to public/assets.
 * node scripts/assets.ts [name ...]   Without names it makes everything that is missing.
 *
 * Originals stay in .cache/, which git ignores. Everything here is CC0 from polyhaven.com.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, flatten, join as joinMeshes, meshopt, prune, simplify, textureCompress, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

type Files = Record<string, Record<string, Record<string, { url: string; size: number; include?: Record<string, { url: string }> }>>>;
interface Surface { readonly kind: 'surface'; readonly world: string; readonly size: 1024 | 2048 }
/** One picture from NASA, which is in the public domain. */
interface Photo { readonly kind: 'photo'; readonly world: string; readonly url: string }
interface Model { readonly kind: 'model'; readonly world: string; readonly triangles: number; readonly texture: 512 | 1024 | 2048 }

const LIST: Record<string, Surface | Model | Photo> = {
  painted_plaster_wall: { kind: 'surface', world: 'room', size: 2048 },
  wood_floor_worn: { kind: 'surface', world: 'room', size: 2048 },
  aerial_beach_01: { kind: 'surface', world: 'island', size: 2048 },
  damp_beach_sand: { kind: 'surface', world: 'island', size: 2048 },
  coast_sand_rocks_02: { kind: 'surface', world: 'island', size: 2048 },
  palm_bark: { kind: 'surface', world: 'island', size: 1024 },
  ship_pinnace: { kind: 'model', world: 'island', triangles: 120_000, texture: 1024 },
  coast_land_rocks_02: { kind: 'model', world: 'island', triangles: 24_000, texture: 2048 },
  coast_land_rocks_03: { kind: 'model', world: 'island', triangles: 24_000, texture: 2048 },
  coast_rocks_05: { kind: 'model', world: 'island', triangles: 12_000, texture: 1024 },
  coastal_cliff_04: { kind: 'model', world: 'island', triangles: 40_000, texture: 2048 },
  dead_tree_trunk_02: { kind: 'model', world: 'island', triangles: 8_000, texture: 1024 },
  searsia_lucida: { kind: 'model', world: 'island', triangles: 60_000, texture: 1024 },
  snow_02: { kind: 'surface', world: 'mountain', size: 2048 },
  rock_face_03: { kind: 'surface', world: 'mountain', size: 1024 },
  moon_nasa: { kind: 'photo', world: 'mountain', url: 'https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_poles_1k.jpg' },
  moon_03: { kind: 'surface', world: 'moon', size: 2048 },
  moon_dusted_05: { kind: 'surface', world: 'moon', size: 1024 },
  moon_meteor_01: { kind: 'surface', world: 'moon', size: 1024 },
  moon_rock_03: { kind: 'model', world: 'moon', triangles: 700, texture: 512 },
  moon_rock_05: { kind: 'model', world: 'moon', triangles: 700, texture: 512 },
  moon_rock_07: { kind: 'model', world: 'moon', triangles: 700, texture: 512 },
};

const CACHE = '.cache', OUT = 'public/assets', AGENT = { headers: { 'User-Agent': 'asset-lookup/1.0' } };

async function fetched(url: string, to: string): Promise<string> {
  if (existsSync(to)) return to;
  const answer = await fetch(url, AGENT);
  if (!answer.ok) throw new Error(`${answer.status} for ${url}`);
  mkdirSync(dirname(to), { recursive: true });
  writeFileSync(to, Buffer.from(await answer.arrayBuffer()));
  return to;
}
const list = async (name: string): Promise<Files> => JSON.parse(readFileSync(await fetched(`https://api.polyhaven.com/files/${name}`, join(CACHE, name, 'files.json')), 'utf8')) as Files;
const weigh = (path: string) => `${(statSync(path).size / 1e6).toFixed(2)} MB`;

/** Three pictures per surface: colour, normal, and one with ambient shadow, roughness and height in its three channels. */
async function surface(name: string, { world, size }: Surface): Promise<void> {
  const files = await list(name), k = size === 2048 ? '2k' : '1k', get = (map: string) => fetched(files[map]![k]!.jpg!.url, join(CACHE, name, `${map}_${k}.jpg`));
  const [diffuse, normal, ao, rough, height] = await Promise.all(['Diffuse', 'nor_gl', 'AO', 'Rough', 'Displacement'].map(get));
  const to = (part: string) => join(OUT, world, `${name}_${part}.webp`), grey = (path: string) => sharp(path).resize(size, size).greyscale().toColourspace('b-w').raw().toBuffer();
  mkdirSync(join(OUT, world), { recursive: true });
  await sharp(diffuse).resize(size, size).webp({ quality: 84, smartSubsample: true }).toFile(to('colour'));
  await sharp(normal).resize(size, size).webp({ quality: 90, smartSubsample: true }).toFile(to('normal'));
  const parts = await Promise.all([ao!, rough!, height!].map(grey)), mixed = Buffer.alloc(size * size * 3);
  for (let i = 0; i < size * size; i++) for (let c = 0; c < 3; c++) mixed[i * 3 + c] = parts[c]![i]!;
  await sharp(mixed, { raw: { width: size, height: size, channels: 3 } }).webp({ quality: 88, smartSubsample: true }).toFile(to('arh'));
  console.log(name, ['colour', 'normal', 'arh'].map((part) => weigh(to(part))).join(', '));
}

async function photo(name: string, { world, url }: Photo): Promise<void> {
  const from = await fetched(url, join(CACHE, name, 'photo.jpg')), to = join(OUT, world, `${name}.webp`); mkdirSync(join(OUT, world), { recursive: true });
  await sharp(from).webp({ quality: 88 }).toFile(to); console.log(name, weigh(to));
}

async function model(name: string, { world, triangles, texture }: Model): Promise<void> {
  const files = await list(name), k = texture === 2048 ? '2k' : '1k', { url, include = {} } = files.gltf![k]!.gltf!, folder = join(CACHE, name, k), main = join(folder, 'model.gltf');
  await fetched(url, main);
  await Promise.all(Object.entries(include).map(([path, one]) => fetched(one.url, join(folder, path))));
  await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder, 'meshopt.encoder': MeshoptEncoder });
  const document = await io.read(main), count = () => document.getRoot().listMeshes().flatMap((mesh) => mesh.listPrimitives()).reduce((sum, one) => sum + (one.getIndices()?.getCount() ?? one.getAttribute('POSITION')!.getCount()) / 3, 0);
  await document.transform(dedup(), flatten(), joinMeshes(), weld());
  const before = count();
  // A few careful passes keep the outline better than a single hard one.
  for (let pass = 0; pass < 6 && count() > triangles * 1.05; pass++) await document.transform(simplify({ simplifier: MeshoptSimplifier, ratio: Math.max(triangles / count(), 0.2), error: 0.002 * 2.2 ** pass, lockBorder: false }));
  await document.transform(prune(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [texture, texture], quality: 84 }), meshopt({ encoder: MeshoptEncoder, level: 'high' }));
  const to = join(OUT, world, `${name}.glb`);
  mkdirSync(dirname(to), { recursive: true });
  await io.write(to, document);
  console.log(name, `${Math.round(before)} -> ${Math.round(count())} triangles,`, weigh(to), document.getRoot().listNodes().map((node) => node.getName()).slice(0, 12).join(' '));
}

const asked = process.argv.slice(2), missing = Object.keys(LIST).filter((name) => { const one = LIST[name]!; return !existsSync(join(OUT, one.world, one.kind === 'model' ? `${name}.glb` : one.kind === 'photo' ? `${name}.webp` : `${name}_colour.webp`)); });
for (const name of asked.length ? asked : missing) {
  const one = LIST[name];
  if (!one) throw new Error(`${name} is not in the list`);
  await (one.kind === 'surface' ? surface(name, one) : one.kind === 'photo' ? photo(name, one) : model(name, one)).catch((error: unknown) => { console.log(name, 'FAILED', error); process.exitCode = 1; });
}
writeFileSync('public/assets/CREDITS.md', `# Scans\n\nAll from [Poly Haven](https://polyhaven.com), CC0. Simplified and compressed by \`scripts/assets.ts\`.\n\n${Object.keys(LIST).filter((name) => LIST[name]!.kind !== 'photo').sort().map((name) => `- [${name}](https://polyhaven.com/a/${name})`).join('\n')}\n\n# Photo\n\nThe moon above the mountain: NASA's Scientific Visualization Studio, [CGI Moon Kit](https://svs.gsfc.nasa.gov/4720), public domain.\n`);
