/** Noise and echoes, made instead of recorded. */
import { chance } from '../time/luck.ts';

/** `deep` 0 is hiss, 1 is a rumble. */
export function noise(context: BaseAudioContext, seconds: number, deep = 0): AudioBuffer {
  const out = context.createBuffer(2, seconds * context.sampleRate, context.sampleRate);
  for (let c = 0; c < 2; c++) { const to = out.getChannelData(c); let slow = 0; for (let i = 0; i < to.length; i++) { const white = chance() * 2 - 1; slow = slow * 0.985 + white * 0.015; to[i] = white * (1 - deep) * 0.5 + slow * deep * 5; } const melt = 4000; for (let i = 0; i < melt; i++) { const t = i / melt; to[to.length - melt + i] = to[to.length - melt + i]! * (1 - t) + to[i]! * t; } }
  return out;
}
/** The echo of a place: `seconds` to fade, `dull` from 0 bright to 1 dark, `early` for close walls. */
export function echo(context: BaseAudioContext, seconds: number, dull: number, early: number): ConvolverNode {
  const { sampleRate } = context, length = Math.floor(seconds * sampleRate), buffer = context.createBuffer(2, length, sampleRate);
  for (let c = 0; c < 2; c++) { const to = buffer.getChannelData(c); let held = 0; for (let i = 0; i < length; i++) { const t = i / length, k = 1 - dull * (0.4 + 0.58 * t); held += ((chance() * 2 - 1) - held) * k; to[i] = held * (1 - t) ** 2.6 * Math.min(1, i / (0.004 * sampleRate)); } for (let n = 0; n < 7; n++) { const i = Math.floor((0.004 + chance() * 0.03) * sampleRate); if (i < length) to[i] = to[i]! + (chance() * 2 - 1) * early; } }
  const node = context.createConvolver(); node.buffer = buffer; return node;
}
