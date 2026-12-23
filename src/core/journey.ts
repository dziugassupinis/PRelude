import { CHAPTERS, type Chapter, type ChapterId } from './chapters.ts';
import { LANDS } from './lands.ts';
import { TUNING } from './tuning.ts';

export type Phase = 'inside' | 'unfolding' | 'outside';
export type JourneyEvent =
  | { type: 'knocked' } | { type: 'opening'; chapter: ChapterId; /** Someone is running towards it. */ fast: boolean } | { type: 'crossed'; chapter: ChapterId }
  | { type: 'sealed' } | { type: 'unfolding'; chapter: ChapterId } | { type: 'outside'; chapter: ChapterId } | { type: 'summoned' };

/** What the journey has to know about the player in this moment. */
export interface Situation {
  /** 0 at the start of a world, 1 at its door. */ readonly progress: number;
  /** Metres to the middle of the next door. */ readonly toDoor: number;
  /** Whether the player looks roughly at the next door. */ readonly facesDoor: boolean;
  /** Metres past the door's threshold. Negative before it. */ readonly past: number;
  /** Metres into the new room. */ readonly depth: number;
  /** Whether the way the player came is out of sight. */ readonly backUnseen: boolean;
  /** Whether the world behind the door is ready. */ readonly nextReady: boolean;
  /** Metres per second. */ readonly speed: number;
}

/** Where the player is in the walk, what the door does and how far the story is. Decides, never draws. */
export class Journey {
  index = 0;
  phase: Phase = 'inside';
  /** Seconds in this chapter. */ time = 0;
  /** Seconds since the room began to come apart. */ since = 0;
  /** Seconds of story told. Runs ahead for whoever walks ahead, and stops at the chapter's plan. */ story = 0;
  /** 0 shut, 1 open. */ door = 0;
  opening = false;
  /** The player asked, but the next world isn't loaded yet. */ asked = false;
  /** Whether the door flies open instead of swinging. */ fast = false;
  /** Seconds that an early press still counts. */ private early = 0;
  /** Whether the way back is gone. */ sealed = true;
  /** Whether the door came to the player. */ summoned = false;
  /** The shell is at the player's ear. */ listening = false;
  /** 0 while time runs, 1 while everything outside stands still. */ still = 0;
  /** Seconds the shell has been there. */ held = 0;

  get chapter(): Chapter { return CHAPTERS[this.index]!; }
  get next(): Chapter | null { return CHAPTERS[this.index + 1] ?? null; }
  /** 0 while there is time, 1 when everyone would run. */
  get hurry(): number { return this.phase === 'outside' && !this.opening ? (LANDS[this.chapter.id]?.hurry(this.story) ?? 0) * (1 - this.still) : 0; }
  /** Someone runs, or should. */
  private hurried(now: Situation): boolean { return now.speed > TUNING.walk.speed * 1.15 || this.hurry > 0.5; }
  /** Whether the door can be touched from here. */
  canOpen(now: Situation): boolean { return this.next !== null && !this.opening && !this.asked && now.facesDoor && now.toDoor < (this.hurried(now) ? TUNING.door.fast.reach : TUNING.door.reach) && (this.phase === 'outside' || this.chapter.unfolds === 0); }

  /** Time stops while someone listens. It goes on by itself after a while, so nobody can stay in it. */
  listen(): void { if (this.phase === 'outside' && !this.opening) { this.listening = true; this.held = 0; } }
  letGo(): void { this.listening = false; }

  touch(now: Situation): JourneyEvent[] {
    if (!this.canOpen(now)) { this.early = TUNING.door.early; return []; }
    this.asked = true; this.early = 0; this.fast = this.hurried(now);
    return [{ type: 'knocked' }, ...this.answer(now)];
  }
  private answer(now: Situation): JourneyEvent[] {
    if (!this.asked || this.opening || !now.nextReady || !this.next) return [];
    this.opening = true; this.listening = false;
    return [{ type: 'opening', chapter: this.next.id, fast: this.fast }];
  }

  update(dt: number, now: Situation): JourneyEvent[] {
    const events: JourneyEvent[] = this.answer(now), { chapter } = this;
    this.time += dt;
    if (this.listening && (this.held += dt) > TUNING.shell.longest) this.letGo();
    this.still = this.listening ? Math.min(1, this.still + dt / TUNING.shell.stops) : Math.max(0, this.still - dt / TUNING.shell.runs);
    const flows = dt * (1 - this.still);
    if (this.early > 0) { this.early -= dt; if (this.canOpen(now)) events.push(...this.touch(now)); }
    if (this.opening) this.door = Math.min(1, this.door + dt / (this.fast ? TUNING.door.fast.opens : TUNING.door.opens));
    if (!this.sealed && now.depth > 0.9 && now.backUnseen) { this.sealed = true; events.push({ type: 'sealed' }); }
    if (chapter.unfolds === 0) this.story = Math.min(chapter.plan, this.story + dt);
    else if (this.phase === 'inside') {
      if (this.time > TUNING.inside.seconds && now.depth > TUNING.inside.depth && this.sealed) { this.phase = 'unfolding'; this.since = 0; events.push({ type: 'unfolding', chapter: chapter.id }); }
    } else {
      this.since += dt;
      if (this.phase === 'unfolding' && this.since >= chapter.unfolds) { this.phase = 'outside'; events.push({ type: 'outside', chapter: chapter.id }); }
      const ahead = now.progress * chapter.plan - this.story;
      this.story = Math.min(chapter.plan, this.story + flows * Math.min(TUNING.catchUp, 1 + Math.max(0, ahead) * 0.6));
      if (this.phase === 'outside' && !this.summoned && !this.opening && !this.listening && this.time > chapter.limit && now.toDoor > TUNING.door.reach * 2) { this.summoned = true; this.story = chapter.plan; events.push({ type: 'summoned' }); }
    }
    if (this.door > TUNING.door.free && now.past > 0.05 && this.next) events.push(this.cross(this.next));
    return events;
  }

  private cross(to: Chapter): JourneyEvent {
    this.index += 1;
    Object.assign(this, { phase: 'inside', time: 0, since: 0, story: 0, door: 0, opening: false, asked: false, fast: false, early: 0, sealed: false, summoned: false, listening: false, still: 0 });
    return { type: 'crossed', chapter: to.id };
  }
}
