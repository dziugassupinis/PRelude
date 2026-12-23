import { readInvitation, type Invitation } from '../../core/invitation.ts';
import { parsePrRef } from '../../core/pr-ref.ts';
import type { LinkWriter } from '../../ports/outside.ts';

/**
 * The PR travels inside the link, after the #. Browsers never send that part to the server.
 *
 * Format: `#walk=` + base64 of a JSON array, with "+" and "/" written as "-p" and "-s". Teams
 * treats "_" as italics and drops trailing punctuation, so only letters, digits and "-" are used.
 * Scrambled and named "walk", so the address doesn't give away the ending.
 *
 * Whoever types a link by hand may write `#https://github.com/you/repo/pull/12` instead.
 */
const FORMAT_VERSION = 1;
/** Far above any real link. Stops a giant one from freezing the page. */
const MAX_LENGTH = 4_000;

export function linkWriter(gameUrl: string): LinkWriter {
  return {
    write({ ref, why }) {
      const bytes = new TextEncoder().encode(JSON.stringify([FORMAT_VERSION, ref.host, ref.owner, ref.repo, ref.number, why]));
      const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join('');
      return `${gameUrl}#walk=${btoa(binary).replace(/=+$/, '').replaceAll('+', '-p').replaceAll('/', '-s')}`;
    },
  };
}

/** Reads the part of the address after the #. Anything unexpected gives null. */
export function readLink(fragment: string): Invitation | null {
  if (fragment.length > MAX_LENGTH) return null;
  const payload = /(?:#|%23)walk(?:=|%3D)([A-Za-z0-9-]+)/i.exec(fragment)?.[1];
  if (!payload) { const ref = parsePrRef(fragment); return ref && { ref, why: '' }; }
  try {
    const binary = atob(payload.replaceAll('-p', '+').replaceAll('-s', '/'));
    const parts: unknown = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(binary, (char) => char.charCodeAt(0))));
    if (!Array.isArray(parts) || parts[0] !== FORMAT_VERSION) return null;
    const [, host, owner, repo, number, why] = parts as unknown[];
    return readInvitation({ host, owner, repo, number, why });
  } catch { return null; }
}
