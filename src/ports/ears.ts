import type { Journey, JourneyEvent } from '../core/journey.ts';
import type { Body } from '../core/walk.ts';

/** Something in the world that makes a sound. `side` goes from -1 on the left to 1 on the right. */
export type Noise =
  | { kind: 'thunder'; /** Metres away. Sound needs its time. */ far: number; side: number; /** 1 is a normal strike. */ size: number }
  | { kind: 'tremble' } | { kind: 'freeze' } | { kind: 'rip'; side: number; heavy: number } | { kind: 'crack'; side: number } | { kind: 'wall'; side: number; heavy: number } | { kind: 'shut' }
  | { kind: 'adrift' } | { kind: 'call'; /** Metres away. */ far: number; side: number; /** 1 is the largest animal. */ size: number } | { kind: 'lift' } | { kind: 'drop' } | { kind: 'knock'; side: number; /** Metres away. */ far: number; /** 1 is a hard kick. */ hard: number; landed: boolean }
  | { kind: 'aurora'; side: number; /** Counted upwards. */ which: number }
  | { kind: 'chime'; side: number; /** Which of the notes, counted upwards. */ which: number; /** 1 is the one that was touched. */ loud: number };

/** Everything that can be heard. Silent until the player asks for it. */
export interface Ears {
  readonly on: boolean;
  toggle(): boolean;
  update(dt: number, journey: Journey, body: Body): void;
  react(event: JourneyEvent): void;
  step(ground: string): void;
  hear(noise: Noise): void;
  /** Esc stops the world, and its sound. */ rest(on: boolean): void;
}
