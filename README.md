# PRelude

A five-minute walk in first person. Every door leads into a plain room, and every room comes apart into a world.
At the end there is something to do.

Send someone a link and say nothing more than "take a five-minute walk". Best in full screen, on a computer,
in a current Chrome or Edge. The sound starts switched off; M turns it on.

- **Walk**: W A S D or the arrow keys, with Shift to run
- **Look**: mouse
- **Open a door**: Space, E or click
- **Sound**: M
- **Pause, and leave full screen**: Esc

> This file gives the ending away.

## Sending your own

The link carries a pull request, and the last room shows it. Make one in the last room with "Send your own",
or type the address behind the game's own, after a `#`:

    https://<where the game lives>/#https://github.com/owner/repo/pull/12

The game scrambles it at once, so nobody can read the ending in the address bar. There is no server, no account
and no tracking: the pull request travels only in the link, in the part that browsers don't send anywhere.

## Status

All worlds are done: the island with its storm, the mountain with its avalanche, the moon with its squids and jellyfish.
What comes next is in `PLAN.md`.

## Running it

Needs Node 24 and pnpm 11.

    pnpm install
    pnpm dev      # http://localhost:5210
    pnpm check    # types, lint, unit tests, browser tests

Every push to `main` tests, builds and publishes to GitHub Pages (`.github/workflows/deploy.yml`).
Once, before the first push: Settings > Pages > Source: "GitHub Actions".

## Layout

| Folder | What is in it |
| --- | --- |
| `src/core` | Rules without a browser: the journey through rooms and doors, walking, the shape and weather of each world, hints, the score, links |
| `src/app` | One visit from the title to the last room |
| `src/ports` | What the rules need from outside, and what can be heard |
| `src/adapters/world` | Everything visible: rooms, doors, light, lens, and one folder per world. `ground` works out hills and their shadows in a worker |
| `src/adapters/sound` | Everything audible |
| `src/adapters/screen` | The few words over the picture |
| `scripts` | Downloads, pictures, measurements, and the calculation behind the great wave (`breaker.ts`) |

## Recipes

**Change the weather.** `islandWeather`, `mountainWeather` and `moonSky` in `src/core` turn seconds of story into sea level,
storm, snow, avalanche, Saturn and jellyfish. Picture and sound both follow them.

**Change the music.** `src/core/score.ts` holds Bach's bars, which of them belong to which part of the walk, and who plays them. Glass and
organ are made in `music.ts`, the others are recorded notes.

**Add a world.** Put it into `CHAPTERS` in `src/core/chapters.ts`, its shape and its door into `LANDS`,
give it a folder in `src/adapters/world` that builds a `Place`, and add it to `BUILD` in `stage.ts`. Its sound goes into
`nature.ts` and `partAt`. Large pictures should come through `surfaceLater`, so they don't make the spinner longer.

**Look at one moment.** `pnpm dev`, then `scripts/sheet.sh evening slide squid`. All names are in `scripts/look.ts`. In the browser's
console, `game.jump('mountain', 26, -58)` goes straight to second 26 on the mountain, with the avalanche on its way.

## Credits

Scans from [Poly Haven](https://polyhaven.com). The moon above the mountain is a picture by NASA. Notes from the [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE).
The prelude at the end is played by Kimiko Ishizaka for the Open Well-Tempered Clavier. All CC0 or public domain.
Every single source is listed in `public/assets/CREDITS.md` and `public/assets/sound/CREDITS.md`.
