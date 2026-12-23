import { Journey, type JourneyEvent, type Situation } from '../core/journey.ts';
import type { Invitation } from '../core/invitation.ts';
import { islandHurry } from '../core/island.ts';
import { TUNING } from '../core/tuning.ts';
import { look, newBody, step, type Body, type Bounds, type Wish } from '../core/walk.ts';

export type Stage = 'title' | 'walking' | 'paused' | 'revealed';
export type VisitEvent = JourneyEvent | { type: 'step' } | { type: 'revealed' };
/** What the visit has to know about the world. */
export interface Surroundings { situation(journey: Journey, body: Body): Situation; bounds(journey: Journey): Bounds }

/** One visit: the title, the walk, and the pull request at its end. */
export class Visit {
  stage: Stage = 'title';
  readonly journey = new Journey();
  readonly body: Body = Object.assign(newBody(), { z: -1.1 });
  readonly invitation: Invitation | null;
  private readonly around: Surroundings;
  constructor(invitation: Invitation | null, around: Surroundings) { this.invitation = invitation; this.around = around; }

  start(): void { if (this.stage === 'title') this.stage = 'walking'; }
  pause(): void { if (this.stage === 'walking') this.stage = 'paused'; }
  resume(): void { if (this.stage === 'paused') this.stage = 'walking'; }
  look(right: number, down: number): void { if (this.stage === 'walking') look(this.body, right, down); }
  touch(): VisitEvent[] { return this.stage === 'walking' ? this.journey.touch(this.around.situation(this.journey, this.body)) : []; }

  /** Shift runs. Under the wave the legs decide by themselves. */
  private pace(run: boolean): number { const { journey } = this, hurry = journey.chapter.id === 'island' && journey.phase === 'outside' && !journey.opening ? islandHurry(journey.story) : 0; return 1 + (TUNING.walk.run - 1) * Math.max(Number(run), hurry); }

  update(dt: number, wish: Wish): VisitEvent[] {
    if (this.stage === 'title' || this.stage === 'paused') return [];
    const { journey, body, around } = this, events: VisitEvent[] = [], still = this.stage === 'revealed';
    if (step(body, still ? { ahead: 0, aside: 0 } : wish, dt, around.bounds(journey), this.pace(wish.run === true))) events.push({ type: 'step' });
    events.push(...journey.update(dt, around.situation(journey, body)));
    if (this.stage === 'walking' && journey.chapter.id === 'end' && journey.sealed && journey.time > (body.z < -2.2 ? 2.5 : 7)) { this.stage = 'revealed'; events.push({ type: 'revealed' }); }
    return events;
  }
}
