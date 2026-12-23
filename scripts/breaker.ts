/**
 * Works out a wave that falls over, as a cut through the water, and writes its shapes to `src/adapters/world/island/breaker.ts`.
 * node scripts/breaker.ts   takes about ten seconds. SHOW=<file.png> draws the shapes too.
 * The water's surface is a row of points that swim along. A layer of swirls on that row stands for all the water under it, and its strength
 * follows from the pressure being the same everywhere on the surface (after Baker, Meiron and Orszag, 1982). Nothing here is drawn by hand.
 */
import { writeFileSync } from 'node:fs';

const N = Number(process.env.N ?? 256), STEP = 2 * Math.PI / N, /** Height of the wave at first, and how much faster than usual its water runs. Gentle and fast throws the cleanest lip. */ STEEP = 0.36, PUSH = 1.62;
type Row = Float64Array; const row = () => new Float64Array(N);
interface State { x: Row; y: Row; f: Row }
/** The finest ripples that the points can carry feed on each other until everything explodes, so they are taken out. Places and slopes have to lose the same ones (Beale, Hou and Lowengrub, 1996). */
const keeps = (k: number) => Math.exp(-36 * (3 * k / N) ** 10), sumUp = (one: (k: number) => number) => { let sum = 0; for (let k = 1; k < N / 2; k++) sum += one(k); return sum; };
const slopes = Float64Array.from({ length: N }, (_, d) => -2 / N * sumUp((k) => k * Math.sin(k * d * STEP))), calms = Float64Array.from({ length: N }, (_, d) => (1 + 2 * sumUp((k) => keeps(k) * Math.cos(k * d * STEP))) / N);
/** How fast something changes along the row. */
function along(v: Row, out: Row, grows = 0): void { for (let j = 0; j < N; j++) { let sum = 0; for (let k = 0; k < N; k++) if (k !== j) sum += slopes[(j - k + N) % N]! * (v[k]! - grows * k * STEP); out[j] = sum + grows; } }

const re = new Float64Array(N * N / 2), im = new Float64Array(N * N / 2), swirl = row(), xe = row(), ye = row(), me = row(); let rounds = 0;
/** Speed of every point, and how its potential changes. */
function flow({ x, y, f }: State, out: State): void {
  along(x, xe, 1); along(y, ye);
  for (let j = 0, at = 0; j < N; j++) for (let k = (j + 1) % 2; k < N; k += 2, at++) { const a = x[j]! - x[k]!, b = y[j]! - y[k]!, under = Math.cosh(b) - Math.cos(a); re[at] = Math.sin(a) / under; im[at] = -Math.sinh(b) / under; }
  // The sum over every second point leaves out the point itself, and is as exact as the row allows.
  const w = 2 * STEP / (4 * Math.PI);
  for (rounds = 0; rounds < 200; rounds++) {
    let worst = 0;
    for (let j = 0, at = 0; j < N; j++) { let sum = 0; for (let k = (j + 1) % 2; k < N; k += 2, at++) sum += swirl[k]! * (xe[k]! * im[at]! + ye[k]! * re[at]!); const next = 2 * (f[j]! - w * sum); worst = Math.max(worst, Math.abs(next - swirl[j]!)); swirl[j] = next; }
    if (worst < 1e-10) break;
  }
  const calm = swirl.slice(); smooth(calm, 0); along(calm, me);
  for (let j = 0, at = 0; j < N; j++) {
    let a = 0, b = 0; for (let k = (j + 1) % 2; k < N; k += 2, at++) { a += me[k]! * im[at]!; b -= me[k]! * re[at]!; }
    const size = xe[j]! ** 2 + ye[j]! ** 2, u = w * a + me[j]! * xe[j]! / (2 * size), v = -(w * b - me[j]! * ye[j]! / (2 * size));
    out.x[j] = u; out.y[j] = v; out.f[j] = 0.5 * (u * u + v * v) - y[j]!;
  }
}
const fresh = (): State => ({ x: row(), y: row(), f: row() }), KEYS = ['x', 'y', 'f'] as const;
const smooth = (v: Row, grows: number): void => { const was = v.map((one, j) => one - grows * j * STEP); for (let j = 0; j < N; j++) { let sum = 0; for (let k = 0; k < N; k++) sum += calms[(j - k + N) % N]! * was[k]!; v[j] = sum + grows * j * STEP; } };

const now = fresh(), parts = [fresh(), fresh(), fresh(), fresh()], middle = fresh();
for (let j = 0; j < N; j++) { const e = j * STEP; now.x[j] = e; now.y[j] = STEEP * Math.cos(e); now.f[j] = PUSH * STEEP * Math.exp(now.y[j]!) * Math.sin(e); }
const energy = () => { flow(now, parts[0]!); let sum = 0; for (let j = 0; j < N; j++) sum += 0.5 * now.f[j]! * (parts[0]!.y[j]! * xe[j]! - parts[0]!.x[j]! * ye[j]!) * STEP + 0.5 * now.y[j]! ** 2 * xe[j]! * STEP; return sum; };

interface Shape { time: number; x: Row; y: Row; u: Row; v: Row }
const frames: Shape[] = [], first = energy(); let time = 0, last = -1;
for (let i = 0; i < 6000; i++) {
  if (time - last >= 0.02) {
    last = time; const left = energy(); if (!(Math.abs(left - first) < 0.004)) { console.log(`from ${time.toFixed(2)} on the lip is too thin for the points (energy ${left.toFixed(4)})`); break; }
    frames.push({ time, x: now.x.slice(), y: now.y.slice(), u: parts[0]!.x.slice(), v: parts[0]!.y.slice() });
  }
  flow(now, parts[0]!); let nearest = Infinity, fastest = 0;
  for (let j = 0; j < N; j++) { const k = (j + 1) % N, dx = now.x[k]! + (k ? 0 : 2 * Math.PI) - now.x[j]!, dy = now.y[k]! - now.y[j]!; nearest = Math.min(nearest, Math.hypot(dx, dy)); fastest = Math.max(fastest, Math.hypot(parts[0]!.x[k]! - parts[0]!.x[j]!, parts[0]!.y[k]! - parts[0]!.y[j]!) / Math.hypot(dx, dy)); }
  const dt = Math.min(0.01, 0.12 / fastest, Math.sqrt(nearest) * 0.05);
  if (dt < 0.0012 || rounds > 60) { console.log(`from ${time.toFixed(2)} on the lip is too thin for the points`); break; }
  for (const [n, part] of [[1, 0.5], [2, 0.5], [3, 1]] as const) { for (const k of KEYS) for (let j = 0; j < N; j++) middle[k][j] = now[k][j]! + parts[n - 1]![k][j]! * dt * part; smooth(middle.x, 1); smooth(middle.y, 0); smooth(middle.f, 0); flow(middle, parts[n]!); }
  for (const k of KEYS) for (let j = 0; j < N; j++) now[k][j]! += dt / 6 * (parts[0]![k][j]! + 2 * parts[1]![k][j]! + 2 * parts[2]![k][j]! + parts[3]![k][j]!);
  time += dt; smooth(now.x, 1); smooth(now.y, 0); smooth(now.f, 0);
}
console.log(`${frames.length} shapes until ${frames.at(-1)!.time.toFixed(2)}, energy ${first.toFixed(4)} at first`);

// --- the row is cut from trough to trough, so that the wave stands in its middle ---
const ease = (a: number, b: number, t: number) => { const s = Math.max(0, Math.min(1, (t - a) / (b - a))); return s * s * (3 - 2 * s); }, lowest = ({ y }: Shape) => y.reduce((best, one, j) => (one < y[best]! ? j : best), 0);
/** Water runs through the wave, so the trough lies at another point in every shape. */
const steady = frames.slice(-60), troughs = steady.map(lowest); for (let i = 1; i < troughs.length; i++) troughs[i]! -= Math.round((troughs[i]! - troughs[i - 1]!) / N) * N;
const middleOf = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length, t0 = middleOf(steady.map(({ time }) => time)), c0 = middleOf(troughs), drift = steady.reduce((sum, { time }, i) => sum + (time - t0) * (troughs[i]! - c0), 0) / steady.reduce((sum, { time }) => sum + (time - t0) ** 2, 0);
interface Cut { time: number; x: number[]; y: number[]; u: number[]; v: number[] }
const cut = (shape: Shape, from: number): Cut => { const read = (v: Row, grows: number) => Array.from({ length: N + 1 }, (_, i) => { const at = from + i, j = Math.floor(at), one = (k: number) => v[((k % N) + N) % N]! + Math.floor(k / N) * grows; return one(j) + (one(j + 1) - one(j)) * (at - j); }); return { time: shape.time, x: read(shape.x, 2 * Math.PI), y: read(shape.y, 0), u: read(shape.u, 0), v: read(shape.v, 0) }; };
const startOf = (time: number) => c0 + drift * (time - t0), end = frames.at(-1)!, base = startOf(end.time), last1 = cut(end, base), before = cut(frames.at(-6)!, base), since = last1.time - before.time;
/** The tip of the lip, and from there back into the hollow of the face. */
const topOf = ({ y }: Cut) => y.reduce((best, one, j) => (one > y[best]! ? j : best), 0), tipOf = (one: Cut) => { let j = topOf(one); while (j < N && one.x[j + 1]! >= one.x[j]!) j++; return j; }, hollow = (one: Cut) => { let j = tipOf(one); while (j < N && one.x[j + 1]! < one.x[j]!) j++; return one.x[j]!; };
const pace = (hollow(last1) - hollow(cut(frames.at(-6)!, startOf(frames.at(-6)!.time)))) / since, shapes = frames.filter(({ time }) => time > end.time - 1.3).map((one) => cut(one, startOf(one.time)));

// --- from here on the lip is a stream in free fall. New water keeps coming up the face, so the crest stays, and only the lip gets longer ---
const { x: X, y: Y } = last1, tip = tipOf(last1), inside = (() => { let j = tip; while (j < N && X[j + 1]! < X[j]!) j++; return j; })();
const crest = topOf(last1); let roof = tip; while (X[roof]! > X[inside]! + 0.16 * (X[tip]! - X[inside]!)) roof++;
const ahead = last1.u[tip]! - pace, age = (X[tip]! - X[crest]!) / ahead, /** It leaves the crest almost level. */ up = 0.05;
console.log(`the wave runs at ${pace.toFixed(3)}, its lip ${ahead.toFixed(3)} faster; crest ${crest}, tip ${tip}, roof ${roof}, inside ${inside}`);
const stream = (t: number): [number, number] => [X[crest]! + ahead * t, Y[crest]! + up * t - 0.5 * t * t], at = (from: number, to: number, q: number): [number, number] => { const p = from + (to - from) * q, k = Math.min(N - 1, Math.floor(p)); return [X[k]! + (X[k + 1]! - X[k]!) * (p - k), Y[k]! + (Y[k + 1]! - Y[k]!) * (p - k)]; };
let landed = false; for (let t = 0.02; t < 2.5 && !landed; t += 0.02) {
  const x = X.slice(), y = Y.slice(), stays = 1 - ease(0, 1.2, t);
  const outer = (q: number): [number, number] => { const [a, b] = stream(q * (age + t)), [c, d] = stream(q * age), [e, f] = at(crest, tip, q); return [a + (e - c) * stays, b + (f - d) * stays]; };
  // The under side keeps its distance from the upper one, but the longer the lip, the thinner.
  const thin = 1 - 0.55 * ease(0, 1.6, t), slant = (q: number, long: number) => Math.atan2(up - q * long, ahead);
  for (let j = crest; j <= tip; j++) [x[j], y[j]] = outer((j - crest) / (tip - crest));
  for (let j = tip + 1; j < roof; j++) { const q = (roof - j) / (roof - tip), [a, b] = outer(q), [c, d] = at(crest, tip, q), [e, f] = [X[j]!, Y[j]!], keep = 1 + (thin - 1) * ease(0, 0.6, q), turn = (slant(q, age + t) - slant(q, age)) * ease(0, 0.35, q), dx = (e - c) * keep, dy = (f - d) * keep; x[j] = a * 1 + dx * Math.cos(turn) - dy * Math.sin(turn); y[j] = b + dx * Math.sin(turn) + dy * Math.cos(turn); }
  const now: Cut = { ...last1, time: end.time + t, x: x.map((one) => one + pace * t), y }; shapes.push(now);
  let low = crest; for (let j = crest; j < roof; j++) if (y[j]! < y[low]!) low = j;
  for (let j = inside; j < N; j++) if (x[j]! <= x[low]! && x[j + 1]! >= x[low]! && y[j]! >= y[low]!) landed = true;
}
console.log(`the lip ${landed ? 'lands' : 'never lands'} at ${shapes.at(-1)!.time.toFixed(2)}`);
if (process.env.SHOW) {
  const { default: sharp } = await import('sharp'), wide = 1500, tall = 620, picks = [0, 0.15, 0.3, 0.45, 0.6, 0.7, 0.8, 0.9, 1].map((t) => shapes[Math.round(t * (shapes.length - 1))]!), at0 = hollow(last1) - pace * end.time;
  const lines = picks.map((one, n) => `<polyline points="${one.x.map((x, j) => `${((x - at0 - pace * one.time) * 330 + 800).toFixed(1)},${(tall * 0.6 - one.y[j]! * 330).toFixed(1)}`).join(' ')}" fill="none" stroke="hsl(${200 + n * 18} 80% ${30 + n * 3}%)" stroke-width="2"/>`);
  await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${tall}"><rect width="100%" height="100%" fill="white"/>${lines.join('')}</svg>`)).png().toFile(process.env.SHOW);
}

// --- what the game gets: every shape at the same points, measured in heights of the wave, from the deepest place of its face ---
const STAGES = 28, ALONG = 176, tall = Y[crest]! - Math.min(...Y), hold = hollow(last1) - pace * end.time, picked = Array.from({ length: STAGES }, (_, n) => shapes[Math.round(n / (STAGES - 1) * (shapes.length - 1))]!);
// The points are spread by how long each piece of the row gets on average, so the lip has enough of them when it is long.
const sums = [0]; for (let j = 0; j < N; j++) sums.push(sums[j]! + 0.004 + picked.reduce((sum, { x, y }) => sum + Math.hypot(x[j + 1]! - x[j]!, y[j + 1]! - y[j]!), 0) / STAGES);
const labels = Array.from({ length: ALONG }, (_, i) => { const want = i / (ALONG - 1) * sums[N]!; let j = 0; while (j < N - 1 && sums[j + 1]! < want) j++; return j + (want - sums[j]!) / (sums[j + 1]! - sums[j]!); });
const tipAt = labels.reduce((best, one, i) => (Math.abs(one - tip) < Math.abs(labels[best]! - tip) ? i : best), 0); labels[tipAt] = tip;
const out = new Int16Array(STAGES * ALONG * 4), pack = (value: number) => Math.round(Math.max(-3.99, Math.min(3.99, value)) * 8192);
picked.forEach(({ time, x, y }, n) => {
  const low = Math.min(...y), points = labels.map((label): [number, number] => { const j = Math.min(N - 1, Math.floor(label)), t = label - j, read = (v: number[]) => v[j]! + (v[j + 1]! - v[j]!) * t; return [(read(x) - hold - pace * time) / tall, (read(y) - low) / tall * 1.06 - 0.06]; });
  const way = [0]; for (let i = 1; i < ALONG; i++) way.push(way[i - 1]! + Math.hypot(points[i]![0] - points[i - 1]![0], points[i]![1] - points[i - 1]![1]));
  points.forEach(([a, b], i) => {
    // How much water lies behind a point: straight in from the surface until it comes out on the other side.
    const [c, d] = points[Math.max(0, i - 1)]!, [e, g] = points[Math.min(ALONG - 1, i + 1)]!, long = Math.hypot(e - c, g - d) || 1, nx = (g - d) / long, ny = -(e - c) / long; let thick = 1;
    for (let k = 0; k < ALONG - 1; k++) { if (Math.abs(k - i) < 3 && Math.abs(k + 1 - i) < 3) continue; const [p, q] = points[k]!, [r, s] = points[k + 1]!, under = nx * (s - q) - ny * (r - p); if (Math.abs(under) < 1e-9) continue; const far = ((p - a) * (s - q) - (q - b) * (r - p)) / under, on = ((p - a) * ny - (q - b) * nx) / under; if (far > 0.0005 && on >= 0 && on <= 1) thick = Math.min(thick, far); }
    if (i === tipAt && n > STAGES / 2) thick = 0; out.set([pack(a), pack(b), pack(thick), pack(Math.abs(way[i]! - way[tipAt]!))], (n * ALONG + i) * 4);
  });
});
writeFileSync('src/adapters/world/island/breaker.ts', `/** A wave that falls over, worked out by \`scripts/breaker.ts\`. Don't change it by hand. */
export const STAGES = ${STAGES}, ALONG = ${ALONG}, /** The point at the tip of the lip. */ TIP = ${tipAt};
/** For every stage and every point, in heights of the wave: how far ahead, how high, how thick the water is, how far to the tip. Whole numbers of two bytes, 8192 for one height. */
export const SHAPES = '${Buffer.from(out.buffer).toString('base64')}';
`);
console.log(`${STAGES} shapes with ${ALONG} points, tip at ${tipAt}, lands ${((shapes.at(-1)!.x[tip]! - hold - pace * shapes.at(-1)!.time) / tall).toFixed(2)} heights ahead`);
