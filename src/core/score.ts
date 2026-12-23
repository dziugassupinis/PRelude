import type { ChapterId } from './chapters.ts';

/**
 * Bach's Prelude in C major, BWV 846, bar by bar. Each bar is one broken chord of five notes, from
 * low to high, played twice. Numbers are keys of a piano keyboard, 60 is the C in the middle.
 */
export const BARS: readonly (readonly [number, number, number, number, number])[] = [
  [60, 64, 67, 72, 76], [60, 62, 69, 74, 77], [59, 62, 67, 74, 77], [60, 64, 67, 72, 76], [60, 64, 69, 76, 81],
  [60, 62, 66, 69, 74], [59, 62, 67, 74, 79], [59, 60, 64, 67, 72], [57, 60, 64, 67, 72], [50, 57, 62, 66, 72],
  [55, 59, 62, 67, 71], [55, 58, 64, 67, 73], [53, 57, 62, 69, 74], [53, 56, 62, 65, 71], [52, 55, 60, 67, 72],
  [52, 53, 57, 60, 65], [50, 53, 57, 60, 65], [43, 50, 55, 59, 65], [48, 52, 55, 60, 64], [48, 55, 58, 60, 64],
  [41, 53, 57, 60, 64], [42, 48, 57, 60, 63], [44, 53, 59, 60, 62], [43, 53, 55, 59, 62], [43, 52, 55, 60, 64],
  [43, 50, 55, 60, 65], [43, 50, 55, 59, 65], [43, 51, 57, 60, 66], [43, 52, 55, 60, 67], [43, 50, 55, 60, 65],
  [43, 50, 55, 59, 65], [36, 48, 55, 58, 64],
];
/** The order in which Bach breaks each chord, as places in the bar's list. */
const FIGURE = [0, 1, 2, 3, 4, 2, 3, 4] as const;

/** Bars that belong together, by their place in the list. The storm lives on the restless chords in the middle, the wave on the long low G that only the last room resolves. */
const PARTS = { first: [0, 3], bright: [4, 10], dark: [11, 22], waiting: [23, 30] } as const;
export type Part = keyof typeof PARTS;

/** What plays now, or null for silence. */
export function partAt(chapter: ChapterId, now: { readonly phase: string; readonly since: number; readonly story: number; readonly time: number; readonly opening: boolean }): Part | null {
  if (now.opening) return null;
  if (chapter === 'room') return now.time > 1.6 ? 'first' : null;
  if (chapter === 'island') return now.phase === 'inside' || now.since < 1.5 ? null : now.story < 19 ? 'bright' : now.story < 43 ? 'dark' : 'waiting';
  return null;
}
/** The bar after `before`. Goes on inside a part, and jumps to the start of a new one. */
export function nextBar(part: Part, before: number | null): number { const [from, to] = PARTS[part]; return before !== null && before >= from && before < to ? before + 1 : from; }

export type Instrument = 'piano' | 'harp' | 'violin' | 'cello' | 'bass';
export interface Tone { readonly instrument: Instrument; readonly midi: number; /** Seconds after the bar begins. */ readonly at: number; readonly long: number; /** 0 to 1. */ readonly loud: number }
/** Seconds one bar takes. */
export const BAR: Record<Part, number> = { first: 5.6, bright: 4.2, dark: 3.9, waiting: 3.6 };

/** One bar, arranged for the world it sounds in. `storm` and `wave` go from 0 to 1. */
export function arrange(part: Part, bar: number, storm: number, wave: number): Tone[] {
  const chord = BARS[bar]!, length = BAR[part], tones: Tone[] = [];
  // The empty room: one hand, one note at a time, each left alone to fade.
  if (part === 'first') return FIGURE.map((which, i) => ({ instrument: 'piano', midi: chord[which], at: i * length / 8, long: i === 0 ? 5 : 2.6, loud: i === 0 ? 0.62 : 0.5 - 0.1 * Number(i > 4) }));
  const harp = 0.62 * (1 - 0.72 * storm) * (1 - 0.6 * wave);
  for (let i = 0; i < 16; i++) { const which = FIGURE[i % 8]!; tones.push({ instrument: 'harp', midi: chord[which], at: i * length / 16, long: 2.8, loud: harp * (which === 0 ? 1 : 0.72 + 0.05 * which) * (i < 8 ? 1 : 0.84) }); }
  // Strings hold the chord and overlap into the next bar.
  const held = length + 1.1, bow = 0.36 + 0.5 * storm + 0.42 * wave;
  tones.push({ instrument: 'cello', midi: chord[0], at: 0, long: held, loud: bow }, { instrument: 'cello', midi: chord[1], at: 0, long: held, loud: bow * 0.6 }, { instrument: 'violin', midi: chord[3], at: 0, long: held, loud: bow * 0.62 }, { instrument: 'violin', midi: chord[4], at: 0, long: held, loud: bow * 0.7 });
  if (storm > 0.3) tones.push({ instrument: 'bass', midi: chord[0] - 12 < 31 ? chord[0] : chord[0] - 12, at: 0, long: held, loud: 0.3 + 0.5 * storm });
  return tones;
}
