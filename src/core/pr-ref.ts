/** Where a pull request lives. Always rebuilt from parts, never kept as a raw link. */
export interface PrRef {
  readonly host: string;
  readonly owner: string;
  readonly repo: string;
  readonly number: number;
}

/** Only real GitHub hosts, so a doctored link can't send a reviewer elsewhere. */
const HOST = String.raw`github\.com|[a-z0-9-]+\.ghe\.com`;
const OWNER = String.raw`[a-z0-9][a-z0-9_-]{0,99}`;
const REPO = String.raw`[a-z0-9._-]{1,100}`;

const PR_LINK = new RegExp(
  String.raw`(?<![a-z0-9.@-])(?:www\.)?(${HOST})/(${OWNER})/(${REPO})/pull/([1-9]\d{0,8})(?!\d)`,
  'gi',
);

/** Mail and chat filters wrap links and percent-encode the original. Undo just enough to read it. */
function unwrapEncoding(text: string): string {
  const once = (value: string) =>
    value.replace(/%(25|2F|3A|3F|3D|26|23)/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  return once(once(text));
}

/** Every distinct pull request mentioned in a piece of text, in order of appearance. */
export function findPrRefs(text: string): PrRef[] {
  const found = new Map<string, PrRef>();
  for (const match of unwrapEncoding(text).matchAll(PR_LINK)) {
    const [, host, owner, repo, number] = match;
    if (!host || !owner || !repo || !number) continue;
    const ref: PrRef = { host: host.toLowerCase(), owner, repo, number: Number(number) };
    const key = prKey(ref);
    if (!found.has(key)) found.set(key, ref);
  }
  return [...found.values()];
}

/** The first pull request in the text, or null. */
export function parsePrRef(text: string): PrRef | null {
  return findPrRefs(text)[0] ?? null;
}

/** Identity of a pull request. GitHub names ignore case. */
export function prKey(ref: PrRef): string {
  return `${ref.host}/${ref.owner}/${ref.repo}#${ref.number}`.toLowerCase();
}

export function prUrl(ref: PrRef): string {
  return `https://${ref.host}/${ref.owner}/${ref.repo}/pull/${ref.number}`;
}

/** Short name for people, such as "payments-api #482". */
export function prName(ref: PrRef): string {
  return `${ref.repo} #${ref.number}`;
}
