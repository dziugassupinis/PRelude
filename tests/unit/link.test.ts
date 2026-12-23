import { describe, expect, it } from 'vitest';
import { linkWriter, readLink } from '../../src/adapters/links/invitation-link.ts';

const ref = { host: 'github.com', owner: 'a', repo: 'b', number: 7 };
const { write } = linkWriter('https://game.example/play/');
const raw = (value: unknown) => `#walk=${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(value)))).replace(/=+$/, '').replaceAll('+', '-p').replaceAll('/', '-s')}`;

describe('links', () => {
  it.each(['Plain words', 'Ąžuolas, 決済 and 🚀', '<img src=x onerror=alert(1)>', '???>>>~~~'])('carry %s there and back', (why) => {
    const link = write({ ref, why });
    expect(link).toMatch(/^https:\/\/game\.example\/play\/#walk=[A-Za-z0-9-]*[A-Za-z0-9]$/);
    expect(readLink(new URL(link).hash)).toEqual({ ref, why });
  });

  it('survive chat apps that encode the #', () => {
    const link = write({ ref, why: 'Why not' });
    expect(readLink(link.slice(link.indexOf('#')).replace('#walk=', '%23walk%3D'))).toEqual({ ref, why: 'Why not' });
  });

  it.each([
    ['nothing', ''], ['noise', '#walk=zzzz'], ['a giant', `#walk=${'A'.repeat(9000)}`],
    ['another version', raw([2, 'github.com', 'a', 'b', 7, 'x'])],
    ['another site', raw([1, 'evil.example', 'a', 'b', 7, 'x'])],
    ['a path trick', raw([1, 'evil.example/github.com', 'a', 'b', 7, 'x'])],
    ['objects', raw([1, {}, [], null, 'x', {}])],
  ])('refuse %s', (_, fragment) => {
    expect(readLink(fragment)).toBeNull();
  });

  it('may leave out the reason', () => {
    expect(readLink(raw([1, 'github.com', 'a', 'b', 7, '   ']))).toEqual({ ref, why: '' });
  });

  it.each(['#https://github.com/a/b/pull/7', '#pr=https://github.com/a/b/pull/7/files'])('may be typed by hand as %s', (fragment) => {
    expect(readLink(fragment)).toEqual({ ref, why: '' });
  });

  it("don't give away the ending", () => {
    expect(write({ ref, why: 'x' })).not.toMatch(/github|pull|pr=/i);
  });

  it('cut long reasons and hidden characters', () => {
    expect(readLink(raw([1, 'github.com', 'a', 'b', 7, `x${'y'.repeat(500)}`]))!.why).toHaveLength(120);
    expect(readLink(raw([1, 'github.com', 'a', 'b', 7, 'a\u202eb\u0000c']))!.why).toBe('a b c');
  });
});
