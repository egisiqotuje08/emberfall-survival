// weather.js — Emberfall's night weather: ash storms that quicken the
// wraiths and ember eruptions that enrage them. Events rotate through the
// night so no two dark hours ask the same question of the survivor.

export const WEATHER_KINDS = {
  calm: { label: 'ASHFALL CALM', banner: '', wraithSpeed: 1 },
  'ash-storm': { label: 'ASH STORM — wraiths quicken', banner: 'ASH STORM — WRAITHS QUICKEN', wraithSpeed: 1.35 },
  eruption: { label: 'EMBER ERUPTION — wraiths enraged', banner: 'EMBER ERUPTION — WRAITHS ENRAGED', wraithSpeed: 1.2 },
};

export function createWeather() {
  return { kind: 'calm', t: 0, nextT: 14, label: WEATHER_KINDS.calm.label };
}

export function setWeather(state, kind) {
  state.weather.kind = kind;
  state.weather.label = WEATHER_KINDS[kind].label;
  state.weather.t = 0;
}

export function updateWeather(state, dt, rng, onEvent) {
  const w = state.weather;
  w.t += dt;
  // Daylight is always calm; the vents only stir after dark.
  // (Builder note: the first event lands ~14s into night one so new
  // players meet the storm system before the Matriarch ever rises.)
  if (!state.phase.isNight) {
    if (w.kind !== 'calm') setWeather(state, 'calm');
    w.nextT = Math.max(w.nextT, 10);
    return;
  }
  w.nextT -= dt;
  if (w.nextT > 0) return;
  // Rotate: calm breathes between events, events never repeat back to back.
  let next;
  if (w.kind === 'calm') next = rng.chance(0.55) ? 'ash-storm' : 'eruption';
  else next = rng.chance(0.45) ? 'calm' : (w.kind === 'ash-storm' ? 'eruption' : 'ash-storm');
  setWeather(state, next);
  w.nextT = next === 'calm' ? rng.range(12, 18) : rng.range(22, 30);
  const banner = WEATHER_KINDS[next].banner;
  if (banner && onEvent) onEvent(banner);
  if (next === 'eruption') {
    for (const v of state.world.vents) v.flare = 1;
  }
}

export function weatherSpeedMult(state, enemy) {
  const kind = state.weather ? state.weather.kind : 'calm';
  const base = WEATHER_KINDS[kind].wraithSpeed;
  if (enemy.kind === 'hound') return kind === 'calm' ? 1 : 1.12;
  return base;
}

export function weatherWarmthDrain(state) {
  // An ash storm strips warmth from anyone caught away from shelter.
  return state.weather && state.weather.kind === 'ash-storm' ? 1.6 : 0;
}
