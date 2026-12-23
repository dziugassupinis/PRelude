import { hills, mix, smooth } from './noise.ts';
import { wayBounds, type Bounds, type Spot } from './walk.ts';

/**
 * The mountain in numbers. The room stands on a ledge at height 0. The way climbs along a ridge: a
 * steep flank on the left, an abyss on the right, and at the end a summit with nothing above it.
 */
export const MOUNTAIN = {
  door: { x: 3, z: -134 }, /** Height of the summit. */ top: 21,
  /** Height of the clouds, once the storm lies below. */ clouds: -9,
} as const;

export const pathX = (z: number): number => { const t = smooth(-10, MOUNTAIN.door.z, z); return Math.sin(t * Math.PI * 1.5) * -5 * (1 - t) + MOUNTAIN.door.x * smooth(-76, MOUNTAIN.door.z + 8, z); };

/** `after` the avalanche the whole flank is gone, and the way runs along a free ridge. Nothing changes where the player can walk. */
export function groundAt(x: number, z: number, after = false): number {
  const d = x - pathX(Math.max(-150, Math.min(-3, z))), away = Math.abs(d), summit = Math.max(smooth(-70, -112 - away * 0.55, z), after ? smooth(7, 20, away) : 0), climb = mix(0, MOUNTAIN.top, smooth(-9, -120, z) * 0.55 + smooth(-40, -122, z) * 0.45);
  // Behind the room and behind the summit it goes down as well.
  const ends = -22 * smooth(8, 70, z) - 70 * smooth(-142, -230, z), fall = Math.max(0, away - 6) ** 1.22 * 0.62;
  const flank = (smooth(6.5, 26, away) * 4 + Math.max(0, away - 14) ** 1.12 * 0.255 + smooth(108, 142, away) * 44) * (1 - summit) - fall * summit, side = d < 0 ? flank : -fall * mix(0.85, 1, summit);
  // The slope of the avalanche is open and even. Everywhere else is rougher.
  const wild = smooth(9, 42, away), open = d < 0 && !after ? smooth(-18, -38, z) * (1 - smooth(-104, -132, z)) : 0, rock = (hills(x * 0.031 + 3, z * 0.031 - 8, 5) * 17 * wild + Math.abs(hills(x * 0.012, z * 0.02 + 3, 3)) * 34 * smooth(24, 90, away)) * (1 - 0.78 * open), near = smooth(2.6, 10, Math.hypot(x, z + 3.2));
  const drifts = hills(x * 0.07 + 1, z * 0.05, 4) * 1.15 * near * mix(0.4, 1, smooth(2, 9, away)), carved = hills(x * 0.5, z * 0.16 + 5, 3) * 0.11 * near;
  const height = climb + ends + side + rock + drifts + carved, beside = Math.max(Math.abs(x) - 2.9, -7 - z, z - 0.6), bed = smooth(3.2, 0, beside);
  const door = smooth(5.5, 1.6, Math.hypot(d, z - MOUNTAIN.door.z));
  return mix(mix(height, MOUNTAIN.top + 0.35, door), -0.17, bed);
}

/** The ridge is narrow, and nobody gets near its edge. */
export const mountainBounds = (pastDoor: () => boolean, door: Spot = MOUNTAIN.door): Bounds => wayBounds({ pathX, wide: (z) => mix(5.6, 4.2, smooth(-90, MOUNTAIN.door.z, z)) }, pastDoor, door);
export const mountainProgress = (z: number): number => Math.max(0, Math.min(1, (z + 3.2) / (MOUNTAIN.door.z + 3.2)));

export interface MountainWeather {
  /** 1 in the thick of the blizzard, 0 in still air. */ readonly snow: number; /** Metres per second. */ readonly wind: number;
  /** How thick the air is, per metre. */ readonly haze: number;
  /** 0 before the slope breaks, 1 when the avalanche reaches the way. */ readonly slide: number;
  /** 1 while everything is white. */ readonly white: number;
  /** 0 grey day inside the storm, 1 clear night above it. */ readonly night: number; readonly aurora: number;
}
/** Seconds of story: the wind drops, the slope breaks, the avalanche arrives. */
export const SLIDE = { lull: 15.5, breaks: 21.5, hits: 30.5 } as const;
/** Blizzard, a moment of calm, the avalanche, then stars. The story runs from 0 to 60 seconds. */
export function mountainWeather(story: number): MountainWeather {
  const { lull, breaks, hits } = SLIDE, calm = smooth(lull, lull + 4.5, story), after = smooth(hits + 1.2, hits + 7, story), night = smooth(hits - 0.1, hits + 0.7, story), slide = Math.max(0, Math.min(1, (story - breaks) / (hits - breaks))), white = smooth(hits - 1.1, hits, story) * (1 - smooth(hits + 1, hits + 5.5, story));
  return { snow: Math.max(1 - calm * 0.9, white) * (1 - after), wind: mix(mix(24, 4, calm) + 30 * white, 0.8, after), haze: mix(mix(0.095, 0.0042, calm) + 0.3 * smooth(hits - 0.8, hits, story), 0.00035, smooth(hits + 1, hits + 9, story)), slide, white, night, aurora: smooth(hits + 6, hits + 17, story) };
}
/** The legs hurry a little while the slope comes down. */
export const mountainHurry = (story: number): number => 0.75 * smooth(SLIDE.breaks + 1.5, SLIDE.breaks + 4, story) * (1 - smooth(SLIDE.hits, SLIDE.hits + 1.5, story));
