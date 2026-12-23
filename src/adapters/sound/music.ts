/** Plays the score a moment ahead of time, so the notes stay even when the picture is busy. */
import { arrange, BAR, BARS, nextBar, partAt, type Part, type Tone } from '../../core/score.ts';
import type { Journey } from '../../core/journey.ts';
import { islandWeather } from '../../core/island.ts';
import { moonSky } from '../../core/moon.ts';
import { mountainWeather } from '../../core/mountain.ts';
import type { Samples } from './samples.ts';

const AHEAD = 0.35;
/** How each instrument begins and ends a note, and how loud it is beside the others. */
const TOUCH = { piano: { rise: 0.002, end: 0.5, loud: 0.95, side: 0 }, harp: { rise: 0.002, end: 0.7, loud: 0.62, side: -0.16 }, violin: { rise: 0.7, end: 1.1, loud: 0.42, side: -0.3 }, cello: { rise: 0.55, end: 1.1, loud: 0.62, side: 0.26 }, bass: { rise: 0.5, end: 1.2, loud: 0.7, side: 0.32 } } as const;
/** Glass that is struck: a clear tone, and three that don't belong to it and are gone at once. How high, how loud, and how many seconds. */
const GLASS = [[1, 1, 1.5], [1.003, 0.35, 1.9], [2.76, 0.3, 0.42], [5.4, 0.13, 0.16], [8.93, 0.05, 0.07]] as const;
/** Organ pipes: how loud each overtone is. */
const PIPES = [0, 1, 0.52, 0.24, 0.3, 0.05, 0.11, 0.02, 0.08];
/** How far into the feeling of a world the music is: two numbers from 0 to 1. */
const feeling = (id: string, story: number): readonly [number, number] => { if (id === 'island') { const { storm, wave } = islandWeather(story); return [storm, wave]; } if (id === 'mountain') return [mountainWeather(story).snow, 0]; if (id === 'moon') { const { saturn, path } = moonSky(story); return [saturn, path]; } return [0, 0]; };

export function buildMusic(context: BaseAudioContext, samples: Samples, to: AudioNode) {
  let part: Part | null = null, bar: number | null = null, begins = 0, stand = context.createGain(), recording: AudioBufferSourceNode | null = null, asked = false, endClock = 0, rolling = false; stand.connect(to);
  // Small, a little hollow, and at the right ear: the way into the shell.
  const shell = context.createGain(), hollow = context.createBiquadFilter(), thin = context.createBiquadFilter(), dull = context.createBiquadFilter(), ear = context.createStereoPanner(); hollow.type = 'peaking'; hollow.frequency.value = 620; hollow.Q.value = 1.6; hollow.gain.value = 7; thin.type = 'highpass'; thin.frequency.value = 210; dull.type = 'lowpass'; dull.frequency.value = 2300; ear.pan.value = 0.5; shell.gain.value = 0.17; shell.connect(thin).connect(hollow).connect(dull).connect(ear).connect(to);
  let parked: number | null = null;
  const pipes = context.createPeriodicWave(new Float32Array(PIPES.length), new Float32Array(PIPES)), pitch = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
  /** Two instruments nobody recorded, because they don't exist. */
  function make({ instrument, midi, at, long, loud }: Tone, start: number, stand: GainNode): void {
    const when = start + at, side = context.createStereoPanner(), f = pitch(midi); side.pan.value = ((midi * 7) % 11 / 5 - 1) * 0.45; side.connect(stand);
    const voice = (frequency: number, shape: (gain: AudioParam) => void, until: number, wave?: PeriodicWave) => { if (frequency > context.sampleRate / 2.2) return; const tone = context.createOscillator(), gain = context.createGain(); if (wave) tone.setPeriodicWave(wave); tone.frequency.value = frequency; shape(gain.gain); tone.connect(gain).connect(side); tone.start(when); tone.stop(until); };
    if (instrument === 'glass') { for (const [high, much, seconds] of GLASS) voice(f * high, (gain) => { gain.setValueAtTime(0, when); gain.linearRampToValueAtTime(loud * much * 0.2, when + 0.006); gain.setTargetAtTime(0, when + 0.006, seconds * (72 / midi) ** 1.5); }, when + Math.min(long, seconds * 5 + 0.2)); return; }
    // Two pipes that are never quite in tune, and the lower ones louder, because the ear hears them less.
    for (const apart of [0.9985, 1.0017]) voice(f * apart, (gain) => { const level = loud * 0.085 * (60 / midi) ** 1.3; gain.setValueAtTime(0, when); gain.linearRampToValueAtTime(level, when + 1.7); gain.setValueAtTime(level, when + long - 2); gain.linearRampToValueAtTime(0, when + long); }, when + long + 0.05, pipes);
  }
  function play(note: Tone, start: number, stand: GainNode): void {
    if (note.instrument === 'glass' || note.instrument === 'organ') { make(note, start, stand); return; }
    const { instrument, midi, at, long, loud } = note;
    const found = samples.note(instrument, midi); if (!found) return;
    const { rise, end, loud: part, side } = TOUCH[instrument], source = context.createBufferSource(), gain = context.createGain(), tone = context.createBiquadFilter(), pan = context.createStereoPanner(), when = start + at, stop = when + Math.min(long, found.buffer.duration / found.rate - 0.05);
    source.buffer = found.buffer; source.playbackRate.value = found.rate; tone.type = 'lowpass'; tone.frequency.value = 900 + 9000 * loud ** 1.2; pan.pan.value = side;
    // Every note a little different, the way a hand does it.
    const level = loud * part * (0.94 + 0.12 * ((midi * 7 + Math.round(at * 31)) % 10) / 10);
    gain.gain.setValueAtTime(0, when); gain.gain.linearRampToValueAtTime(level, when + rise); gain.gain.setValueAtTime(level, Math.max(when + rise, stop - end)); gain.gain.linearRampToValueAtTime(0, stop);
    source.connect(tone).connect(gain).connect(pan).connect(stand); source.start(when); source.stop(stop + 0.05);
  }
  /** Lets what still sounds fade, and gives the next part a clean start. */
  function hush(seconds: number, into: AudioNode = to): void { const old = stand; old.gain.setTargetAtTime(0, context.currentTime, seconds / 3); setTimeout(() => old.disconnect(), seconds * 2500 + 500); stand = context.createGain(); stand.connect(into); }

  return {
    /** The chord of this bar, or the long one the moon begins with. */
    chord: () => BARS[bar ?? 23]!,
    update(dt: number, journey: Journey): void {
      const { chapter: { id }, phase, since, story, time, opening, sealed, listening } = journey, now = context.currentTime, wanted = partAt(id, { phase, since, story, time, opening, listening });
      if (wanted === null && part !== null) { parked = null; hush(opening ? 2.6 : 1.2); part = bar = null; }
      // Into the shell and out again. Outside the music goes on where it was.
      if (wanted === 'shell' && part !== 'shell') { parked = part === null ? null : bar; hush(0.7, shell); part = bar = null; }
      if (wanted !== null && wanted !== 'shell' && part === 'shell') { hush(0.5); part = null; bar = parked; rolling = false; }
      if (wanted !== null) {
        if (part === null) begins = now + 0.06;
        if (now + AHEAD >= begins) { if (begins < now) begins = now + 0.05; bar = nextBar(wanted, bar); part = wanted; for (const tone of arrange(wanted, bar, ...feeling(id, story))) play(tone, begins, stand); begins += BAR[wanted]; }
      }
      if (id === 'island' && story > 40 && !rolling && !opening && !listening) { const roll = samples.get('roll'); if (roll) { rolling = true; const source = context.createBufferSource(), gain = context.createGain(); Object.assign(source, { buffer: roll, loop: true, loopStart: 2, loopEnd: 6 }); gain.gain.setValueAtTime(0.0001, now); gain.gain.exponentialRampToValueAtTime(0.34, now + 20); source.connect(gain).connect(stand); source.start(now); } }
      // The real thing, for the last room: the whole piece, as Kimiko Ishizaka plays it.
      if ((id === 'moon' && story > 12 || id === 'end') && !asked) { asked = true; void samples.load('prelude').catch(() => undefined); }
      if (id === 'end' && sealed) {
        endClock += dt; const piece = samples.get('prelude');
        if (!recording && piece && endClock > 2.2 && endClock < piece.duration) { recording = context.createBufferSource(); recording.buffer = piece; const gain = context.createGain(); gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(3.1, now + 0.05); recording.connect(gain).connect(to); recording.start(now, endClock - 2.2); }
      }
    },
  };
}
export type Music = ReturnType<typeof buildMusic>;
