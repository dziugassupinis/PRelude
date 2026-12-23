/**
 * Pictures of moments in the walk: node scripts/look.ts name[=code] ...
 * `code` runs in the page first, with `game` at hand. Uses the server on PORT, or starts its own.
 * INTO=before-weather puts them into a folder of their own in shots/.
 */
import { mkdirSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const MOMENTS: Record<string, string> = {
  title: '', room: `game.begin(); game.screen.title('gone')`,
  blizzard: `await game.jump('mountain', 6, -20)`, lull: `await game.jump('mountain', 20.5, -52, 0.5, 0.1)`, slide: `await game.jump('mountain', 26, -58, 0.7, 0.08)`, hit: `await game.jump('mountain', 29.4, -62, 0.6, 0.08)`, clearing: `await game.jump('mountain', 35, -72, 0.2, 0.05)`, night: `await game.jump('mountain', 50, -92, 0.1, 0.06)`, lights: `game.begin(); await game.jump('mountain', 54, -104, 0.25, 0.22); game.touch(); game.hold(true); game.forward(1.1)`, summit: `await game.jump('mountain', 58, -122, 0.1, 0.05)`,
  drift: `await game.jump('moon', 0, -2.6); game.visit.journey.time = 0; game.hold(true); game.forward(6.5)`, saturn: `await game.jump('moon', 22, -38, 0, 0.12)`, squid: `await game.jump('moon', 33, -56, 0, 0.3)`, jellies: `await game.jump('moon', 38, -78, 0.9, 0.05)`, avenue: `await game.jump('moon', 58, -108, 0, 0.08)`, last: `await game.jump('moon', 64, -132, 0, 0.12)`,
  evening: `await game.jump('island', 3, -11, 0.05)`, shore: `await game.jump('island', 15, -34)`, coming: `await game.jump('island', 17, -30)`, receding: `await game.jump('island', 28, -46)`, shell: `game.begin(); await game.jump('island', 34, -69.4, 0, -0.35)`, still: `game.begin(); await game.jump('island', 34, -71, 0, 0.02); game.touch()`, wreck: `await game.jump('island', 40, -76, 0.6, 0.06)`, storm: `await game.jump('island', 44, -90, 0.3)`, wave: `await game.jump('island', 58, -118, 0.02, 0.06)`, late: `await game.jump('island', 62, -125)`,
};
const wanted = process.argv.slice(2), size = { width: Number(process.env.W ?? 1440), height: Number(process.env.H ?? 810) };
for (const one of wanted) if (!one.includes('=') && !(one in MOMENTS)) throw new Error(`No moment is called ${one}. There are ${Object.keys(MOMENTS).join(', ')}.`);
const server = process.env.PORT ? null : await createServer({ server: { port: Number(process.env.OWN ?? 5240) }, logLevel: 'error' });
await server?.listen();
const folder = `shots/${process.env.INTO ?? ''}`.replace(/\/$/, ''); mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--use-angle=metal'] });
const page = await browser.newPage({ viewport: size, deviceScaleFactor: Number(process.env.DPR ?? 1) }), said = new Set<string>();
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') said.add(`[${m.type()}] ${m.text().slice(0, 1400)}`); });
page.on('pageerror', (e) => said.add(`[pageerror] ${e.message} ${e.stack?.slice(0, 700)}`));
await page.goto(`${server?.resolvedUrls!.local[0] ?? `http://localhost:${process.env.PORT}/`}?fixed&${process.env.EXTRA ?? ''}#https://github.com/main-org/payments-api/pull/482`);
await page.waitForSelector('body[data-ready], body[data-plain]', { timeout: 45_000 }).catch(() => said.add('never got ready'));
for (const one of wanted) {
  const cut = one.indexOf('='), name = cut < 0 ? one : one.slice(0, cut), code = cut < 0 ? MOMENTS[name] ?? '' : one.slice(cut + 1);
  if (code) await page.evaluate(`(async () => { ${code} })()`).catch((error: unknown) => said.add(String(error).slice(0, 600)));
  await page.waitForTimeout(Number(process.env.WAIT ?? 0.9) * 1000);
  await page.screenshot({ path: `${folder}/${name}.png` });
}
console.log('fps', await page.evaluate(() => document.body.dataset.fps), wanted.map((one) => `${folder}/${one.split('=')[0]}.png`).join(' '), [...said].slice(0, 8).map((text) => `\n${text}`).join(''));
await browser.close(); await server?.close();
