// wildlife.js — the ash world's harmless daylight life: ash rabbits that
// hop between the tufts and pale deer that graze the clearings. They flee
// the survivor and vanish at night, so the day reads alive and the dark
// reads empty.

import { clamp } from './rng.js';
import { WORLD_W, WORLD_H } from './world.js';

export function makeRabbit(x, y, rng) {
  return {
    kind: 'rabbit', x, y, vx: 0, vy: 0, r: 9,
    hop: rng.range(0, Math.PI * 2), wanderT: rng.range(1, 3),
    tx: x, ty: y, face: rng.chance(0.5) ? 1 : -1, alpha: 1,
  };
}

export function makeDeer(x, y, rng) {
  return {
    kind: 'deer', x, y, vx: 0, vy: 0, r: 15,
    step: rng.range(0, Math.PI * 2), wanderT: rng.range(2, 5),
    tx: x, ty: y, face: rng.chance(0.5) ? 1 : -1, grazeT: 0, alpha: 1,
  };
}

export function spawnWildlife(state, rng) {
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  state.wildlife = [];
  for (let i = 0; i < 6; i++) {
    state.wildlife.push(makeRabbit(
      clamp(cx + rng.range(-620, 620), 60, WORLD_W - 60),
      clamp(cy + rng.range(-420, 420), 60, WORLD_H - 60), rng));
  }
  for (let i = 0; i < 4; i++) {
    state.wildlife.push(makeDeer(
      clamp(cx + rng.range(-700, 700), 60, WORLD_W - 60),
      clamp(cy + rng.range(-460, 460), 60, WORLD_H - 60), rng));
  }
}

export function updateWildlife(state, dt, rng) {
  const p = state.player;
  const night = state.phase.isNight;
  // (Builder note: deer notice the survivor sooner than rabbits do —
  // the bigger animal spooks first, which sells the size difference.)
  for (const a of state.wildlife) {
    // Wildlife slips away after dark and returns with the light.
    a.alpha = clamp(a.alpha + (night ? -dt * 0.8 : dt * 0.8), 0, 1);
    if (a.alpha <= 0) continue;
    const dx = a.x - p.x, dy = a.y - p.y;
    const d = Math.hypot(dx, dy) || 1;
    const fleeR = a.kind === 'rabbit' ? 72 : 128;
    if (d < fleeR && !p.dead) {
      const speed = a.kind === 'rabbit' ? 150 : 132;
      a.vx += ((dx / d) * speed - a.vx) * Math.min(1, dt * 6);
      a.vy += ((dy / d) * speed - a.vy) * Math.min(1, dt * 6);
      a.tx = a.x + (dx / d) * 160;
      a.ty = a.y + (dy / d) * 160;
    } else {
      a.wanderT -= dt;
      if (a.wanderT <= 0) {
        a.wanderT = rng.range(2, 5);
        a.tx = clamp(a.x + rng.range(-190, 190), 50, WORLD_W - 50);
        a.ty = clamp(a.y + rng.range(-140, 140), 50, WORLD_H - 50);
        if (a.kind === 'deer') a.grazeT = rng.chance(0.5) ? rng.range(1.4, 2.6) : 0;
      }
      if (a.grazeT > 0) {
        a.grazeT -= dt;
        a.vx *= 1 - Math.min(1, dt * 5);
        a.vy *= 1 - Math.min(1, dt * 5);
      } else {
        const wx = a.tx - a.x, wy = a.ty - a.y;
        const wd = Math.hypot(wx, wy) || 1;
        const speed = a.kind === 'rabbit' ? 52 : 38;
        a.vx += ((wx / wd) * speed - a.vx) * Math.min(1, dt * 3);
        a.vy += ((wy / wd) * speed - a.vy) * Math.min(1, dt * 3);
      }
    }
    a.x = clamp(a.x + a.vx * dt, 34, WORLD_W - 34);
    a.y = clamp(a.y + a.vy * dt, 34, WORLD_H - 34);
    if (Math.abs(a.vx) > 8) a.face = a.vx > 0 ? 1 : -1;
    if (a.kind === 'rabbit') a.hop += dt * (Math.hypot(a.vx, a.vy) > 20 ? 13 : 3);
    else a.step += dt * (Math.hypot(a.vx, a.vy) > 10 ? 7 : 1.2);
  }
}
