import type { Invitation } from '../core/invitation.ts';

/** What the game needs from outside. */
export interface LinkWriter { write(invitation: Invitation): string }
export interface Luck { seed(): string }
