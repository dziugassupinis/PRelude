/** Sizes both the worker and the picture need to know. */
export const MAP = { size: 768, wide: 460, x: -230, z: -345 } as const;
export const GRID = { across: 300, along: 640 } as const;
/** The grid of the living shore. Its cells are narrow beside the way and get wider to both sides, so it reaches from cliff to cliff. */
export const SHORE = { across: 512, along: 1024, /** Metres: a cell in the middle, and how many cells it takes until they grow. */ cell: 0.15, bend: 130, /** Where it begins, and how long a cell is. */ near: -20, deep: 0.16 } as const;
export type LandId = 'island' | 'mountain' | 'moon';
/** Where the light comes from, for shadows that are worked out once. */
const from = (turn: number, rise: number) => { const a = turn * Math.PI / 180, e = rise * Math.PI / 180; return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)] as const; };
export const LIGHT = { mountain: from(-31, 26), moon: from(104, 12) } as const;
export interface Shape { readonly map: Float32Array; readonly position: Float32Array; readonly normal: Float32Array; readonly index: Uint32Array; /** 1 in the light, 0 in the shadow of a hill. */ readonly shade: Float32Array; /** Height of the ground under the living shore. Only the island has one. */ readonly bed: Float32Array }
/** Mountains far away, as a ring around the walk. */
export interface Ring { readonly position: Float32Array; readonly normal: Float32Array; readonly index: Uint32Array; readonly shade: Float32Array }
const ask = <T>(job: { land: LandId; after: boolean } | { peaks: true }): Promise<T> => new Promise((done, fail) => {
  const worker = new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<T>) => { done(data); worker.terminate(); };
  worker.onerror = (event) => fail(new Error(event.message));
  worker.postMessage(job);
});
/** `after`: the mountain once the avalanche is through. */
export const workOut = (land: LandId, after = false): Promise<Shape> => ask<Shape>({ land, after });
export const workOutPeaks = (): Promise<Ring> => ask<Ring>({ peaks: true });
