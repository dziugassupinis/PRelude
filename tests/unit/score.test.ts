import { describe, expect, it } from 'vitest';
import { arrange, BAR, BARS, nextBar, partAt, type Part } from '../../src/core/score.ts';

const still = { phase: 'outside', since: 20, story: 5, time: 20, opening: false }, PARTS: Part[] = ['first', 'bright', 'dark', 'wave', 'glass', 'organ'];

describe('the score', () => {
  it('has only chords that climb, on keys the recorded instruments have', () => {
    for (const chord of BARS) { expect([...chord].sort((a, b) => a - b)).toEqual([...chord]); expect(chord[0]).toBeGreaterThanOrEqual(36); expect(chord[4]).toBeLessThanOrEqual(81); }
  });

  it('is quiet while a door opens and before the walls fall', () => {
    expect(partAt('room', { ...still, opening: true })).toBeNull();
    expect(partAt('island', { ...still, phase: 'inside' })).toBeNull();
    expect(partAt('island', { ...still, phase: 'unfolding', since: 0.5 })).toBeNull();
    expect(partAt('end', still)).toBeNull();
  });

  it('grows darker with the storm, and restless under the wave', () => {
    expect([5, 25, 50].map((story) => partAt('island', { ...still, story }))).toEqual(['bright', 'dark', 'wave']);
  });

  it('leaves the avalanche and the white after it without music', () => {
    expect([8, 20, 26, 32, 45].map((story) => partAt('mountain', { ...still, story }))).toEqual(['glass', null, null, null, 'glass']);
    expect(partAt('moon', still)).toBe('organ');
  });

  it('walks on through a part, starts it again at the end, and jumps to a new one', () => {
    expect(nextBar('first', null)).toBe(0); expect(nextBar('first', 0)).toBe(1); expect(nextBar('first', 3)).toBe(0);
    expect(nextBar('dark', 6)).toBe(11);
    for (const part of PARTS) { let bar: number | null = null; for (let i = 0; i < 40; i++) { bar = nextBar(part, bar); expect(BARS[bar]).toBeDefined(); } }
  });

  it('keeps every note inside its bar, and never too loud', () => {
    for (const part of PARTS) for (const tone of arrange(part, nextBar(part, null), 1, 1)) { expect(tone.at).toBeLessThan(BAR[part]); expect(tone.loud).toBeGreaterThan(0); expect(tone.loud).toBeLessThanOrEqual(1.3); }
  });

  it('plays the first room with one note at a time', () => {
    const starts = arrange('first', 0, 0, 0).map(({ at }) => at); expect(new Set(starts).size).toBe(starts.length);
  });
});
