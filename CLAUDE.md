# PRelude: working conventions

Read `PLAN.md` for the agreed design and `README.md` for the layout and recipes.

## Commands

- `pnpm dev`: dev server on port 5210
- `pnpm check`: types, lint, unit tests and browser tests. Must pass before a task is done.
  The browser tests run against the production build, which has strict security rules that `pnpm dev` leaves out.
  Don't start two browser test runs at once: both rebuild `dist/`.
- `scripts/sheet.sh evening slide squid`: after every change to the look, with `pnpm dev` running.
  Then look at `shots/sheet.png`. The moments are listed in `scripts/look.ts`.
- `node scripts/cost.ts`: after every change to a world. The graphics card may take 10 ms at most for a picture on the M2 Max.
  `AGAINST=<folder>` measures an older copy of the game right before and after, `SCALE=0.6` what a slower computer gets.
- `node scripts/smooth.ts start|island|storm|mountain|night|moon|sky`: after every change to what is loaded or shown, for the parts it touches.
  Both lists have to be empty.
- `node scripts/seams.ts`: after every change to doors, bounds or walking. Prints the biggest jump of the eye and the door
  on the way through every door. The eye may move 9 cm per picture at most, a door 3 degrees (6 when it flies open for a runner), and before the title only the spinner may show.
- `node scripts/listen.ts`: after every change to the sound. Records a whole walk, prints how loud it is
  and draws it to `shots/walk.png`. `WAIT=14` stands still in the first room first, `FROM=moon` with `90` records only the end.
- A simulation on the graphics card runs in the `prepare()` of its world, stands still with the story, starts anew after `game.jump`,
  and has a smaller size for slower computers (`lighten()`). See `WEATHER.md`.
- Run `cost`, `smooth`, `seams` and `listen` one at a time, because they share the graphics card.

## Rules

1. Dependencies point inwards: `adapters -> app -> ports -> core`. ESLint and
   `tsconfig.core.json` enforce it. Restructure instead of suppressing.
2. `core/` is pure. Time arrives as `dt`. Effects use `chance()` from `adapters/time/luck.ts`,
   never `Math.random`.
3. The world, the screen and the sound show the journey and decide nothing.
4. Numbers that change the feel live in `core/tuning.ts`, those of a world in `core/island.ts`, `core/mountain.ts`
   and `core/moon.ts`, the music's in `core/score.ts`.
5. Links and forms are untrusted. Read them through `core/invitation.ts` and `core/pr-ref.ts`,
   and put them on screen as text, never as HTML.
6. Nothing before the last room mentions a pull request: no word, no title, no address, no link preview.
   A typed link is scrambled at once.
7. Nothing may block the way to the real PR: a missing WebGPU, a phone or a failed download lead to the
   plain page. Loading has a time limit (`PATIENCE` in `main.ts`).
8. No way back, no falling, no dying, no timer, no skip button. Whoever lingers gets the light, then the door.
9. Weather, light, sea, thunder and music follow one clock, the story. Don't give any of them its own.
   The shell stops that clock (`journey.still`). What belongs to the player or the guiding light goes on.
10. Silent until M is pressed, and no sound is downloaded before that.
11. Everything is built and drawn once in `prepare()`, behind the spinner. Every lamp stays on stage, dark
    when not needed, because a different number of lamps makes the graphics card build everything again.
12. Own shaders use `outputNode`, not `fragmentNode`. Soft sprites go through `glowing()`. Otherwise
    the smoothing over time smears them. A shape that is bent in its shader has to set `positionPrevious` too, or its edges turn into steps,
    and a see-through one that moves needs `trace()`, or it leaves specks behind.
    What is worked out in few steps gets a new `grain()` or `scatter()` in every picture, or its pattern shows.
    Grain is only smoothed away where little moves. In running water or before a strong contrast it stays and hurts the eyes, so look at single points, enlarged.
    Surfaces that stand close together ask `contact()` how dark their soft light is. Water and puddles ask `mirrorOver()` what stands on them.
    A cloud that moves in front of a surface has to be reported by that surface (`air.moves()` on the mountain), or it smears.
    Pictures that come later go through `pictureLater()` or `surfaceLater()`, and are fetched by `fetchLater()`.
13. Scans, notes and recordings are CC0 or public domain, and are listed in the two `CREDITS.md` files.
    Change them in `scripts/assets.ts` and `scripts/sounds.ts`, never by hand. `island/breaker.ts` is written by `scripts/breaker.ts`.
14. The repository is public. No company names, tokens or internal rules.
15. Files under `adapters/world/` may use `@ts-nocheck` with a reason, because three.js' shader
    language has no usable types. Nothing else may.
