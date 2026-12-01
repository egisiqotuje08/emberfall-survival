# EMBERFALL

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/egisiqotuje08/emberfall-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/egisiqotuje08/emberfall-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
<!-- Badge diperbaiki agar menunjuk repo emberfall-survival, bukan slug kompetisi. -->

An entry in make.fun's [best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

Gather by day. Build before dark. The wraiths fear your fire.

Emberfall is a tiny survival game set in a volcanic ash world under a constant
rain of ash. By day you chop charred trees, crack rocks and pick ember
berries. What you gather becomes the tools of the night: a campfire whose
light wraiths cannot cross, a stone axe that gathers twice as fast, wooden
walls that spend timber on safety, and cooked berries that trade fire-time
for food that never sours. Every stick of wood is a choice — burn it to keep
the light alive, or build with it and trust the dark a little longer.

At dusk ash hounds start to hunt. At night the wraiths come, circling the
edge of your firelight, waiting for the flames to die. Dawn burns them away
and pays you in score. Survive as many days as you can.

## How to play

- **WASD / arrows** — move · **Shift** — sprint (burns hunger faster)
- **Mouse** — aim · **Click / E / Space** — gather and fight
- **C** — craft & build menu (click a recipe, or press 1–4)
- **F** — eat the selected food · **1–5 / mouse wheel** — hotbar
- **E by the fire** — feed it wood before the light fails

Raw berries can sour your stomach; cooked ones restore health. A fed
survivor mends slowly, firelight slows hunger, and a starving one fades.

The screenshots show one full arc of a run: a night spent inside the
firelight with wraiths held at its edge, a morning of gathering, dusk
crafting with a wall about to rise, and a dawn survived with the fire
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
- `game/src/player.js` — movement, tools, gathering, hunger, inventory
- `game/src/enemies.js` — wraiths and ash hounds, and the firelight rule
- `game/src/crafting.js` — recipes: campfire, stone axe, walls, cooking
- `game/src/input.js` — keyboard, mouse aim and wheel state
- `game/src/audio.js` — procedural WebAudio sound, zero audio files
- `game/src/render.js` — sprites, lighting, ash weather and the HUD
- `game/src/main.js` — game loop, objectives, banners, screenshot staging

MIT licensed. Built for the make.fun best survival game bounty.
