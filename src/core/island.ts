import { hills, mix, smooth } from './noise.ts';
import { wayBounds, type Bounds, type Spot } from './walk.ts';

/**
 * The island in numbers. The room stands at the start, its floor at height 0. The walk goes along
 * -z: down the beach, over the old shoreline and across the seabed to the door.
 */
export const ISLAND = {
  /** Height of the sea before it pulls back, and after. */ sea: -2.2, low: -8.6,
  shore: -44, door: { x: 5, z: -138 }, ship: { x: -23, z: -99 }, /** Left behind by the sea, a step beside the way. */ shell: { x: -1.75, z: -73 },
} as const;

/** The great wave: its height in metres, and where it comes from and stops, as z. */
export const WAVE = { height: 46, from: -430, to: -218 } as const;

/** The middle of the way, as x for every z. */
export const pathX = (z: number): number => { const t = smooth(-12, ISLAND.door.z, z); return Math.sin(t * Math.PI * 1.15) * -5.5 * (1 - t) + ISLAND.door.x * smooth(-70, ISLAND.door.z + 8, z); };

export function groundAt(x: number, z: number): number {
  // The beach falls to the shore, then the seabed falls more slowly to the door, then steeply away.
  const beach = mix(0, ISLAND.sea, smooth(-5, ISLAND.shore, z)), bed = mix(0, -5.2, smooth(ISLAND.shore + 6, ISLAND.door.z - 4, z)), deep = -26 * smooth(ISLAND.door.z - 14, ISLAND.door.z - 120, z);
  const inland = smooth(2, 60, z) * 9, away = Math.abs(x - pathX(z));
  // Both ends of the bay rise into dunes and headlands, so the eye stays in the middle.
  const sides = smooth(16, 75, away) * smooth(-95, -10, z) * (8 + 5 * hills(x * 0.02, z * 0.02, 3));
  const near = smooth(2.6, 9, Math.hypot(x, z + 3.2)), under = smooth(ISLAND.shore + 2, ISLAND.shore - 14, z);
  const dunes = hills(x * 0.045 + 4, z * 0.06, 4) * mix(1.1, 0.5, under) * near * mix(0.35, 1, smooth(3, 20, away)), ripples = hills(x * 0.23, z * 0.23 + 7, 3) * 0.34 * under * mix(0.45, 1, smooth(1.5, 6, away));
  const door = smooth(7, 2, Math.hypot(x - ISLAND.door.x, z - ISLAND.door.z)), height = beach + bed + deep + inland + sides + dunes + ripples;
  // A level bed for the room and for the walls that fall around it.
  const beside = Math.max(Math.abs(x) - 5.6, -9.8 - z, z - 6.4), bed0 = smooth(3.4, 0, beside);
  return mix(mix(height, ISLAND.sea - 5.2, door), -0.17, bed0);
}

/** The way is wide at the beach and narrower at the door. */
export const islandBounds = (pastDoor: () => boolean, door: Spot = ISLAND.door): Bounds => wayBounds({ pathX, wide: (z) => mix(17, 9, smooth(-90, ISLAND.door.z, z)) }, pastDoor, door);
export const islandProgress = (z: number): number => Math.max(0, Math.min(1, (z + 3.2) / (ISLAND.door.z + 3.2)));

export interface IslandWeather {
  /** Height of the sea. */ readonly sea: number; /** 0 fair, 1 full storm. */ readonly storm: number; readonly rain: number;
  /** Metres per second. */ readonly wind: number; /** 0 no wave, 1 towering over the door. */ readonly wave: number; /** Where it stands, as z. */ readonly waveAt: number; /** 0 a round swell, 1 its lip has fallen. */ readonly falls: number; /** 1 while thunder may strike. */ readonly thunder: number;
}
/** The directed weather: every value follows the story, which runs from 0 to 64 seconds. */
export function islandWeather(story: number): IslandWeather {
  const storm = smooth(12, 38, story);
  return { sea: mix(ISLAND.sea, ISLAND.low, smooth(12.5, 32, story)), storm, rain: smooth(24, 38, story), wind: mix(3.5, 24, smooth(10, 42, story)), wave: smooth(36, 64, story), waveAt: mix(WAVE.from, WAVE.to, smooth(36, 66, story)), falls: smooth(42, 66, story), thunder: smooth(26, 30, story) };
}
/** 0 while there is time, 1 when everyone would run: as soon as the wave stands over the horizon. */
export const islandHurry = (story: number): number => smooth(0.12, 0.4, islandWeather(story).wave);
