/** Every number that changes how the walk feels. Metres and seconds. */
export const TUNING = {
  walk: { speed: 2.4, quickens: 7, eye: 1.66, stride: 0.78, radius: 0.32 },
  look: { perPixel: 0.0021, up: 1.35 },
  door: { reach: 2.9, opens: 2.6, width: 0.92, height: 2.08 },
  room: { half: 2.3, length: 6.4, height: 2.9 },
  /** Seconds in a closed room before it comes apart, and how far in the player has to be. */
  inside: { seconds: 2.2, depth: 1.5 },
  /** How much faster the story runs for someone who walks ahead of it. */
  catchUp: 2.4,
  text: { why: 120 },
} as const;
