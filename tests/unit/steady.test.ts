import { describe, expect, it } from 'vitest';
import { Steady } from '../../src/adapters/time/steady.ts';

/** Feeds frames of these lengths, in milliseconds, and counts how often it asks for less. */
const feed = (steady: Steady, frames: number, length: (i: number) => number): number => { let asks = 0; for (let i = 0; i < frames; i++) if (steady.tooSlow(length(i) / 1000)) asks += 1; return asks; };

describe('keeping up with the screen', () => {
  it('leaves a smooth picture alone, on slow and fast screens', () => {
    expect(feed(new Steady(), 900, () => 8.3)).toBe(0);
    expect(feed(new Steady(), 900, () => 16.7)).toBe(0);
  });
  it('notices a fast screen that misses every fourth frame', () => { expect(feed(new Steady(), 200, (i) => (i % 4 ? 8.3 : 16.7))).toBeGreaterThan(0); });
  it('ignores a single hiccup and a sleeping tab', () => { expect(feed(new Steady(), 900, (i) => (i === 300 ? 120 : i === 500 ? 9000 : 8.3))).toBe(0); });
});
