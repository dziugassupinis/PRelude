import { Journey, type JourneyEvent, type Situation } from '../core/journey.ts';
import type { Invitation } from '../core/invitation.ts';
import { Lessons } from '../core/lessons.ts';
import type { Touchable } from '../core/reach.ts';
import { TUNING } from '../core/tuning.ts';
import { look, newBody, step, type Body, type Bounds, type Gait, type Wish } from '../core/walk.ts';

export type Stage = 'title' | 'walking' | 'paused' | 'revealed';
export type VisitEvent = JourneyEvent | { type: 'step' } | { type: 'revealed' } | { type: 'touched'; what: Touchable; /** Which one of them. */ which: number };
/** What the visit has to know about the world. */
export interface Surroundings { situation(journey: Journey, body: Body): Situation; bounds(journey: Journey): Bounds; /** What is within reach besides the door, if there is anything. */ near(journey: Journey, body: Body): { what: Touchable; which: number } | null }

/** One visit: the title, the walk, and the pull request at its end. */
export class Visit {
  stage: Stage = 'title';
  readonly journey = new Journey();
  readonly body: Body = Object.assign(newBody(), { z: -1.1 });
  readonly lessons = new Lessons();
  readonly invitation: Invitation | null;
  private readonly around: Surroundings;
  /** Seconds until something can be touched again. */ private rest = 0; private ran = false;
  constructor(invitation: Invitation | null, around: Surroundings) { this.invitation = invitation; this.around = around; }

  start(): void { if (this.stage === 'title') this.stage = 'walking'; }
  pause(): void { if (this.stage === 'walking') this.stage = 'paused'; }
  resume(): void { if (this.stage === 'paused') this.stage = 'walking'; }
  look(right: number, down: number): void { if (this.stage === 'walking') look(this.body, right, down); }
  /** What a touch would do from here. Doors come first. */
  get within(): 'door' | Touchable | null { if (this.stage !== 'walking') return null; const { journey, body, around } = this; return journey.canOpen(around.situation(journey, body)) ? 'door' : journey.opening || journey.listening ? null : around.near(journey, body)?.what ?? null; }
  /** Opens a door, touches what is near, or puts the shell down again. */
  touch(): VisitEvent[] {
    if (this.stage !== 'walking') return [];
    const { journey, body, around } = this, opened = journey.touch(around.situation(journey, body)); if (opened.length || journey.opening || this.rest > 0) return opened;
    this.rest = TUNING.touch.again; if (journey.listening) { journey.letGo(); return []; }
    const near = around.near(journey, body); if (!near) { this.rest = 0; return []; }
    if (near.what === 'shell') journey.listen();
    this.lessons.touch(near.what); return [{ type: 'touched', ...near }];
  }

  /** Shift runs. Under the wave the legs decide by themselves. */
  private pace(run: boolean): number { return 1 + (TUNING.walk.run - 1) * Math.max(Number(run), this.journey.hurry); }
  /** Snow and the moon change how one walks, but only once the walls are gone. */
  private gait(): Gait | undefined { const { journey } = this; return journey.phase === 'outside' ? (TUNING.gait as Partial<Record<string, Gait>>)[journey.chapter.id] : undefined; }

  update(dt: number, wish: Wish): VisitEvent[] {
    if (this.stage === 'title' || this.stage === 'paused') return [];
    const { journey, body, around } = this, events: VisitEvent[] = [], still = this.stage === 'revealed'; this.rest = Math.max(0, this.rest - dt);
    // Whoever starts to run lets go. Someone who came running may listen first.
    if (wish.run === true && !this.ran) journey.letGo(); this.ran = wish.run === true;
    if (step(body, still ? { ahead: 0, aside: 0 } : wish, dt, around.bounds(journey), this.pace(wish.run === true), this.gait())) events.push({ type: 'step' });
    if (!still) this.lessons.update(dt, journey, body, wish.run === true);
    events.push(...journey.update(dt, around.situation(journey, body)));
    if (this.stage === 'walking' && journey.chapter.id === 'end' && journey.sealed && journey.time > (body.z < -2.2 ? 2.5 : 7)) { this.stage = 'revealed'; events.push({ type: 'revealed' }); }
    return events;
  }
}
