# Better water and weather: research and order of work

Researched and built on 23 December 2026. What was built, what it costs and what was learned stands under "Progress". Read `CLAUDE.md` first: its rules hold for all of this.

## Progress

The user's conditions: story, route, length, controls and ending stay as they are. Constant 60 pictures a second on the M2 Max, at most 10 ms on the card.
Every simulation has a smaller size for slower computers. A step that doesn't look clearly better, or costs too much, is left out. No push.

Pictures from before are in `shots/before-weather` (`W=1728 H=1080 DPR=2 WAIT=2`). The state before is commit `af85e58`.

- [x] **0. Measure better.** `scripts/cost.ts` uses `GPUTimer` with a limit of 10 ms. It leaves out the first 45 pictures after a jump, because the card has to wake up,
  and shows the middle value of 90. `AGAINST=<folder>` measures an old copy right before and after the new one. Before the work: room 4.6, evening 7.4, shore 6.8,
  receding 6.7, still 6.7, storm 6.9, wave 7.0, blizzard 3.7, slide 7.3, night 4.9, lights 5.0, drift 3.8, squids 4.3, avenue 4.3 ms.
  Learned: `scripts/look.ts` didn't know `shore` and `storm` and silently photographed the moment before. Unknown names are an error now.
- [x] **1. Mirrors.** `mirror.ts`, used by the sea and the puddles. Follows the ray through the half-size distances that `contact.ts` already leaves behind, and through a
  half-size copy of the finished picture, written in the same pass. 16 steps for clear water, 6 for rough (more since the first walk, see below). The guiding light has no depth, so its reflection is worked out.
  The great wave is also known as a plain wall (`wall`), for rays that leave the picture. Costs 0.2 ms in the evening and 0.8 to 1.1 ms in the storm: evening 7.6, shore 7.7,
  receding 7.7, still 7.6, storm 7.9, wave 8.1 ms.
  Learned: puddles have to lie level, or everything in them swirls. Searching on wet sand between the puddles cost 0.4 ms more and nobody could see it.
  Under the great wave the ground got darker, because the puddles now show the wave and not a sky that isn't there. To be balanced in step 5.
- [x] **2. Foam that stays.** In `waves.ts`: a memory per wave size, born where the water folds, pushed by the wind, spreading, dissolving after 1.4 to 6 seconds. It is written
  into the fourth number of `moves`, where only the folding stood, so `sea.ts` needs no extra picture. `lace()` tears it apart. Costs too little to measure. It needs no smaller
  size: it lies in the same small pictures as the waves.
  Learned: the waves fold far less than expected. On a fair day only one point in a hundred gets beyond 0.21, 0.37 and 0.51 (swell, waves, ripples). Thresholds have to come
  from reading the numbers back, not from guessing. Foam that is only white looks like paint, so `lace()` also gives it hollows.
- [x] **3. A living shore.** `island/shore.ts`: one fixed grid over the whole bay, 512 x 1024 cells, 15 cm wide in the middle and wider to the sides, so it has no seam left and right.
  Waves get steep, break, run up, turn, and flow around stones and the wreck, whose tops come from a picture from above (`above.ts`). Where still water is 1.5 to 3 m deep it hands over to
  the open sea, which pushes at it. Sand remembers where it was wet for 26 s. Footsteps send out rings (drawn, because they are smaller than a cell). The sea now closes behind the player.
  Smaller size: 256 x 512 cells and half the steps, from the first `soften()` on (`lighten()`), 6.4 to 6.7 ms at 0.6. The shell stops it: not one cell changes. `game.jump` starts it anew and lets it run 2 s ahead.
  Costs 0.5 to 0.8 ms: evening 8.5, shore 8.5, receding 8.7, still 8.6, storm 8.8, wave 9.4 ms. 60 pictures a second, nothing built on the way.
  Learned: the calculation costs next to nothing, drawing does. The first version took 1.7 ms more, because the sheet of water also lies over dry sand, unseen, and worked out everything there. Now dry
  points stop at once, and the water is drawn before the ground, so the card skips the ground under it. Its thin edge is scattered (`grain`) and smoothed over time. A second pass for the edge cost 0.4 ms more.
  Wet sand has to swallow what is left above the sea, or a film runs down the seabed for minutes and foams. The great wave calms the shore in front of it (`calms`), or water stood 40 cm deep at the door.
  `pow()` of a negative number is nothing at all on the card, and it hides well.
- [x] **4. Rain in curtains.** `island/gusts.ts`: one field of gusts that lies over the bay and moves with the wind. It makes rain thicker and thinner, roughens and darkens the sea, and bends the dune grass.
  Rain hangs straight down, so how much of it lies between the eye and a place depends only on direction and distance. That is gathered once per picture into a round map of 384 x 48 points, and the haze
  of everything looks it up. The sky uses the same map for leaning shafts under the clouds. Water runs down cliffs, stones and the wreck (`runs` in `air.adopt`). Rain rings lie in two turned layers, and each
  drop falls somewhere else, or they stand in rows. No smaller size needed: the map costs too little to measure. The shell stops it, because it follows the clock of the weather.
  Costs 0.2 ms, and 0.7 when a gust fills the picture under the great wave: evening 8.6, receding 9.1, storm 8.5, wave 9.7 ms.
  Learned: the sand already uses all 16 pictures that a shader is sure to have, so the map is looked up at the corners of the triangles. Half of the noise lies under 0.47: with guessed thresholds it hardly ever
  rained. Shafts that stand straight look like a stage curtain. Everything that is only worked out when it rains still has to run once in `prepare()`.
- [x] **5. The great wave.** `scripts/breaker.ts`, `island/breaker.ts` (what it writes), `island/sea.ts`.
  The wave is no longer one drawn line. A script works out once how a wave steepens and throws its lip (a row of 256 points on the water, after Baker, Meiron and Orszag). When the lip gets too thin for the
  points it goes on as a stream in free fall until it lands. The game gets 28 shapes of 176 points, 53 KB, with how thick the water is at every point. Drawn beside each other, each a little further fallen,
  they make a wave that has landed far away and still hangs open above the door. It only ever falls further with the story, and then stands, while water keeps running through it.
  Light and lightning shine through where it is thin, its edge tears into strings, and mist bursts up where it lands. Height, way, timing and sound are the same as before. No smaller size needed: nothing is simulated in the game.
  Costs less than the old wall: wave 9.3 instead of 9.6 ms. The wave leaves out the ground and the mirror image that nobody can see in it, and only the torn lip has holes, so the rest hides what lies behind it.
  The three seas are now worked out in half as many passes (four parts joined at once), with the same numbers to the sixth digit.
  Learned: such a calculation explodes unless places and slopes lose the same fine ripples. Points that fall on their own leave the crest, so the lip has to be a stream that is fed from behind. Where it is thin, both sides
  have to move together, or one shows through the other.
- [x] **6. An avalanche that flows.** `mountain/powder.ts`: air in 96 x 32 x 160 boxes of 2 m that travel with the front. The wind of the ride blows towards it, piles up before it and rolls the cloud over, the sliding
  snow throws up bursts, and seven rounds of pressure make it all flow around itself. The story still says where the front is and when it hits, so timing and sound stay. Before the slope breaks and after the white nothing is worked out.
  `air.ts` walks through it with long steps in clear air and short ones in powder. Finer curls come from noise that rides on the flow for a second. Each box knows how much light gets to it from the bright side of the sky.
  Slower computers get an eighth of the boxes, 4 m wide. A jump into the middle starts with a rough cloud and has a real one 90 steps later.
  Costs 1.5 ms while it slides: slide 8.8, hit 8.3 ms (new in `cost.ts`), 5.7 and 4.8 for a slower computer.
  Learned: the streaks of the old one came from the steady camera, which didn't know that the cloud moves. Every surface on the mountain now tells it how the cloud in front of it moves (`drifts`, `moves()`).
  A sharp lookup and a push for small whirls make noise from box to box; slices through the boxes show it at once, the picture doesn't. Bursts have to travel almost as fast as the front, or they are gone before they grow.
  Along the edge where the cloud rises from behind the ground, a fine row of points stays for a second: there the camera has nothing to remember.
- [x] **7. Snow: footprints yes, snakes no.** `prints.ts` is written anew and serves snow, sand and moon dust: the look goes down into a real dent with steep walls, a crumbled rim and the tread of a boot, and the lamp casts shadows in it.
  A print is made of the ground around it, so wet sand stays wet. There are none in puddles, on stones or on bare rock. In the storm the wind fills them within twenty seconds (`fill()`), the avalanche at once.
  Costs up to 0.15 ms, for someone who looks down at them (`tracks` and `trail`, new in `cost.ts`). Too little for a smaller size.
  **Left out: snakes of snow over the ground.** Three versions, none clearly better than the straight streaks that were there. Lines along the edges of noise close into rings, like soap on water. Soft ribbons were paler than the old streaks.
  The old streaks with bends in them kink into zigzags, like marbled paper. The old ones run straight with the flakes, and that looks more like wind.

### After the first walk: grain

The island was grainy and hard on the eyes. None of the checks had shown it, because they look at time and at whole pictures, not at how single points jump from one picture to the next. Three things made it:

- **Foam** (`lace()` in `sea.ts`): its bubbles were finer than the picture and its holes were cut out point by point. Bubbles now only show where the picture has points enough for them, and foam fades into wet ground.
- **Thin water** left out points at random. The strip where that happens is now a tenth as wide.
- **Mirrors** met masts and ropes by chance. The search now takes a step for every 20 points instead of 16 for any distance, and looks at distances without anything thinner than a step (blue in `last.found`, made in `contact.ts`).

Costs up to 0.4 ms: evening 8.1, shore 8.4, receding 9.1, still 8.8, storm 8.8, wave 9.3 ms.
Learned: smoothing over time hides grain only where little moves. In water that runs, or in front of a contrast like mast and sky, it stays. Always look at single points enlarged, and compare parts within the same wave, because every jump starts the water anew.

### After the second walk: a black flash and corduroy sand

- **Black pictures in the first doorway.** For about 6 cm the eye was already past the door, but the next room was still only drawn where one looks at it through that door, which is nowhere. The hole now closes 16 cm before the door in every world. Until now only worlds with an outside did that, and the first room has none. A browser test walks through slowly and looks at every picture.
- **Repeating sand** (`sand.ts`): one picture of ripples lay side by side every 9.5 m. The ripples now bend a little, two sizes and directions take turns in patches, and smooth sand lies between them. Bent more than a few metres they turn into fingerprints. Looking up both kinds everywhere cost 1 ms, so each is only looked up where it shows, and now it costs about nothing.

Learned: a test that draws several pictures without waiting for the browser in between sees old ones. It passed on the broken version until it waited.

### All of it together

Measured right after each other on the M2 Max, 1728 x 1117 at 2, in ms on the graphics card. "Before" is commit `af85e58`, "slower" is what a slower computer gets (`SCALE=0.6`).

| Moment | Before | Now | Slower, before | Slower, now |
|---|---|---|---|---|
| evening | 7.9 | 8.6 | 6.2 | 6.5 |
| shore | 7.0 | 8.4 | 6.0 | 6.5 |
| receding | 7.0 | 9.1 | 5.9 | 6.8 |
| still | 6.9 | 8.9 | 5.9 | 6.6 |
| storm | 7.1 | 8.6 | 5.9 | 6.6 |
| wave | 7.3 | 9.1 | 5.8 | 6.6 |
| slide | 7.4 | 8.7 | 4.3 | 4.8 |
| hit | 7.2 | 8.8 | 4.2 | 4.5 |

Room, blizzard, night, lights and the moon stayed the same within 0.4 ms. 60 pictures a second in every part, no stutters.

Pictures have to be taken in the order of the story. Whoever jumps from the mountain back to the island sees the mountain stand in the sea. That was so before, and no player can walk back.

## How much room there was before

`scripts/cost.ts` also counts the way to the graphics card and back, about 2 to 3 ms per picture. The timer of three.js
(`GPUTimer`, new in 0.188) shows what the card itself needs. Measured on the M2 Max at 1728 x 1117, dpr 2. A picture may take 16.7 ms.

| Moment | Card | | Moment | Card |
|---|---|---|---|---|
| room | 4.6 ms | | wave | 6.9 ms |
| evening | 8.3 ms | | blizzard | 3.7 ms |
| shore | 6.9 ms | | slide | 6.0 ms |
| receding | 6.9 ms | | night | 4.8 ms |
| storm | 6.9 ms | | avenue | 4.3 ms |

On the island the sea takes 1 to 2 ms, the sand about 2, waves and sky (compute) about 1.5.

Test versions of the new techniques on the same card, with random data and without drawing anything:

| Technique | Time |
|---|---|
| Shallow water, 512 x 512 cells of 12 cm, 4 steps, with foam | 0.13 ms |
| The same with 768 x 768 | 0.26 ms |
| Foam that stays, on all three sizes of the open sea | 0.02 ms |
| Mirrors: following 28 steps through the picture, 864 x 560 points | 0.12 ms |
| Air in 160 x 90 x 64 boxes, for curtains of rain and blowing snow | 0.07 ms |
| Flowing powder, 96 x 48 x 96 boxes, 8 pressure rounds | 0.25 ms |
| Flowing powder, 128 x 64 x 128 boxes, 10 pressure rounds | 0.63 ms |

So the calculations are cheap. What will cost time is drawing the results, and that has to be measured as it is built.
Only one computer was measured. `soften()` makes the picture smaller on slower ones, but not a simulation, so each needs a smaller size too.

## What was only imitated before

- **Shore**: waves near the sand were a sine, the waterline moved by a few centimetres, nothing flowed around stones or feet. Now step 3.
- **Foam**: worked out anew in every picture, so it couldn't stay behind, drift or dissolve. Now step 2.
- **Mirrors**: water and puddles showed only the sky. Now step 1.
- **The great wave**: one fixed curve that was made taller. Now step 5.
- **Rain**: even everywhere, and nothing ran down cliffs or the wreck. Now step 4.
- **Avalanche**: billows of noise that didn't push each other. Now step 6.
- **Snow**: footprints were flat pictures. Now step 7. Snow that blows over the ground is still made of straight streaks, on purpose.

## Order of work, as it was planned

0. **Measure better.** Use `GPUTimer` in `scripts/cost.ts` and set the limit anew.
1. **Mirrors.** Low risk, seen at once. Follow the mirrored ray through the depth of the last picture, as `contact.ts` already does, and take its
   colour; where it leaves the picture, the sky as now. Used by the water, the puddles and the wet sand. The ready `SSRNode` of three.js needs normals and
   roughness as extra pictures, so an own small one fits better.
2. **Foam that stays.** Low risk. One picture per wave size: grows where waves fold, drifts, fades slowly. `lace()` then draws it.
3. **A living shore.** The biggest gain and the most work. Shallow water on a fixed grid along the whole way, about 46 x 138 m
   with 12 cm cells (384 x 1152, by its size about 0.2 ms). Fixed, so nothing has to scroll.
   - Speeds on the edges of the cells, heights in the middle (Stelling and Duinmeijer). Clamp speeds, keep depth above zero.
   - The open sea pushes at the outer edge. Blend both over a few metres. This seam is the hardest part.
   - Stones, wreck and the player's legs are obstacles. The sand remembers where it was wet and dries slowly.
   - In `receding` the sea really drains and leaves its puddles behind.
   - It breaks where the water is steep, rises fast and is the top of a wave (the test of Chentanez and Müller). Foam and spray start there.
     Their fix against overshooting edges is short and worth taking.
   - Follows the clock of the story. Stands still with the shell. After `game.jump` it needs a quiet start.
4. **Rain in curtains.** One field of gusts for everything: rain, dark patches on the sea, grass, spray. Thicker and thinner veils in the air, grey shafts below far clouds,
   water that runs down cliffs and wreck.
5. **The great wave.** Work out a falling wave once as a cut through the water, store its shapes over time, and draw it out sideways. Light through
   the thin lip, spray from where it lands. High gain, medium to high risk.
6. **Avalanche that flows.** The powder in boxes, only while it slides. Noise adds the fine edges. High gain for a few seconds, medium to high risk.
7. **Snow.** Snakes of snow over the ground, footprints that are real dents. Low cost, small gain.

## Not worth it here

- **Water made of particles** (MLS-MPM). Runs with 100,000 particles in browsers, but that fills a tank, not a beach, and drawing its surface gets expensive with a sharp picture.
- **Shallow and deep water in one simulation** (Jeschke and Wojtan). About 10 ms per step on a laptop RTX 2080, with cells of 1 m. The game already has a good open sea.
- **New clouds.** The present ones are of the same family as those in Horizon.

## Sources

- Chentanez and Müller 2010, [Large bodies of water with small scale details](https://matthias-research.github.io/pages/publications/hfFluid.pdf). Read: 0.75 ms for the water of their beach on a GTX 480, tests for breaking waves.
- Jeschke and Wojtan 2023, [Shallow water with dispersive waves](https://research-explorer.ista.ac.at/record/14240). Results and limits read. Has corrections on its page.
- [Swash](https://github.com/Zicore/swash) (MIT): a beach in three.js and WebGPU. Its notes in `docs/notes` are the best practical source found. It reports about 0.3 ms for the water at 2048 x 2048, on a far bigger card.
- [Inkwell water](https://github.com/siliconjungle/inkwell-webgpu-water) (MIT): 256 x 256 shore next to an open sea of sums of waves, the same mix as here.
- [Shoreline](https://github.com/tekano/shoreline) (MIT): foam lace and water colours in the shader language of three.js.
- [Shore Water](https://github.com/cankilic-gh/shore-water): no licence, so look, but don't copy.
- [Foam that grows and fades](https://github.com/sebbasim/GodotOceanWaves), [particles in WebGPU](https://tympanus.net/codrops/2025/02/26/webgpu-fluid-simulations-high-performance-real-time-rendering/), [wet surfaces](https://www.fxguide.com/?p=43362).
- Not readable, so nothing above rests on them: the slides on Horizon's storms (SIGGRAPH 2022) and on smoke in 007 First Light (SIGGRAPH 2026). How Horizon makes its breaking waves wasn't found.

Whoever takes code from an MIT project has to keep its notice.
