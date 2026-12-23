/** Works out the shape of the ground beside the game, so the spinner keeps turning. */
import { LANDS } from '../../../core/lands.ts';
import { MOUNTAIN, groundAt as ridgeAt } from '../../../core/mountain.ts';
import { mix, noise, smooth } from '../../../core/noise.ts';
import { GRID, LIGHT, MAP, SHORE, type LandId } from './shape.ts';

/** Every triangle of a grid. With `points`, each square is folded along the diagonal that is more level, so a ridge that runs across the grid stays a line. */
function weave(across: number, along: number, points?: Float32Array): Uint32Array { const index = new Uint32Array(across * along * 6); for (let j = 0, at = 0; j < along; j++) for (let i = 0; i < across; i++, at += 6) { const a = j * (across + 1) + i, b = a + 1, c = a + across + 1, d = c + 1; if (points && Math.abs(points[a * 3 + 1]! - points[d * 3 + 1]!) > Math.abs(points[b * 3 + 1]! - points[c * 3 + 1]!)) index.set([a, b, c, b, d, c], at); else index.set([a, b, d, a, d, c], at); } return index; }
/** How much light reaches a point past the hills between it and the lamp. Soft at the edges. */
function lit(height: (x: number, z: number) => number, x: number, y: number, z: number, [lx, ly, lz]: readonly [number, number, number], start: number, grow: number, steps: number): number { let open = 1, t = start; for (let i = 0; i < steps; i++, t = t * grow + start * 0.3) open = Math.min(open, 0.5 + (y + ly * t - height(x + lx * t, z + lz * t)) / t * 26); return Math.max(0, open); }

function land(id: LandId, after: boolean): void {
  const { pathX, door } = LANDS[id]!, groundAt = after ? (x: number, z: number) => ridgeAt(x, z, true) : LANDS[id]!.groundAt, map = new Float32Array(MAP.size ** 2);
  for (let j = 0; j < MAP.size; j++) for (let i = 0; i < MAP.size; i++) map[j * MAP.size + i] = groundAt(MAP.x + (i + 0.5) / MAP.size * MAP.wide, MAP.z + (j + 0.5) / MAP.size * MAP.wide);
  const read = (x: number, z: number): number => { const u = (x - MAP.x) / MAP.wide * MAP.size - 0.5, v = (z - MAP.z) / MAP.wide * MAP.size - 0.5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= MAP.size - 1 || j >= MAP.size - 1) return -1e3; const a = u - i, b = v - j, at = j * MAP.size + i; return mix(mix(map[at]!, map[at + 1]!, a), mix(map[at + MAP.size]!, map[at + MAP.size + 1]!, a), b); };

  const { across, along } = GRID, position = new Float32Array((across + 1) * (along + 1) * 3), normal = new Float32Array(position.length), shade = new Float32Array(position.length / 3).fill(1), light = id === 'island' ? null : LIGHT[id], end = door.z + 1;
  /** Points lie close together beside the way and far apart at the edges. */
  const spread = (t: number) => Math.sign(t) * (Math.abs(t) * 34 + Math.abs(t) ** 3.4 * 330);
  for (let j = 0, at = 0; j <= along; j++) for (let i = 0; i <= across; i++, at += 3) {
    const v = j / along, z = v < 0.12 ? mix(150, 6, (v / 0.12) ** 0.55) : v < 0.86 ? mix(6, -160, (v - 0.12) / 0.74) : mix(-160, -420, ((v - 0.86) / 0.14) ** 1.7), x = pathX(Math.max(end, Math.min(-3, z))) + spread(i / across * 2 - 1), e = 0.22;
    const y = groundAt(x, z), dx = groundAt(x + e, z) - groundAt(x - e, z), dz = groundAt(x, z + e) - groundAt(x, z - e), size = Math.hypot(dx, 2 * e, dz);
    position.set([x, y, z], at); normal.set([-dx / size, 2 * e / size, -dz / size], at);
    if (light) shade[at / 3] = lit(read, x, y, z, light, 1.2, 1.09, 34);
  }
  const bed = new Float32Array(id === 'island' ? SHORE.across * SHORE.along : 0); if (bed.length) for (let j = 0, at = 0; j < SHORE.along; j++) for (let i = 0; i < SHORE.across; i++, at++) bed[at] = groundAt(SHORE.cell * SHORE.bend * Math.sinh((i + 0.5 - SHORE.across / 2) / SHORE.bend), SHORE.near - (j + 0.5) * SHORE.deep);
  const index = weave(across, along); postMessage({ map, position, normal, index, shade, bed }, { transfer: [map.buffer, position.buffer, normal.buffer, index.buffer, shade.buffer, bed.buffer] });
}

/** Sharp ridges that branch: folded noise, where each finer layer only shows on the ridges of the one before. The finest are rounder, because the grid would cut them into teeth. */
function crests(ax: number, az: number): number { const x = ax + 0.55 * noise(ax * 1.3 + 7, az * 1.3) + 0.16 * noise(ax * 4.1, az * 4.1 + 3), z = az + 0.55 * noise(ax * 1.3, az * 1.3 + 13) + 0.16 * noise(ax * 4.1 + 9, az * 4.1); let sum = 0, size = 0.5, weight = 1, scale = 1; for (let i = 0; i < 6; i++) { const n = (1.09 - Math.sqrt(noise(x * scale + i * 11.7, z * scale - i * 5.3) ** 2 + 0.008 + i * i * 0.0034)) ** 2 * weight; weight = Math.min(1, n * 1.9); sum += n * size; size *= 0.5; scale *= 2.07; } return sum; }
function peaks(): void {
  const across = 1200, along = 360, position = new Float32Array((across + 1) * (along + 1) * 3), normal = new Float32Array(position.length), shade = new Float32Array(position.length / 3);
  const high = (x: number, z: number) => { const r = Math.hypot(x, z + 70), turn = Math.atan2(x, -(z + 70)); return MOUNTAIN.clouds - 190 + smooth(620, 1500, r) * (70 + 900 * crests(x / 2300 + 2.4, z / 2300 - 1.1) ** 2.1 * (0.62 + 0.75 * noise(turn * 1.15 + 4, 0.5) ** 2 + 0.3 * noise(turn * 2.6, 3.5)) * (0.8 + 0.6 * smooth(1300, 4200, r))) - 260 * smooth(4300, 5600, r); };
  for (let j = 0, at = 0; j <= along; j++) for (let i = 0; i <= across; i++, at += 3) {
    const turn = i / across * Math.PI * 2, r = 640 + 4800 * (j / along) ** 1.35, x = Math.sin(turn) * r, z = -Math.cos(turn) * r - 70, y = high(x, z), e = 3 + r * 0.0022, dx = high(x + e, z) - high(x - e, z), dz = high(x, z + e) - high(x, z - e), size = Math.hypot(dx, 2 * e, dz);
    position.set([x, y, z], at); normal.set([-dx / size, 2 * e / size, -dz / size], at); shade[at / 3] = y < MOUNTAIN.clouds - 60 ? 0 : lit(high, x, y, z, LIGHT.mountain, 22, 1.25, 9);
  }
  const index = weave(across, along, position); postMessage({ position, normal, index, shade }, { transfer: [position.buffer, normal.buffer, index.buffer, shade.buffer] });
}
addEventListener('message', ({ data }: MessageEvent<{ land: LandId; after: boolean } | { peaks: true }>) => { if ('land' in data) land(data.land, data.after); else peaks(); });
