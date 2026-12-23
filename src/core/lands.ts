import type { ChapterId } from './chapters.ts';
import * as island from './island.ts';
import * as moon from './moon.ts';
import * as mountain from './mountain.ts';
import type { Spot } from './walk.ts';

/** What the rules have to know about a world outdoors. */
export interface Land {
  readonly door: Spot; /** The middle of the way, as x for every z. */ pathX(z: number): number; groundAt(x: number, z: number): number;
  /** 0 while there is time, 1 when everyone would run. */ hurry(story: number): number;
}
export const LANDS: Partial<Record<ChapterId, Land>> = {
  island: { door: island.ISLAND.door, pathX: island.pathX, groundAt: island.groundAt, hurry: island.islandHurry },
  mountain: { door: mountain.MOUNTAIN.door, pathX: mountain.pathX, groundAt: mountain.groundAt, hurry: mountain.mountainHurry },
  moon: { door: moon.MOON.door, pathX: moon.pathX, groundAt: moon.groundAt, hurry: () => 0 },
};
