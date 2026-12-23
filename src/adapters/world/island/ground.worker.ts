/** Works out the shape of the island beside the game, so the walk through the first room stays smooth. */
import { groundAt, pathX } from '../../../core/island.ts';
import { mix } from '../../../core/noise.ts';
import { GRID, MAP } from './shape.ts';

const map = new Float32Array(MAP.size ** 2);
for (let j = 0; j < MAP.size; j++) for (let i = 0; i < MAP.size; i++) map[j * MAP.size + i] = groundAt(MAP.x + (i + 0.5) / MAP.size * MAP.wide, MAP.z + (j + 0.5) / MAP.size * MAP.wide);

const { across, along } = GRID, position = new Float32Array((across + 1) * (along + 1) * 3), normal = new Float32Array(position.length), index = new Uint32Array(across * along * 6);
/** Points lie close together beside the way and far apart at the edges. */
const spread = (t: number) => Math.sign(t) * (Math.abs(t) * 34 + Math.abs(t) ** 3.4 * 330);
for (let j = 0, at = 0; j <= along; j++) for (let i = 0; i <= across; i++, at += 3) {
  const v = j / along, z = v < 0.12 ? mix(150, 6, (v / 0.12) ** 0.55) : v < 0.86 ? mix(6, -160, (v - 0.12) / 0.74) : mix(-160, -420, ((v - 0.86) / 0.14) ** 1.7), x = pathX(Math.max(-138, Math.min(-3, z))) + spread(i / across * 2 - 1), e = 0.22;
  const y = groundAt(x, z), dx = groundAt(x + e, z) - groundAt(x - e, z), dz = groundAt(x, z + e) - groundAt(x, z - e), size = Math.hypot(dx, 2 * e, dz);
  position.set([x, y, z], at); normal.set([-dx / size, 2 * e / size, -dz / size], at);
}
for (let j = 0, at = 0; j < along; j++) for (let i = 0; i < across; i++, at += 6) { const a = j * (across + 1) + i, b = a + 1, c = a + across + 1, d = c + 1; index.set([a, b, d, a, d, c], at); }
postMessage({ map, position, normal, index }, { transfer: [map.buffer, position.buffer, normal.buffer, index.buffer] });
