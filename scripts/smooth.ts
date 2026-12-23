/**
 * Lets a bot walk in real time and lists every stutter, with what the graphics card had to build in that moment.
 * AT=mountain,18,-44 begins at another moment. The large pictures of later worlds arrive during the walk, and are only counted.
 * node scripts/smooth.ts [start|island|storm|mountain|night|moon|sky|all]   Each part takes under a minute, `all` a whole walk. Run it alone.
 */
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const part = process.argv[2] ?? 'start', server = await createServer({ server: { port: 5232 }, logLevel: 'error' });
await server.listen();
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: { width: 1728, height: 1117 }, deviceScaleFactor: 2 });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log(m.text().slice(0, 400)); });
await page.addInitScript(() => {
  const labels: string[] = []; Object.assign(window, { labels });
  const kinds = window.GPUDevice?.prototype as unknown as Record<string, (...all: unknown[]) => unknown> | undefined;
  for (const name of ['createRenderPipeline', 'createRenderPipelineAsync', 'createComputePipeline', 'createComputePipelineAsync', 'createTexture']) { const real = kinds?.[name]; if (kinds && real) kinds[name] = function (this: unknown, ...all: unknown[]) { labels.push(`${name.replace('create', '')} ${(all[0] as { label?: string }).label ?? ''}`); return real.apply(this, all); }; }
});
const began = Date.now();
await page.goto(`${server.resolvedUrls!.local[0]}?fixed`);
await page.waitForSelector('body[data-ready]', { timeout: 45_000 });
const ready = Date.now() - began;
const said = await page.evaluate(async ([part, moment]) => {
  type Game = { world: { renderer: { backend: { device: GPUDevice } } }; touch(): void; bot(on: boolean): void; begin(): void; jump(chapter: string, story: number, z?: number): Promise<void>; visit: { within: string | null; stage: string; journey: { chapter: { id: string }; phase: string; time: number; story: number; door: number }; body: { z: number } } };
  const { game, labels } = window as unknown as { game: Game; labels: string[] }, { journey, body } = game.visit;
  const FROM: Record<string, [string, number, number?]> = { island: ['island', 0], storm: ['island', 40, -88], mountain: ['mountain', 0], night: ['mountain', 32, -72], moon: ['moon', 0], sky: ['moon', 34, -70] }, own = moment.split(','), from: [string, number, number?] | undefined = moment ? [own[0]!, Number(own[1]), Number(own[2])] : FROM[part]; if (from) await game.jump(...from);
  // The jump leaves a lot of work behind. A player never sees that, so it is finished first.
  await game.world.renderer.backend.device.queue.onSubmittedWorkDone(); await new Promise((done) => { setTimeout(done, 700); });
  /** Each part ends a little after the next one begins. */
  const past = (chapter: string, z: number) => journey.chapter.id === chapter && journey.phase === 'outside' && body.z < z, OVER: Record<string, () => boolean> = { start: () => past('island', -24), island: () => past('island', -100), storm: () => past('mountain', -12), mountain: () => past('mountain', -76), night: () => past('moon', -12), moon: () => past('moon', -74) };
  labels.length = 0; game.bot(true); game.begin(); let touched = 0;
  const frames: number[] = [], stalls: string[] = [], built: string[] = [], start = performance.now(); let last = start, late = 0;
  await new Promise<void>((done) => {
    const tick = () => {
      const now = performance.now(), took = now - last, where = `${journey.chapter.id} ${journey.phase} ${journey.time.toFixed(1)} s, z ${body.z.toFixed(0)}`, all = labels.splice(0), fresh = all.filter((one) => !one.startsWith('Texture')); late += all.length - fresh.length; last = now;
      // The bot alone would walk past the shell and leave the sky as it is.
      if (game.visit.within === 'shell' && !touched || game.visit.within === 'sky' && now - touched > 2200) { touched = now; game.touch(); }
      if (now - start > 400) { frames.push(took); if (took > 25) stalls.push(`${took.toFixed(0)} ms at ${where}${fresh.length ? ` (${fresh.length} built: ${[...new Set(fresh)].slice(0, 5).join(', ')})` : ''}`); else if (fresh.length) built.push(`${where}: ${fresh.length} ${fresh[0]}`); }
      const over = OVER[part]?.() ?? game.visit.stage === 'revealed';
      if (over || now - start > (part === 'all' ? 290_000 : 55_000)) done(); else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  const total = frames.reduce((a, b) => a + b, 0), at = [...frames].sort((a, b) => a - b), seconds = total / 1000, drawn = Number(document.body.dataset.fps);
  return { seconds: seconds.toFixed(0), drawn, slowest: at[Math.floor(at.length * 0.99)]!.toFixed(1), stalls, built, late };
}, [part, process.env.AT ?? ''] as const);
console.log(`${part}: ready after ${ready} ms, watched ${said.seconds} s, ${said.drawn} pictures a second, slowest 1% ${said.slowest} ms\nstutters: ${said.stalls.join('\n  ') || 'none'}\nbuilt without a stutter: ${said.built.slice(0, 12).join('\n  ') || 'nothing'}\npictures that arrived during the walk: ${said.late}`);
await browser.close(); await server.close();
