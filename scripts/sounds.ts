/**
 * Downloads the recordings, cuts them, evens out their loudness and writes public/assets/sound.
 * Only needed after a change to the lists below, and only on a Mac, because it decodes with `afconvert`.
 * node scripts/sounds.ts
 */
import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { createMp3Encoder } from 'wasm-media-encoders';

const run = promisify(execFile), CACHE = '.cache/sounds', OUT = 'public/assets/sound', RATE = 44_100;
const ORCHESTRA = 'https://raw.githubusercontent.com/sgossner/VSCO-2-CE/master/', ARCHIVE = 'https://archive.org/download/';

/** Single notes, from the VSCO 2 Community Edition (CC0). */
const NOTES: Record<string, { folder: string; files: string[]; seconds: number }> = {
  piano: { folder: 'Keys/Upright Piano', files: ['006', '008', '010', '012', '014', '016', '018', '020', '022', '024', '026', '028', '030'].map((n) => `Player_dyn2_rr1_${n}`), seconds: 6 },
  harp: { folder: 'Strings/Harp', files: ['D2', 'F2', 'A2', 'C3', 'E3', 'G3', 'B3', 'D4', 'F4', 'A4', 'C5', 'E5', 'G5'].map((n) => `KSHarp_${n}_mf`), seconds: 4.5 },
  cello: { folder: 'Strings/Cello Section/susvib', files: ['C1', 'E1', 'G1', 'B1', 'D2', 'F2', 'A2', 'C3'].map((n) => `susvib_${n}_v1_1`), seconds: 6 },
  violin: { folder: 'Strings/Violin Section/susVib', files: ['G2', 'B2', 'D3', 'F#3', 'A3', 'C4', 'E4'].map((n) => `VlnEns_susVib_${n}_v1`), seconds: 6 },
  bass: { folder: 'Strings/Solo Contrabass/SusVib', files: ['C1', 'E1', 'G0'].map((n) => `BKCtbss_SusVib_${n}_v1_rr1`), seconds: 6 },
};
/** Pieces of nature, public domain. `from` and `to` in seconds. A `loop` is evened out, the rest keeps its shape. */
const NATURE: Record<string, { page: string; file: string; by: string; from: number; to: number; loop?: true; rate: number }> = {
  surf: { page: 'aporee_69842_81323', file: 'WATRSurfOceanWavesSurfBeachRollingsurfontothebeachatTybeeIsland.mp3', by: 'Adam Johnson, Tybee Island', from: 24, to: 64, loop: true, rate: 112 },
  breakers: { page: 'aporee_28059_32337', file: 'washaway.mp3', by: 'Maciej Janasik, São Vicente', from: 196, to: 236, loop: true, rate: 128 },
  rain: { page: 'aporee_33940_39036', file: 'pluieetorageetmerauxbinaurauxpouraporee.mp3', by: 'Chloé Despax, Sestri Levante', from: 226, to: 252, loop: true, rate: 112 },
  ...Object.fromEntries([[60.2, 73], [127, 141], [238, 251], [290.5, 303], [312, 323], [326.5, 340]].map(([from, to], i) => [`thunder${i + 1}`, { page: 'aporee_38612_44125', file: '237242felixblumethunderstormandraininafieldinillinoisusa.mp3', by: 'Felix Blume, Illinois', from: from!, to: to!, rate: 112 }])),
};
const PIANIST = { page: 'bach-well-tempered-clavier-book-1', file: 'Kimiko Ishizaka - Bach- Well-Tempered Clavier, Book 1 - 01 Prelude No. 1 in C major, BWV 846.mp3' };
const DRUMS: Record<string, { file: string; seconds: number }> = { roll: { file: 'Percussion/Timpani/Rolls/Timpani2_Roll_v3_rr1_Sum', seconds: 9 }, drum: { file: 'Percussion/Timpani/Timpani2_Hit_v4_rr1_Sum', seconds: 5 } };

async function fetched(url: string, to: string): Promise<string> {
  if (existsSync(to)) return to;
  mkdirSync(dirname(to), { recursive: true });
  const answer = await fetch(url, { headers: { 'User-Agent': 'asset-lookup/1.0' } });
  if (!answer.ok) throw new Error(`${answer.status} for ${url}`);
  writeFileSync(to, Buffer.from(await answer.arrayBuffer())); return to;
}
const address = (base: string, path: string) => base + path.split('/').map(encodeURIComponent).join('/');

/** The sound as numbers from -1 to 1, one list per channel. */
async function decoded(path: string, channels: 1 | 2): Promise<Float32Array[]> {
  const to = `${path}.${channels}.wav`;
  if (!existsSync(to)) await run('afconvert', ['-f', 'WAVE', '-d', `LEI16@${RATE}`, '-c', String(channels), path, to]);
  const all = readFileSync(to); let at = 12;
  while (all.toString('latin1', at, at + 4) !== 'data') at += 8 + all.readUInt32LE(at + 4);
  const count = Math.floor(Math.min(all.readUInt32LE(at + 4), all.length - at - 8) / 2 / channels), out = Array.from({ length: channels }, () => new Float32Array(count));
  for (let i = 0; i < count; i++) for (let c = 0; c < channels; c++) out[c]![i] = all.readInt16LE(at + 8 + (i * channels + c) * 2) / 32768;
  return out;
}
const loud = (one: Float32Array, from = 0, to = one.length) => { let sum = 0; for (let i = from; i < to; i++) sum += one[i]! ** 2; return Math.sqrt(sum / Math.max(1, to - from)); };
const peak = (all: Float32Array[]) => { let top = 0; for (const one of all) for (const v of one) top = Math.max(top, Math.abs(v)); return top; };
/** Takes out what is lower than any speaker plays: wind on the microphone, handling. */
function cleaned(one: Float32Array, hertz: number): Float32Array { const k = Math.exp(-2 * Math.PI * hertz / RATE); let last = 0, held = 0; return one.map((v) => { held = k * (held + v - last); last = v; return held; }); }
function shaped(all: Float32Array[], gain: number, fadeIn: number, fadeOut: number): Float32Array[] { const n = all[0]!.length, a = fadeIn * RATE, b = fadeOut * RATE; return all.map((one) => one.map((v, i) => v * gain * Math.min(1, i / a) * Math.min(1, (n - i) / b) ** 1.5)); }

async function write(name: string, all: Float32Array[], kbps: number): Promise<void> {
  const encoder = await createMp3Encoder(); encoder.configure({ sampleRate: RATE, channels: all.length as 1 | 2, bitrate: kbps as 64 });
  const parts: Buffer[] = [Buffer.from(encoder.encode(all as [Float32Array]))]; parts.push(Buffer.from(encoder.finalize()));
  mkdirSync(OUT, { recursive: true }); writeFileSync(join(OUT, `${name}.mp3`), Buffer.concat(parts));
}

/** How well the sound repeats itself after one period of a note. */
function fits(one: Float32Array, midi: number): number {
  const from = Math.floor(RATE * 0.5), lag = RATE / (440 * 2 ** ((midi - 69) / 12)), whole = Math.floor(lag), part = lag - whole; let same = 0, a = 0, b = 0;
  for (let i = from; i < from + 8192; i += 2) { const x = one[i]!, y = one[i + whole]! * (1 - part) + one[i + whole + 1]! * part; same += x * y; a += x * x; b += y * y; }
  return same / Math.sqrt(a * b + 1e-12);
}
/** The best note close to the expected one, in steps of 5 cents. */
const nearest = (one: Float32Array, midi: number) => { let best = { midi, fit: -1 }; for (let m = midi - 0.6; m <= midi + 0.6; m += 0.05) { const fit = fits(one, m); if (fit > best.fit) best = { midi: m, fit }; } return best; };
const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];

const list: Record<string, { midi: number; cents: number; file: string }[]> = {};
await Promise.all(Object.entries(NOTES).map(async ([instrument, { folder, files, seconds }]) => {
  const cuts = await Promise.all(files.map(async (file) => {
    const [whole] = await decoded(await fetched(address(ORCHESTRA, `${folder}/${file}.wav`), join(CACHE, instrument, `${file.replace('#', 's')}.wav`)), 1);
    const top = peak([whole!]); let start = 0; while (Math.abs(whole![start]!) < top * 0.02) start++;
    const named = /_(\d{3})$|_([A-G]#?)(\d)_/.exec(file)!;
    return { cut: cleaned(whole!.slice(Math.max(0, start - 200), start + seconds * RATE), 28), named: named[1] ? 21 + 2 * Number(named[1]) : NAMES.indexOf(named[2]!) + 12 * (Number(named[3]) + 1) };
  }));
  // Some folders are named an octave too low, always the whole folder. A sound also fits twice its period, so the higher octave wins when both fit.
  const votes = cuts.map(({ cut, named }) => { const low = nearest(cut, named).fit, high = nearest(cut, named + 12).fit; return high > low - 0.06 ? 12 : 0; }), shift = votes.filter((vote) => vote === 12).length * 2 > votes.length ? 12 : 0;
  console.log(instrument, `octave higher: ${votes.filter((vote) => vote === 12).length} of ${votes.length}`);
  list[instrument] = await Promise.all(cuts.map(async ({ cut, named }) => {
    const midi = named + shift, heard = nearest(cut, midi), name = `${instrument}-${midi}`, gain = Math.min(0.12 / loud(cut, 0, RATE * 1.5), 0.92 / peak([cut]));
    if (heard.fit < 0.8) console.log(`CHECK ${name}: fits only ${heard.fit.toFixed(2)}`);
    await write(name, shaped([cut], gain, 0.002, Math.min(1.2, cut.length / RATE / 3)), 64);
    return { midi, cents: Math.round((heard.midi - midi) * 100), file: name };
  }));
  console.log(instrument, list[instrument]!.map(({ midi, cents }) => `${midi}${cents < 0 ? '' : '+'}${cents}`).join(' '));
}));
for (const [name, { page, file, from, to, loop, rate }] of Object.entries(NATURE)) {
  const all = (await decoded(await fetched(address(ARCHIVE, `${page}/${file}`), join(CACHE, page, 'raw.mp3')), 2)).map((one) => cleaned(one.slice(from * RATE, to * RATE), loop ? 45 : 24)), top = peak(all);
  await write(name, shaped(all, loop ? Math.min(0.1 / loud(all[0]!), 0.95 / top) : 0.92 / top, loop ? 0.01 : 0.02, loop ? 0.01 : 3), rate);
}
for (const [name, { file, seconds }] of Object.entries(DRUMS)) { const [whole] = await decoded(await fetched(address(ORCHESTRA, `${file}.wav`), join(CACHE, 'drums', `${name}.wav`)), 1), cut = whole!.slice(0, seconds * RATE); await write(name, shaped([cut], 0.92 / peak([cut]), 0.002, 1.5), 64); }
writeFileSync(join(OUT, 'prelude.mp3'), readFileSync(await fetched(address(ARCHIVE, `${PIANIST.page}/${PIANIST.file}`), join(CACHE, 'pianist', 'raw.mp3'))));
writeFileSync(join(OUT, 'notes.json'), JSON.stringify(list));
const nature = [...new Map(Object.values(NATURE).map((one) => [one.page, one.by]))].map(([page, by]) => `- ${by}: [${page}](https://archive.org/details/${page})`).join('\n');
writeFileSync(join(OUT, 'CREDITS.md'), `# Sounds\n\nCut and compressed by \`scripts/sounds.ts\`.\n\nThe prelude at the end: J. S. Bach, Prelude in C major, BWV 846, played by Kimiko Ishizaka for the [Open Well-Tempered Clavier](https://archive.org/details/${PIANIST.page}), CC0.\n\nSingle notes of piano, harp, strings and timpani: [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) by Versilian Studios, CC0.\n\nSea, rain and thunder, public domain:\n\n${nature}\n`);
const sizes = [...Object.values(list).flat().map(({ file }) => file), ...Object.keys(NATURE), ...Object.keys(DRUMS), 'prelude'].map((name) => statSync(join(OUT, `${name}.mp3`)).size);
console.log(`${sizes.length} files, ${(sizes.reduce((a, b) => a + b, 0) / 1e6).toFixed(1)} MB`);
