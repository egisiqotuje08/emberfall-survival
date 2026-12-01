// main.js — Emberfall's game loop: it wires input, survival systems and the
// renderer together, tracks the day/night stakes, and stages deterministic
// screenshot scenes (?shot=cover|gather|craft|dawn) from real game states.

import { makeRng, clamp } from './rng.js';
import { generateWorld, updateWorld, phaseAt, WORLD_W, WORLD_H } from './world.js';
import { createPlayer, updatePlayer, swingTool, shootArrow, eatSelected, HOTBAR } from './player.js';
import { updateEnemies, updateSpawning, makeWraith, makeWraithlet, makeHound, fireLightRadius } from './enemies.js';
import { RECIPES, craftRecipe, updateStructures, updateArrows, feedFire, nearFire } from './crafting.js';
import { maybeSpawnMatriarch, makeMatriarch, updateMatriarch, damageMatriarch } from './boss.js';
import { createWeather, updateWeather, setWeather } from './weather.js';
import { spawnWildlife, updateWildlife, makeRabbit, makeDeer } from './wildlife.js';
import { createInput } from './input.js';
import { createSfx } from './audio.js';
import { createRenderer, VIEW_W, VIEW_H, hotbarRects, craftRects } from './render.js';

const canvas = document.getElementById('game');
const input = createInput(canvas);
const sfx = createSfx();
const renderer = createRenderer(canvas);
const rng = makeRng('emberfall-live');

function createFx(state) {
  return {
    floater(x, y, text, color, size = 14) {
      state.floaters.push({ x, y, text, color, size, life: 1.15, maxLife: 1.15 });
      if (state.floaters.length > 14) state.floaters.shift();
    },
    burst(x, y, n, color, speed, life) {
      for (let i = 0; i < n; i++) {
        const a = rng.range(0, Math.PI * 2);
        const v = rng.range(speed * 0.25, speed);
        state.particles.push({
          x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - speed * 0.35,
          life: rng.range(life * 0.5, life), maxLife: life, color,
          size: rng.range(1.6, 3.6), grow: false, grav: 260,
        });
      }
    },
    shake(mag) {
      state.shakeMag = mag;
      state.shakeT = 0.22;
    },
  };
}

function freshState(seed) {
  const world = generateWorld(seed);
  const player = createPlayer(WORLD_W / 2, WORLD_H / 2);
  const state = {
    mode: 'title', time: 0, cycleT: 6, day: 1, score: 0, scoreBonus: 0, aliveT: 0,
    world, player, enemies: [], walls: [], snares: [], shelters: [], spikes: [], bedrolls: [], arrows: [], wildlife: [],
    pickups: [], particles: [], floaters: [],
    boss: null, bossNight: 0, weather: createWeather(),
    fire: null, craftOpen: false, spawnTimer: 4, objective: '', banner: '', bannerT: 0,
    cam: { x: WORLD_W / 2 - VIEW_W / 2, y: WORLD_H / 2 - VIEW_H / 2 },
    shakeT: 0, shakeMag: 0, phase: phaseAt(6), prevPhase: 'MORNING', overT: 0,
    ash: Array.from({ length: 70 }, () => ({
      x: rng.range(0, VIEW_W), y: rng.range(0, VIEW_H),
      size: rng.range(1, 2.6), alpha: rng.range(0.16, 0.5), speed: rng.range(14, 40),
    })),
    shot: null, frozen: false,
  };
  state.fx = createFx(state);
  spawnWildlife(state, rng);
  return state;
}

let state = freshState('emberfall-world-1');

function setBanner(text, seconds = 2.6) {
  state.banner = text;
  state.bannerT = seconds;
}

function updateObjective() {
  const p = state.player;
  const phase = state.phase;
  if (state.boss) state.objective = 'The Cinder Matriarch is here — blade, snares, fire. Banish her!';
  else if (phase.isNight && !state.fire) state.objective = 'Build a campfire NOW — wraiths hunt in the dark!';
  else if (phase.isNight && state.fire && state.fire.fuel < 22) state.objective = 'The fire is dying — feed it wood (E)!';
  else if (p.warmth < 25 && (phase.isNight || phase.isDusk)) state.objective = 'You are freezing — get to fire, shelter, or light a torch.';
  else if (p.thirst < 25) state.objective = 'You are thirsty — stand by an ash pond to drink.';
  else if (phase.isNight) state.objective = 'The wraiths fear the fire — keep it fed until dawn.';
  else if (phase.isDusk) state.objective = 'Night comes. Craft fire, snares, walls — or cook berries.';
  else if (p.hunger < 30) state.objective = 'You are hungry — eat berries (F) or cook them at a fire.';
  else if (!state.fire && p.inv.wood >= 5 && p.inv.stone >= 3) state.objective = 'Press C — build a campfire before dark.';
  else if (!state.fire) state.objective = 'Gather wood & stone — click or E near trees and rocks.';
  else if (phase.name === 'DAWN') state.objective = 'Dawn breaks. Gather, mend, and prepare for tonight.';
  else if (state.day >= 2 && p.inv.ember < 2) state.objective = 'Harvest embers at glowing vents — forge the Ember Blade.';
  else state.objective = 'Gather, craft an axe, and stockpile for the night.';
}

function handleInput(dt) {
  const p = state.player;
  if (input.anyInput) sfx.unlock();
  if (state.mode === 'title') {
    if (input.hit('Enter') || input.mousePressed) {
      state = freshState('emberfall-world-1');
      state.mode = 'play';
      setBanner('DAY 1 — GATHER BEFORE DARK');
    }
    return;
  }
  if (state.mode === 'over') {
    if (input.hit('KeyR') || input.hit('Enter')) {
      state = freshState('emberfall-world-1');
      state.mode = 'play';
      setBanner('DAY 1 — GATHER BEFORE DARK');
    }
    return;
  }
  // Aim follows the mouse in world space.
  const wx = state.cam.x + input.mouseX;
  const wy = state.cam.y + input.mouseY;
  p.aim = Math.atan2(wy - (p.y - 20), wx - p.x);
  if (Math.abs(Math.cos(p.aim)) > 0.25) p.face = Math.cos(p.aim) > 0 ? 1 : -1;

  if (input.hit('KeyC') || input.hit('Tab')) state.craftOpen = !state.craftOpen;
  const CRAFT_KEY_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9', 'Digit0', 'Minus', 'Equal'];
  if (state.craftOpen) {
    for (let i = 0; i < RECIPES.length; i++) {
      if (input.hit(CRAFT_KEY_CODES[i])) craftRecipe(state, RECIPES[i], state.fx, sfx);
    }
  } else {
    for (let i = 0; i < HOTBAR.length; i++) {
      if (input.hit(`Digit${i + 1}`)) p.selected = i;
    }
  }
  if (input.wheel !== 0) {
    p.selected = ((p.selected + input.wheel) % HOTBAR.length + HOTBAR.length) % HOTBAR.length;
  }
  if (input.hit('KeyF')) eatSelected(p, state.fx, rng);
  if (input.hit('KeyE')) {
    // Sleep on a bedroll at night: wake at dawn, mended but hungrier.
    const bed = (state.bedrolls || []).find((b) => Math.hypot(p.x - b.x, p.y - b.y) < 56);
    if (bed && state.phase.isNight && !state.boss) {
      state.cycleT = 112.5; // dawn
      state.phase = phaseAt(state.cycleT);
      p.hp = clamp(p.hp + 25, 0, p.maxHp);
      p.hunger = clamp(p.hunger - 12, 0, p.maxHunger);
      p.thirst = clamp(p.thirst - 12, 0, p.maxThirst);
      for (const e of state.enemies) e.fade = Math.max(e.fade || 0, 0.6);
      state.fx.floater(p.x, p.y - 52, 'SLEPT TO DAWN +25', '#ffd98a', 16);
      sfx.dawn();
    } else if (!(state.fire && nearFire(state) && state.fire.fuel < 88 && feedFire(state, state.fx, sfx))) {
      swingTool(state, state.fx, sfx);
    }
  }
  if (input.hit('Space')) swingTool(state, state.fx, sfx);
  if (input.mousePressed) {
    let consumed = false;
    if (state.craftOpen) {
      for (const r of craftRects()) {
        if (input.mouseX >= r.x && input.mouseX <= r.x + r.w && input.mouseY >= r.y && input.mouseY <= r.y + r.h) {
          craftRecipe(state, r.recipe, state.fx, sfx);
          consumed = true;
        }
      }
    }
    if (!consumed) {
      for (const s of hotbarRects()) {
        if (input.mouseX >= s.x && input.mouseX <= s.x + s.w && input.mouseY >= s.y && input.mouseY <= s.y + s.h) {
          p.selected = HOTBAR.indexOf(s.item);
          consumed = true;
        }
      }
    }
    if (!consumed) {
      // With the Ash Bow strung, a far click looses an arrow; a near click swings.
      const aimDist = Math.hypot(wx - p.x, wy - (p.y - 20));
      if (p.inv.bow > 0 && aimDist > 110) shootArrow(state, state.fx, sfx);
      else swingTool(state, state.fx, sfx);
    }
  } else if (input.mouseDown && !state.craftOpen) {
    const aimDist = Math.hypot(wx - p.x, wy - (p.y - 20));
    if (p.inv.bow > 0 && aimDist > 110) shootArrow(state, state.fx, sfx);
    else swingTool(state, state.fx, sfx);
  }
  void dt;
}

function update(dt) {
  state.time += dt;
  if (state.bannerT > 0) state.bannerT -= dt;
  if (state.shakeT > 0) state.shakeT -= dt;
  // Ash weather drifts across the screen whatever the hour.
  const wind = Math.sin(state.time * 0.35) * 22 - 12;
  for (const a of state.ash) {
    a.x += (wind + a.speed * 0.4) * dt;
    a.y += a.speed * dt;
    if (a.y > VIEW_H + 4) { a.y = -4; a.x = rng.range(0, VIEW_W); }
    if (a.x > VIEW_W + 4) a.x = -4;
    if (a.x < -4) a.x = VIEW_W + 4;
  }
  for (const pt of state.particles) {
    pt.life -= dt;
    pt.vy += (pt.grav || 0) * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= 1 - dt * 2.2;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  for (const f of state.floaters) { f.life -= dt; f.y -= dt * 26; }
  state.floaters = state.floaters.filter((f) => f.life > 0);

  if (state.mode === 'title') {
    handleInput(dt);
    state.cycleT = 34;
    state.phase = phaseAt(state.cycleT);
    state.cam.x = clamp(WORLD_W / 2 - VIEW_W / 2 + Math.sin(state.time * 0.07) * 120, 0, WORLD_W - VIEW_W);
    state.cam.y = clamp(WORLD_H / 2 - VIEW_H / 2 + Math.cos(state.time * 0.05) * 70, 0, WORLD_H - VIEW_H);
    updateWorld(state.world, dt);
    updateWildlife(state, dt, rng);
    return;
  }
  if (state.mode === 'over') { handleInput(dt); return; }

  state.aliveT += dt;
  state.cycleT += dt;
  state.phase = phaseAt(state.cycleT);
  if (state.phase.name !== state.prevPhase) {
    if (state.phase.name === 'NIGHT') { setBanner('NIGHT FALLS — STAY BY THE FIRE'); sfx.night(); }
    if (state.phase.name === 'DAWN') {
      state.day++;
      setBanner(`DAWN — YOU SURVIVED TO DAY ${state.day}`);
      sfx.dawn();
      state.player.hp = clamp(state.player.hp + 10, 0, state.player.maxHp);
    }
    if (state.phase.name === 'DUSK') setBanner('DUSK — BUILD BEFORE DARK', 2.2);
    state.prevPhase = state.phase.name;
  }
  handleInput(dt);
  updateWorld(state.world, dt);
  updateWeather(state, dt, rng, (banner) => { setBanner(banner, 2.8); sfx.storm(); });
  updatePlayer(state, input, dt, state.fx, sfx, rng);
  updateWildlife(state, dt, rng);
  const enemiesBefore = state.enemies.length;
  updateSpawning(state, dt, rng);
  if (state.enemies.length > enemiesBefore && state.phase.isNight) sfx.wraith();
  if (maybeSpawnMatriarch(state, rng)) {
    setBanner('THE CINDER MATRIARCH RISES', 3.2);
    sfx.boss();
    state.fx.shake(6);
  }
  updateEnemies(state, dt, state.fx, sfx);
  updateMatriarch(state, dt, state.fx, sfx, rng);
  updateStructures(state, dt, state.fx);
  updateArrows(state, dt, state.fx, sfx, damageMatriarch);
  // Fire embers rise while the campfire burns.
  if (state.fire && state.fire.fuel > 0 && rng.chance(dt * 22)) {
    state.particles.push({
      x: state.fire.x + rng.range(-8, 8), y: state.fire.y - 12,
      vx: rng.range(-9, 9), vy: rng.range(-46, -24),
      life: rng.range(0.5, 1.1), maxLife: 1.1, color: rng.pick(['#ffb36b', '#ff8c3b', '#ffd98a']),
      size: rng.range(1.2, 2.6), grow: false, grav: -30,
    });
  }
  const fireNear = state.fire && Math.hypot(state.player.x - state.fire.x, state.player.y - state.fire.y) < 320;
  sfx.setFireLevel(fireNear ? clamp(state.fire.fuel / 100, 0, 1) : 0);
  // Camera follows with aim lookahead so danger enters frame early.
  const p = state.player;
  const lookX = Math.cos(p.aim) * 52 + p.vx * 0.24;
  const lookY = Math.sin(p.aim) * 34 + p.vy * 0.24;
  const tx = clamp(p.x + lookX - VIEW_W / 2, 0, WORLD_W - VIEW_W);
  const ty = clamp(p.y + lookY - VIEW_H / 2, 0, WORLD_H - VIEW_H);
  state.cam.x += (tx - state.cam.x) * Math.min(1, dt * 4.6);
  state.cam.y += (ty - state.cam.y) * Math.min(1, dt * 4.6);
  state.score = (state.day - 1) * 100 + p.kills * 15 + p.gathered * 2 + Math.floor(state.aliveT / 10) + (state.scoreBonus || 0);
  updateObjective();
  if (p.dead) {
    state.overT += dt;
    if (state.overT > 1.1) state.mode = 'over';
  }
}

// ---------------------------------------------------------- screenshot staging
function addNode(kind, x, y, extra = {}) {
  const node = {
    kind, id: `shot-${kind}-${x}-${y}`, x, y,
    hp: kind === 'bush' ? 1 : kind === 'vent' ? 2 : 3,
    maxHp: kind === 'bush' ? 1 : kind === 'vent' ? 2 : 3,
    sway: 1.3, size: 1.05, regrow: 0, flash: 0, shake: 0, facet: 1, berries: 4,
    pulse: 2.1, flare: 0,
    ...extra,
  };
  state.world.nodes.push(node);
  if (kind === 'tree') state.world.trees.push(node);
  if (kind === 'rock') state.world.rocks.push(node);
  if (kind === 'bush') state.world.bushes.push(node);
  if (kind === 'vent') state.world.vents.push(node);
  return node;
}

function addPond(x, y, r = 52) {
  const pond = { kind: 'pond', id: `shot-pond-${x}-${y}`, x, y, r, shimmer: 1.4 };
  state.world.ponds.push(pond);
  return pond;
}

// Staging helper: fell any generated scenery inside a radius so staged
// actors (boss, spikes) stand in clear ground at the shutter.
function clearAround(x, y, r) {
  const keep = (n) => Math.hypot(n.x - x, n.y - y) > r;
  state.world.trees = state.world.trees.filter(keep);
  state.world.rocks = state.world.rocks.filter(keep);
  state.world.bushes = state.world.bushes.filter(keep);
  state.world.vents = state.world.vents.filter(keep);
  state.world.nodes = state.world.nodes.filter(keep);
}

function stageShot(kind) {
  state = freshState('emberfall-shot-seed');
  state.mode = 'play';
  state.shot = kind;
  const p = state.player;
  p.x = WORLD_W / 2;
  p.y = WORLD_H / 2 + 30;
  state.cam.x = p.x - VIEW_W / 2 + 30;
  state.cam.y = p.y - VIEW_H / 2;
  if (kind === 'cover') {
    // Night 4, ash storm: the Matriarch presses the firelight while a snare
    // springs — every survival system readable in one frame.
    state.cycleT = 86; // deep night
    state.day = 4;
    setWeather(state, 'ash-storm');
    p.hp = 74; p.hunger = 62; p.thirst = 57; p.warmth = 66;
    p.face = 1; p.aim = 0.06; p.torchT = 0;
    p.inv = { wood: 6, stone: 3, berry: 2, cooked: 2, ember: 3, axe: 1, blade: 1, bow: 1, lantern: 1 };
    p.selected = 4; p.kills = 14; p.gathered = 96;
    p.swingT = 0.14; // mid-swing: the blade arc reads at the shutter
    state.fire = { x: p.x + 96, y: p.y + 10, fuel: 84, builtT: 1 };
    state.walls.push({ x: p.x - 78, y: p.y - 8, hp: 46, maxHp: 46, flash: 0, builtT: 1 });
    state.walls.push({ x: p.x - 78, y: p.y + 54, hp: 38, maxHp: 46, flash: 0, builtT: 1 });
    state.spikes.push({ x: p.x + 172, y: p.y + 96, hp: 39, maxHp: 48, flash: 0.1, builtT: 1, tickT: 0.4 });
    state.shelters.push({ x: p.x - 110, y: p.y + 175, builtT: 1 });
    state.bedrolls.push({ x: p.x - 150, y: p.y + 120, builtT: 1 });
    state.snares.push({ x: p.x + 196, y: p.y + 118, armed: true, sprungT: 0, builtT: 1 });
    state.wildlife = []; // the night clearing is empty of harmless things
    // The Matriarch stands clear of every tree, full height against the dark.
    state.boss = makeMatriarch(state.fire.x + 150, p.y + 6, rng, 4);
    clearAround(state.boss.x, state.boss.y - 40, 150);
    clearAround(p.x + 172, p.y + 96, 95);
    state.boss.hp = Math.round(state.boss.maxHp * 0.62);
    state.bossNight = 4;
    const lightR = fireLightRadius(state.fire);
    state.enemies.push(makeWraith(p.x - 192, p.y - 62, rng, 4));
    state.enemies.push(makeWraith(state.fire.x + lightR * 0.95, p.y + 122, rng, 4));
    state.enemies.push(makeWraith(p.x - 56, p.y + 192, rng, 4));
    state.enemies.push(makeHound(p.x + 208, p.y + 88, rng, 4)); // pressing the spikes
    // A wraithlet blunders into the snare during the settle steps.
    state.enemies.push(makeWraithlet(p.x + 196, p.y + 118, rng, 4));
    // An arrow hangs mid-flight toward the Matriarch.
    state.arrows.push({ x: p.x + 130, y: p.y - 30, vx: 560, vy: 18, life: 0.5 });
    addNode('tree', p.x - 190, p.y - 110, { variant: 'pine' });
    addNode('tree', p.x + 430, p.y - 150, { variant: 'ember' });
    addNode('tree', p.x - 300, p.y - 40, { variant: 'round' });
    addNode('rock', p.x + 60, p.y + 195);
    addNode('bush', p.x + 235, p.y + 195);
    addNode('vent', p.x + 300, p.y + 185);
    addPond(p.x - 330, p.y + 120, 50);
    state.pickups.push({ item: 'ember', n: 2, x: p.x + 44, y: p.y + 36, vx: 0, vy: 0, t: 0 });
    setBanner('THE CINDER MATRIARCH RISES', 3.4);
    state.objective = 'The Cinder Matriarch is here — blade, bow, spikes, fire. Banish her!';
  } else if (kind === 'gather') {
    state.cycleT = 30; // bright day
    state.day = 1;
    p.hp = 96; p.hunger = 88; p.thirst = 79; p.warmth = 94;
    p.face = 1; p.aim = -0.2;
    p.inv = { wood: 2, stone: 1, berry: 1, cooked: 0, ember: 0, axe: 0, blade: 0 };
    p.selected = 0; p.gathered = 6;
    p.swingT = 0.13;
    const tree = addNode('tree', p.x + 52, p.y - 4, { hp: 2, shake: 0.8, variant: 'round' });
    addNode('tree', p.x - 150, p.y - 130, { variant: 'pine' });
    addNode('tree', p.x + 220, p.y - 120, { variant: 'ember' });
    addNode('tree', p.x - 260, p.y - 160, { variant: 'round' });
    addNode('rock', p.x - 120, p.y + 66);
    addNode('rock', p.x + 180, p.y + 110);
    addNode('bush', p.x + 150, p.y + 62);
    addNode('bush', p.x - 230, p.y + 90);
    addNode('vent', p.x + 260, p.y + 30);
    addPond(p.x - 260, p.y - 60, 54);
    state.wildlife = [
      makeRabbit(p.x - 170, p.y + 30, rng),
      makeRabbit(p.x + 120, p.y - 90, rng),
      makeDeer(p.x - 160, p.y - 140, rng),
      makeDeer(p.x + 170, p.y + 180, rng),
    ];
    state.wildlife[2].grazeT = 2;
    state.pickups.push({ item: 'stone', n: 3, x: p.x - 66, y: p.y + 40, vx: 0, vy: 0, t: 0 });
    state.fx.burst(tree.x, tree.y - 30, 12, '#c98d54', 170, 0.6);
    state.fx.floater(p.x + 30, p.y - 62, '+2 WOOD', '#c98d54', 16);
    state.objective = 'Gather wood & stone — click or E near trees and rocks.';
  } else if (kind === 'craft') {
    state.cycleT = 60; // dusk
    state.day = 2;
    p.hp = 88; p.hunger = 71; p.thirst = 66; p.warmth = 78;
    p.face = 1; p.aim = 0.05;
    p.inv = { wood: 9, stone: 5, berry: 3, cooked: 1, ember: 2, axe: 1, blade: 0, bow: 0, lantern: 0 };
    p.selected = 5; p.kills = 2; p.gathered = 27;
    state.fire = { x: p.x - 76, y: p.y + 16, fuel: 58, builtT: 1 };
    state.walls.push({ x: p.x - 36, y: p.y + 102, hp: 46, maxHp: 46, flash: 0, builtT: 1 });
    state.spikes.push({ x: p.x + 86, y: p.y + 96, hp: 48, maxHp: 48, flash: 0, builtT: 1, tickT: 0.4 });
    state.bedrolls.push({ x: p.x - 70, y: p.y + 132, builtT: 1 });
    state.snares.push({ x: p.x + 40, y: p.y + 88, armed: true, sprungT: 0, builtT: 1 });
    state.shelters.push({ x: p.x - 170, y: p.y + 70, builtT: 1 });
    state.wildlife = []; // keep the dusk camp readable
    state.craftOpen = true;
    addNode('tree', p.x - 230, p.y - 120);
    addNode('bush', p.x + 60, p.y + 140);
    addNode('rock', p.x - 260, p.y + 40);
    addNode('vent', p.x - 120, p.y - 150);
    state.objective = 'Night comes. 12 recipes: fire, spikes, lantern, bow.';
    state.cam.x = p.x - VIEW_W / 2 - 60;
  } else if (kind === 'dawn') {
    state.cycleT = 119; // dawn
    state.day = 5;
    p.hp = 47; p.hunger = 39; p.thirst = 44; p.warmth = 52;
    p.face = 1; p.aim = 0.1; p.eatT = 0.32;
    p.inv = { wood: 3, stone: 2, berry: 1, cooked: 1, ember: 1, axe: 1, blade: 1, bow: 1, lantern: 1 };
    p.selected = 3; p.kills = 19; p.gathered = 118;
    state.scoreBonus = 250;
    state.fire = { x: p.x + 84, y: p.y + 8, fuel: 13, builtT: 1 };
    state.walls.push({ x: p.x - 80, y: p.y + 20, hp: 17, maxHp: 46, flash: 0, builtT: 1 });
    state.spikes.push({ x: p.x + 150, y: p.y + 60, hp: 21, maxHp: 48, flash: 0, builtT: 1, tickT: 0.4 });
    state.bedrolls.push({ x: p.x - 120, y: p.y + 90, builtT: 1 });
    state.shelters.push({ x: p.x - 170, y: p.y + 80, builtT: 1 });
    const w1 = makeWraith(p.x + 238, p.y - 44, rng, 4); w1.fade = 0.28;
    const w2 = makeWraith(p.x + 276, p.y + 78, rng, 4); w2.fade = 0.42;
    state.enemies.push(w1, w2);
    addNode('tree', p.x - 180, p.y - 100);
    addNode('bush', p.x + 170, p.y + 110);
    addNode('rock', p.x - 40, p.y + 130);
    addPond(p.x + 250, p.y - 120, 48);
    setBanner('DAWN — YOU SURVIVED TO DAY 5', 3);
    state.fx.floater(p.x + 60, p.y - 112, 'MATRIARCH BANISHED +250', '#ffd98a', 16);
    state.fx.floater(state.fire.x, state.fire.y - 52, 'FIRE DYING — ADD WOOD (E)', '#ff8c3b', 13);
    state.objective = 'Dawn breaks. Gather, mend, and prepare for tonight.';
  }
  state.phase = phaseAt(state.cycleT);
  state.prevPhase = state.phase.name;
  state.score = (state.day - 1) * 100 + p.kills * 15 + p.gathered * 2 + 40 + (state.scoreBonus || 0);
  // Settle the staged scene with fixed steps so particles and creatures sit
  // in real, mid-action positions when the shutter falls.
  state.time = 12.34;
  for (let i = 0; i < 36; i++) {
    state.time += 1 / 60;
    updateWorld(state.world, 1 / 60);
    updateEnemies(state, 1 / 60, state.fx, sfx);
    updateMatriarch(state, 1 / 60, state.fx, sfx, rng);
    updateWildlife(state, 1 / 60, rng);
    updateStructures(state, 1 / 60, state.fx);
    for (const pt of state.particles) { pt.life -= 1 / 60; pt.x += pt.vx / 60; pt.y += pt.vy / 60; pt.vy += (pt.grav || 0) / 60; }
    state.particles = state.particles.filter((pt) => pt.life > 0);
    if (state.fire && state.fire.fuel > 0 && i % 3 === 0) {
      state.particles.push({
        x: state.fire.x + rng.range(-8, 8), y: state.fire.y - 12 - i * 0.4,
        vx: rng.range(-8, 8), vy: rng.range(-44, -22),
        life: rng.range(0.6, 1.2), maxLife: 1.2, color: rng.pick(['#ffb36b', '#ff8c3b', '#ffd98a']),
        size: rng.range(1.2, 2.6), grow: false, grav: -30,
      });
    }
  }
  if (kind === 'gather') {
    state.player.swingT = 0.13;
    state.fx.floater(p.x + 30, p.y - 62, '+2 WOOD', '#c98d54', 16);
  }
  if (kind === 'cover') {
    state.bannerT = 3.4;
    // Re-assert the snare moment so its floater survives the shutter.
    const snare = state.snares[0];
    if (snare && snare.armed) {
      snare.armed = false; snare.sprungT = 0.2;
      state.fx.floater(snare.x, snare.y - 34, 'SNARE SPRUNG! -6', '#ffd98a', 15);
    } else if (snare) {
      state.fx.floater(snare.x, snare.y - 34, 'SNARE SPRUNG! -6', '#ffd98a', 15);
    }
    state.fx.floater(state.boss.x, state.boss.y - 116, 'WRAITHLET SHED!', '#ffb36b', 15);
  }
  if (kind === 'dawn') { state.bannerT = 3; state.player.eatT = 0.32; }
  state.frozen = true;
}

const params = new URLSearchParams(location.search);
const shotParam = params.get('shot');
if (shotParam && ['cover', 'gather', 'craft', 'dawn'].includes(shotParam)) {
  stageShot(shotParam);
}
// Test-only jump (?testnight=3): starts play on that night so automated
// checks can watch the Matriarch rise. Normal play never sets it.
const testNight = Number(params.get('testnight'));
if (!shotParam && Number.isInteger(testNight) && testNight >= 1 && testNight <= 9) {
  state.mode = 'play';
  state.day = testNight;
  state.cycleT = 70;
  state.phase = phaseAt(state.cycleT);
  state.prevPhase = state.phase.name;
  state.player.inv = { wood: 8, stone: 4, berry: 2, cooked: 1, ember: 3, axe: 1, blade: 1 };
  state.fire = { x: state.player.x + 60, y: state.player.y + 10, fuel: 90, builtT: 1 };
  setBanner(`NIGHT ${testNight} — TEST`, 2);
}

let last = performance.now();
let frames = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!state.frozen) {
    update(dt);
  } else {
    state.time += dt * 0.35; // staged scenes breathe slowly for the shutter
    for (const pt of state.particles) { pt.x += pt.vx * dt * 0.35; pt.y += pt.vy * dt * 0.35; }
  }
  renderer.draw(state);
  input.endFrame();
  frames++;
  if (state.shot && frames >= 4) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Test hooks: let automated play checks read the live state.
window.__emberfall = { get state() { return state; }, input };
