/** Everything that happens once: a step, a door, a wall, a strike. */
import type { Noise } from '../../ports/ears.ts';
import { chance } from '../time/luck.ts';
import type { Samples } from './samples.ts';
import { noise } from './space.ts';

export function buildEvents(context: BaseAudioContext, samples: Samples, dry: AudioNode, wet: AudioNode, outdoors: AudioNode, /** What the music holds right now. */ chord: () => readonly number[]) {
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

  /** A small clear tone, like a glass touched with a spoon. */
  function ring(at: number, pitch: number, loud: number, long: number, side: number): void { for (const [high, much, short] of [[1, 1, 1], [2.76, 0.28, 0.3], [5.4, 0.1, 0.12]] as const) { if (pitch * high > context.sampleRate / 2.2) continue; const tone = context.createOscillator(), gain = fade(at, loud * much, long * short, 0.005); tone.frequency.value = pitch * high; tone.connect(gain); out(gain, side, 0.9); tone.start(at); tone.stop(at + long * short + 0.1); } }
  /** The voice of something as large as a whale: a slow slide up and down through a throat of many metres. */
  function call(at: number, far: number, side: number, size: number): void {
    const near = Math.max(0.12, 1 - far / 240), long = around(3.4, 0.2) * size ** 0.5, low = around(74, 0.1) / size ** 0.6, throat = context.createBiquadFilter(), gain = context.createGain(), dull = context.createBiquadFilter();
    gain.gain.setValueAtTime(0, at); gain.gain.linearRampToValueAtTime(0.5 * near, at + long * 0.3); gain.gain.setValueAtTime(0.5 * near, at + long * 0.55); gain.gain.linearRampToValueAtTime(0, at + long);
    throat.type = 'bandpass'; throat.Q.value = 2.2; throat.frequency.setValueAtTime(low * 2.2, at); throat.frequency.linearRampToValueAtTime(low * 6.5, at + long * 0.45); throat.frequency.linearRampToValueAtTime(low * 2.6, at + long); dull.type = 'lowpass'; dull.frequency.value = 300 + 1500 * near;
    for (const [high, loud] of [[1, 1], [1.006, 0.8], [2.01, 0.35]] as const) { const tone = context.createOscillator(), much = context.createGain(), shiver = context.createOscillator(), depth = context.createGain(); tone.type = 'sawtooth'; tone.frequency.setValueAtTime(low * high, at); tone.frequency.linearRampToValueAtTime(low * high * 1.9, at + long * 0.42); tone.frequency.linearRampToValueAtTime(low * high * 1.12, at + long); shiver.frequency.value = around(5.1, 0.2); depth.gain.value = low * 0.03; shiver.connect(depth).connect(tone.frequency); much.gain.value = loud * 0.6; tone.connect(much).connect(throat); for (const one of [tone, shiver]) { one.start(at); one.stop(at + long + 0.1); } }
    throat.connect(dull).connect(gain); out(gain, side, 1.1); if (far < 60) puff(at, { loud: 0.4 * near, long: 2.6, rise: 1.8, tone: 90, to: 60, sharp: 0.6, deep: true, side, echoes: 0.5 });
  }

  return {
    step(ground: string): void {
      const at = context.currentTime + 0.01, side = (foot = -foot) * 0.09, soft = around(1, 0.2);
      if (ground === 'wood') { thump(at, around(118), 62, 0.2 * soft, 0.09, side, 0.3); puff(at, { loud: 0.075 * soft, long: 0.05, tone: around(620), sharp: 1.2, side, echoes: 0.35 }); puff(at + around(0.13), { loud: 0.03 * soft, long: 0.05, tone: around(1250), side, echoes: 0.3 }); if (chance() < 0.34) creak(at + 0.05, around(0.28, 0.4), 0.09, around(55, 0.4), around(85, 0.4)); return; }
      if (ground === 'snow') {
        // Dry snow doesn't rustle, it creaks: hundreds of grains that break one after another.
        thump(at, around(96), 52, 0.1 * soft, 0.1, side, 0.02); puff(at, { loud: 0.075 * soft, long: 0.2, rise: 0.05, tone: around(900), sharp: 0.5, side, echoes: 0.02 });
        for (let i = 0; i < 26; i++) puff(at + 0.01 + i * 0.0085 * around(1, 0.5), { loud: (0.03 + chance() * 0.075) * soft * Math.sin((i + 2) / 29 * Math.PI), long: 0.008 + chance() * 0.012, tone: around(2100 + i * 42, 0.3), sharp: 2.6, side, echoes: 0.02 }); return;
      }
      if (ground === 'dust') { thump(at, around(66), 36, 0.2 * soft, 0.2, side, 0.12); puff(at, { loud: 0.09 * soft, long: 0.3, rise: 0.05, tone: around(260), kind: 'lowpass', sharp: 0.4, side, echoes: 0.12 }); return; }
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
      if (what.kind === 'freeze') {
        // Ice runs over the walls: ticks that get denser, a few that ring, and wood that shrinks.
        for (let i = 0; i < 90; i++) { const later = chance() ** 0.6 * 3; puff(at + later, { loud: 0.012 + chance() ** 3 * 0.11, long: 0.006 + chance() * 0.02, tone: 2600 + chance() * 5600, sharp: 5, side: chance() * 1.8 - 0.9, echoes: 0.5 }); }
        for (let i = 0; i < 9; i++) ring(at + 0.3 + chance() * 2.6, 1500 + chance() * 3300, 0.022 + chance() * 0.02, 0.5, chance() * 1.6 - 0.8);
        for (const [later, loud] of [[0.5, 0.2], [1.15, 0.26], [1.3, 0.2]] as const) creak(at + later, 0.7, loud, 34, 112); thump(at + 1.2, 52, 30, 0.42, 0.7, -0.4, 0.5); return;
      }
      if (what.kind === 'rip') {
        // Nails, plaster and wood let go at once, and the wind carries it off.
        const { side, heavy } = what; creak(at, 0.34, 0.42 * heavy, 60, 210); thump(at + 0.05, 92, 30, 0.75 * heavy, 0.5, side * 0.4, 0.4);
        puff(at, { loud: 0.5 * heavy, long: 0.5, rise: 0.04, tone: 380, to: 2400, sharp: 0.5, side: side * 0.7, echoes: 0.3 }); puff(at + 0.2, { loud: 0.4 * heavy, long: 1.3, rise: 0.2, tone: 1500, to: 240, sharp: 0.6, side, echoes: 0.3 });
        for (let i = 0; i < 18; i++) puff(at + chance() * 0.55, { loud: 0.05 + chance() * 0.13, long: 0.012 + chance() * 0.03, tone: 700 + chance() * 3600, sharp: 3, side: side + chance() - 0.5, echoes: 0.35 }); return;
      }
      if (what.kind === 'crack') {
        // The slope breaks far above. A sharp line first, then a deep fall, and the echo from the other side.
        const { side } = what; for (const [later, loud, from] of [[0, 0.5, side], [0.05, 0.34, side * 0.6], [0.62, 0.12, -side], [1.05, 0.06, side]] as const) puff(at + later, { loud, long: 0.11, tone: around(1700), sharp: 0.5, side: from, echoes: 0.7 });
        thump(at, 64, 21, 0.9, 1.9, side * 0.3, 0.5); play('thunder3', at + 0.12, 0.5, { rate: 0.55, tone: 760, side: side * 0.6, echoes: 0.4, far: true }); return;
      }
      if (what.kind === 'adrift') {
        // Here nothing breaks. The weight goes out of the house, and the sound with it.
        thump(at, 41, 64, 0.4, 2.8, 0, 0.7); puff(at, { loud: 0.2, long: 2.6, rise: 1.4, tone: 900, to: 90, sharp: 0.5, echoes: 0.6 }); for (const [later, side] of [[0.5, 0], [1.1, 0.2], [1.5, -0.7], [1.9, 0.7]] as const) { thump(at + later, 58, 40, 0.24, 0.5, side, 0.8); puff(at + later, { loud: 0.08, long: 0.2, tone: 420, kind: 'lowpass', deep: true, side, echoes: 0.8 }); }
        for (let i = 0; i < 16; i++) puff(at + 0.4 + chance() * 3, { loud: 0.01 + chance() * 0.03, long: 0.02 + chance() * 0.05, tone: 500 + chance() * 900, sharp: 3, side: chance() * 1.6 - 0.8, echoes: 0.8 }); return;
      }
      if (what.kind === 'chime') {
        // Up through three octaves of the chord the organ holds, and down again.
        const turn = what.which % 22, step = turn < 12 ? turn : 22 - turn, midi = chord()[1 + step % 4]! + 12 + 12 * Math.floor(step / 4); ring(at, 440 * 2 ** ((midi - 69) / 12), 0.12 * what.loud * (72 / midi) ** 1.2, 1.2 + what.loud, what.side); if (what.loud > 0.9) thump(at, 98, 74, 0.2, 0.9, what.side * 0.5, 0.8); return;
      }
      if (what.kind === 'lift') {
        // Wet sand lets go, and drops run off something hollow.
        puff(at, { loud: 0.13, long: 0.24, rise: 0.05, tone: 700, to: 1900, sharp: 0.7, side: 0.2, echoes: 0.05 }); puff(at + 0.16, { loud: 0.07, long: 0.05, rise: 0.008, tone: 540, to: 1500, sharp: 5, side: 0.25, echoes: 0.05 });
        for (let i = 0; i < 5; i++) ring(at + 0.35 + i * around(0.17, 0.5), 900 + chance() * 900, 0.012, 0.12, 0.4); puff(at + 0.5, { loud: 0.09, long: 0.9, rise: 0.4, tone: 480, sharp: 2.4, side: 0.45, echoes: 0 }); return;
      }
      if (what.kind === 'drop') { thump(at + 0.4, 150, 74, 0.2, 0.09, 0.2, 0.05); puff(at + 0.4, { loud: 0.13, long: 0.13, tone: 620, sharp: 0.7, side: 0.2, echoes: 0.05 }); puff(at + 0.41, { loud: 0.05, long: 0.05, tone: 1650, sharp: 6, side: 0.2, echoes: 0.05 }); return; }
      if (what.kind === 'knock') {
        // Without air the sound comes up through the boots: a dull knock, and the ground that answers.
        const { side, far, hard, landed } = what, loud = (landed ? 0.3 : 0.55) * (0.4 + 0.6 * hard) / (1 + far * 0.09); thump(at, landed ? 88 : 132, landed ? 46 : 58, loud, landed ? 0.24 : 0.16, side, 0.7);
        puff(at, { loud: loud * 0.4, long: 0.05, tone: around(landed ? 420 : 760), sharp: 2.2, side, echoes: 0.6 }); if (!landed) puff(at + 0.02, { loud: loud * 0.22, long: 0.3, rise: 0.03, tone: 300, kind: 'lowpass', sharp: 0.4, side, echoes: 0.2 }); return;
      }
      if (what.kind === 'aurora') {
        // The chord runs up like a hand over a harp of ice, from where the player looks out to both sides, and the air shimmers after it.
        const { side, which } = what, notes = chord().slice(1), steps = 13, down = which % 2 === 1;
        for (let i = 0; i < steps; i++) { const k = down ? steps - 1 - i : i, midi = notes[k % 4]! + 12 * (1 + Math.floor(k / 4)); ring(at + 0.02 + i * 0.085 + i * i * 0.004, 440 * 2 ** ((midi - 69) / 12), 0.075 * (72 / midi) ** 1.3 * (1 - i * 0.035), 2.6, Math.max(-1, Math.min(1, side * (1 - i / steps) + (i % 2 ? 1 : -1) * i / steps * 0.9))); }
        thump(at, 52, 78, 0.2, 2.6, side * 0.3, 0.6); for (const [later, from] of [[0.05, side], [0.5, -0.8], [0.7, 0.8]] as const) puff(at + later, { loud: 0.035, long: 2.2, rise: 0.8, tone: 2400, to: 6800, sharp: 1.4, side: from, echoes: 0.9 }); return;
      }
      if (what.kind === 'call') { call(at, what.far, what.side, what.size); return; }
      // Thunder arrives after the light, and the far one has lost its sharp part on the way.
      const { far, side, size } = what, near = Math.max(0, 1 - far / 700), later = at + Math.min(2.4, far / 340), name = far < 160 ? 'thunder3' : `thunder${[6, 1, 5, 2, 4, 3][strikes++ % 6]!}`;
      play(name, later, (0.34 + 0.6 * near) * size, { rate: around(far < 160 ? 1 : 0.9, 0.05), tone: 900 + 15_000 * near ** 1.4, side: side * 0.6, echoes: 0, far: true });
      thump(later, 58, 24, 0.4 * near * size, 1.6, side * 0.3, 0); if (far < 160) puff(later, { loud: 0.55, long: 0.12, tone: 3200, sharp: 0.3, side, echoes: 0.6 });
    },
  };
}
export type Events = ReturnType<typeof buildEvents>;
