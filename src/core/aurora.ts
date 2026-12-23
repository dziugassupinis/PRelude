import { smooth } from './noise.ts';
import { TUNING } from './tuning.ts';
import type { Body } from './walk.ts';

/** A wave of colour that runs over the whole sky. `x`, `y` and `z` are the direction in which it began. */
export interface Wave { readonly x: number; readonly y: number; readonly z: number; since: number; /** Counted upwards, so each touch can have its own colour. */ readonly which: number }

/** How far the wave has come, as an angle. After half a turn it has been everywhere. */
export const reached = (since: number): number => since * TUNING.sky.speed;
/** How much of its colour is left, from 1 to 0. */
export const lasting = (since: number): number => 1 - smooth(TUNING.sky.stays, TUNING.sky.stays + TUNING.sky.fades, since);

/** The waves in the sky, the oldest first. A newer one paints over those before it. */
export class Waves {
  readonly all: Wave[] = [];
  private count = 0;
  /** Begins where the player looks. Someone who looks straight ahead means the lights above the horizon. */
  touch({ yaw, pitch }: Pick<Body, 'yaw' | 'pitch'>): Wave {
    const rise = Math.max(TUNING.sky.lowest, pitch), wave = { x: -Math.sin(yaw) * Math.cos(rise), y: Math.sin(rise), z: -Math.cos(yaw) * Math.cos(rise), since: 0, which: this.count++ };
    this.all.push(wave); if (this.all.length > TUNING.sky.most) this.all.shift(); return wave;
  }
  update(dt: number): void { for (const wave of this.all) wave.since += dt; while (this.all[0] && lasting(this.all[0].since) <= 0) this.all.shift(); }
}
