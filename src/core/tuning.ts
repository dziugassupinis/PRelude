/** Every number that changes how the walk feels. Metres and seconds. */
export const TUNING = {
  walk: { speed: 3.1, /** How many times faster a run is. */ run: 1.65, quickens: 7, eye: 1.66, stride: 0.98, radius: 0.32, /** Metres per second that a wall or a doorway may push. Never at once, because that looks like a jump. */ push: 1.4 },
  /** How the ground changes a walk: how fast, metres per step, and how quickly the legs answer. Snow holds the feet, the moon hardly does. */
  gait: { mountain: { pace: 0.94, stride: 0.9, quickens: 6 }, moon: { pace: 1.02, stride: 1.95, quickens: 3.2 } },
  look: { perPixel: 0.0021, up: 1.35 },
  door: { reach: 3.8, opens: 1.7, /** For someone who runs: from further away, and the wind tears it open. */ fast: { reach: 8, opens: 0.75 }, /** Seconds a press counts that came a little too early. */ early: 0.9, /** How far open it has to be, so nobody walks through the wood. */ free: 0.7, width: 0.92, height: 2.08 },
  room: { half: 2.3, length: 6.4, height: 2.9 },
  /** Seconds in a closed room before it comes apart, and how far in the player has to be. */
  inside: { seconds: 2.2, depth: 1.5 },
  /** How much faster the story runs for someone who walks ahead of it. */
  catchUp: 3.2,
  /** Seconds before the first hint, and how long one stays at least and at most. */
  lessons: { after: 1.2, least: 3.5, most: 9 },
  /** Touching something alive: metres, how far off the middle of the view in radians, seconds until the next one, how fast the light runs on in metres per second, and how long the hint stays. */
  touch: { reach: 6.5, aside: 0.6, again: 0.45, speed: 17, shown: 8 },
  /** Something lying on the ground: metres, and how far aside in radians. Then the seconds at most that it is held, until time stands still, and until it runs again. */
  shell: { reach: 2.9, aside: 1.05, longest: 15, stops: 0.8, runs: 0.55, /** How long the hint about the sound stays. */ hint: 6 },
  /** Touching the northern lights: how bright they have to be, how far down one may look, and the lowest place a wave begins at. Then radians per second, the seconds a colour stays and fades, and how many waves there can be. */
  sky: { from: 0.15, down: -0.14, lowest: 0.3, speed: 1.15, stays: 7, fades: 6, most: 6 },
  /** Loose stones on the moon: metres per second squared, then speed ahead and up as a part of its own and a part of the walk, radians to the side, how far a foot reaches, and what is left after a bounce. */
  stones: { gravity: 0.42, along: [2.2, 0.78], up: [1.1, 0.26], aside: 0.24, foot: 0.36, bounce: 0.38 },
  text: { why: 120 },
} as const;
