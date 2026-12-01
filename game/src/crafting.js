// crafting.js — Emberfall's build menu: twelve recipes that turn gathering
// into answers — fire against the dark, snares and spike barricades against
// the hunt, a lantern and shelter against the cold, an Ash Bow for range,
// a bedroll to sleep through the worst of a night, and an Ember Blade
// against the Matriarch.

import { dist2 } from './rng.js';

export const RECIPES = [
  { id: 'fire', name: 'Campfire', cost: { wood: 5, stone: 3 }, blurb: 'Light that wraiths cannot cross. Feed it wood.' },
  { id: 'axe', name: 'Stone axe', cost: { wood: 3, stone: 2 }, blurb: 'Chop and mine in 2 hits, +1 yield, hits harder.' },
  { id: 'wall', name: 'Wood wall', cost: { wood: 4 }, blurb: 'Placed where you aim. Creatures must chew through.' },
  { id: 'snare', name: 'Snare trap', cost: { wood: 3, stone: 1 }, blurb: 'Wraith steps in: -6 HP and slowed 3s. One use.' },
  { id: 'torch', name: 'Torch', cost: { wood: 2, ember: 1 }, blurb: 'Carried light for 60s. Keeps you warm on the move.' },
  { id: 'cook', name: 'Cook berries', cost: { berry: 1 }, blurb: 'At a lit fire: +30 food, +8 health, never sour.' },
  { id: 'shelter', name: 'Lean-to shelter', cost: { wood: 6, stone: 2 }, blurb: 'Warmth + rest nearby. Ash storms cannot chill you.' },
  { id: 'blade', name: 'Ember blade', cost: { ember: 2, stone: 2, wood: 1 }, blurb: '26 damage, hurls wraiths back. Matriarch-killer.' },
  { id: 'spikes', name: 'Spike barricade', cost: { wood: 5, stone: 2 }, blurb: 'Stakes that bleed and slow whatever presses them.' },
  { id: 'lantern', name: 'Ember lantern', cost: { ember: 2, wood: 2 }, blurb: 'A caged ember: light that never dies, cold kept off.' },
  { id: 'bow', name: 'Ash bow', cost: { wood: 4, ember: 1 }, blurb: 'Click far to loose an arrow: 12 damage at range.' },
  { id: 'bedroll', name: 'Bedroll', cost: { wood: 3, cooked: 1 }, blurb: 'Sleep at night (E): wake at dawn, +25 health.' },
];

export function canAfford(player, recipe) {
  return Object.entries(recipe.cost).every(([item, n]) => player.inv[item] >= n);
}

export function costText(recipe) {
  return Object.entries(recipe.cost)
    .map(([item, n]) => `${n} ${item}`)
    .join(' + ');
}

function pay(player, recipe) {
  for (const [item, n] of Object.entries(recipe.cost)) player.inv[item] -= n;
}

export function nearFire(state) {
  const f = state.fire;
  if (!f || f.fuel <= 0) return false;
  return dist2(state.player.x, state.player.y, f.x, f.y) < 86 * 86;
}

export function craftRecipe(state, recipe, fx, sfx) {
  const p = state.player;
  if (recipe.id === 'axe' && p.inv.axe > 0) {
    fx.floater(p.x, p.y - 40, 'AXE ALREADY MADE', '#e8d5b5', 13);
    return false;
  }
  if (recipe.id === 'blade' && p.inv.blade > 0) {
    fx.floater(p.x, p.y - 40, 'BLADE ALREADY FORGED', '#e8d5b5', 13);
    return false;
  }
  if (recipe.id === 'bow' && p.inv.bow > 0) {
    fx.floater(p.x, p.y - 40, 'BOW ALREADY STRUNG', '#e8d5b5', 13);
    return false;
  }
  if (recipe.id === 'lantern' && p.inv.lantern > 0) {
    fx.floater(p.x, p.y - 40, 'LANTERN ALREADY LIT', '#e8d5b5', 13);
    return false;
  }
  if (recipe.id === 'cook' && !nearFire(state)) {
    fx.floater(p.x, p.y - 40, 'NEEDS A LIT FIRE', '#ffb36b', 13);
    return false;
  }
  if (!canAfford(p, recipe)) {
    fx.floater(p.x, p.y - 40, `NEEDS ${costText(recipe).toUpperCase()}`, '#e8d5b5', 13);
    sfx.deny();
    return false;
  }
  pay(p, recipe);
  if (recipe.id === 'fire') {
    state.fire = { x: p.x + Math.cos(p.aim) * 44, y: p.y + Math.sin(p.aim) * 30 + 8, fuel: 62, builtT: 0 };
    fx.floater(state.fire.x, state.fire.y - 44, 'CAMPFIRE BUILT', '#ffb36b', 16);
    fx.burst(state.fire.x, state.fire.y - 8, 16, '#ff9a5c', 170, 0.6);
  } else if (recipe.id === 'axe') {
    p.inv.axe = 1;
    p.selected = 5;
    fx.floater(p.x, p.y - 44, 'STONE AXE CRAFTED', '#c8cfd6', 16);
    fx.burst(p.x, p.y - 16, 10, '#c8cfd6', 130, 0.4);
  } else if (recipe.id === 'wall') {
    const wx = p.x + Math.cos(p.aim) * 52;
    const wy = p.y + Math.sin(p.aim) * 40 + 6;
    state.walls.push({ x: wx, y: wy, hp: 46, maxHp: 46, flash: 0, builtT: 0 });
    fx.floater(wx, wy - 44, 'WALL BUILT', '#c98d54', 15);
    fx.burst(wx, wy - 10, 10, '#c98d54', 130, 0.4);
  } else if (recipe.id === 'snare') {
    const sx = p.x + Math.cos(p.aim) * 56;
    const sy = p.y + Math.sin(p.aim) * 44 + 8;
    state.snares.push({ x: sx, y: sy, armed: true, sprungT: 0, builtT: 0 });
    fx.floater(sx, sy - 40, 'SNARE SET', '#d8c49a', 15);
    fx.burst(sx, sy - 6, 8, '#d8c49a', 110, 0.35);
  } else if (recipe.id === 'torch') {
    p.torchT = 60;
    fx.floater(p.x, p.y - 44, 'TORCH LIT — 60s', '#ffb36b', 15);
    fx.burst(p.x, p.y - 24, 12, '#ffb36b', 140, 0.45);
  } else if (recipe.id === 'cook') {
    p.inv.cooked++;
    fx.floater(state.fire.x, state.fire.y - 48, 'BERRIES COOKED', '#ffb36b', 15);
    fx.burst(state.fire.x, state.fire.y - 14, 8, '#e07b4f', 90, 0.4);
  } else if (recipe.id === 'shelter') {
    const sx = p.x + Math.cos(p.aim) * 58;
    const sy = p.y + Math.sin(p.aim) * 44 + 6;
    state.shelters.push({ x: sx, y: sy, builtT: 0 });
    fx.floater(sx, sy - 52, 'LEAN-TO BUILT', '#c98d54', 15);
    fx.burst(sx, sy - 14, 12, '#c98d54', 130, 0.45);
  } else if (recipe.id === 'blade') {
    p.inv.blade = 1;
    fx.floater(p.x, p.y - 44, 'EMBER BLADE FORGED', '#ff9a3d', 16);
    fx.burst(p.x, p.y - 18, 16, '#ff9a3d', 180, 0.55);
  } else if (recipe.id === 'spikes') {
    const sx = p.x + Math.cos(p.aim) * 54;
    const sy = p.y + Math.sin(p.aim) * 42 + 6;
    state.spikes.push({ x: sx, y: sy, hp: 48, maxHp: 48, flash: 0, builtT: 0, tickT: 0 });
    fx.floater(sx, sy - 48, 'SPIKES RAISED', '#d8c49a', 15);
    fx.burst(sx, sy - 10, 10, '#c98d54', 130, 0.4);
  } else if (recipe.id === 'lantern') {
    p.inv.lantern = 1;
    fx.floater(p.x, p.y - 44, 'EMBER LANTERN LIT', '#ffb36b', 16);
    fx.burst(p.x, p.y - 20, 14, '#ffb36b', 150, 0.5);
  } else if (recipe.id === 'bow') {
    p.inv.bow = 1;
    fx.floater(p.x, p.y - 44, 'ASH BOW STRUNG', '#c8cfd6', 16);
    fx.burst(p.x, p.y - 18, 10, '#c8cfd6', 130, 0.4);
  } else if (recipe.id === 'bedroll') {
    const bx = p.x + Math.cos(p.aim) * 50;
    const by = p.y + Math.sin(p.aim) * 38 + 8;
    state.bedrolls.push({ x: bx, y: by, builtT: 0 });
    fx.floater(bx, by - 30, 'BEDROLL LAID — E TO SLEEP', '#e8d5b5', 14);
    fx.burst(bx, by - 6, 8, '#a8764d', 110, 0.35);
  }
  sfx.craft();
  return true;
}

export function updateStructures(state, dt, fx) {
  const f = state.fire;
  if (f) {
    if (f.builtT < 1) f.builtT = Math.min(1, f.builtT + dt * 2.4);
    if (f.fuel > 0) {
      f.fuel = Math.max(0, f.fuel - dt * (100 / 95));
      if (f.fuel < 18 && f.fuel > 0 && Math.random() < dt * 0.7) {
        fx.floater(f.x, f.y - 46, 'FIRE DYING — ADD WOOD (E)', '#ff8c3b', 13);
      }
    }
  }
  for (const w of state.walls) {
    if (w.builtT < 1) w.builtT = Math.min(1, w.builtT + dt * 3);
    if (w.flash > 0) w.flash -= dt;
  }
  const before = state.walls.length;
  state.walls = state.walls.filter((w) => w.hp > 0);
  if (state.walls.length < before) fx.floater(state.player.x, state.player.y - 46, 'A WALL FELL!', '#ff8c3b', 15);
  for (const s of state.shelters) {
    if (s.builtT < 1) s.builtT = Math.min(1, s.builtT + dt * 2.2);
  }
  // Snares spring on the first creature that blunders in: -6 HP and a slow.
  for (const snare of state.snares) {
    if (snare.builtT < 1) snare.builtT = Math.min(1, snare.builtT + dt * 3);
    if (!snare.armed) { snare.sprungT += dt; continue; }
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (dist2(e.x, e.y, snare.x, snare.y) < 28 * 28) {
        snare.armed = false;
        snare.sprungT = 0;
        e.hp -= 6;
        e.slowT = 3;
        e.flash = 0.16;
        fx.floater(snare.x, snare.y - 34, 'SNARE SPRUNG! -6', '#ffd98a', 15);
        fx.burst(snare.x, snare.y - 8, 12, '#d8c49a', 150, 0.4);
        if (e.hp <= 0 && !e.counted) {
          e.counted = true;
          state.player.kills++;
          fx.floater(e.x, e.y - 48, 'SNARED DOWN', '#ffe9c4', 14);
        }
        break;
      }
    }
  }
  state.snares = state.snares.filter((s) => s.armed || s.sprungT < 2.4);
  // Spike barricades: anything pressing the stakes bleeds and slows, and
  // the stakes themselves splinter under the pressure.
  for (const s of state.spikes || []) {
    if (s.builtT < 1) s.builtT = Math.min(1, s.builtT + dt * 2.6);
    if (s.flash > 0) s.flash -= dt;
    s.tickT -= dt;
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (dist2(e.x, e.y, s.x, s.y) < 34 * 34) {
        e.slowT = Math.max(e.slowT || 0, 0.4);
        if (s.tickT <= 0) {
          e.hp -= 4;
          e.flash = 0.14;
          s.hp -= 3;
          s.flash = 0.12;
          fx.floater(e.x, e.y - 44, 'SPIKED -4', '#ffd98a', 14);
          fx.burst(e.x, e.y - 10, 6, '#d8c49a', 120, 0.3);
          if (e.hp <= 0 && !e.counted) {
            e.counted = true;
            state.player.kills++;
            fx.floater(e.x, e.y - 58, 'IMPALED', '#ffe9c4', 14);
          }
        }
      }
    }
    if (state.boss && dist2(state.boss.x, state.boss.y, s.x, s.y) < 56 * 56 && s.tickT <= 0) {
      s.hp -= 6;
      s.flash = 0.12;
      fx.floater(s.x, s.y - 44, 'SPIKES SPLINTER', '#ff8c3b', 13);
    }
    if (s.tickT <= 0) s.tickT = 0.8;
  }
  const spikesBefore = (state.spikes || []).length;
  state.spikes = (state.spikes || []).filter((s) => s.hp > 0);
  if (state.spikes.length < spikesBefore) fx.floater(state.player.x, state.player.y - 46, 'SPIKES BROKE!', '#ff8c3b', 15);
  for (const b of state.bedrolls || []) {
    if (b.builtT < 1) b.builtT = Math.min(1, b.builtT + dt * 2.4);
  }
}

// Arrows from the Ash Bow: fast, flat, 12 damage — range answers the hunt
// before it reaches the firelight.
export function updateArrows(state, dt, fx, sfx, damageBoss) {
  for (const a of state.arrows || []) {
    a.x += a.vx * dt;
    a.y += a.vy * dt;
    a.life -= dt;
    if (state.boss && dist2(a.x, a.y, state.boss.x, state.boss.y - 40) < 52 * 52) {
      damageBoss(state, 12, fx, sfx);
      a.life = 0;
      continue;
    }
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      if (dist2(a.x, a.y, e.x, e.y - 14) < 26 * 26) {
        e.hp -= 12;
        e.flash = 0.14;
        e.vx += a.vx * 0.16;
        e.vy += a.vy * 0.16;
        fx.floater(e.x, e.y - 44, '-12', '#ffd9a0', 15);
        fx.burst(e.x, e.y - 16, 7, '#ffb36b', 150, 0.35);
        sfx.hit();
        if (e.hp <= 0 && !e.counted) {
          e.counted = true;
          state.player.kills++;
          fx.floater(e.x, e.y - 58, 'SHOT DOWN', '#ffe9c4', 14);
        }
        a.life = 0;
        break;
      }
    }
  }
  state.arrows = (state.arrows || []).filter((a) => a.life > 0 && a.x > 0 && a.y > 0 && a.x < 2600 && a.y < 1800);
}

export function feedFire(state, fx, sfx) {
  const p = state.player;
  if (!state.fire) return false;
  if (dist2(p.x, p.y, state.fire.x, state.fire.y) > 84 * 84) return false;
  if (p.inv.wood <= 0) {
    fx.floater(state.fire.x, state.fire.y - 44, 'NO WOOD TO FEED', '#e8d5b5', 13);
    return true;
  }
  p.inv.wood--;
  state.fire.fuel = Math.min(100, state.fire.fuel + 26);
  fx.floater(state.fire.x, state.fire.y - 44, 'FIRE FED +26', '#ffb36b', 14);
  fx.burst(state.fire.x, state.fire.y - 10, 12, '#ffc46b', 160, 0.5);
  sfx.craft();
  return true;
}
