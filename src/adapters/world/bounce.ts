/**
 * Bounced light in the empty room, worked out once. The room is a plain box, so nothing blocks
 * anything and every patch of wall sees every other. Direct light comes from real lights; this is
 * only what the walls pass on.
 */
import { TUNING } from '../../core/tuning.ts';

type V = readonly [number, number, number];
export type Bounce = (position: V, normal: V) => { strip: V; door: V; orb: V };
interface Patch { p: V; n: V; area: number; albedo: V }
export const ORB_HOME: V = [0, 1.45, -3.9];
const WALL: V = [0.72, 0.68, 0.61], FLOOR: V = [0.32, 0.17, 0.085];

export function bakeBounce(): Bounce {
  const { half, length, height } = TUNING.room, { width, height: tall } = TUNING.door, patches: Patch[] = [], step = 0.3;
  const face = (o: V, u: V, v: V, w: number, h: number, n: V, albedo: V) => {
    const nu = Math.round(w / step), nv = Math.round(h / step);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = (i + 0.5) / nu * w, b = (j + 0.5) / nv * h; patches.push({ p: [o[0] + u[0] * a + v[0] * b, o[1] + u[1] * a + v[1] * b, o[2] + u[2] * a + v[2] * b], n, area: w * h / nu / nv, albedo }); }
  };
  const x: V = [1, 0, 0], y: V = [0, 1, 0], z: V = [0, 0, 1], w = half * 2;
  face([-half, 0, -length], x, z, w, length, y, FLOOR); face([-half, height, -length], x, z, w, length, [0, -1, 0], WALL);
  face([-half, 0, -length], z, y, length, height, x, WALL); face([half, 0, -length], z, y, length, height, [-1, 0, 0], WALL);
  face([-half, 0, -length], x, y, w, height, z, WALL); face([-half, 0, 0], x, y, w, height, [0, 0, -1], WALL);

  /** Light from a small flat lamp or patch at `q` facing `m`, arriving at `p` facing `n`. */
  const passes = (p: V, n: V, q: V, m: V, area: number): number => {
    const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], d2 = dx * dx + dy * dy + dz * dz + 1e-6, a = dx * n[0] + dy * n[1] + dz * n[2], b = -(dx * m[0] + dy * m[1] + dz * m[2]);
    return a > 0 && b > 0 ? (a * b / d2) * area / (Math.PI * d2 + area) : 0;
  };
  const lamp = (y0: number, y1: number) => (p: V, n: V): number => { let sum = 0; const rows = y1 - y0 > 0.5 ? 6 : 1; for (let i = 0; i < 4; i++) for (let j = 0; j < rows; j++) sum += passes(p, n, [((i + 0.5) / 4 - 0.5) * width, y0 + (y1 - y0) * (j + 0.5) / rows, -length], z, width / 4 * (y1 - y0) / rows); return sum; };
  const orb = (p: V, n: V): number => { const dx = ORB_HOME[0] - p[0], dy = ORB_HOME[1] - p[1], dz = ORB_HOME[2] - p[2], d2 = dx * dx + dy * dy + dz * dz + 0.01; return Math.max(0, dx * n[0] + dy * n[1] + dz * n[2]) / Math.sqrt(d2) / d2 / Math.PI; };
  const count = patches.length, form = new Float32Array(count * count);
  for (let i = 0; i < count; i++) for (let j = 0; j < count; j++) if (i !== j) form[i * count + j] = passes(patches[i]!.p, patches[i]!.n, patches[j]!.p, patches[j]!.n, patches[j]!.area);

  const solved = [lamp(0, 0.05), lamp(0, tall), orb].map((direct) => {
    const first = patches.map(({ p, n }) => direct(p, n)), sent = new Float32Array(count * 3);
    for (let c = 0; c < 3; c++) {
      let now = Float32Array.from(first, (value, i) => value * patches[i]!.albedo[c]!);
      const total = now.slice();
      for (let bounce = 0; bounce < 5; bounce++) { const after = new Float32Array(count); for (let i = 0; i < count; i++) { let sum = 0; const row = i * count; for (let j = 0; j < count; j++) sum += form[row + j]! * now[j]!; after[i] = sum * patches[i]!.albedo[c]!; total[i]! += after[i]!; } now = after; }
      for (let i = 0; i < count; i++) sent[i * 3 + c] = total[i]!;
    }
    return sent;
  });
  return (position, normal) => {
    const out = [[0, 0, 0], [0, 0, 0], [0, 0, 0]] as [number, number, number][];
    for (let j = 0; j < count; j++) { const { p, n, area } = patches[j]!, f = passes(position, normal, p, n, area); if (f > 0) for (let l = 0; l < 3; l++) for (let c = 0; c < 3; c++) out[l]![c]! += f * solved[l]![j * 3 + c]!; }
    return { strip: out[0]!, door: out[1]!, orb: out[2]! };
  };
}
