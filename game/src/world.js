// world.js — Emberfall's ash world: seeded generation of trees, rocks, berry
// bushes and ember vents, plus the day/night clock that decides what is safe.

import { makeRng, clamp, lerp, smoothstep } from './rng.js';

export const WORLD_W = 2600;
export const WORLD_H = 1800;
export const CYCLE_SECONDS = 150; // one full day + night

// Phase table over the cycle: [startSecond, name, darkness, sky tint rgb]
const PHASES = [
  [0, 'MORNING', 0.0, [255, 214, 150]],
  [18, 'DAY', 0.0, [255, 240, 200]],
  [52, 'DUSK', 0.45, [255, 140, 70]],
  [68, 'NIGHT', 0.9, [40, 50, 110]],
  [112, 'DAWN', 0.35, [255, 170, 110]],
  [128, 'MORNING', 0.0, [255, 214, 150]],
];

export function phaseAt(cycleT) {
  const t = ((cycleT % CYCLE_SECONDS) + CYCLE_SECONDS) % CYCLE_SECONDS;
  let i = 0;
  for (let k = 0; k < PHASES.length; k++) if (t >= PHASES[k][0]) i = k;
  const cur = PHASES[i];
  const nxt = PHASES[(i + 1) % PHASES.length];
  const span = (nxt[0] > cur[0] ? nxt[0] : nxt[0] + CYCLE_SECONDS) - cur[0];
  const f = clamp((t - cur[0]) / Math.max(1, span), 0, 1);
  // Ease darkness across the last 40% of a phase so dusk and dawn feel gradual.
  const ease = smoothstep((f - 0.55) / 0.45);
  const darkness = lerp(cur[2], nxt[2], ease);
  const tint = [0, 1, 2].map((c) => Math.round(lerp(cur[3][c], nxt[3][c], ease)));
  return { name: cur[1], darkness, tint, t, isNight: cur[1] === 'NIGHT', isDusk: cur[1] === 'DUSK' };
}

function scatter(rng, count, minGap, placed) {
  const out = [];
  let guard = 0;
  while (out.length < count && guard++ < count * 60) {
    const x = rng.range(90, WORLD_W - 90);
    const y = rng.range(90, WORLD_H - 90);
    if (Math.abs(x - WORLD_W / 2) < 150 && Math.abs(y - WORLD_H / 2) < 130) continue; // keep spawn clearing open
    let ok = true;
    for (const p of placed) {
      const dx = p.x - x, dy = p.y - y;
      if (dx * dx + dy * dy < minGap * minGap) { ok = false; break; }
    }
    if (!ok) continue;
    const node = { x, y };
    out.push(node);
    placed.push(node);
  }
  return out;
}

export function generateWorld(seed) {
  const rng = makeRng(seed);
  const placed = [];
  const trees = scatter(rng, 90, 74, placed).map((p, i) => ({
    kind: 'tree', id: 'tree' + i, x: p.x, y: p.y, hp: 3, maxHp: 3,
    sway: rng.range(0, Math.PI * 2), size: rng.range(0.85, 1.3), regrow: 0, flash: 0, shake: 0,
    variant: rng.pick(['round', 'round', 'pine', 'ember']), // three silhouettes so the vale never reads as one stamp
  }));
  const rocks = scatter(rng, 55, 70, placed).map((p, i) => ({
    kind: 'rock', id: 'rock' + i, x: p.x, y: p.y, hp: 3, maxHp: 3,
    size: rng.range(0.8, 1.3), regrow: 0, flash: 0, shake: 0, facet: rng.int(0, 3),
  }));
  const bushes = scatter(rng, 42, 66, placed).map((p, i) => ({
    kind: 'bush', id: 'bush' + i, x: p.x, y: p.y, hp: 1, maxHp: 1,
    size: rng.range(0.85, 1.2), regrow: 0, flash: 0, shake: 0, berries: rng.int(3, 5),
  }));
  const vents = scatter(rng, 9, 260, []).map((p, i) => ({
    kind: 'vent', id: 'vent' + i, x: p.x, y: p.y, size: rng.range(0.8, 1.4),
    pulse: rng.range(0, Math.PI * 2), hp: 2, maxHp: 2, regrow: 0, flash: 0, shake: 0, flare: 0,
  }));
  const ponds = scatter(rng, 5, 340, []).map((p, i) => ({
    kind: 'pond', id: 'pond' + i, x: p.x, y: p.y, r: rng.range(44, 66), shimmer: rng.range(0, Math.PI * 2),
  }));
  const decor = [];
  for (let i = 0; i < 640; i++) {
    decor.push({
      x: rng.range(20, WORLD_W - 20), y: rng.range(20, WORLD_H - 20),
      kind: rng.pick(['tuft', 'tuft', 'pebble', 'crack', 'drift', 'bone', 'flower', 'mushroom', 'grass']),
      s: rng.range(0.6, 1.6), r: rng.range(0, Math.PI * 2), hue: rng.next(),
    });
  }
  const patches = [];
  for (let i = 0; i < 90; i++) {
    patches.push({ x: rng.range(0, WORLD_W), y: rng.range(0, WORLD_H), r: rng.range(60, 210), tone: rng.next() });
  }
  // Worn game trails: three winding dirt paths stitch pond, vents and the
  // spawn clearing together, so the vale reads as travelled ground.
  const paths = [];
  const trail = (x0, y0, x1, y1, bend) => {
    const pts = [];
    const steps = 26;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      pts.push({
        x: x0 + (x1 - x0) * f + Math.sin(f * Math.PI * 2.2 + bend) * 90 * Math.sin(f * Math.PI),
        y: y0 + (y1 - y0) * f + Math.cos(f * Math.PI * 1.7 + bend) * 60 * Math.sin(f * Math.PI),
      });
    }
    return pts;
  };
  paths.push(trail(WORLD_W / 2 - 320, WORLD_H / 2 + 230, WORLD_W / 2 + 330, WORLD_H / 2 - 210, 0.7));
  paths.push(trail(160, WORLD_H - 220, WORLD_W - 180, 240, 2.1));
  paths.push(trail(WORLD_W / 2, WORLD_H / 2 + 60, WORLD_W - 260, WORLD_H - 200, 4.0));
  // A fair first morning: starter resources ring the spawn clearing so the
  // first campfire is always reachable before the first dusk.
  const cx = WORLD_W / 2, cy = WORLD_H / 2;
  const starter = [
    { kind: 'tree', x: cx - 210, y: cy - 120 }, { kind: 'tree', x: cx + 190, y: cy - 150 },
    { kind: 'tree', x: cx + 230, y: cy + 90 }, { kind: 'rock', x: cx - 180, y: cy + 130 },
    { kind: 'rock', x: cx + 60, y: cy - 230 }, { kind: 'bush', x: cx - 250, y: cy + 10 },
    { kind: 'bush', x: cx + 130, y: cy + 190 },
  ].map((s, i) => ({
    kind: s.kind, id: `starter-${i}`, x: s.x, y: s.y,
    hp: s.kind === 'bush' ? 1 : 3, maxHp: s.kind === 'bush' ? 1 : 3,
    sway: rng.range(0, Math.PI * 2), size: rng.range(0.95, 1.2), regrow: 0, flash: 0, shake: 0,
    facet: rng.int(0, 3), berries: 4, variant: rng.pick(['round', 'pine', 'ember']),
  }));
  for (const s of starter) {
    if (s.kind === 'tree') trees.push(s);
    if (s.kind === 'rock') rocks.push(s);
    if (s.kind === 'bush') bushes.push(s);
  }
  // A starter pond and vent ring the clearing too, so thirst and embers
  // enter the loop from the first morning, not by luck.
  ponds.push({ kind: 'pond', id: 'pond-starter', x: cx - 300, y: cy + 210, r: 54, shimmer: 1.2 });
  vents.push({
    kind: 'vent', id: 'vent-starter', x: cx + 310, y: cy - 190, size: 1.1,
    pulse: 0.7, hp: 2, maxHp: 2, regrow: 0, flash: 0, shake: 0, flare: 0,
  });
  return { trees, rocks, bushes, vents, ponds, decor, patches, paths, nodes: [...trees, ...rocks, ...bushes, ...vents] };
}

export function updateWorld(world, dt) {
  for (const n of world.nodes) {
    if (n.flash > 0) n.flash = Math.max(0, n.flash - dt * 6);
    if (n.shake > 0) n.shake = Math.max(0, n.shake - dt * 5);
    if (n.hp <= 0 && n.regrow > 0) {
      n.regrow -= dt;
      if (n.regrow <= 0) { n.hp = n.maxHp; if (n.kind === 'bush') n.berries = 4; }
    }
  }
  for (const v of world.vents) {
    v.pulse += dt * (v.flare > 0 ? 4.2 : 1.7);
    if (v.flare > 0) v.flare = Math.max(0, v.flare - dt * 0.08);
  }
  for (const pond of world.ponds) pond.shimmer += dt * 1.4;
}
