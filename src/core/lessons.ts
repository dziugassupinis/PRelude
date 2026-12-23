import type { Journey } from './journey.ts';
import type { Touchable } from './reach.ts';
import { TUNING } from './tuning.ts';
import type { Body } from './walk.ts';

/** `move` is about walking and looking, `run` about running. */
export type Lesson = 'move' | 'run';

/** Knows what the player hasn't tried yet, and says so where it helps: walking and looking in the first room, running on the beach. */
export class Lessons {
  lesson: Lesson | null = null;
  private shown = 0; private walked = 0; private turned = 0; private ran = 0; private yaw = 0; private readonly learned = new Set<Lesson>();

  private readonly offered = new Map<Touchable, number>(); private readonly touched = new Set<Touchable>();
  /** Whether to say how to touch: while something is near, until it was done once or read for long enough. */
  offer(dt: number, near: Touchable | null): boolean { if (!near) return false; const read = (this.offered.get(near) ?? 0) + dt; this.offered.set(near, read); return !this.touched.has(near) && read < TUNING.touch.shown; }
  /** The player knows now. */
  touch(what: Touchable): void { this.touched.add(what); }

  update(dt: number, journey: Journey, body: Body, running: boolean): void {
    const speed = Math.hypot(body.vx, body.vz), { least, most } = TUNING.lessons;
    if (journey.index === 0) { this.walked += speed * dt; this.turned += Math.abs(body.yaw - this.yaw); }
    this.yaw = body.yaw; if (running && speed > TUNING.walk.speed) this.ran += dt;
    const wanted: Lesson | null = journey.index === 0 && journey.time > TUNING.lessons.after && !journey.opening ? 'move' : journey.chapter.id === 'island' && journey.phase === 'outside' && !journey.opening ? 'run' : null;
    if (this.lesson) {
      this.shown += dt;
      const tried = this.lesson === 'move' ? this.walked > 1.5 && this.turned > 0.5 : this.ran > 0.8;
      // Long enough to read, and gone as soon as it isn't needed.
      if (wanted !== this.lesson || (tried && this.shown > least) || (this.lesson === 'run' && this.shown > most)) { this.learned.add(this.lesson); this.lesson = null; }
    } else if (wanted && !this.learned.has(wanted)) { if (wanted === 'run' && this.ran > 0.8) this.learned.add('run'); else { this.lesson = wanted; this.shown = 0; } }
  }
}
