import { parsePrRef, type PrRef } from './pr-ref.ts';
import { TUNING } from './tuning.ts';

/** The real PR at the end of the walk: where it is, and what its author says about it, if anything. */
export interface Invitation { readonly ref: PrRef; readonly why: string }
/** The form exactly as typed. */
export interface ShareForm { readonly prLink: string; readonly why: string }

/** One tidy line: no control characters, no runs of spaces, no essays. */
export function tidyLine(text: string, limit: number): string {
  // eslint-disable-next-line no-control-regex
  const flat = text.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]+/g, ' ');
  return [...flat.replace(/\s+/g, ' ').trim()].slice(0, limit).join('').trim();
}
/** The invitation, or null when there is no pull request in the form. */
export function readShareForm(form: ShareForm): Invitation | null {
  const ref = parsePrRef(form.prLink);
  return ref && { ref, why: tidyLine(form.why, TUNING.text.why) };
}
/** What a link from a chat claims to be. Anything unexpected gives null. */
export function readInvitation(parts: { host: unknown; owner: unknown; repo: unknown; number: unknown; why: unknown }): Invitation | null {
  const ref = parsePrRef(`https://${parts.host}/${parts.owner}/${parts.repo}/pull/${parts.number}`);
  // The parts must be the PR, not merely contain one.
  const exact = ref && ref.host === parts.host && ref.owner === parts.owner && ref.repo === parts.repo && ref.number === parts.number;
  return exact ? { ref, why: typeof parts.why === 'string' ? tidyLine(parts.why, TUNING.text.why) : '' } : null;
}
