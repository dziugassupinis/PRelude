import { expect, test, type Page } from '@playwright/test';

const PR = 'https://github.com/octocat/hello-world/pull/42';
type Game = { begin(): void; forward(seconds: number, until?: () => boolean): void; hold(on: boolean): void; bot(on: boolean): void; jump(chapter: string, story: number, z?: number, yaw?: number, pitch?: number): Promise<void>; world: { places: Map<number, { id: string; object: { userData: { waves?(): number }; traverse(each: (one: { name: string; userData: { lit(): number } }) => void): void } }> }; ears: { on: boolean }; visit: { stage: string; body: { z: number; yaw: number }; journey: { index: number; chapter: { id: string }; phase: string; door: number; story: number } } };
declare const game: Game;

/** Opens the game and fails the test on any error the browser reports, broken security rules included. */
async function open(page: Page, path: string): Promise<string[]> {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(`./?fixed&sharp=0.5${path}`); await page.waitForSelector('body[data-ready]', { timeout: 25_000 }); return errors;
}
const words = (page: Page) => page.evaluate(() => `${document.title} ${document.body.innerText} ${location.href}`);

test('keeps the secret until the end, then shows the way to the pull request', async ({ page }) => {
  const errors = await open(page, `#${PR}`);
  await expect(page.locator('#title')).toBeVisible(); await expect(page.locator('#hint')).toContainText('Opens in full screen. Press Esc to leave it.'); await expect(page.locator('#keys')).toContainText('Open doors');
  expect(await words(page)).not.toMatch(/octocat|hello-world|pull request|github|review|approve|made by/i);
  await page.keyboard.press('Space');
  await expect.poll(() => page.evaluate(() => game.visit.stage)).toBe('walking');
  await page.evaluate(async () => { game.bot(true); game.hold(true); await game.jump('moon', 64, -132); game.forward(40, () => game.visit.stage === 'revealed'); });
  const go = page.getByRole('link', { name: 'Review it on GitHub' });
  await expect(go).toBeVisible({ timeout: 8000 }); await expect(page.locator('#title')).toHaveText('please approve my PR'); await expect(go).toHaveAttribute('href', PR); await expect(page.locator('#end h2')).toHaveText('hello-world #42');
  await expect(page.getByRole('link', { name: 'dziugassupinis' })).toHaveAttribute('href', 'https://github.com/dziugassupinis');
  const leave = page.getByRole('button', { name: 'Leave full screen' }); await expect(leave).toBeVisible(); await leave.click(); await expect(leave).toBeHidden(); expect(await page.evaluate(() => document.fullscreenElement)).toBeNull();
  expect(errors).toEqual([]);
});

test('asks for the approval even when the link carries no pull request', async ({ page }) => {
  await open(page, ''); await page.evaluate(async () => { game.bot(true); game.hold(true); await game.jump('moon', 64, -132); game.forward(40, () => game.visit.stage === 'revealed'); });
  await expect(page.locator('#title')).toHaveText('please approve my PR', { timeout: 8000 }); await expect(page.locator('#end')).toContainText('waiting for a pull request'); await expect(page.getByRole('link', { name: 'dziugassupinis' })).toBeVisible();
});

test('turns the name into the request without a jump', async ({ page }) => {
  await open(page, `#${PR}`); await page.evaluate(async () => { game.bot(true); game.hold(true); await game.jump('moon', 64, -132); game.forward(40, () => game.visit.stage === 'revealed'); });
  // Looks at both parts of the name in every picture, until the sentence stands.
  const moves = await page.evaluate(() => new Promise<{ pr: number; elude: number }>((done) => {
    const most = { pr: 0, elude: 0 }, box = (one: Element | null) => one?.getBoundingClientRect(); let pr = box(document.getElementById('pr')), elude = box(document.getElementById('elude')), changed = false; const began = performance.now();
    const look = () => {
      const ghost = document.querySelector('.ghost'), now = box(document.getElementById('pr'))!, tail = box(ghost ?? document.getElementById('elude'));
      // The moment of the change is where it used to jump. Later "PR" is meant to move.
      if (ghost && !changed) { changed = true; most.pr = Math.hypot(now.left - pr!.left, now.top - pr!.top) + Math.abs(now.width - pr!.width); most.elude = Math.hypot(tail!.left - elude!.left, tail!.top - elude!.top) + Math.abs(tail!.width - elude!.width); }
      pr = now; elude = tail ?? elude; if (changed || performance.now() - began > 8000) done(changed ? most : { pr: 999, elude: 999 }); else requestAnimationFrame(look);
    };
    look();
  }));
  expect(moves.pr).toBeLessThan(3); expect(moves.elude).toBeLessThan(3);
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
  await page.evaluate(async () => { document.documentElement.requestFullscreen = () => Promise.resolve(); game.bot(true); game.hold(true); await game.jump('moon', 64, -132); game.forward(40, () => game.visit.stage === 'revealed'); });
  await page.getByRole('button', { name: 'Send your own' }).click({ timeout: 8000 });
  await page.getByLabel('Link to your pull request').fill('https://example.com/not-a-pr'); await page.getByRole('button', { name: 'Copy the invitation' }).click();
  await expect(page.getByRole('alert')).toContainText('full link to a pull request');
  await page.getByLabel('Link to your pull request').fill('https://github.com/ada/engine/pull/7'); await page.getByLabel(/What changed/).fill('<b>Faster</b> maths'); await page.getByRole('button', { name: 'Copy the invitation' }).click();
  await expect(page.getByRole('alert')).toContainText('Copied');
  const message = await page.evaluate(() => navigator.clipboard.readText()), link = /http\S+/.exec(message)![0];
  expect(message).not.toMatch(/ada|engine|pull|github|review/i);
  await page.goto('about:blank'); await open(page, new URL(link).hash);
  await page.evaluate(async () => { game.bot(true); game.hold(true); await game.jump('moon', 64, -132); game.forward(40, () => game.visit.stage === 'revealed'); });
  await expect(page.getByRole('link', { name: 'Review it on GitHub' })).toHaveAttribute('href', 'https://github.com/ada/engine/pull/7', { timeout: 8000 });
  await expect(page.locator('#end p').first()).toHaveText('<b>Faster</b> maths');
});

test('goes through every world by itself, in less than five minutes', async ({ page }) => {
  const errors = await open(page, `#${PR}`);
  const { seen, seconds } = await page.evaluate(() => {
    const seen: string[] = []; let steps = 0; game.begin(); game.bot(true); game.hold(true);
    game.forward(300, () => { steps++; const { id } = game.visit.journey.chapter; if (seen.at(-1) !== id) seen.push(id); return game.visit.stage === 'revealed'; });
    return { seen, seconds: steps / 30 };
  });
  expect(seen).toEqual(['room', 'island', 'mountain', 'moon', 'end']); expect(seconds).toBeGreaterThan(120); expect(seconds).toBeLessThan(290); expect(errors).toEqual([]);
});

test('says how to walk, look around and run, where it helps', async ({ page }) => {
  await open(page, ''); await expect(page.locator('#lesson .on')).toHaveCount(0); await page.keyboard.press('Space');
  await expect(page.locator('#lesson .on')).toContainText('Look around', { timeout: 6000 }); await expect(page.locator('#lesson .on')).toContainText('Walk');
  await page.evaluate(async () => { await game.jump('island', 3, -11); }); await expect(page.locator('#lesson .on')).toContainText('Hold to run'); await expect(page.locator('#lesson .on')).toContainText('Shift');
});

test('lets the player touch a jellyfish, and the light runs on', async ({ page }) => {
  const errors = await open(page, '');
  await page.evaluate(async () => { game.begin(); game.hold(true); await game.jump('moon', 60, -112, 0.5, 0.1); game.forward(1); });
  await expect(page.locator('#open')).toContainText('Touch'); await expect(page.locator('body')).toHaveAttribute('data-reach', 'teach');
  const lit = () => page.evaluate(() => { const place = [...game.world.places.values()].find(({ id }) => id === 'moon')!; let count = 0; place.object.traverse((one) => { if (one.name === 'jellyfish') count = one.userData.lit(); }); return count; });
  expect(await lit()).toBe(0); await page.keyboard.press('KeyE'); await page.evaluate(() => { game.forward(0.6); }); const early = await lit(); expect(early).toBeGreaterThan(3); await page.evaluate(() => { game.forward(1.2); }); expect(await lit()).toBeGreaterThan(early);
  await expect(page.locator('body')).not.toHaveAttribute('data-reach', 'teach'); expect(errors).toEqual([]);
});

test('stops the storm while the shell is at the ear, and lets it go on', async ({ page }) => {
  const errors = await open(page, '');
  await page.evaluate(async () => { game.begin(); game.hold(true); await game.jump('island', 34, -71); game.forward(0.5); });
  await expect(page.locator('#open')).toContainText('Pick it up'); await expect(page.locator('body')).toHaveAttribute('data-reach', 'teach');
  const story = () => page.evaluate(() => game.visit.journey.story), wait = (seconds: number) => page.evaluate((s) => { game.forward(s); }, seconds);
  await page.keyboard.press('KeyE'); await wait(1); const stopped = await story(); await expect(page.locator('#lesson .on')).toContainText('Listen'); await wait(4); expect(await story()).toBe(stopped); await expect(page.locator('body')).not.toHaveAttribute('data-reach', /.*/);
  await page.keyboard.press('KeyE'); await wait(2); expect(await story()).toBeGreaterThan(stopped + 1); expect(errors).toEqual([]);
});

test('lets the player touch the northern lights', async ({ page }) => {
  const errors = await open(page, '');
  await page.evaluate(async () => { game.begin(); game.hold(true); await game.jump('mountain', 20, -60, 0, 0.2); game.forward(0.5); }); await expect(page.locator('body')).not.toHaveAttribute('data-reach', /.*/);
  await page.evaluate(async () => { await game.jump('mountain', 54, -104, 0, 0.2); game.forward(0.5); }); await expect(page.locator('#open')).toContainText('Touch the sky'); await expect(page.locator('body')).toHaveAttribute('data-reach', 'teach');
  const lit = () => page.evaluate(() => { const place = [...game.world.places.values()].find(({ id }) => id === 'mountain')!; return place.object.userData.waves!(); });
  expect(await lit()).toBe(0); await page.keyboard.press('KeyE'); await page.evaluate(() => { game.forward(1); }); expect(await lit()).toBe(1); await page.keyboard.press('KeyE'); await page.evaluate(() => { game.forward(1); }); expect(await lit()).toBe(2);
  // Once the player knows, the sky is just the sky again.
  await expect(page.locator('body')).not.toHaveAttribute('data-reach', /.*/); expect(errors).toEqual([]);
});

test('is silent until M is pressed, and loads no sound before that', async ({ page }) => {
  const sounds: string[] = []; page.on('request', (r) => { if (r.url().includes('/sound/')) sounds.push(r.url()); });
  const errors = await open(page, ''); expect(sounds).toEqual([]);
  const sound = page.locator('#keys .sound'); await expect(sound).toContainText('Sound is off');
  await page.keyboard.press('KeyM'); await expect(sound).toContainText('Sound is on');
  await expect.poll(() => sounds.length, { timeout: 10_000 }).toBeGreaterThan(50);
  expect(sounds.some((url) => url.includes('prelude.mp3'))).toBe(false);
  // The button does the same with the mouse, and doesn't start the walk.
  await sound.click(); await expect(sound).toContainText('Sound is off'); expect(await page.evaluate(() => game.visit.stage)).toBe('title'); expect(errors).toEqual([]);
});

test('Esc stops the walk, and a click goes on', async ({ page }) => {
  // A test browser has no window that could capture the mouse, so this one pretends.
  await page.addInitScript(() => { let held: Element | null = null; const tell = () => document.dispatchEvent(new Event('pointerlockchange')); Object.defineProperty(Document.prototype, 'pointerLockElement', { get: () => held }); Element.prototype.requestPointerLock = () => { held = document.body; tell(); return Promise.resolve(); }; Document.prototype.exitPointerLock = () => { held = null; tell(); }; });
  await open(page, `#${PR}`); await page.keyboard.press('Space'); await page.waitForTimeout(1700);
  await page.evaluate(() => { document.exitPointerLock(); });
  await expect(page.locator('#pause')).toBeVisible(); expect(await words(page)).not.toMatch(/octocat|pull request|review|approve|made by/i);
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

test('no wall flies through the player when the wind takes the room', async ({ page }) => {
  await open(page, '');
  const closest = await page.evaluate(async () => {
    interface Point { set(x: number, y: number, z: number): Point; applyMatrix4(by: Matrix): Point }
    interface Matrix { clone(): Matrix; invert(): Matrix; multiply(by: Matrix): Matrix }
    interface Part { visible: boolean; isMesh?: boolean; matrixWorld: Matrix; geometry: { computeBoundingBox(): void; boundingBox: { min: { clone(): Point }; distanceToPoint(point: Point): number } }; traverse(each: (one: Part) => void): void; updateMatrixWorld(force: boolean): void; parent: Part }
    const { journey } = game.visit as unknown as { journey: { phase: string; since: number; time: number } }, step = (game as unknown as { advance(dt: number): void }).advance;
    game.begin(); game.hold(true); await game.jump('mountain', 0, -2.6); Object.assign(journey, { phase: 'unfolding', since: 0, time: 9 });
    const place = [...game.world.places.values()].find(({ id }) => id === 'mountain') as unknown as { object: Part; room: { object: Part; slabs: Record<string, Part> } }, near: Record<string, number> = {};
    for (let i = 0; i < 190; i++) {
      step(1 / 30); place.object.updateMatrixWorld(true); const home = place.room.object.parent.matrixWorld.clone().invert();
      for (const [name, slab] of Object.entries(place.room.slabs)) {
        const parts: Part[] = []; if (slab.visible && name !== 'floor') slab.traverse((one) => { if (one.isMesh) parts.push(one); }); const [mesh] = parts; if (!mesh) continue;
        mesh.geometry.computeBoundingBox(); const { boundingBox: box } = mesh.geometry, back = home.clone().multiply(mesh.matrixWorld).invert(), spot = box.min.clone();
        for (let x = -1.8; x <= 1.8; x += 0.4) for (let z = -5.8; z <= -0.6; z += 0.4) for (const y of [0.4, 1.1, 1.7]) near[name] = Math.min(near[name] ?? 9, box.distanceToPoint(spot.set(x, y, z).applyMatrix4(back)));
      }
    }
    return near;
  });
  expect(Object.keys(closest).length).toBeGreaterThan(4); for (const [name, metres] of Object.entries(closest)) expect(metres, name).toBeGreaterThan(0.3);
});

test('stepping through the first door never turns the picture black', async ({ page }) => {
  await open(page, '');
  const seen = await page.evaluate(async () => {
    const { advance, world } = game as unknown as { advance(dt: number): void; world: { render(): void; canvas: HTMLCanvasElement } }, pen = new OffscreenCanvas(48, 30).getContext('2d', { willReadFrequently: true })!; let darkest = 0, passed = 0;
    game.begin(); game.bot(true); game.hold(true);
    for (let i = 0; i < 900 && passed < 12; i++) {
      // Slowly in the doorway, because someone in a hurry may skip the bad moment.
      const { door, index } = game.visit.journey, near = index > 0 || (door > 0.5 && game.visit.body.z < -6); advance(near ? 0.006 : 1 / 60); if (index > 0) passed++; if (!near && i % 8) continue;
      // Without a new picture of the browser in between, parts of the scene would stay as they were.
      await new Promise(requestAnimationFrame); world.render(); if (!near) continue; pen.drawImage(world.canvas, 0, 0, 48, 30); const { data } = pen.getImageData(0, 0, 48, 30); let dark = 0; for (let k = 0; k < data.length; k += 4) if (Math.max(data[k]!, data[k + 1]!, data[k + 2]!) < 6) dark++; darkest = Math.max(darkest, dark / (48 * 30));
    }
    return { darkest, passed };
  });
  expect(seen.passed).toBe(12); expect(seen.darkest).toBeLessThan(0.6);
});
