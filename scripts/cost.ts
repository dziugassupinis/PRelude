/**
 * What a picture really costs in each part of the walk, without the screen's speed limit hiding it.
 * node scripts/cost.ts [width] [height] [dpr] ONLY=wave,night measures some of them. Run it alone.
 * 60 pictures a second leave 16.7 ms for each. Stay under 13, so the rest of the computer has room too.
 */
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [, , width = '1728', height = '1117', dpr = '2'] = process.argv, server = await createServer({ server: { port: 5231 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) }, deviceScaleFactor: Number(dpr) });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`${server.resolvedUrls!.local[0]}?fixed`);
await page.waitForSelector('body[data-ready]', { timeout: 45_000 });
const rows = await page.evaluate(async (only) => {
  type Game = { touch(): void; hold(on: boolean): void; advance(dt: number): void; jump(chapter: string, story: number, z?: number, yaw?: number, pitch?: number): Promise<void>; world: { scale: number; render(): void; renderer: { backend: { device: { queue: { onSubmittedWorkDone(): Promise<void> } } } } } };
  const { game } = window as unknown as { game: Game }, { queue } = game.world.renderer.backend.device, out: string[] = [];
  const measure = async (name: string) => {
    game.hold(true); await queue.onSubmittedWorkDone();
    const work: number[] = [], count = 90; for (let i = 0; i < 12; i++) { game.advance(1 / 60); game.world.render(); await new Promise(requestAnimationFrame); } await queue.onSubmittedWorkDone();
    const began = performance.now();
    // One picture after another, each finished before the next begins, so nothing hides in a queue.
    for (let i = 0; i < count; i++) { const t = performance.now(); game.advance(1 / 60); game.world.render(); work.push(performance.now() - t); await queue.onSubmittedWorkDone(); await new Promise(requestAnimationFrame); }
    const each = (performance.now() - began) / count; work.sort((a, b) => a - b);
    out.push(`${name.padEnd(10)} ${each.toFixed(1).padStart(5)} ms per picture, of which processor ${work[count >> 1]!.toFixed(1)} ms, slowest ${work.at(-1)!.toFixed(1)} ms`);
    game.hold(false);
  };
  const MOMENTS: [string, string, number, number?, number?][] = [['room', 'room', 0, -1.1], ['evening', 'island', 3, -8], ['shore', 'island', 15, -34], ['receding', 'island', 28, -60], ['still', 'island', 34, -72], ['storm', 'island', 44, -90, 0.3], ['wave', 'island', 62, -125], ['blizzard', 'mountain', 8, -20], ['slide', 'mountain', 28.9, -60], ['night', 'mountain', 54, -112], ['lights', 'mountain', 54, -112], ['drift', 'moon', 0, -3], ['squids', 'moon', 32, -56], ['avenue', 'moon', 58, -112]];
  for (const [name, chapter, story, z, yaw] of MOMENTS) if (!only || only.split(',').includes(name)) { await game.jump(chapter, story, z, yaw ?? 0); if (['still', 'lights'].includes(name)) game.touch(); await measure(name); }
  return out;
}, process.env.ONLY ?? '');
console.log(`${width} x ${height} at ${dpr}\n${rows.join('\n')}`);
await browser.close(); await server.close();
