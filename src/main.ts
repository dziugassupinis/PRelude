/** Connects everything. */
import { Visit, type VisitEvent } from './app/visit.ts';
import { botStep } from './core/bot.ts';
import { CHAPTERS } from './core/chapters.ts';
import { TUNING } from './core/tuning.ts';
import { linkWriter, readLink } from './adapters/links/invitation-link.ts';
import { buildScreen } from './adapters/screen/screen.ts';
import { buildSound } from './adapters/sound/sound.ts';
import { Steady } from './adapters/time/steady.ts';
import type { Stage } from './adapters/world/stage.ts';

const asked = new URLSearchParams(location.search), links = linkWriter(location.origin + location.pathname), invitation = readLink(location.hash);
// A link typed by hand would give away the ending, so the address is scrambled at once.
if (invitation) history.replaceState(null, '', location.search + new URL(links.write(invitation)).hash);
const screen = buildScreen(links), calm = matchMedia('(prefers-reduced-motion: reduce)').matches, touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches;
const FRAME = 1000 / 60;
/** Nobody waits longer than this for the walk. After that comes the plain page. */
const PATIENCE = 60_000;
let gaveUp = false;

async function play(): Promise<void> {
  const { buildStage } = await import('./adapters/world/stage.ts');
  const world: Stage = await buildStage(document.getElementById('view')!, { calm, sharpest: Number(asked.get('sharp') ?? 1.5), onLost: () => location.reload() });
  const visit = new Visit(invitation, world), { journey, body } = visit, held = new Set<string>(), steady = new Steady(), ears = buildSound(); let bot = asked.has('auto');
  const axis = (more: string[], less: string[]) => Number(more.some((key) => held.has(key))) - Number(less.some((key) => held.has(key)));
  let last = performance.now(), due = last, frames = 0, counted = last;

  function react(events: VisitEvent[]): void {
    for (const event of events) {
      if (event.type === 'step') { world.step(journey, body); ears.step(world.ground(journey, body)); continue; }
      if (event.type === 'revealed') { document.exitPointerLock?.(); screen.stage('revealed'); screen.title('on'); setTimeout(() => { screen.reveal(visit.invitation); }, 2600); continue; }
      if (event.type === 'touched') { world.touched(journey, event.which, body); continue; }
      world.react(event, journey, body); ears.react(event);
    }
  }
  let begun = 0;
  /** Keeps the mouse inside the game. Looking around also works without, so a browser that refuses does no harm. */
  function capture(): void { if (!bot && visit.stage === 'walking' && !document.pointerLockElement) void Promise.resolve(world.canvas.requestPointerLock()).catch(() => undefined); }
  function begin(): void {
    begun = performance.now();
    if (visit.stage === 'title') { visit.start(); screen.title('gone'); screen.hint(false); }
    visit.resume(); screen.stage(visit.stage); ears.rest(false);
    // First the mouse, then the full screen, because the full screen uses up the click. Some browsers let go of the mouse on the way, so ask again.
    capture();
    if (!bot && !document.fullscreenElement) void document.documentElement.requestFullscreen?.().then(capture).catch(() => undefined);
  }
  function toggleSound(): void { screen.sound(ears.toggle()); }
  screen.on.sound = toggleSound;
  function pause(): void { visit.pause(); held.clear(); screen.stage(visit.stage); if (visit.stage === 'paused') ears.rest(true); }
  addEventListener('keydown', (event) => { if (event.repeat || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return; if (event.code === 'KeyM' && !event.metaKey && !event.ctrlKey) { toggleSound(); return; } if (visit.stage === 'revealed') return; held.add(event.code); if (event.code === 'KeyE' && visit.stage === 'walking') react(visit.touch()); if (event.code === 'Space') { event.preventDefault(); if (visit.stage === 'walking') react(visit.touch()); else begin(); } });
  addEventListener('keyup', (event) => held.delete(event.code));
  addEventListener('blur', () => held.clear());
  addEventListener('pointerdown', (event) => { if (event.target instanceof Element && event.target.closest('button, a')) return; if (visit.stage === 'walking') { react(visit.touch()); capture(); } else if (visit.stage !== 'revealed') begin(); });
  addEventListener('mousemove', (event) => { visit.look(event.movementX, event.movementY); });
  document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && performance.now() - begun > 1500) pause(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

  function advance(dt: number): void {
    if (bot && visit.stage === 'walking') { const { wish, touch: hand } = botStep(body, journey, dt); react(visit.update(dt, wish)); if (hand) react(visit.touch()); } else react(visit.update(dt, { ahead: axis(['KeyW', 'ArrowUp'], ['KeyS', 'ArrowDown']), aside: axis(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']), run: held.has('ShiftLeft') || held.has('ShiftRight') }));
    world.update(dt, journey, body);
    for (const noise of world.heard()) ears.hear(noise);
    ears.update(dt, journey, body);
  }
  function frame(now: number): void {
    requestAnimationFrame(frame);
    // Sixty pictures a second on every screen. A faster one skips some, which leaves more time for each.
    if (now < due - 3) return;
    due = Math.max(due + FRAME, now - FRAME);
    const real = (now - last) / 1000; last = now;
    if (!paused) advance(Math.min(real, 0.05));
    world.render();
    const { within } = visit, offered = visit.lessons.offer(paused ? 0 : real, within === 'door' ? null : within); /* The sky is everywhere, so it needs no dot once the player knows. */ screen.reach(within === 'sky' && !offered ? null : within, within === 'door' ? journey.index === 0 && journey.time > 1.6 : offered);
    // With the shell at the ear there is something to hear, so this is the moment to say how.
    screen.teach(visit.stage !== 'walking' ? null : journey.listening && !ears.on && journey.held < TUNING.shell.hint ? 'listen' : visit.lessons.lesson);
    if (!asked.has('fixed') && !paused && steady.tooSlow(real)) world.soften();
    if (++frames === 60) { document.body.dataset.fps = (60_000 / (now - counted)).toFixed(0); frames = 0; counted = now; }
  }
  let paused = false;
  Object.assign(window, { game: { visit, world, screen, ears, advance, begin, hold: (on: boolean) => { paused = on; }, bot: (on: boolean) => { bot = on; }, press: (key: string, down: boolean) => { if (down) held.add(key); else held.delete(key); }, touch: () => { react(visit.touch()); }, /** Straight to a moment of a world. */ async jump(chapter: string, story: number, z?: number, yaw = 0, pitch = 0) {
    const index = CHAPTERS.findIndex(({ id }) => id === chapter); await Promise.resolve();
    visit.start(); screen.title('gone'); screen.hint(false);
    for (const [i, place] of world.places) if (i < index) { place.object.visible = false; if (!world.origins[i]) world.origins[i] = world.origins[i - 1]!.clone(); }
    Object.assign(journey, { index, phase: 'inside', sealed: true, door: 0, opening: false, asked: false, time: 0, since: 0, story: 0, summoned: false, listening: false, still: 0 });
    body.x = 0; body.z = z ?? -3.2; body.yaw = yaw; body.pitch = pitch; world.jumped(journey);
    if (story > 0) { react([{ type: 'unfolding', chapter: CHAPTERS[index]!.id }]); Object.assign(journey, { phase: 'outside', since: 20, story }); }
    for (let i = 0; i < 90; i++) { world.update(1 / 30, journey, body); } world.exposure = world.mood.exposure;
  }, /** Moves the walk ahead without drawing it. */ forward(seconds: number, until?: () => boolean) { for (let t = 0; t < seconds && !until?.(); t += 1 / 30) advance(1 / 30); } } });
  await world.prepare(journey, body);
  if (gaveUp) return;
  advance(1 / 60); world.render(); last = due = performance.now();
  screen.ready(); requestAnimationFrame(frame);
  setTimeout(() => { if (visit.stage === 'title') screen.title('on'); }, 900); setTimeout(() => { screen.hint(visit.stage === 'title'); }, 2300);
  if (bot) begin();
  void world.fetchLater();
}

if (touch || !navigator.gpu) screen.plain(invitation);
else {
  const giveUp = () => { if (!gaveUp && document.body.dataset.ready === undefined) { gaveUp = true; screen.plain(invitation); } }, limit = setTimeout(giveUp, PATIENCE);
  void play().catch((error: unknown) => { console.error(error); giveUp(); }).finally(() => { clearTimeout(limit); });
}
