# EMBERFALL — 5 Nights, 12 Crafts, 3 Bosses: Spike Barricades, Ash Bow and the Cinder Matriarch

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/egisiqotuje08/emberfall-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/egisiqotuje08/emberfall-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
<!-- Badge diperbaiki agar menunjuk repo emberfall-survival, bukan slug kompetisi. -->

An entry in make.fun's [best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

Gather by day. Build before dark. The wraiths fear your fire.

Emberfall is a tiny survival game set in a volcanic ash world under a constant
rain of ash. By day you chop charred trees, crack rocks and pick ember
berries along worn game trails. What you gather becomes the tools of the
night — **twelve recipes**, each answering a named danger: a campfire whose
light wraiths cannot cross, a stone axe that gathers twice as fast, wooden
walls that spend timber on safety, snare traps and spike barricades that
bleed whatever presses them, an Ember Lantern whose caged ember never dies,
an Ash Bow that answers the hunt at range, a bedroll that trades a meal for
a night slept through, and cooked berries that trade fire-time for food
that never sours. Every stick of wood is a choice — burn it to keep the
light alive, or build with it and trust the dark a little longer.

At dusk ash hounds start to hunt. At night the wraiths come, circling the
edge of your firelight, waiting for the flames to die — tougher and faster
every night, quickened by ash storms and enraged when the ember vents
erupt. Drink at ash ponds, stay warm by fire, lean-to, torch or lantern,
set snares and spikes in the dark grass, and harvest embers at the glowing
vents to forge the Ember Blade. On the third night the Cinder Matriarch
rises: a giant wraith who sheds wraithlets as she hunts and is worth +250
score banished. Dawn burns the night away and pays you in score. Survive
five nights — and as many more as you can.

## How to play

- **WASD / arrows** — move · **Shift** — sprint (burns hunger faster)
- **Mouse** — aim · **Click / E / Space** — gather and fight (with the Ash Bow, a far click looses an arrow)
- **C** — craft & build menu, twelve recipes (click one, or press 1–9, 0, -, =)
- **F** — eat the selected food · **1–6 / mouse wheel** — hotbar
- **E by the fire** — feed it wood before the light fails · **E on a bedroll at night** — sleep to dawn
- **Stand by an ash pond** — drink and refill thirst

Raw berries can sour your stomach; cooked ones restore health. A fed
survivor mends slowly, firelight slows hunger, and a starving, parched or
freezing one fades. The HUD tracks health, hunger, thirst and warmth, an
Ashfall map, the five-night tracker and the Matriarch's health bar.

The screenshots show one full arc of a run: night four in an ash storm with
the Cinder Matriarch pressing the firelight, a hound bleeding on the spikes
and an arrow mid-flight, a morning of gathering among rabbits and deer,
dusk crafting with twelve recipes, and a fifth dawn survived with the fire
burned low.

## Run it

Serve `game/` with any static HTTP server and open `game/index.html` in a
desktop browser — no network, no build step, no assets to load. Everything
is procedural Canvas 2D art and WebAudio sound.

Hand the entry in with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`,
which copies `game/` and `screenshots/` to the output and writes
`dossier.json` via the kit's `vendor/makefun-game.ts`.

## Source layout

- `game/src/rng.js` — seeded randomness and math helpers
- `game/src/world.js` — ash-world generation and the day/night clock
- `game/src/player.js` — movement, tools, gathering, hunger/thirst/warmth, inventory
- `game/src/enemies.js` — wraiths, wraithlets and ash hounds, night scaling, the firelight rule
- `game/src/boss.js` — the Cinder Matriarch: spawn, wraithlet shedding, boss bar
- `game/src/weather.js` — ash storms and ember eruptions that change the night
- `game/src/wildlife.js` — daylight rabbits and deer that flee the survivor
- `game/src/crafting.js` — twelve recipes: fire, axe, wall, snare, torch, cooking, shelter, blade, spikes, lantern, bow, bedroll; spike and arrow simulation
- `game/src/input.js` — keyboard, mouse aim and wheel state
- `game/src/audio.js` — procedural WebAudio sound, zero audio files
- `game/src/render.js` — sprites, lighting, ash weather and the HUD
- `game/src/main.js` — game loop, objectives, banners, screenshot staging

MIT licensed. Built for the make.fun best survival game bounty.
