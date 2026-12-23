# PRelude (folder: prelude)

A first-person walk of about 4:30, never more than five minutes, drawn with WebGPU. It looks
like an art game. Only at the end does it turn out to be about a pull request.

Status: all worlds are built, and the user has walked through all of them and likes the experience. After that walk the squids
turned around (they swam arms first), the jellyfish of the avenue can be touched, a shell on the seabed can be picked up, and
loose stones on the moon fly off when someone walks into them. The northern lights can be touched too. The shell, the stones and
the touch of the sky have not been played by a person yet.

After the first walk the doors became dark green, walking faster, the wave makes the player run, and nothing jumps at a
threshold any more. After the second walk the start screen explains every key, the full screen and the sound; the first door
says how to open it; doors fly open for a runner; and at the end the name turns into "please approve my PR". The first room
now also shows how to walk and look around, and the beach says that Shift runs.

## Settled with the user (2026-12-23)

- **The light is the PR.** It glows under the first door, leads through every world and opens
  the last door. Nobody is told before the end.
- **Rooms that come apart.** Every door leads into a small, plain room. Then it opens up around
  the player, differently each time. Doors vanish behind the player while they look ahead.
- **Walking:** WASD or arrow keys, Shift to run (under the wave the player runs without it), mouse to look, no automatic turning. No jumping, falling or
  dying. Space, E or a click opens doors, touches the jellyfish and the northern lights, and picks up the shell. Big moments start by
  themselves.
- **The same every time,** staged for the best picture. Only what can be seen is simulated.
- **Realism:** free scans (Poly Haven, CC0), NASA pictures for the moon and Saturn, free recorded
  sounds. Water, snow, clouds, weather and creatures are made in code.
- **Opening:** spinner, then "PRelude" in huge letters over the room. A small "Click to begin"
  starts it in full screen, with "M: sound" beside it. Sound is off until switched on.
- **No skipping,** not even on a second visit. Esc only pauses.
- **Ending:** the last door leads back into the first room, now full of light. "PRelude" appears
  again and turns into "please approve my PR", with the PR's name, the author's line if there is one,
  "Review it on GitHub" and "Send your own". On the floor below stand how to leave full screen and who
  made this, with a link. Nothing happens after the review.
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
| Island | The walls fall outwards. Evening sun, then a storm. The sea pulls back and uncovers a wreck and the way to the door. A giant wave rises behind it | Harp and warm strings, then surf, rain and thunder take over. Bars 5 to 23 | 1:15 |
| Mountain | Frost, then the roof tears off. Blizzard, then an avalanche that takes the whole slope with it. When the white clears, a free ridge stands above the clouds, under stars and northern lights | Thin, glassy notes in howling wind, then only steps. Bars 15 to 19, an octave higher | 1:10 |
| Moon | The walls drift away. Saturn rises, squids as big as whales glide overhead, jellyfish form a path and make way for the player. See-through, lit from inside | Slow, deep organ, muffled sounds, distant calls. Bars 24 to 31, the long low G that only the last room resolves | 1:20 |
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

1. [x] **First part:** room, door, island, storm, wreck, wave, end room. Played twice.
2. [x] **Mountain.** Played.
3. [x] **Moon.** Played.
4. [ ] **Everything together:** balance after that walk, one interaction per world, link preview, publishing.

## Ideas: something to do in every world

Asked for by the user, for later. Each uses the same single action (Space, E or click), shows its small hint once, can be
ignored without missing anything, and never holds up the walk. Best first.

| World | Idea | What it does |
|---|---|---|
| Moon | **Touch a jellyfish** (built) | It rings, and a ripple of light runs from animal to animal down the whole avenue. Each rings its own note of the chord |
| Island | **Lift a shell to the ear** (built) | It lies where the sea has just left, and the light circles it. Lifted, time stops: the rain hangs in the air, a bolt stands in the sky, the storm goes quiet and the first bars of Bach play from inside. After 15 seconds, on a second press or when the player starts to run, the storm goes on, and the thunder of that bolt arrives |
| Moon | **Kick a stone** (built) | No hint and no key. Pale stones lie in rows across the way, so everyone walks into one. It leaves in a long, slow curve and comes down after about nine seconds |
| Mountain | **Touch the northern lights** (built) | A wave of colour runs through the curtains from where the player looks, bends them and dyes them: rose, then gold, blue and violet. The colour stays for a while, and the snow and the peaks take it on. A harp of ice plays the chord |
| Mountain | **Fire a flare** | In the thickest snow a red light climbs through the storm and shows the wall of snow above, just before it comes down. The user liked the northern lights more |
| Mountain | **Shout** | Before the avalanche a call echoes from the other side, and the slope answers. It breaks a moment earlier than it would have |
| Island | **Ring the ship's bell** | One stroke at the wreck, and lightning strikes the mast |

The user turned down knocking on the first door and wiping the ice off the lens. Every world has its own thing to do now.

## Open for the next parts

- Better water and weather: built. Mirrors, foam that stays, a shore that flows, rain in curtains, a great wave that falls over, an avalanche that flows, footprints that are dents.
  What each one costs and what was learned is in `WEATHER.md`. Snakes of snow over the ground were tried three times and left out.
- Loading, as it is now: every world is built behind the spinner, because everything the graphics card builds later stops the
  walk. The large pictures of the mountain and the moon come during the walk and replace plain stand-ins.

- Capturing the mouse and the change to full screen can't be tested by a browser without a window. A person has to try them.
- Nobody has listened to the sound yet. Its loudness, pitches and timing are measured, not heard.
