// boss.js — the Cinder Matriarch: a giant wraith that rises on the third
// night, sheds wraithlets while she hunts, and pays 250 score when banished.
// Ordinary firelight slows her but cannot hold her — only preparation can.

import { clamp } from './rng.js';
import { WORLD_W, WORLD_H } from './world.js';
import { makeWraithlet, fireLightRadius } from './enemies.js';
import { hurtPlayer } from './player.js';

export const MATRIARCH_NAME = 'CINDER MATRIARCH';
export const MATRIARCH_SCORE = 250;
export const MATRIARCH_FIRST_NIGHT = 3;

export function makeMatriarch(x, y, rng, night = MATRIARCH_FIRST_NIGHT) {
  const hp = 150 + night * 22;
  return {
    kind: 'matriarch', x, y, vx: 0, vy: 0, hp, maxHp: hp, r: 36,
    speed: 36 + night * 1.6, bob: rng.range(0, Math.PI * 2), flash: 0,
    touchCooldown: 0, counted: false, fade: 0, shedT: 4.5, night,
  };
}

// The Matriarch only rises once per night, from the third night onward.
export function maybeSpawnMatriarch(state, rng) {
  if (!state.phase.isNight) return false;
  if (state.day < MATRIARCH_FIRST_NIGHT) return false;
  if (state.boss || state.bossNight === state.day) return false;
  const p = state.player;
  const ang = rng.range(0, Math.PI * 2);
  const dist = rng.range(460, 560);
  const x = clamp(p.x + Math.cos(ang) * dist, 40, WORLD_W - 40);
  const y = clamp(p.y + Math.sin(ang) * dist, 40, WORLD_H - 40);
  state.boss = makeMatriarch(x, y, rng, state.day);
  state.bossNight = state.day;
  return true;
}

// She sheds a wraithlet on a steady drumbeat, faster when enraged.
// (Builder note: the first shed comes early so the player learns the
// pattern before the firelight fight gets crowded.)
export function shedWraithlet(state, boss, rng, fx) {
  const ang = rng.range(0, Math.PI * 2);
  const x = clamp(boss.x + Math.cos(ang) * 44, 24, WORLD_W - 24);
  const y = clamp(boss.y + Math.sin(ang) * 34, 24, WORLD_H - 24);
  state.enemies.push(makeWraithlet(x, y, rng, boss.night));
  fx.floater(boss.x, boss.y - 96, 'WRAITHLET SHED!', '#ffb36b', 15);
  fx.burst(x, y - 12, 10, '#9fd8ff', 150, 0.45);
}

export function updateMatriarch(state, dt, fx, sfx, rng) {
  const boss = state.boss;
  if (!boss) return;
  const p = state.player;
  if (boss.flash > 0) boss.flash -= dt;
  if (boss.touchCooldown > 0) boss.touchCooldown -= dt;
  boss.bob += dt * 1.5;
  // Dawn drives even the Matriarch off; she returns the next night whole.
  if (!state.phase.isNight) {
    boss.fade += dt * 0.4;
    if (boss.fade >= 1) state.boss = null;
    return;
  }
  const dx = p.x - boss.x, dy = (p.y - 10) - boss.y;
  const d = Math.hypot(dx, dy) || 1;
  let speed = boss.speed;
  const lightR = fireLightRadius(state.fire);
  if (state.fire && lightR > 0) {
    const fd = Math.hypot(boss.x - state.fire.x, boss.y - state.fire.y);
    if (fd < lightR) speed *= 0.52; // firelight drags at her, never stops her
  }
  if (state.weather && state.weather.kind === 'eruption') speed *= 1.28; // enraged
  if (boss.slowT > 0) { boss.slowT -= dt; speed *= 0.45; }
  boss.vx += ((dx / d) * speed - boss.vx) * Math.min(1, dt * 2.4);
  boss.vy += ((dy / d) * speed - boss.vy) * Math.min(1, dt * 2.4);
  boss.x = clamp(boss.x + boss.vx * dt, 30, WORLD_W - 30);
  boss.y = clamp(boss.y + boss.vy * dt, 30, WORLD_H - 30);
  // She sheds a wraithlet on a steady drumbeat, faster when enraged.
  boss.shedT -= dt * (state.weather && state.weather.kind === 'eruption' ? 1.6 : 1);
  if (boss.shedT <= 0) {
    shedWraithlet(state, boss, rng, fx);
    boss.shedT = 7;
    sfx.wraith();
  }
  if (d < 52 && boss.touchCooldown <= 0) {
    if (hurtPlayer(p, 14, fx, boss.x, boss.y)) {
      sfx.hurt();
      boss.touchCooldown = 1.1;
    }
  }
}

// Swing damage lands here from the player's tool arc.
export function damageMatriarch(state, dmg, fx, sfx) {
  const boss = state.boss;
  if (!boss || boss.counted) return false;
  boss.hp -= dmg;
  boss.flash = 0.16;
  const p = state.player;
  const d = Math.hypot(boss.x - p.x, boss.y - p.y) || 1;
  boss.vx += ((boss.x - p.x) / d) * 90;
  boss.vy += ((boss.y - p.y) / d) * 90;
  fx.floater(boss.x, boss.y - 104, `-${dmg}`, '#ffd9a0', 17);
  fx.burst(boss.x, boss.y - 40, 12, '#ffb36b', 190, 0.5);
  sfx.hit();
  if (boss.hp <= 0) {
    boss.counted = true;
    p.kills++;
    state.scoreBonus = (state.scoreBonus || 0) + MATRIARCH_SCORE;
    fx.burst(boss.x, boss.y - 40, 46, '#ffd98a', 260, 0.9);
    fx.floater(boss.x, boss.y - 116, `MATRIARCH BANISHED +${MATRIARCH_SCORE}`, '#ffd98a', 19);
    fx.shake(8);
    state.boss = null;
  }
  return true;
}

export function matriarchHealthBar(state) {
  const boss = state.boss;
  if (!boss) return null;
  return {
    name: MATRIARCH_NAME,
    frac: clamp(boss.hp / boss.maxHp, 0, 1),
    hp: Math.max(0, Math.ceil(boss.hp)),
    maxHp: boss.maxHp,
  };
}
