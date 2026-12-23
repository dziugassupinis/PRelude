/** Plays the score a moment ahead of time, so the notes stay even when the picture is busy. */
import { arrange, BAR, nextBar, partAt, type Part, type Tone } from '../../core/score.ts';
import type { Journey } from '../../core/journey.ts';
import { islandWeather } from '../../core/island.ts';
import type { Samples } from './samples.ts';

const AHEAD = 0.35;
/** How each instrument begins and ends a note, and how loud it is beside the others. */
const TOUCH = { piano: { rise: 0.002, end: 0.5, loud: 0.95, side: 0 }, harp: { rise: 0.002, end: 0.7, loud: 0.62, side: -0.16 }, violin: { rise: 0.7, end: 1.1, loud: 0.42, side: -0.3 }, cello: { rise: 0.55, end: 1.1, loud: 0.62, side: 0.26 }, bass: { rise: 0.5, end: 1.2, loud: 0.7, side: 0.32 } } as const;

export function buildMusic(context: BaseAudioContext, samples: Samples, to: AudioNode) {
  let part: Part | null = null, bar: number | null = null, begins = 0, stand = context.createGain(), recording: AudioBufferSourceNode | null = null, asked = false, endClock = 0, rolling = false; stand.connect(to);
  function play({ instrument, midi, at, long, loud }: Tone, start: number, stand: GainNode): void {
    const found = samples.note(instrument, midi); if (!found) return;
    const { rise, end, loud: part, side } = TOUCH[instrument], source = context.createBufferSource(), gain = context.createGain(), tone = context.createBiquadFilter(), pan = context.createStereoPanner(), when = start + at, stop = when + Math.min(long, found.buffer.duration / found.rate - 0.05);
    source.buffer = found.buffer; source.playbackRate.value = found.rate; tone.type = 'lowpass'; tone.frequency.value = 900 + 9000 * loud ** 1.2; pan.pan.value = side;
    // Every note a little different, the way a hand does it.
    const level = loud * part * (0.94 + 0.12 * ((midi * 7 + Math.round(at * 31)) % 10) / 10);
    gain.gain.setValueAtTime(0, when); gain.gain.linearRampToValueAtTime(level, when + rise); gain.gain.setValueAtTime(level, Math.max(when + rise, stop - end)); gain.gain.linearRampToValueAtTime(0, stop);
    source.connect(tone).connect(gain).connect(pan).connect(stand); source.start(when); source.stop(stop + 0.05);
  }
  /** Lets what still sounds fade, and gives the next part a clean start. */
  function hush(seconds: number): void { const old = stand; old.gain.setTargetAtTime(0, context.currentTime, seconds / 3); setTimeout(() => old.disconnect(), seconds * 2500 + 500); stand = context.createGain(); stand.connect(to); }

  return {
    update(dt: number, journey: Journey): void {
      const { chapter: { id }, phase, since, story, time, opening, sealed } = journey, now = context.currentTime, wanted = partAt(id, { phase, since, story, time, opening }), weather = islandWeather(id === 'island' ? story : 0);
      if (wanted === null && part !== null) { hush(opening ? 2.6 : 1.2); part = bar = null; }
      if (wanted !== null) {
        if (part === null) begins = now + 0.06;
        if (now + AHEAD >= begins) { if (begins < now) begins = now + 0.05; bar = nextBar(wanted, bar); part = wanted; for (const tone of arrange(wanted, bar, weather.storm, weather.wave)) play(tone, begins, stand); begins += BAR[wanted]; }
      }
      if (id === 'island' && story > 40 && !rolling && !opening) { const roll = samples.get('roll'); if (roll) { rolling = true; const source = context.createBufferSource(), gain = context.createGain(); Object.assign(source, { buffer: roll, loop: true, loopStart: 2, loopEnd: 6 }); gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(0.34, now + 20); source.connect(gain).connect(stand); source.start(now); } }
      // The real thing, for the last room: the whole piece, as Kimiko Ishizaka plays it.
      if ((id === 'island' && story > 30 || id === 'end') && !asked) { asked = true; void samples.load('prelude').catch(() => undefined); }
      if (id === 'end' && sealed) {
        endClock += dt; const piece = samples.get('prelude');
        if (!recording && piece && endClock > 2.2 && endClock < piece.duration) { recording = context.createBufferSource(); recording.buffer = piece; const gain = context.createGain(); gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(3.1, now + 0.05); recording.connect(gain).connect(to); recording.start(now, endClock - 2.2); }
      }
    },
  };
}
export type Music = ReturnType<typeof buildMusic>;
