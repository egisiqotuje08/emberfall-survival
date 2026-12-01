// player.js — the Emberfall survivor: movement, swinging tools, gathering,
// hunger, thirst and warmth, and the six-slot inventory the HUD shows.

import { clamp, dist2 } from './rng.js';
import { WORLD_W, WORLD_H } from './world.js';
import { damageMatriarch } from './boss.js';
import { weatherWarmthDrain } from './weather.js';

export const ITEMS = {
  wood: { name: 'Wood', color: '#b07a45' },
  stone: { name: 'Stone', color: '#9aa3ad' },
  berry: { name: 'Berries', color: '#d6455a' },
  cooked: { name: 'Cooked berries', color: '#e07b4f' },
  ember: { name: 'Ember', color: '#ff9a3d' },
  axe: { name: 'Stone axe', color: '#c8cfd6' },
};
export const HOTBAR = ['wood', 'stone', 'berry', 'cooked', 'ember', 'axe'];

export function createPlayer(x, y) {
  return {
    x, y, vx: 0, vy: 0, r: 15,
    hp: 100, maxHp: 100, hunger: 82, maxHunger: 100,
    thirst: 84, maxThirst: 100, warmth: 86, maxWarmth: 100,
    face: 1, aim: 0, walkPhase: 0, moving: false,
    swingT: 0, swingCooldown: 0, hurtT: 0, hurtCooldown: 0, eatT: 0,
    torchT: 0, drinkT: 0, bowCooldown: 0,
    inv: { wood: 0, stone: 0, berry: 0, cooked: 0, ember: 0, axe: 0, blade: 0, bow: 0, lantern: 0 },
    selected: 0, gathered: 0, kills: 0, dead: false,
  };
}

export function addItem(player, item, n, fx, x, y) {
  player.inv[item] += n;
  player.gathered += n;
  fx.floater(x, y - 26, `+${n} ${ITEMS[item].name.toUpperCase()}`, ITEMS[item].color, 15);
}

export function hurtPlayer(player, dmg, fx, fromX, fromY) {
  if (player.hurtCooldown > 0 || player.dead) return false;
  player.hp = Math.max(0, player.hp - dmg);
  player.hurtT = 0.35;
  player.hurtCooldown = 0.55;
  const dx = player.x - fromX, dy = player.y - fromY;
  const d = Math.hypot(dx, dy) || 1;
  player.vx += (dx / d) * 190;
  player.vy += (dy / d) * 190;
  fx.floater(player.x, player.y - 34, `-${dmg}`, '#ff5a4e', 17);
  fx.shake(5);
  fx.burst(player.x, player.y - 10, 8, '#ff7a5c', 130, 0.4);
  if (player.hp <= 0) player.dead = true;
  return true;
}

export function eatSelected(player, fx, rng) {
  const item = HOTBAR[player.selected];
  if (item !== 'berry' && item !== 'cooked') {
    fx.floater(player.x, player.y - 34, 'SELECT FOOD (3/4)', '#e8d5b5', 13);
    return false;
  }
  if (player.inv[item] <= 0) {
    fx.floater(player.x, player.y - 34, 'NONE LEFT', '#e8d5b5', 13);
    return false;
  }
  player.inv[item]--;
  player.eatT = 0.5;
  if (item === 'berry') {
    player.hunger = clamp(player.hunger + 14, 0, player.maxHunger);
    if (rng.chance(0.2)) {
      player.hp = Math.max(1, player.hp - 6);
      fx.floater(player.x, player.y - 40, 'SOUR! -6 HP', '#a8d66a', 15);
    } else {
      fx.floater(player.x, player.y - 40, '+14 FOOD', '#d6455a', 15);
    }
  } else {
    player.hunger = clamp(player.hunger + 30, 0, player.maxHunger);
    player.hp = clamp(player.hp + 8, 0, player.maxHp);
    fx.floater(player.x, player.y - 40, '+30 FOOD  +8 HP', '#ffb36b', 15);
  }
  fx.burst(player.x, player.y - 18, 5, ITEMS[item].color, 60, 0.35);
  return true;
}

const NODE_YIELD = {
  tree: (hasAxe) => ({ item: 'wood', n: hasAxe ? 4 : 3, hits: hasAxe ? 2 : 3, color: '#c98d54' }),
  rock: (hasAxe) => ({ item: 'stone', n: hasAxe ? 4 : 3, hits: hasAxe ? 2 : 3, color: '#aab4bf' }),
  bush: (hasAxe) => ({ item: 'berry', n: hasAxe ? 3 : 2, hits: 1, color: '#d6455a' }),
  vent: (hasAxe) => ({ item: 'ember', n: hasAxe ? 3 : 2, hits: 2, color: '#ff9a3d' }),
};

// Loose an arrow toward the aim point: range is the bow's whole argument.
export function shootArrow(state, fx, sfx) {
  const p = state.player;
  if (p.bowCooldown > 0 || p.dead || p.inv.bow <= 0) return false;
  p.bowCooldown = 0.45;
  p.swingT = 0.18;
  const speed = 560;
  state.arrows.push({
    x: p.x + Math.cos(p.aim) * 20, y: p.y - 24 + Math.sin(p.aim) * 20,
    vx: Math.cos(p.aim) * speed, vy: Math.sin(p.aim) * speed, life: 0.9,
  });
  sfx.swing();
  return true;
}

export function swingTool(state, fx, sfx) {
  const p = state.player;
  if (p.swingCooldown > 0 || p.dead) return;
  const hasBlade = p.inv.blade > 0;
  p.swingT = 0.24;
  p.swingCooldown = hasBlade ? 0.26 : p.inv.axe > 0 ? 0.3 : 0.42;
  sfx.swing();
  const reach = hasBlade ? 68 : 58;
  const tx = p.x + Math.cos(p.aim) * reach;
  const ty = p.y + Math.sin(p.aim) * reach - 8;
  // The Ember Blade bites the Matriarch hardest of all.
  if (state.boss && dist2(tx, ty, state.boss.x, state.boss.y - 30) < 74 * 74) {
    damageMatriarch(state, hasBlade ? 26 : p.inv.axe > 0 ? 13 : 6, fx, sfx);
    return;
  }
  // Enemies first: a swing that lands on a creature should feel like a hit.
  let hitSomething = false;
  for (const e of state.enemies) {
    if (dist2(tx, ty, e.x, e.y - 10) < 46 * 46) {
      const dmg = hasBlade ? 26 : p.inv.axe > 0 ? 13 : 6;
      const knock = hasBlade ? 330 : 170; // the blade drives wraiths far back
      e.hp -= dmg;
      e.flash = 0.14;
      const d = Math.hypot(e.x - p.x, e.y - p.y) || 1;
      e.vx += ((e.x - p.x) / d) * knock;
      e.vy += ((e.y - p.y) / d) * knock;
      fx.floater(e.x, e.y - 44, `-${dmg}`, '#ffd9a0', 15);
      fx.burst(e.x, e.y - 16, 7, e.kind === 'hound' ? '#ff9a5c' : '#9fd8ff', 150, 0.35);
      sfx.hit();
      hitSomething = true;
      if (e.hp <= 0 && !e.counted) {
        e.counted = true;
        p.kills++;
        fx.burst(e.x, e.y - 14, 22, e.kind === 'hound' ? '#ffb36b' : '#bfe9ff', 210, 0.7);
        fx.floater(e.x, e.y - 52, e.kind === 'hound' ? 'HOUND DOWN' : e.kind === 'wraithlet' ? 'WRAITHLET POPPED' : 'WRAITH BANISHED', '#ffe9c4', 14);
        if (e.kind === 'hound') state.pickups.push({ item: 'berry', n: 1, x: e.x, y: e.y, vx: 0, vy: 0, t: 0 });
      }
    }
  }
  if (hitSomething) return;
  // Then resource nodes within reach of the swing point.
  let best = null, bestD = 52 * 52;
  for (const n of state.world.nodes) {
    if (n.hp <= 0) continue;
    const d = dist2(tx, ty, n.x, n.y - 8);
    if (d < bestD) { bestD = d; best = n; }
  }
  if (!best) return;
  const spec = NODE_YIELD[best.kind](p.inv.axe > 0);
  best.hp -= 1;
  best.flash = 0.16;
  best.shake = 1;
  fx.burst(best.x, best.y - 22, 9, spec.color, 160, 0.45);
  if (best.kind === 'tree') sfx.chop(); else if (best.kind === 'rock') sfx.clink(); else sfx.pick();
  if (best.hp <= 0) {
    best.regrow = best.kind === 'bush' ? 42 : best.kind === 'vent' ? 60 : 95;
    state.pickups.push({ item: spec.item, n: spec.n, x: best.x + 8, y: best.y + 4, vx: 30, vy: 10, t: 0 });
    fx.floater(best.x, best.y - 52, best.kind === 'tree' ? 'TIMBER!' : best.kind === 'rock' ? 'CRACKED!' : best.kind === 'vent' ? 'EMBERS HARVESTED!' : 'PICKED!', '#ffe9c4', 14);
  }
}

export function updatePlayer(state, input, dt, fx, sfx, rng) {
  const p = state.player;
  if (p.dead) return;
  const ax = input.axisX(), ay = input.axisY();
  const sprinting = (input.down('ShiftLeft') || input.down('ShiftRight')) && p.hunger > 4 && p.thirst > 4 && (ax || ay);
  const speed = 178 * (p.hunger <= 0 ? 0.72 : 1) * (p.warmth < 20 ? 0.86 : 1) * (sprinting ? 1.38 : 1);
  p.sprinting = sprinting;
  const len = Math.hypot(ax, ay) || 1;
  const tx = (ax / len) * speed * (ax || ay ? 1 : 0);
  const ty = (ay / len) * speed * (ax || ay ? 1 : 0);
  p.vx += (tx - p.vx) * Math.min(1, dt * 12);
  p.vy += (ty - p.vy) * Math.min(1, dt * 12);
  p.x = clamp(p.x + p.vx * dt, 26, WORLD_W - 26);
  p.y = clamp(p.y + p.vy * dt, 30, WORLD_H - 20);
  p.moving = Math.hypot(p.vx, p.vy) > 24;
  if (p.moving) {
    p.walkPhase += dt * 11;
    if (Math.abs(p.vx) > 12) p.face = p.vx > 0 ? 1 : -1;
  }
  // Walls block movement (simple circle push-out).
  for (const w of state.walls) {
    const d2 = dist2(p.x, p.y, w.x, w.y);
    if (d2 < 30 * 30 && d2 > 0.01) {
      const d = Math.sqrt(d2);
      p.x = w.x + ((p.x - w.x) / d) * 30;
      p.y = w.y + ((p.y - w.y) / d) * 30;
    }
  }
  if (p.swingCooldown > 0) p.swingCooldown -= dt;
  if (p.bowCooldown > 0) p.bowCooldown -= dt;
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.hurtCooldown > 0) p.hurtCooldown -= dt;
  if (p.eatT > 0) p.eatT -= dt;
  // Hunger drains; sprinting burns it faster, firelight warmth slows it.
  // A fed survivor slowly mends, a starving one fades.
  const nearLitFire = state.fire && state.fire.fuel > 0 && dist2(p.x, p.y, state.fire.x, state.fire.y) < 150 * 150;
  const drain = (100 / 165) * (p.sprinting ? 1.7 : 1) * (nearLitFire ? 0.55 : 1);
  p.hunger = clamp(p.hunger - dt * drain, 0, p.maxHunger);
  if (p.hunger > 62 && p.hp < p.maxHp) p.hp = clamp(p.hp + dt * 1.1, 0, p.maxHp);
  if (p.hunger <= 0) {
    p.hp = Math.max(0, p.hp - dt * 1.6);
    if (p.hp <= 0) p.dead = true;
  }
  // Thirst drains faster than hunger; standing by an ash pond refills it.
  p.thirst = clamp(p.thirst - dt * (100 / 210) * (p.sprinting ? 1.5 : 1), 0, p.maxThirst);
  let drinking = false;
  for (const pond of state.world.ponds) {
    if (dist2(p.x, p.y, pond.x, pond.y) < (pond.r + 26) * (pond.r + 26)) { drinking = true; break; }
  }
  if (drinking && p.thirst < p.maxThirst) {
    p.thirst = clamp(p.thirst + dt * 34, 0, p.maxThirst);
    p.drinkT -= dt;
    if (p.drinkT <= 0) {
      p.drinkT = 1.6;
      fx.floater(p.x, p.y - 44, 'DRINKING… +THIRST', '#7ec8e8', 13);
      fx.burst(p.x, p.y - 6, 4, '#7ec8e8', 60, 0.35);
    }
  }
  if (p.thirst <= 0) {
    p.hp = Math.max(0, p.hp - dt * 1.4);
    if (p.hp <= 0) p.dead = true;
  }
  // Warmth: the night cold bites away from fire, shelter and torchlight.
  const nearShelter = (state.shelters || []).some((s) => dist2(p.x, p.y, s.x, s.y) < 78 * 78);
  if (p.torchT > 0) p.torchT = Math.max(0, p.torchT - dt);
  if (state.phase.isNight || state.phase.isDusk) {
    let warmthRate = state.phase.isNight ? -2.1 : -0.9;
    warmthRate -= weatherWarmthDrain(state) * (nearShelter ? 0 : 1); // shelters are storm-proof
    if (nearLitFire) warmthRate = 7;
    else if (nearShelter) warmthRate = Math.max(warmthRate, 4.5);
    else if (p.inv.lantern > 0) warmthRate = Math.max(warmthRate, 3.4); // the caged ember never dies
    else if (p.torchT > 0) warmthRate = Math.max(warmthRate, 2.6);
    p.warmth = clamp(p.warmth + dt * warmthRate, 0, p.maxWarmth);
  } else {
    p.warmth = clamp(p.warmth + dt * 2.2, 0, p.maxWarmth);
  }
  if (nearShelter && p.hunger > 40 && p.hp < p.maxHp) p.hp = clamp(p.hp + dt * 0.7, 0, p.maxHp); // rest
  if (p.warmth <= 0) {
    p.hp = Math.max(0, p.hp - dt * 1.2);
    if (p.hp <= 0) p.dead = true;
  }
  // Pickups drift to the survivor and land in the hotbar.
  for (const pk of state.pickups) {
    pk.t += dt;
    const d = Math.hypot(p.x - pk.x, p.y - 10 - pk.y);
    if (d < 110) { pk.x += ((p.x - pk.x) / (d || 1)) * dt * 260; pk.y += ((p.y - 10 - pk.y) / (d || 1)) * dt * 260; }
    if (d < 22 && !pk.done) {
      pk.done = true;
      addItem(p, pk.item, pk.n, fx, p.x, p.y - 6);
      sfx.pickup();
    }
  }
  state.pickups = state.pickups.filter((pk) => !pk.done && pk.t < 30);
  void rng;
}
