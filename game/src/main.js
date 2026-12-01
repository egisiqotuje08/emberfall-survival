// main.js — Emberfall's game loop: it wires input, survival systems and the
// renderer together, tracks the day/night stakes, and stages deterministic
// screenshot scenes (?shot=cover|gather|craft|dawn) from real game states.

import { makeRng, clamp } from './rng.js';
import { generateWorld, updateWorld, phaseAt, WORLD_W, WORLD_H } from './world.js';
import { createPlayer, updatePlayer, swingTool, eatSelected, HOTBAR } from './player.js';
import { updateEnemies, updateSpawning, makeWraith, makeHound, fireLightRadius } from './enemies.js';
import { RECIPES, craftRecipe, updateStructures, feedFire, nearFire } from './crafting.js';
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
    mode: 'title', time: 0, cycleT: 6, day: 1, score: 0, aliveT: 0,
    world, player, enemies: [], walls: [], pickups: [], particles: [], floaters: [],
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
  if (phase.isNight && !state.fire) state.objective = 'Build a campfire NOW — wraiths hunt in the dark!';
  else if (phase.isNight && state.fire && state.fire.fuel < 22) state.objective = 'The fire is dying — feed it wood (E)!';
  else if (phase.isNight) state.objective = 'The wraiths fear the fire — keep it fed until dawn.';
  else if (phase.isDusk) state.objective = 'Night comes. Craft a fire, walls, or cook berries.';
  else if (p.hunger < 30) state.objective = 'You are hungry — eat berries (F) or cook them at a fire.';
  else if (!state.fire && p.inv.wood >= 5 && p.inv.stone >= 3) state.objective = 'Press C — build a campfire before dark.';
  else if (!state.fire) state.objective = 'Gather wood & stone — click or E near trees and rocks.';
  else if (phase.name === 'DAWN') state.objective = 'Dawn breaks. Gather, mend, and prepare for tonight.';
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
  for (let i = 0; i < HOTBAR.length; i++) {
    if (input.hit(`Digit${i + 1}`)) {
      if (state.craftOpen && i < RECIPES.length) craftRecipe(state, RECIPES[i], state.fx, sfx);
      else p.selected = i;
    }
  }
  if (input.wheel !== 0) {
    p.selected = ((p.selected + input.wheel) % HOTBAR.length + HOTBAR.length) % HOTBAR.length;
  }
  if (input.hit('KeyF')) eatSelected(p, state.fx, rng);
  if (input.hit('KeyE')) {
    if (!(state.fire && nearFire(state) && state.fire.fuel < 88 && feedFire(state, state.fx, sfx))) {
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
    if (!consumed) swingTool(state, state.fx, sfx);
  } else if (input.mouseDown && !state.craftOpen) {
    swingTool(state, state.fx, sfx);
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
  updatePlayer(state, input, dt, state.fx, sfx, rng);
  const enemiesBefore = state.enemies.length;
  updateSpawning(state, dt, rng);
  if (state.enemies.length > enemiesBefore && state.phase.isNight) sfx.wraith();
  updateEnemies(state, dt, state.fx, sfx);
  updateStructures(state, dt, state.fx);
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
  state.score = (state.day - 1) * 100 + p.kills * 15 + p.gathered * 2 + Math.floor(state.aliveT / 10);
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
    hp: kind === 'bush' ? 1 : 3, maxHp: kind === 'bush' ? 1 : 3,
    sway: 1.3, size: 1.05, regrow: 0, flash: 0, shake: 0, facet: 1, berries: 4,
    ...extra,
  };
  state.world.nodes.push(node);
  if (kind === 'tree') state.world.trees.push(node);
  if (kind === 'rock') state.world.rocks.push(node);
  if (kind === 'bush') state.world.bushes.push(node);
  return node;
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
    state.cycleT = 86; // deep night
    state.day = 3;
    p.hp = 78; p.hunger = 64; p.face = 1; p.aim = 0.06;
    p.inv = { wood: 7, stone: 4, berry: 3, cooked: 2, axe: 1 };
    p.selected = 4; p.kills = 5; p.gathered = 41;
    state.fire = { x: p.x + 96, y: p.y + 10, fuel: 84, builtT: 1 };
    state.walls.push({ x: p.x - 74, y: p.y - 6, hp: 46, maxHp: 46, flash: 0, builtT: 1 });
    state.walls.push({ x: p.x - 74, y: p.y + 52, hp: 38, maxHp: 46, flash: 0, builtT: 1 });
    const lightR = fireLightRadius(state.fire);
    // Cover staging: the wraiths press against the firelight ring around the camp, close enough that their glowing eyes survive a thumbnail.
    state.enemies.push(makeWraith(state.fire.x + lightR * 0.42, p.y - 128, rng));
    state.enemies.push(makeWraith(state.fire.x + lightR * 0.9, p.y - 78, rng));
    state.enemies.push(makeWraith(state.fire.x + lightR * 0.36, p.y + 150, rng));
    state.enemies.push(makeHound(p.x - 182, p.y + 182, rng));
    addNode('tree', p.x - 170, p.y - 96);
    addNode('tree', p.x + 210, p.y - 170);
    addNode('rock', p.x - 60, p.y + 118);
    addNode('bush', p.x + 150, p.y + 104);
    state.pickups.push({ item: 'wood', n: 3, x: p.x + 40, y: p.y + 34, vx: 0, vy: 0, t: 0 });
    state.objective = 'The wraiths fear the fire — keep it fed until dawn.';
  } else if (kind === 'gather') {
    state.cycleT = 30; // bright day
    state.day = 1;
    p.hp = 96; p.hunger = 88; p.face = 1; p.aim = -0.2;
    p.inv = { wood: 2, stone: 1, berry: 1, cooked: 0, axe: 0 };
    p.selected = 0; p.gathered = 6;
    p.swingT = 0.13;
    const tree = addNode('tree', p.x + 52, p.y - 4, { hp: 2, shake: 0.8 });
    addNode('rock', p.x - 120, p.y + 66);
    addNode('bush', p.x + 150, p.y + 62);
    addNode('tree', p.x - 190, p.y - 110);
    state.pickups.push({ item: 'stone', n: 3, x: p.x - 66, y: p.y + 40, vx: 0, vy: 0, t: 0 });
    state.fx.burst(tree.x, tree.y - 30, 12, '#c98d54', 170, 0.6);
    state.fx.floater(p.x + 30, p.y - 62, '+2 WOOD', '#c98d54', 16);
    state.objective = 'Gather wood & stone — click or E near trees and rocks.';
  } else if (kind === 'craft') {
    state.cycleT = 60; // dusk
    state.day = 2;
    p.hp = 88; p.hunger = 71; p.face = 1; p.aim = 0.05;
    p.inv = { wood: 9, stone: 5, berry: 2, cooked: 0, axe: 1 };
    p.selected = 4; p.kills = 2; p.gathered = 27;
    state.fire = { x: p.x - 68, y: p.y + 16, fuel: 58, builtT: 1 };
    state.walls.push({ x: p.x - 30, y: p.y + 96, hp: 46, maxHp: 46, flash: 0, builtT: 1 });
    state.craftOpen = true;
    addNode('tree', p.x - 210, p.y - 120);
    addNode('bush', p.x + 60, p.y + 120);
    addNode('rock', p.x - 240, p.y + 60);
    state.objective = 'Night comes. Craft a fire, walls, or cook berries.';
    state.cam.x = p.x - VIEW_W / 2 - 60;
  } else if (kind === 'dawn') {
    state.cycleT = 119; // dawn
    state.day = 4;
    p.hp = 47; p.hunger = 39; p.face = 1; p.aim = 0.1; p.eatT = 0.32;
    p.inv = { wood: 3, stone: 2, berry: 1, cooked: 1, axe: 1 };
    p.selected = 3; p.kills = 9; p.gathered = 63;
    state.fire = { x: p.x + 84, y: p.y + 8, fuel: 15, builtT: 1 };
    state.walls.push({ x: p.x - 80, y: p.y + 20, hp: 17, maxHp: 46, flash: 0, builtT: 1 });
    const w1 = makeWraith(p.x + 238, p.y - 44, rng); w1.fade = 0.28;
    const w2 = makeWraith(p.x + 276, p.y + 78, rng); w2.fade = 0.42;
    state.enemies.push(w1, w2);
    addNode('tree', p.x - 180, p.y - 100);
    addNode('bush', p.x + 170, p.y + 110);
    addNode('rock', p.x - 40, p.y + 130);
    setBanner('DAWN — YOU SURVIVED TO DAY 4', 3);
    state.fx.floater(p.x, p.y - 58, '+30 FOOD  +8 HP', '#ffb36b', 15);
    state.objective = 'Dawn breaks. Gather, mend, and prepare for tonight.';
  }
  state.phase = phaseAt(state.cycleT);
  state.prevPhase = state.phase.name;
  state.score = (state.day - 1) * 100 + p.kills * 15 + p.gathered * 2 + 40;
  // Settle the staged scene with fixed steps so particles and creatures sit
  // in real, mid-action positions when the shutter falls.
  state.time = 12.34;
  for (let i = 0; i < 36; i++) {
    state.time += 1 / 60;
    updateWorld(state.world, 1 / 60);
    updateEnemies(state, 1 / 60, state.fx, sfx);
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
  if (kind === 'gather') state.player.swingT = 0.13;
  if (kind === 'dawn') { state.bannerT = 3; state.player.eatT = 0.32; }
  state.frozen = true;
}

const params = new URLSearchParams(location.search);
const shotParam = params.get('shot');
if (shotParam && ['cover', 'gather', 'craft', 'dawn'].includes(shotParam)) {
  stageShot(shotParam);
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
