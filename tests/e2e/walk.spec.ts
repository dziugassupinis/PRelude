import { expect, test, type Page } from '@playwright/test';

const PR = 'https://github.com/octocat/hello-world/pull/42';
type Game = { forward(seconds: number, until?: () => boolean): void; hold(on: boolean): void; bot(on: boolean): void; jump(chapter: string, story: number, z?: number): Promise<void>; ears: { on: boolean }; visit: { stage: string; body: { z: number; yaw: number }; journey: { index: number; phase: string; door: number } } };
declare const game: Game;

/** Opens the game and fails the test on any error the browser reports, broken security rules included. */
async function open(page: Page, path: string): Promise<string[]> {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`./?fixed&sharp=0.5${path}`); await page.waitForSelector('body[data-ready]', { timeout: 25_000 }); return errors;
}
const words = (page: Page) => page.evaluate(() => `${document.title} ${document.body.innerText} ${location.href}`);

test('keeps the secret until the end, then shows the way to the pull request', async ({ page }) => {
  const errors = await open(page, `#${PR}`);
  await expect(page.locator('#title')).toBeVisible();
  expect(await words(page)).not.toMatch(/octocat|hello-world|pull request|github|review/i);
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => game.visit.stage)).toBe('walking');
  await page.evaluate(async () => { game.bot(true); game.hold(true); await game.jump('island', 62, -128); game.forward(40, () => game.visit.stage === 'revealed'); });
  const go = page.getByRole('link', { name: 'Review it on GitHub' });
  await expect(go).toBeVisible({ timeout: 8000 }); await expect(go).toHaveAttribute('href', PR); await expect(page.locator('#end h2')).toHaveText('hello-world #42');
  expect(errors).toEqual([]);
});

test('can be walked from the first door to the last with keys alone', async ({ page }) => {
  const errors = await open(page, `#${PR}`);
  await page.keyboard.press('Space'); await page.keyboard.down('ArrowUp');
  await expect.poll(async () => { await page.keyboard.press('Space'); return page.evaluate(() => game.visit.journey.index); }, { timeout: 15_000, intervals: [250] }).toBe(1);
  await expect.poll(() => page.evaluate(() => game.visit.journey.phase), { timeout: 12_000 }).toBe('unfolding');
  await page.keyboard.up('ArrowUp'); expect(errors).toEqual([]);
});

test('makes a link for someone else that works and gives nothing away', async ({ page }) => {
  await open(page, `#${PR}`);
  await page.evaluate(async () => { document.documentElement.requestFullscreen = () => Promise.resolve(); game.bot(true); game.hold(true); await game.jump('island', 62, -128); game.forward(40, () => game.visit.stage === 'revealed'); });
  await page.getByRole('button', { name: 'Send your own' }).click({ timeout: 8000 });
  await page.getByLabel('Link to your pull request').fill('https://example.com/not-a-pr'); await page.getByRole('button', { name: 'Copy the invitation' }).click();
  await expect(page.getByRole('alert')).toContainText('full link to a pull request');
  await page.getByLabel('Link to your pull request').fill('https://github.com/ada/engine/pull/7'); await page.getByLabel(/What changed/).fill('<b>Faster</b> maths'); await page.getByRole('button', { name: 'Copy the invitation' }).click();
  await expect(page.getByRole('alert')).toContainText('Copied');
  const message = await page.evaluate(() => navigator.clipboard.readText()), link = /http\S+/.exec(message)![0];
  expect(message).not.toMatch(/ada|engine|pull|github|review/i);
  await page.goto('about:blank'); await open(page, new URL(link).hash);
  await page.evaluate(async () => { game.bot(true); game.hold(true); await game.jump('island', 62, -128); game.forward(40, () => game.visit.stage === 'revealed'); });
  await expect(page.getByRole('link', { name: 'Review it on GitHub' })).toHaveAttribute('href', 'https://github.com/ada/engine/pull/7', { timeout: 8000 });
  await expect(page.locator('#end p').first()).toHaveText('<b>Faster</b> maths');
});

test('is silent until M is pressed, and loads no sound before that', async ({ page }) => {
  const sounds: string[] = []; page.on('request', (r) => { if (r.url().includes('/sound/')) sounds.push(r.url()); });
  const errors = await open(page, ''); expect(sounds).toEqual([]);
  await page.keyboard.press('KeyM'); await expect(page.locator('#keys')).toHaveText('Sound is on. M turns it off.');
  await expect.poll(() => sounds.length, { timeout: 10_000 }).toBeGreaterThan(50);
  expect(sounds.some((url) => url.includes('prelude.mp3'))).toBe(false);
  await page.keyboard.press('KeyM'); await expect(page.locator('#keys')).toHaveText('Sound is off. M turns it on.'); expect(errors).toEqual([]);
});

test('Esc stops the walk, and a click goes on', async ({ page }) => {
  // A test browser has no window that could capture the mouse, so this one pretends.
  await page.addInitScript(() => { let held: Element | null = null; const tell = () => document.dispatchEvent(new Event('pointerlockchange')); Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => held }); Element.prototype.requestPointerLock = () => { held = document.body; tell(); return Promise.resolve(); }; Document.prototype.exitPointerLock = () => { held = null; tell(); }; });
  await open(page, `#${PR}`); await page.keyboard.press('Space'); await page.waitForTimeout(1700);
  await page.evaluate(() => { document.exitPointerLock(); });
  await expect(page.locator('#pause')).toBeVisible(); expect(await words(page)).not.toMatch(/octocat|pull request|review/i);
  const at = await page.evaluate(() => game.visit.body.z); await page.keyboard.down('KeyW'); await page.waitForTimeout(400); expect(await page.evaluate(() => game.visit.body.z)).toBe(at);
  await page.mouse.click(300, 300); await expect(page.locator('#pause')).toBeHidden(); await expect.poll(() => page.evaluate(() => game.visit.stage)).toBe('walking');
});

test('looks around with the mouse even when the browser does not capture it', async ({ page }) => {
  await open(page, ''); await page.mouse.move(300, 300); await page.keyboard.press('Space'); await expect.poll(() => page.evaluate(() => game.visit.stage)).toBe('walking');
  await page.mouse.move(420, 320); expect(await page.evaluate(() => game.visit.body.yaw)).toBeLessThan(-0.1);
});

test('leads to the pull request without WebGPU @every-browser', async ({ page }) => {
  await page.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined, configurable: true }); });
  await page.goto(`./#${PR}`); await expect(page.getByRole('link', { name: 'Review it on GitHub' })).toHaveAttribute('href', PR); await expect(page.locator('#spinner')).toBeHidden();
});
