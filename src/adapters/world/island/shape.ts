/** Sizes both the worker and the picture need to know. */
export const MAP = { size: 768, wide: 460, x: -230, z: -345 } as const;
export const GRID = { across: 300, along: 640 } as const;
export interface Shape { readonly map: Float32Array; readonly position: Float32Array; readonly normal: Float32Array; readonly index: Uint32Array }
export const workOut = (): Promise<Shape> => new Promise((done, fail) => {
  const worker = new Worker(new URL('./ground.worker.ts', import.meta.url), { type: 'module' });
  worker.onmessage = ({ data }: MessageEvent<Shape>) => { done(data); worker.terminate(); };
  worker.onerror = (event) => fail(new Error(event.message));
});
