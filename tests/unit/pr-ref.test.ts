import { describe, expect, it } from 'vitest';
import { findPrRefs, parsePrRef, prKey, prName, prUrl } from '../../src/core/pr-ref';

describe('finding pull requests in text', () => {
  it('reads a plain link and ignores what follows the number', () => {
    const ref = parsePrRef('look: https://github.com/main-org/payments-api/pull/482/files?w=1#diff thanks');
    expect(ref).toEqual({ host: 'github.com', owner: 'main-org', repo: 'payments-api', number: 482 });
    expect(ref && prUrl(ref)).toBe('https://github.com/main-org/payments-api/pull/482');
    expect(ref && prName(ref)).toBe('payments-api #482');
  });

  it('finds several links once each, ignoring case', () => {
    const refs = findPrRefs('github.com/a/b/pull/1 https://GitHub.com/A/B/pull/1 https://www.github.com/a/b/pull/2.');
    expect(refs.map(prKey)).toEqual(['github.com/a/b#1', 'github.com/a/b#2']);
  });

  it('accepts company GitHub hosts and managed owner names', () => {
    expect(parsePrRef('https://acme.ghe.com/pay_team/api.v2/pull/7')?.host).toBe('acme.ghe.com');
  });

  it('unwraps links rewritten by mail and chat filters', () => {
    const wrapped = 'https://eur01.safelinks.protection.outlook.com/?url=https%3A%2F%2Fgithub.com%2Fa%2Fb%2Fpull%2F9&data=05';
    const twice = 'https://filter.example/?u=https%253A%252F%252Fgithub.com%252Fa%252Fb%252Fpull%252F9';
    expect(findPrRefs(wrapped).map(prKey)).toEqual(['github.com/a/b#9']);
    expect(findPrRefs(twice).map(prKey)).toEqual(['github.com/a/b#9']);
  });

  it.each([
    'https://notgithub.com/a/b/pull/1',
    'https://github.com.evil.example/a/b/pull/1',
    'https://gist.github.com/a/b/pull/1',
    'https://user@github.com/a/b/pull/1',
    'https://github.com/a/b/issues/1',
    'https://github.com/a/b/pull/0',
    'https://github.com/a/b/pull/12345678901',
    'https://gitlab.com/a/b/pull/1',
    '',
  ])('refuses %s', (text) => {
    expect(findPrRefs(text)).toEqual([]);
  });
});
