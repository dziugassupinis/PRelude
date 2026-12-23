/**
 * What the graphics card needs for a picture in each part of the walk, by its own clock (`GPUTimer` of three.js).
 * node scripts/cost.ts [width] [height] [dpr]   ONLY=wave,night measures some of them. Run it alone.
 * AGAINST=<folder> measures an older copy of the game too, right before and right after this one, because a warm card is faster than a cold one.
 * SCALE=0.6 measures the picture and the simulations as a slower computer gets them.
 * 60 pictures a second leave 16.7 ms for each. The card may take LIMIT, so the browser and the rest of the computer have room too.
 */
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const LIMIT = 10, [, , width = '1728', height = '1117', dpr = '2'] = process.argv, only = process.env.ONLY?.split(',') ?? [], against = process.env.AGAINST;
const MOMENTS: [name: string, chapter: string, story: number, z?: number, yaw?: number][] = [['room', 'room', 0, -1.1], ['evening', 'island', 3, -8], ['tracks', 'island', 8, -22], ['shore', 'island', 15, -34], ['receding', 'island', 28, -60], ['still', 'island', 34, -72], ['storm', 'island', 44, -90, 0.3], ['wave', 'island', 62, -125], ['blizzard', 'mountain', 8, -20], ['slide', 'mountain', 28.9, -60], ['hit', 'mountain', 29.8, -62], ['trail', 'mountain', 50, -92], ['night', 'mountain', 54, -112], ['lights', 'mountain', 54, -112], ['drift', 'moon', 0, -3], ['squids', 'moon', 32, -56], ['avenue', 'moon', 58, -112]];
const wanted = MOMENTS.filter(([name]) => !only.length || only.includes(name));
for (const name of only) if (!MOMENTS.some(([known]) => known === name)) throw new Error(`No moment is called ${name}. There are ${MOMENTS.map(([known]) => known).join(', ')}.`);
interface Row { readonly name: string; readonly card: number; readonly worst: number; readonly processor: number }

const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--use-angle=metal', '--disable-frame-rate-limit', '--disable-gpu-vsync'] });
/** One copy of the game, measured from start to end. */
async function measure(root: string, port: number, rounds: number): Promise<Row[]> {
  const server = await createServer({ root, configFile: resolve(root, 'vite.config.ts'), server: { port }, logLevel: 'error' }); await server.listen();
  const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) }, deviceScaleFactor: Number(dpr) });
  page.on('pageerror', (e) => console.log('[pageerror]', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); });
  await page.goto(`${server.resolvedUrls!.local[0]}?fixed`); await page.waitForSelector('body[data-ready]', { timeout: 45_000 });
  const rows = await page.evaluate(async ({ moments, rounds, scale }) => {
    type Timer = { begin(): void; end(): Promise<{ delta: number } | null> };
    type Game = { touch(): void; begin(): void; press(key: string, down: boolean): void; visit: { body: { yaw: number; pitch: number; vx: number; vz: number } }; hold(on: boolean): void; advance(dt: number): void; jump(chapter: string, story: number, z?: number, yaw?: number, pitch?: number): Promise<void>; world: { scale: number; lighten?(): void; render(): void; renderer: { backend: { device: { queue: { onSubmittedWorkDone(): Promise<void> } } } } } };
    const { game } = window as unknown as { game: Game }, { queue } = game.world.renderer.backend.device, path = '/node_modules/three/src/renderers/common/GPUTimer.js';
    const { default: GPUTimer } = await import(/* @vite-ignore */ path) as { default: new (renderer: unknown) => Timer }, timer = new GPUTimer(game.world.renderer);
    if (scale) { game.world.scale = scale; game.world.lighten?.(); }
    const out: Row[] = [], next = () => new Promise(requestAnimationFrame);
    for (const [name, chapter, story, z, yaw] of moments) {
      await game.jump(chapter, story, z, yaw ?? 0); if (['still', 'lights'].includes(name)) game.touch();
      game.hold(true);
      // Footprints cost the most for someone who turns around and looks down at them.
      if (['tracks', 'trail'].includes(name)) { game.begin(); game.press('KeyW', true); for (let i = 0; i < 150; i++) game.advance(1 / 60); game.press('KeyW', false); Object.assign(game.visit.body, { yaw: 3, pitch: -0.75, vx: 0, vz: 0 }); }
      const card: Promise<{ delta: number } | null>[] = [], work: number[] = [];
      // The first pictures after a jump are always slow: the card has to wake up. They don't count.
      for (let i = -45; i < rounds; i++) {
        const t = performance.now(); if (i >= 0) timer.begin(); game.advance(1 / 60); game.world.render(); if (i >= 0) { card.push(timer.end()); work.push(performance.now() - t); }
        await queue.onSubmittedWorkDone(); await next();
      }
      game.hold(false);
      const times = (await Promise.all(card)).map((one) => { if (!one) throw new Error('This browser has no clock for the graphics card.'); return one.delta; }).sort((a, b) => a - b); work.sort((a, b) => a - b);
      out.push({ name, card: times[times.length >> 1]!, worst: times[Math.floor(times.length * 0.95)]!, processor: work[work.length >> 1]! });
    }
    return out;
  }, { moments: wanted, rounds, scale: Number(process.env.SCALE ?? 0) });
  await page.close(); await server.close(); return rows;
}

const ms = (value: number) => value.toFixed(1).padStart(5);
if (against) {
  const root = resolve(against), first = await measure(root, 5236, 60), now = await measure(process.cwd(), 5231, 60), last = await measure(root, 5236, 60);
  console.log(`${width} x ${height} at ${dpr}, in ms on the graphics card\n${'moment'.padEnd(10)}  before  now  before again`);
  for (const [i, { name, card }] of now.entries()) console.log(`${name.padEnd(10)} ${ms(first[i]!.card)} ${ms(card)} ${ms(last[i]!.card)}   ${card > LIMIT ? 'TOO MUCH' : `${(card - (first[i]!.card + last[i]!.card) / 2 >= 0 ? '+' : '')}${(card - (first[i]!.card + last[i]!.card) / 2).toFixed(2)}`}`);
} else {
  const rows = await measure(process.cwd(), 5231, 90);
  console.log(`${width} x ${height} at ${dpr}. The card may take ${LIMIT} ms.`);
  for (const { name, card, worst, processor } of rows) console.log(`${name.padEnd(10)} card ${ms(card)} ms, 5% take more than ${ms(worst)} ms, processor ${ms(processor)} ms${card > LIMIT ? '   TOO MUCH' : ''}`);
  if (rows.some(({ card }) => card > LIMIT)) process.exitCode = 1;
}
await browser.close();
