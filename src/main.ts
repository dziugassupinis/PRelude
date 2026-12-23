/** Connects everything. */
import { Visit, type VisitEvent } from './app/visit.ts';
import { botStep } from './core/bot.ts';
import { CHAPTERS } from './core/chapters.ts';
import { linkWriter, readLink } from './adapters/links/invitation-link.ts';
import { buildScreen } from './adapters/screen/screen.ts';
import { Steady } from './adapters/time/steady.ts';
import type { Stage } from './adapters/world/stage.ts';

const asked = new URLSearchParams(location.search), links = linkWriter(location.origin + location.pathname), invitation = readLink(location.hash);
// A link typed by hand would give away the ending, so the address is scrambled at once.
if (invitation) history.replaceState(null, '', location.search + new URL(links.write(invitation)).hash);
const screen = buildScreen(links), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
const FRAME = 1000 / 60;

async function play(): Promise<void> {
  const { buildStage } = await import('./adapters/world/stage.ts');
  const world: Stage = await buildStage(document.getElementById('view')!, { calm, sharpest: Number(asked.get('sharp') ?? 1.5), onLost: () => location.reload() });
  const visit = new Visit(invitation, world), { journey, body } = visit, held = new Set<string>(), steady = new Steady(), bot = asked.has('auto');
  const axis = (more: string[], less: string[]) => Number(more.some((key) => held.has(key))) - Number(less.some((key) => held.has(key)));
  let last = performance.now(), due = last, frames = 0, counted = last;

  function react(events: VisitEvent[]): void {
    for (const event of events) {
      if (event.type === 'step') { world.step(journey, body); continue; }
      if (event.type === 'revealed') { document.exitPointerLock?.(); screen.stage('revealed'); screen.title('on'); setTimeout(() => { screen.title('pr'); screen.reveal(visit.invitation); }, 2600); continue; }
      world.react(event, journey, body);
    }
  }
  function begin(): void {
    if (visit.stage === 'title') { visit.start(); screen.title('gone'); screen.hint(false); if (!document.fullscreenElement && !bot) void document.documentElement.requestFullscreen?.().catch(() => undefined); }
    visit.resume(); screen.stage(visit.stage);
    if (!bot && visit.stage === 'walking') void Promise.resolve(world.canvas.requestPointerLock()).catch(() => undefined);
  }
  function pause(): void { visit.pause(); held.clear(); screen.stage(visit.stage); }
  addEventListener('keydown', (event) => { if (event.repeat || visit.stage === 'revealed') return; held.add(event.code); if (event.code === 'Space') { event.preventDefault(); if (visit.stage === 'walking') react(visit.touch()); else begin(); } });
  addEventListener('keyup', (event) => held.delete(event.code));
  addEventListener('blur', () => held.clear());
  addEventListener('pointerdown', () => { if (visit.stage === 'walking' && (document.pointerLockElement || bot)) react(visit.touch()); else if (visit.stage !== 'revealed') begin(); });
  addEventListener('mousemove', (event) => { if (document.pointerLockElement) visit.look(event.movementX, event.movementY); });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  function advance(dt: number): void {
    if (bot && visit.stage === 'walking') { const { wish, touch: hand } = botStep(body, journey, dt); react(visit.update(dt, wish)); if (hand) react(visit.touch()); } else react(visit.update(dt, { ahead: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), aside: axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) }));
    world.update(dt, journey, body);
  }
  function frame(now: number): void {
    requestAnimationFrame(frame);
    // Sixty pictures a second on every screen. A faster one skips some, which leaves more time for each.
    if (now < due - 3) return;
    due = Math.max(due + FRAME, now - FRAME);
    const real = (now - last) / 1000; last = now;
    if (!paused) { advance(Math.min(real, 0.05)); world.render(); }
    screen.reach(journey.canOpen(world.situation(journey, body)));
    if (!asked.has('fixed') && !paused && steady.tooSlow(real)) world.soften();
    if (++frames === 60) { document.body.dataset.fps = (60_000 / (now - counted)).toFixed(0); frames = 0; counted = now; }
  }
  let paused = false;
  Object.assign(window, { game: { visit, world, screen, advance, begin, hold: (on: boolean) => { paused = on; }, /** Moves the walk ahead without drawing it. */ /** Straight to a moment of a world. */ async jump(chapter: string, story: number, z?: number, yaw = 0, pitch = 0) {
    const index = CHAPTERS.findIndex(({ id }) => id === chapter); for (let i = 0; i <= index; i++) await world.fetchPlace(i);
    visit.start(); screen.title('gone'); screen.hint(false);
    for (const [i, place] of world.places) if (i < index) { place.object.visible = false; if (!world.origins[i]) world.origins[i] = world.origins[i - 1]!.clone(); }
    Object.assign(journey, { index, phase: 'inside', sealed: true, door: 0, opening: false, asked: false, time: 0, since: 0, story: 0, summoned: false });
    body.x = 0; body.z = z ?? -3.2; body.yaw = yaw; body.pitch = pitch; world.jumped(journey);
    if (story > 0) { react([{ type: 'unfolding', chapter: CHAPTERS[index]!.id }]); Object.assign(journey, { phase: 'outside', since: 20, story }); }
    for (let i = 0; i < 90; i++) { world.update(1 / 30, journey, body); } world.exposure = world.mood.exposure;
  }, forward(seconds: number, until?: () => boolean) { for (let t = 0; t < seconds && !until?.(); t += 1 / 30) advance(1 / 30); } } });
  advance(1 / 60); world.render();
  screen.ready(); requestAnimationFrame(frame);
  setTimeout(() => { screen.title('on'); }, 900); setTimeout(() => { screen.hint(visit.stage === 'title'); }, 2300);
  for (let next = 1; next < Math.min(2, CHAPTERS.length); next++) await world.fetchPlace(next);
  document.body.dataset.next = '';
  if (bot) begin();
}

if (touch || !navigator.gpu) screen.plain(invitation);
else void play().catch((error: unknown) => { console.error(error); screen.plain(invitation); });
