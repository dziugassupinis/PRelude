/** The ears of the walk. Nothing is loaded or played before the player asks for sound. */
import type { Journey, JourneyEvent } from '../../core/journey.ts';
import type { Body } from '../../core/walk.ts';
import type { Ears, Noise } from '../../ports/ears.ts';
import { buildEvents, type Events } from './events.ts';
import { buildMusic, type Music } from './music.ts';
import { buildNature, type Nature } from './nature.ts';
import { buildSamples } from './samples.ts';
import { echo } from './space.ts';

const NATURE = ['surf', 'breakers', 'rain', 'drum', 'roll', 'thunder1', 'thunder2', 'thunder3', 'thunder4', 'thunder5', 'thunder6'];

/** Wires everything into one context. Also used by `scripts/listen.ts`, which plays the walk faster than time. */
export function buildDesk(context: BaseAudioContext) {
  const master = context.createGain(), limit = context.createDynamicsCompressor(), small = echo(context, 0.75, 0.55, 0.5), large = echo(context, 3.6, 0.5, 0.05), toSmall = context.createGain(), toLarge = context.createGain(), sends = context.createGain(), tune = context.createGain(), tuneEcho = context.createGain(), direct = context.createGain();
  limit.threshold.value = -12; limit.ratio.value = 14; limit.knee.value = 6; limit.attack.value = 0.004; limit.release.value = 0.25;
  // The limiter turns everything up again by itself, so the last gain leaves room for the loudest strike.
  const last = context.createGain(); last.gain.value = 0.62; master.connect(limit).connect(last).connect(context.destination);
  // Close walls indoors, open air outside. Whatever sounds is sent to both, and the place decides.
  sends.connect(toSmall).connect(small).connect(master); sends.connect(toLarge).connect(large).connect(master); toSmall.gain.value = 0.5; toLarge.gain.value = 0;
  tune.connect(master); tune.connect(tuneEcho).connect(sends); tuneEcho.gain.value = 0.35; direct.connect(master);
  const samples = buildSamples(context), nature: Nature = buildNature(context, samples, direct), events: Events = buildEvents(context, samples, direct, sends, nature.outdoors, () => music.chord()), music: Music = buildMusic(context, samples, tune);
  return {
    master, samples, events,
    async load(): Promise<void> { await Promise.all([samples.loadNotes(), samples.loadAll(NATURE).then(() => { nature.begin(); })]); },
    update(dt: number, journey: Journey, body: Body): void {
      const { chapter: { id } } = journey, out = id !== 'room' && id !== 'end' && journey.phase !== 'inside' && journey.since > 1.6, now = context.currentTime;
      toSmall.gain.setTargetAtTime(out ? 0 : 0.5, now, 0.25); /* On the moon everything lasts, as if the sky were a hall. */ toLarge.gain.setTargetAtTime(out ? (id === 'moon' ? 1 : 0.5) : 0, now, 0.25);
      nature.update(dt, journey, body); music.update(dt, journey);
    },
    react(event: JourneyEvent): void { if (event.type === 'knocked') events.handle(); if (event.type === 'opening') events.swing(event.fast); },
  };
}

export function buildSound(): Ears {
  let context: AudioContext | null = null, desk: ReturnType<typeof buildDesk> | null = null, on = false, resting = false;
  const settle = () => { if (!context || !desk) return; if (on && !resting) void context.resume(); desk.master.gain.cancelScheduledValues(context.currentTime); desk.master.gain.setTargetAtTime(on && !resting ? 1 : 0, context.currentTime, on ? 0.35 : 0.12); const quiet = context; if (!on || resting) setTimeout(() => { if (!on || resting) void quiet.suspend(); }, 700); };
  return {
    get on() { return on; },
    toggle() {
      on = !on;
      if (on && !context) { context = new AudioContext({ latencyHint: 'interactive' }); desk = buildDesk(context); desk.master.gain.value = 0; void desk.load().catch((error: unknown) => { console.warn(error); }); }
      settle(); return on;
    },
    update(dt, journey, body) { if (on) desk?.update(dt, journey, body); },
    react(event) { if (on) desk?.react(event); },
    step(ground) { if (on) desk?.events.step(ground); },
    hear(noise: Noise) { if (on) desk?.events.hear(noise); },
    rest(now) { if (resting !== now) { resting = now; settle(); } },
  };
}
