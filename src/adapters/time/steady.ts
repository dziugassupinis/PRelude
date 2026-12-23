/**
 * Watches whether the picture keeps up with the screen. It learns the screen's own
 * speed from the frames, because 60 frames per second is perfect on one screen and
 * judders on another.
 */
export class Steady {
  private frames: number[] = [];
  private refresh = Infinity;
  private bad = 0;
  private readonly size: number;
  constructor(size = 45) { this.size = size; }

  /** Takes the seconds since the last frame. True when the picture should get cheaper. */
  tooSlow(seconds: number): boolean {
    // Longer gaps are another tab or a laptop waking up, not a slow picture.
    if (seconds > 0.25) { this.frames = []; return false; }
    this.frames.push(seconds);
    if (this.frames.length < this.size) return false;
    const sorted = this.frames.sort((a, b) => a - b);
    this.refresh = Math.max(1 / 125, Math.min(this.refresh, sorted[Math.floor(this.size * 0.2)]!));
    const missed = sorted.filter((one) => one > this.refresh * 1.5).length / this.size;
    this.frames = [];
    // Twice in a row, so one hiccup doesn't cost sharpness.
    this.bad = missed > 0.12 || this.refresh > 1 / 50 ? this.bad + 1 : 0;
    if (this.bad < 2) return false;
    this.bad = 0;
    return true;
  }
}
