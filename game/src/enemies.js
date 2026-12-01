// enemies.js — Emberfall's night threats: wraiths that fear campfire light,
// ash hounds that hunt at dusk, and the Matriarch's wraithlets. Each night
// the wraiths return tougher and faster — the stakes keep climbing.

import { clamp, dist2 } from './rng.js';
import { WORLD_W, WORLD_H } from './world.js';
import { hurtPlayer } from './player.js';
import { weatherSpeedMult } from './weather.js';

export function makeWraith(x, y, rng, night = 1) {
  const hp = 30 + (night - 1) * 9;
  return {
    kind: 'wraith', x, y, vx: 0, vy: 0, hp, maxHp: hp, r: 17,
    speed: rng.range(52, 66) + (night - 1) * 4.5, bob: rng.range(0, Math.PI * 2), flash: 0,
    touchCooldown: 0, counted: false, fade: 0, orbit: rng.chance(0.5) ? 1 : -1, slowT: 0, night,
  };
}

export function makeWraithlet(x, y, rng, night = 1) {
  const hp = 11 + (night - 1) * 2;
  return {
    kind: 'wraithlet', x, y, vx: 0, vy: 0, hp, maxHp: hp, r: 11,
    speed: rng.range(82, 98), bob: rng.range(0, Math.PI * 2), flash: 0,
    touchCooldown: 0, counted: false, fade: 0, orbit: rng.chance(0.5) ? 1 : -1, slowT: 0, night,
  };
}

export function makeHound(x, y, rng, night = 1) {
  const hp = 18 + (night - 1) * 3;
  return {
    kind: 'hound', x, y, vx: 0, vy: 0, hp, maxHp: hp, r: 14,
    speed: rng.range(96, 118) + (night - 1) * 3, bob: rng.range(0, Math.PI * 2), flash: 0,
    touchCooldown: 0, counted: false, fade: 0, orbit: 1, slowT: 0, night,
  };
}

function spawnAtEdge(state, maker, rng) {
  const p = state.player;
  const ang = rng.range(0, Math.PI * 2);
  const dist = rng.range(430, 560);
  const x = clamp(p.x + Math.cos(ang) * dist, 30, WORLD_W - 30);
  const y = clamp(p.y + Math.sin(ang) * dist, 30, WORLD_H - 30);
  state.enemies.push(maker(x, y, rng, state.day));
}

export function updateSpawning(state, dt, rng) {
  const phase = state.phase;
  state.spawnTimer -= dt;
  const wraiths = state.enemies.filter((e) => e.kind === 'wraith').length;
  const hounds = state.enemies.filter((e) => e.kind === 'hound').length;
  if (phase.isNight && state.spawnTimer <= 0) {
    if (wraiths < 2 + state.day) spawnAtEdge(state, makeWraith, rng);
    if (hounds < 1 + Math.floor(state.day / 2) && rng.chance(0.3)) spawnAtEdge(state, makeHound, rng);
    state.spawnTimer = Math.max(4.2, 6.5 - state.day * 0.3);
  } else if (phase.isDusk && state.spawnTimer <= 0) {
    if (hounds < 2) spawnAtEdge(state, makeHound, rng);
    state.spawnTimer = 9;
  } else if (state.spawnTimer < -2) {
    state.spawnTimer = 2;
  }
}

export function fireLightRadius(fire) {
  if (!fire || fire.fuel <= 0) return 0;
  return 120 + 110 * clamp(fire.fuel / 100, 0, 1);
}

export function updateEnemies(state, dt, fx, sfx) {
  const p = state.player;
  const fire = state.fire;
  const lightR = fireLightRadius(fire);
  for (const e of state.enemies) {
    if (e.flash > 0) e.flash -= dt;
    if (e.touchCooldown > 0) e.touchCooldown -= dt;
    e.bob += dt * (e.kind === 'wraith' ? 2.1 : 9);
    // Dawn burns the night away: wraiths fade, hounds slink off.
    if (!state.phase.isNight && !state.phase.isDusk) {
      e.fade += dt * 0.5;
      e.vx += ((e.x - p.x) / (Math.hypot(e.x - p.x, e.y - p.y) || 1)) * dt * 160;
      e.vy += ((e.y - p.y) / (Math.hypot(e.x - p.x, e.y - p.y) || 1)) * dt * 160;
      e.x += e.vx * dt; e.y += e.vy * dt;
      continue;
    }
    const dx = p.x - e.x, dy = (p.y - 8) - e.y;
    const d = Math.hypot(dx, dy) || 1;
    let speed = e.speed * weatherSpeedMult(state, e);
    if (e.slowT > 0) { e.slowT -= dt; speed *= 0.35; } // snared
    let dirX = dx / d, dirY = dy / d;
    if (fire && lightR > 0) {
      const fd = Math.hypot(e.x - fire.x, e.y - fire.y);
      if ((e.kind === 'wraith' || e.kind === 'wraithlet') && fd < lightR + 26) {
        // Held at the firelight's edge, circling for a gap in the flame.
        const edge = lightR + 18;
        const radial = (fd - edge) / 26;
        const px = -(e.y - fire.y) / (fd || 1), py = (e.x - fire.x) / (fd || 1);
        dirX = ((e.x - fire.x) / (fd || 1)) * -radial + px * e.orbit * 0.85;
        dirY = ((e.y - fire.y) / (fd || 1)) * -radial + py * e.orbit * 0.85;
        const dl = Math.hypot(dirX, dirY) || 1;
        dirX /= dl; dirY /= dl;
        speed = e.speed * 0.62;
        if (fd < lightR * 0.72) { e.hp -= dt * 6; e.flash = Math.max(e.flash, 0.05); }
      } else if (e.kind === 'hound' && fd < lightR) {
        speed = e.speed * 0.45; // hounds brave the light, but slowly
      }
    }
    // Walls slow creatures down and take their bite.
    for (const w of state.walls) {
      if (w.hp <= 0) continue;
      const wd = Math.hypot(e.x - w.x, e.y - w.y);
      if (wd < 34) {
        speed *= 0.25;
        if (e.touchCooldown <= 0) {
          w.hp -= e.kind === 'wraith' ? 7 : 5;
          w.flash = 0.15;
          e.touchCooldown = 0.8;
          fx.burst(w.x, w.y - 14, 6, '#c98d54', 120, 0.35);
          sfx.thud();
        }
      }
    }
    e.vx += (dirX * speed - e.vx) * Math.min(1, dt * 3.2);
    e.vy += (dirY * speed - e.vy) * Math.min(1, dt * 3.2);
    e.x = clamp(e.x + e.vx * dt, 18, WORLD_W - 18);
    e.y = clamp(e.y + e.vy * dt, 18, WORLD_H - 18);
    if (dist2(e.x, e.y, p.x, p.y - 8) < 30 * 30 && e.touchCooldown <= 0) {
      const enraged = state.weather && state.weather.kind === 'eruption' ? 2 : 0;
      const dmg = (e.kind === 'wraith' ? 9 : e.kind === 'wraithlet' ? 5 : 6) + enraged;
      if (hurtPlayer(p, dmg, fx, e.x, e.y)) {
        sfx.hurt();
        e.touchCooldown = 0.9;
      }
    }
  }
  state.enemies = state.enemies.filter((e) => e.hp > 0 && e.fade < 1);
}
