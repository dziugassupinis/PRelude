/** Everything that happens once: a step, a door, a wall, a strike. */
import type { Noise } from '../../ports/ears.ts';
import { chance } from '../time/luck.ts';
import type { Samples } from './samples.ts';
import { noise } from './space.ts';

export function buildEvents(context: BaseAudioContext, samples: Samples, dry: AudioNode, wet: AudioNode, outdoors: AudioNode) {
  const hiss = noise(context, 2, 0), dust = noise(context, 2, 0.75); let strikes = 0, foot = 1;
  const around = (middle: number, spread = 0.12) => middle * (1 + (chance() * 2 - 1) * spread);
  /** A gain that opens at once and falls away. */
  function fade(at: number, loud: number, seconds: number, rise = 0.003): GainNode { const gain = context.createGain(); gain.gain.setValueAtTime(0.0001, at); gain.gain.linearRampToValueAtTime(Math.max(0.0002, loud), at + rise); gain.gain.exponentialRampToValueAtTime(0.0001, at + rise + seconds); return gain; }
  function out(node: AudioNode, side: number, echoes: number, far = false): void { const pan = context.createStereoPanner(); pan.pan.value = Math.max(-1, Math.min(1, side)); node.connect(pan); pan.connect(far ? outdoors : dry); if (echoes > 0) { const send = context.createGain(); send.gain.value = echoes; pan.connect(send).connect(wet); } }
  function puff(at: number, options: { loud: number; long: number; tone: number; sharp?: number; kind?: BiquadFilterType; to?: number; rise?: number; side?: number; echoes?: number; deep?: boolean }): void {
    const { loud, long, tone, sharp = 0.8, kind = 'bandpass', to, rise = 0.003, side = 0, echoes = 0.2, deep = false } = options, source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = fade(at, loud, long, rise);
    source.buffer = deep ? dust : hiss; source.loop = true; filter.type = kind; filter.Q.value = sharp; filter.frequency.setValueAtTime(tone, at); if (to) filter.frequency.exponentialRampToValueAtTime(to, at + rise + long);
    source.connect(filter).connect(gain); out(gain, side, echoes); source.start(at, chance()); source.stop(at + rise + long + 0.05);
  }
  function thump(at: number, from: number, to: number, loud: number, long: number, side = 0, echoes = 0.2): void { const tone = context.createOscillator(), gain = fade(at, loud, long, 0.004); tone.frequency.setValueAtTime(from, at); tone.frequency.exponentialRampToValueAtTime(to, at + long * 0.7); tone.connect(gain); out(gain, side, echoes); tone.start(at); tone.stop(at + long + 0.05); }
  function play(name: string, at: number, loud: number, options: { rate?: number; tone?: number; side?: number; echoes?: number; far?: boolean } = {}): void {
    const buffer = samples.get(name); if (!buffer) return;
    const { rate = 1, tone = 15_900, side = 0, echoes = 0.2, far = false } = options, source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = buffer; source.playbackRate.value = rate; filter.type = 'lowpass'; filter.frequency.value = tone; gain.gain.value = loud; source.connect(filter).connect(gain); out(gain, side, echoes, far); source.start(at);
  }
  /** Old wood that gives way: many tiny clicks, whose speed is the note one hears. */
  function creak(at: number, long: number, loud: number, from: number, to: number): void {
    const count = Math.floor(long * (from + to) / 2), tone = context.createBiquadFilter(), body = context.createBiquadFilter(), gain = context.createGain(), clicks = context.createBuffer(1, Math.ceil(long * context.sampleRate), context.sampleRate), data = clicks.getChannelData(0); let t = 0;
    for (let i = 0; i < count && t < long; i++) { const k = t / long, i0 = Math.floor(t * context.sampleRate), power = Math.sin(k * Math.PI) ** 0.7 * (0.5 + chance() * 0.5); for (let j = 0; j < 30 && i0 + j < data.length; j++) data[i0 + j] = data[i0 + j]! + (chance() * 2 - 1) * power * Math.exp(-j / 7); t += around(1 / (from + (to - from) * k), 0.22); }
    const source = context.createBufferSource(); source.buffer = clicks; tone.type = 'bandpass'; tone.frequency.value = around(880); tone.Q.value = 5; body.type = 'peaking'; body.frequency.value = around(1900); body.Q.value = 4; body.gain.value = 9; gain.gain.value = loud; source.connect(tone).connect(body).connect(gain); out(gain, 0.15, 0.35); source.start(at);
  }

  return {
    step(ground: string): void {
      const at = context.currentTime + 0.01, side = (foot = -foot) * 0.09, soft = around(1, 0.2);
      if (ground === 'wood') { thump(at, around(118), 62, 0.2 * soft, 0.09, side, 0.3); puff(at, { loud: 0.075 * soft, long: 0.05, tone: around(620), sharp: 1.2, side, echoes: 0.35 }); puff(at + around(0.13), { loud: 0.03 * soft, long: 0.05, tone: around(1250), side, echoes: 0.3 }); if (chance() < 0.34) creak(at + 0.05, around(0.28, 0.4), 0.09, around(55, 0.4), around(85, 0.4)); return; }
      const wet = ground === 'wet sand';
      puff(at, { loud: (wet ? 0.1 : 0.085) * soft, long: 0.12, rise: 0.018, tone: around(wet ? 620 : 1500), sharp: 0.6, side, echoes: 0.03 }); puff(at + around(0.15), { loud: (wet ? 0.07 : 0.065) * soft, long: 0.16, rise: 0.04, tone: around(wet ? 1050 : 2600), sharp: 0.7, side, echoes: 0.03 });
      if (wet) puff(at + around(0.21), { loud: 0.055 * soft, long: 0.07, rise: 0.01, tone: around(520), to: around(1500), sharp: 5, side, echoes: 0.03 }); else thump(at, around(86), 50, 0.07 * soft, 0.08, side, 0);
    },
    handle(): void { const at = context.currentTime; for (const [later, loud, tone] of [[0, 0.12, 2600], [0.045, 0.06, 3900], [0.21, 0.14, 1700]] as const) puff(at + later, { loud, long: 0.035, tone: around(tone), sharp: 5, echoes: 0.5 }); thump(at + 0.21, 190, 90, 0.12, 0.07, 0, 0.4); },
    /** The door swings, and a breath of the next world comes with it. */
    swing(fast: boolean): void {
      // In the storm the wind takes the door out of the hand.
      if (fast) { const at = context.currentTime + 0.08; creak(at, 0.42, 0.24, 70, 150); puff(at, { loud: 0.3, long: 0.7, rise: 0.16, tone: 340, to: 1500, sharp: 0.5, echoes: 0.4 }); thump(at + 0.55, 88, 40, 0.5, 0.3, -0.3, 0.6); puff(at + 0.55, { loud: 0.2, long: 0.1, tone: 480, sharp: 0.7, side: -0.3, echoes: 0.6 }); return; }
      const at = context.currentTime + 0.3; creak(at, 1.9, 0.2, 38, 74); puff(at, { loud: 0.11, long: 2.4, rise: 0.9, tone: 260, to: 700, sharp: 0.5, echoes: 0.4 }); thump(at, 48, 38, 0.16, 2.2, 0, 0.6); },
    hear(what: Noise): void {
      const at = context.currentTime;
      if (what.kind === 'shut') { thump(at, 96, 46, 0.42, 0.24, 0, 0.7); puff(at, { loud: 0.16, long: 0.09, tone: 520, sharp: 0.7, echoes: 0.7 }); puff(at + 0.03, { loud: 0.07, long: 0.03, tone: 2300, sharp: 4, echoes: 0.6 }); return; }
      if (what.kind === 'tremble') {
        // The house notices first: deep shaking, plaster that ticks and cracks, then a pull of air.
        puff(at, { loud: 0.85, long: 1.6, rise: 1.0, tone: 62, sharp: 1.1, deep: true, echoes: 0.4 }); thump(at, 34, 46, 0.35, 1.7, 0, 0.5);
        for (let i = 0; i < 26; i++) puff(at + 0.15 + (chance() ** 0.7) * 1.35, { loud: 0.02 + chance() * 0.1, long: 0.012 + chance() * 0.05, tone: 900 + chance() * 3800, sharp: 2.5, side: chance() * 1.6 - 0.8, echoes: 0.6 });
        for (const [later, side] of [[0.55, -0.6], [0.95, 0.7], [1.3, 0]] as const) creak(at + later, 0.5, 0.26 + 0 * side, 90, 30);
        puff(at + 1.0, { loud: 0.22, long: 1.8, rise: 0.7, tone: 300, to: 2200, sharp: 0.4, echoes: 0.3 }); return;
      }
      if (what.kind === 'wall') {
        const { side, heavy } = what;
        thump(at, 74, 27, 0.85 * heavy, 0.7, side * 0.4, 0.5); play('drum', at, 0.5 * heavy, { rate: 0.55, tone: 500, side: side * 0.4, echoes: 0.6 });
        puff(at, { loud: 0.75 * heavy, long: 0.34, tone: 900, to: 140, kind: 'lowpass', deep: true, side, echoes: 0.5 }); puff(at + 0.02, { loud: 0.2 * heavy, long: 1.5, rise: 0.06, tone: 2600, to: 700, sharp: 0.4, side, echoes: 0.3 });
        for (let i = 0; i < 14; i++) puff(at + 0.05 + chance() ** 2 * 1.1, { loud: 0.02 + chance() * 0.07, long: 0.02 + chance() * 0.04, tone: 700 + chance() * 2600, sharp: 3, side: side + chance() - 0.5, echoes: 0.4 }); return;
      }
      if (what.kind !== 'thunder') return;
      // Thunder arrives after the light, and the far one has lost its sharp part on the way.
      const { far, side, size } = what, near = Math.max(0, 1 - far / 700), later = at + Math.min(2.4, far / 340), name = far < 160 ? 'thunder3' : `thunder${[6, 1, 5, 2, 4, 3][strikes++ % 6]!}`;
      play(name, later, (0.34 + 0.6 * near) * size, { rate: around(far < 160 ? 1 : 0.9, 0.05), tone: 900 + 15_000 * near ** 1.4, side: side * 0.6, echoes: 0, far: true });
      thump(later, 58, 24, 0.4 * near * size, 1.6, side * 0.3, 0); if (far < 160) puff(later, { loud: 0.55, long: 0.12, tone: 3200, sharp: 0.3, side, echoes: 0.6 });
    },
  };
}
export type Events = ReturnType<typeof buildEvents>;
