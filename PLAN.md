# PRelude (folder: prelude)

A first-person walk of about 4:30, never more than five minutes, drawn with WebGPU. It looks
like an art game. Only at the end does it turn out to be about a pull request.

Status: the first part is built and played once: the room, the first door, the complete island and the last room. After that walk the doors became dark green, walking faster, the wave makes the player run, and nothing jumps at a threshold any more.
After the second walk: the start screen explains every key, the full screen and the sound; the first door says how to open it;
doors fly open for a runner; and at the end the name turns into "please review my PR".

## Settled with the user (2026-12-23)

- **The light is the PR.** It glows under the first door, leads through every world and opens
  the last door. Nobody is told before the end.
- **Rooms that come apart.** Every door leads into a small, plain room. Then it opens up around
  the player, differently each time. Doors vanish behind the player while they look ahead.
- **Walking:** WASD or arrow keys, Shift to run (under the wave the player runs without it), mouse to look, no automatic turning. No jumping, falling or
  dying. Space or a click opens doors, the only thing to interact with. Big moments start by
  themselves.
- **The same every time,** staged for the best picture. Only what can be seen is simulated.
- **Realism:** free scans (Poly Haven, CC0), NASA pictures for the moon and Saturn, free recorded
  sounds. Water, snow, clouds, weather and creatures are made in code.
- **Opening:** spinner, then "PRelude" in huge letters over the room. A small "Click to begin"
  starts it in full screen, with "M: sound" beside it. Sound is off until switched on.
- **No skipping,** not even on a second visit. Esc only pauses.
- **Ending:** the last door leads back into the first room, now full of light. "PRelude" appears
  again, "elude" fades and "PR" stays, with the PR's name, the author's line if there is one,
  "Review it on GitHub" and "Send your own". Nothing happens after the review.
- **The invitation** says only something like "Take a five-minute walk". No PR in the message,
  the preview or the readable part of the link.
- **No hands or legs,** but footprints, breath in the cold and rain on the lens. No helmet on the
  moon.
- **Music:** Bach's Prelude in C major runs through everything, rearranged in code for each
  world. The recording by Kimiko Ishizaka, in the public domain, plays in full at the end. Music
  and sound change with every world.
- **60 frames per second** on an M2 Max, always. Sharpness drops before smoothness does.
- **Shared from GitHub Pages** like the clicker and the stamp game. Commit locally, never push
  without asking.

## The walk

| Part | What happens | Music and sound | Time |
|---|---|---|---|
| Room | "PRelude", empty plaster room, light under the door | Single dry piano notes, creaking floor | 0:25 |
| Island | The walls fall outwards. Evening sun, then a storm. The sea pulls back and uncovers a wreck and the way to the door. A giant wave rises behind it | Harp and warm strings, then surf, rain and thunder take over | 1:15 |
| Mountain | Frost, then the roof tears off. Blizzard, avalanche, then stars and northern lights above the clouds | Thin, glassy notes in howling wind, then only steps | 1:10 |
| Moon | The walls drift away. Saturn rises, squids as big as whales glide overhead, jellyfish form a path. See-through, lit from inside | Slow, deep organ, muffled sounds, distant calls | 1:20 |
| End | The first room, full of light | The full piano recording | 0:20 |

Whoever lingers: the weather urges them on, the light comes back for them, and at the limit the
door comes to them. No visible timer.

## Kept from the last games

- One link carries one PR in the part after `#`. No server, accounts or tracking.
- Approve, comment and request changes are equally good.
- Without WebGPU, or on a phone, there is a plain page with the way to the PR.
- Public repository: no company names. English only. A calm version for people who turn off
  animations.

## Steps

1. [ ] **First part:** room, door, island, storm, wreck, wave, end room. Then the user plays it.
2. [ ] **Mountain.**
3. [ ] **Moon.**
4. [ ] **Everything together:** music, balance of the timing, link preview, publishing.

## Open for the next parts

- Today the island (about 24 MB) loads behind the spinner, together with the room, because everything the graphics
  card builds later stops the walk for up to 1.6 seconds. With the mountain and the moon that would be too long a wait.
  Their files should download during the walk, and be built in small pieces in the closed room before.
- Capturing the mouse and the change to full screen can't be tested by a browser without a window. A person has to try them.
- Nobody has listened to the sound yet. Its loudness, pitches and timing are measured, not heard.
