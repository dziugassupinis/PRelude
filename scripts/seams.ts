/**
 * Goes through every door and through every room that comes apart, picture by picture, and prints the biggest jump of the eye and of the door.
 * node scripts/seams.ts   A walk has none: the eye moves a few centimetres per picture, the door a few degrees.
 * It also watches the first moments of the page, where nothing but the spinner may show.
 */
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const server = await createServer({ server: { port: 5234 }, logLevel: 'error' }); await server.listen();
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-webgpu', '--use-angle=metal'] }), page = await browser.newPage({ viewport: { width: 640, height: 400 } });
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.addInitScript(() => {
  const seen: string[] = []; Object.assign(window, { seen });
  const look = () => { const title = document.getElementById('title'); if (title) { const { opacity } = getComputedStyle(title); if (Number(opacity) > 0.01) seen.push(`${performance.now().toFixed(0)} ms: name at ${Number(opacity).toFixed(2)}`); } if (document.body?.dataset.ready === undefined) requestAnimationFrame(look); };
  requestAnimationFrame(look);
});
await page.goto(`${server.resolvedUrls!.local[0]}?fixed`); await page.waitForSelector('body[data-ready]', { timeout: 45_000 });
const rows = await page.evaluate(async () => {
  type Any = any; // eslint-disable-line @typescript-eslint/no-explicit-any
  const { game, seen } = window as Any, { journey, body } = game.visit, { camera, places } = game.world, rows: string[] = [`before the title: ${seen.join(', ') || 'only the spinner'}`];
  const walk = (name: string, aside: number, turn: number, until: () => boolean) => {
    let last: number[] | null = null, eye = { much: 0, at: '' }, leaf = { much: 0, at: '' }, stuck = 0; const old = new Map<string, number>(); body.x = aside; body.yaw = turn;
    for (let i = 0; i < 60 * 14 && !until(); i++) {
      // The player looks at the door, then walks straight on.
      const goal = places.get(journey.index).doorAt; if (journey.phase === 'outside' && body.z - goal.z > 1) body.yaw = Math.atan2(-(goal.x - body.x), -(goal.z - body.z)) + turn * 0.3;
      game.press('KeyW', true); game.touch(); game.advance(1 / 60);
      const at = [camera.position.x, camera.position.y, camera.position.z], where = `${journey.chapter.id} ${journey.phase} ${journey.time.toFixed(2)} s, z ${body.z.toFixed(2)}`;
      if (last) { const much = Math.hypot(...at.map((v, n) => v - last![n]!)); if (much > eye.much) eye = { much, at: where }; if (much < 0.002) stuck++; } last = at;
      for (const place of places.values()) if (place.door && place.object.visible) { const angle = place.door.leaf.rotation.y * 57.3, before = old.get(place.id); if (before !== undefined && Math.abs(angle - before) > leaf.much) leaf = { much: Math.abs(angle - before), at: where }; old.set(place.id, angle); }
    }
    rows.push(`${name.padEnd(24)} eye ${(eye.much * 100).toFixed(1)} cm (${eye.at}), door ${leaf.much.toFixed(1)} degrees (${leaf.at}), stood still ${(stuck / 60).toFixed(1)} s`);
  };
  game.begin(); game.hold(true); game.bot(false);
  walk('first door', 0.7, 0.12, () => journey.index === 1 && body.z < -1.6); walk('the room falls', body.x, 0, () => journey.phase === 'outside');
  await game.jump('island', 62, -133); game.hold(true); walk('second door', 4.2, -0.1, () => journey.index === 2 && body.z < -1.6); walk('the wind takes the room', body.x, 0, () => journey.phase === 'outside');
  await game.jump('mountain', 58, -127); game.hold(true); walk('third door', 4, -0.1, () => journey.index === 3 && body.z < -1.6); walk('the room drifts apart', body.x, 0, () => journey.phase === 'outside');
  await game.jump('moon', 64, -136); game.hold(true); walk('last door', -3, 0.1, () => journey.index === 4 && body.z < -1.6);
  return rows;
});
console.log(rows.join('\n')); await browser.close(); await server.close();
