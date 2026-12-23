import { hills, mix, smooth } from './noise.ts';
import { wayBounds, type Bounds, type Spot } from './walk.ts';

/** The moon in numbers: a grey plain full of craters, so small that one sees it bend. The way leads along the rim of the largest one. */
export const MOON = { door: { x: -4, z: -144 }, /** Metres from the middle of this little world to its ground. */ radius: 1500, middle: -72 } as const;

/** Place, radius and depth of each crater. The first is the one the jellyfish live in. */
export const CRATERS: readonly (readonly [number, number, number, number])[] = [
  [-52, -78, 38, 11], [44, -52, 22, 5.5], [58, -118, 31, 8], [-34, -150, 17, 4.2], [30, -170, 24, 6], [-70, -10, 26, 6], [40, 6, 19, 4.5], [-22, 26, 15, 3.4], [96, -78, 36, 9], [-120, -120, 44, 11], [10, -236, 40, 9], [-60, -230, 36, 9], [110, -190, 48, 12],
  [13, -30, 4.2, 1], [-11, -26, 2.6, 0.7], [16, -76, 5.5, 1.2], [9, -64, 1.7, 0.42], [-9.5, -118, 4.6, 1.1], [13, -102, 3.1, 0.8], [8, -128, 2.2, 0.55], [-16, -134, 2.6, 0.6], [6, -46, 1.2, 0.3], [-6.5, -52, 1.6, 0.36], [19, -12, 3.4, 0.8], [-15, -8, 2.4, 0.6], [24, -92, 7, 1.6], [2, -160, 6, 1.4],
];
export const pathX = (z: number): number => { const t = smooth(-12, MOON.door.z, z); return Math.sin(t * Math.PI * 1.2) * 5.5 * (1 - t) + MOON.door.x * smooth(-84, MOON.door.z + 8, z); };

export function groundAt(x: number, z: number): number {
  let height = hills(x * 0.012 + 9, z * 0.012, 3) * 7 * smooth(8, 60, Math.abs(x - pathX(z))) + hills(x * 0.05, z * 0.05 + 3, 4) * 0.9 * smooth(2.6, 12, Math.hypot(x, z + 3.2));
  for (const [cx, cz, r, deep] of CRATERS) {
    const dx = x - cx, dz = z - cz, far2 = dx * dx + dz * dz; if (far2 > r * r * 6.3) continue;
    // Old rims are never quite round.
    const u = Math.sqrt(far2) / r * (1 + 0.07 * hills(cx + dx / r * 1.3, cz + dz / r * 1.3, 2)), bowl = u < 1 ? (u ** 2.4 - 1) * deep : 0, rim = deep * 0.2 * (u < 1 ? smooth(0.62, 1, u) : Math.max(0, 1 - (u - 1) / 1.45) ** 3);
    height += bowl + rim;
  }
  height -= (x * x + (z - MOON.middle) ** 2) / (2 * MOON.radius);
  const beside = Math.max(Math.abs(x) - 2.9, -7 - z, z - 0.6), bed = smooth(3.4, 0, beside), door = smooth(6, 1.8, Math.hypot(x - MOON.door.x, z - MOON.door.z));
  return mix(mix(height, -2.1, door), -0.17, bed);
}
export const moonBounds = (pastDoor: () => boolean, door: Spot = MOON.door): Bounds => wayBounds({ pathX, wide: (z) => mix(9, 5.5, smooth(-90, MOON.door.z, z)) }, pastDoor, door);
export const moonProgress = (z: number): number => Math.max(0, Math.min(1, (z + 3.2) / (MOON.door.z + 3.2)));

export interface MoonSky {
  /** 0 below the horizon, 1 high above it. */ readonly saturn: number;
  /** How many jellyfish are awake. */ readonly jellies: number;
  /** How far the squids are on their way across the sky. */ readonly squids: number;
  /** How far the jellyfish have lined up along the way. */ readonly path: number;
}
/** The sky wakes up while the player walks. The story runs from 0 to 64 seconds. */
export const moonSky = (story: number): MoonSky => ({ saturn: smooth(2, 40, story), jellies: smooth(7, 30, story), squids: Math.max(0, Math.min(1, (story - 17) / 43)), path: smooth(33, 55, story) });
