import type { Luck } from '../../ports/outside.ts';

/** The only file that may use real randomness. */
export const browserLuck: Luck = { seed: () => String(Math.random()) };
/** For sparks and wobbles, which never touch the rules. */
export const chance = (): number => Math.random();
