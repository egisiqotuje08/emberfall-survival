// render.js — Emberfall's look: procedural ash-world sprites, firelight that
// cuts the night, ash-storm weather, the Cinder Matriarch, and a
// wood-and-ember HUD — four survival bars, an Ashfall map, a night tracker
// and a boss bar — drawn in the same palette as the world it watches over.

import { clamp, lerp } from './rng.js';
import { WORLD_W, WORLD_H } from './world.js';
import { HOTBAR, ITEMS } from './player.js';
import { RECIPES, canAfford, costText, nearFire } from './crafting.js';
import { fireLightRadius } from './enemies.js';
import { matriarchHealthBar } from './boss.js';

export const VIEW_W = 1024;
export const VIEW_H = 576;

const FONT = '"Segoe UI", Arial, sans-serif';
const PANEL = 'rgba(30,21,15,0.88)';
const PANEL_EDGE = '#b07a45';
const TEXT = '#f3e3c2';
const TEXT_DIM = '#c9b18c';

export function hotbarRects() {
  const slot = 56, gap = 7;
  const total = HOTBAR.length * slot + (HOTBAR.length - 1) * gap;
  const x0 = (VIEW_W - total) / 2;
  const y = VIEW_H - slot - 26;
  return HOTBAR.map((item, i) => ({ item, x: x0 + i * (slot + gap), y, w: slot, h: slot }));
}

export const CRAFT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '-', '='];

export function craftRects() {
  const w = 352, rowH = 35;
  const x = VIEW_W - w - 14;
  const y = 84;
  return RECIPES.map((recipe, i) => ({ recipe, x: x + 10, y: y + 40 + i * rowH, w: w - 20, h: rowH - 5 }));
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PANEL;
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = PANEL_EDGE;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,180,100,0.25)';
  ctx.lineWidth = 1;
  roundRect(ctx, x + 3, y + 3, w - 6, h - 6, 6);
  ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, color, label, value) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, x, y, w, h, 4);
  ctx.fill();
  const fw = Math.max(0, (w - 4) * clamp(frac, 0, 1));
  if (fw > 0) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, color);
    grad.addColorStop(1, shade(color, -28));
    ctx.fillStyle = grad;
    roundRect(ctx, x + 2, y + 2, fw, h - 4, 3);
    ctx.fill();
  }
  ctx.fillStyle = TEXT;
  ctx.font = `700 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x + 7, y + h / 2 + 0.5);
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(value)), x + w - 7, y + h / 2 + 0.5);
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp(((n >> 8) & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

function drawItemIcon(ctx, item, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  if (item === 'wood') {
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(-s * 0.42, -s * 0.16, s * 0.84, s * 0.3);
    ctx.fillStyle = '#c98d54';
    ctx.beginPath(); ctx.ellipse(-s * 0.42, -s * 0.01, s * 0.12, s * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#6e4525'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.05); ctx.lineTo(s * 0.3, -s * 0.05); ctx.stroke();
  } else if (item === 'stone') {
    ctx.fillStyle = '#9aa3ad';
    ctx.beginPath();
    ctx.moveTo(-s * 0.4, s * 0.28); ctx.lineTo(-s * 0.34, -s * 0.18); ctx.lineTo(-s * 0.05, -s * 0.36);
    ctx.lineTo(s * 0.32, -s * 0.2); ctx.lineTo(s * 0.42, s * 0.24); ctx.lineTo(s * 0.1, s * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c3ccd4';
    ctx.beginPath(); ctx.moveTo(-s * 0.05, -s * 0.36); ctx.lineTo(s * 0.32, -s * 0.2); ctx.lineTo(s * 0.05, s * 0.02); ctx.closePath(); ctx.fill();
  } else if (item === 'berry' || item === 'cooked') {
    ctx.strokeStyle = '#4a6b3a'; ctx.lineWidth = 2.5;
    ctx.beginPath(); ctx.moveTo(0, -s * 0.34); ctx.quadraticCurveTo(s * 0.1, -s * 0.1, 0, s * 0.02); ctx.stroke();
    const cols = item === 'berry' ? ['#d6455a', '#e8566d', '#c23a4f'] : ['#e07b4f', '#ef9257', '#cf6a3e'];
    const pts = [[-s * 0.2, s * 0.08], [s * 0.18, s * 0.04], [0, s * 0.26]];
    pts.forEach(([px, py], i) => {
      ctx.fillStyle = cols[i];
      ctx.beginPath(); ctx.arc(px, py, s * 0.19, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      ctx.beginPath(); ctx.arc(px - s * 0.06, py - s * 0.06, s * 0.055, 0, Math.PI * 2); ctx.fill();
    });
  } else if (item === 'ember') {
    // A banked ember: dark coal with a breathing orange heart.
    ctx.fillStyle = '#3a2a22';
    ctx.beginPath();
    ctx.moveTo(-s * 0.34, s * 0.26); ctx.lineTo(-s * 0.3, -s * 0.12); ctx.lineTo(-s * 0.02, -s * 0.3);
    ctx.lineTo(s * 0.3, -s * 0.16); ctx.lineTo(s * 0.36, s * 0.24); ctx.lineTo(s * 0.08, s * 0.32);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ff8c3b';
    ctx.shadowColor = '#ff8c3b';
    ctx.shadowBlur = 9;
    ctx.beginPath(); ctx.arc(0, -s * 0.02, s * 0.17, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    ctx.beginPath(); ctx.arc(-s * 0.04, -s * 0.07, s * 0.08, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  } else if (item === 'axe') {
    ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = s * 0.13; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-s * 0.3, s * 0.36); ctx.lineTo(s * 0.18, -s * 0.3); ctx.stroke();
    ctx.fillStyle = '#c8cfd6';
    ctx.beginPath();
    ctx.moveTo(s * 0.05, -s * 0.42); ctx.lineTo(s * 0.42, -s * 0.3); ctx.lineTo(s * 0.38, -s * 0.02); ctx.lineTo(s * 0.1, -s * 0.08);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

function drawTree(ctx, n, t) {
  const sway = Math.sin(t * 0.9 + n.sway) * 2.2;
  const sh = n.shake > 0 ? Math.sin(t * 60) * 2.4 * n.shake : 0;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(n.x, n.y + 4, 26 * n.size, 8 * n.size, 0, 0, Math.PI * 2); ctx.fill();
  if (n.hp <= 0) {
    ctx.fillStyle = '#5a4632';
    ctx.fillRect(n.x - 6 * n.size, n.y - 10 * n.size, 12 * n.size, 12 * n.size);
    ctx.fillStyle = '#8a6b45';
    ctx.beginPath(); ctx.ellipse(n.x, n.y - 10 * n.size, 7 * n.size, 3.4 * n.size, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  ctx.fillStyle = n.flash > 0 ? '#e8d5b5' : '#4a3421';
  ctx.beginPath();
  ctx.moveTo(n.x - 7 * n.size, n.y + 2);
  ctx.quadraticCurveTo(n.x - 4 * n.size + sway * 0.4, n.y - 34 * n.size, n.x + sway + sh, n.y - 52 * n.size);
  ctx.quadraticCurveTo(n.x + 4 * n.size + sway * 0.4, n.y - 34 * n.size, n.x + 7 * n.size, n.y + 2);
  ctx.closePath(); ctx.fill();
  const variant = n.variant || 'round';
  if (variant === 'pine') {
    // Layered pine: three dark tiers, pale rim on the lit side.
    for (let tier = 0; tier < 3; tier++) {
      const ty = n.y - (44 + tier * 24) * n.size;
      const tw = (34 - tier * 8) * n.size;
      ctx.fillStyle = n.flash > 0 ? '#f0e2c4' : tier === 2 ? '#2c4a3a' : '#243f31';
      ctx.beginPath();
      ctx.moveTo(n.x - tw + sway * 0.5 + sh, ty);
      ctx.lineTo(n.x + sway + sh, ty - 30 * n.size);
      ctx.lineTo(n.x + tw + sway * 0.5 + sh, ty);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = n.flash > 0 ? '#f7ecd2' : '#3a5f47';
      ctx.beginPath();
      ctx.moveTo(n.x + sway + sh, ty - 30 * n.size);
      ctx.lineTo(n.x + tw * 0.55 + sway * 0.5 + sh, ty - 2);
      ctx.lineTo(n.x + sway + sh, ty - 2);
      ctx.closePath(); ctx.fill();
    }
  } else {
    const blobs = [[0, -66, 30], [-24, -52, 21], [24, -54, 22], [-10, -78, 20], [13, -80, 18]];
    const darkTone = variant === 'ember' ? '#4a3a2c' : '#33503e';
    const liteTone = variant === 'ember' ? '#6b4a30' : '#40654d';
    for (const [bx, by, br] of blobs) {
      ctx.fillStyle = n.flash > 0 ? '#f0e2c4' : darkTone;
      ctx.beginPath(); ctx.arc(n.x + (bx + sway + sh) * n.size, n.y + by * n.size, br * n.size, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = n.flash > 0 ? '#f7ecd2' : liteTone;
      ctx.beginPath(); ctx.arc(n.x + (bx - 5 + sway + sh) * n.size, n.y + (by - 5) * n.size, br * 0.62 * n.size, 0, Math.PI * 2); ctx.fill();
    }
    if (variant === 'ember') {
      // Ember-crowned: the canopy itself smoulders at the tips.
      ctx.fillStyle = '#ffb36b';
      ctx.shadowColor = '#ff8c3b'; ctx.shadowBlur = 7;
      for (let i = 0; i < 7; i++) {
        const a = n.sway + i * 1.35;
        ctx.beginPath();
        ctx.arc(n.x + Math.cos(a) * 26 * n.size + sway, n.y - 70 * n.size + Math.sin(a) * 14 * n.size, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }
  }
  ctx.fillStyle = '#ff9a5c';
  for (let i = 0; i < 5; i++) {
    const a = n.sway + i * 1.7;
    ctx.beginPath();
    ctx.arc(n.x + Math.cos(a) * 22 * n.size + sway, n.y - 62 * n.size + Math.sin(a) * 12 * n.size, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  if (n.hp < n.maxHp) pips(ctx, n.x, n.y - 118 * n.size, n.hp, n.maxHp);
}

function drawRock(ctx, n) {
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(n.x, n.y + 4, 24 * n.size, 7 * n.size, 0, 0, Math.PI * 2); ctx.fill();
  const sh = n.shake > 0 ? Math.sin(performance.now() * 0.06) * 1.6 * n.shake : 0;
  const s = n.size * (n.hp <= 0 ? 0.45 : 1);
  ctx.fillStyle = n.flash > 0 ? '#eef3f7' : '#7d868f';
  ctx.beginPath();
  ctx.moveTo(n.x - 22 * s + sh, n.y + 2);
  ctx.lineTo(n.x - 16 * s + sh, n.y - 18 * s);
  ctx.lineTo(n.x - 2 * s + sh, n.y - 28 * s);
  ctx.lineTo(n.x + 15 * s + sh, n.y - 20 * s);
  ctx.lineTo(n.x + 22 * s + sh, n.y + 2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = n.flash > 0 ? '#ffffff' : '#9aa3ad';
  ctx.beginPath();
  ctx.moveTo(n.x - 2 * s + sh, n.y - 28 * s);
  ctx.lineTo(n.x + 15 * s + sh, n.y - 20 * s);
  ctx.lineTo(n.x + 4 * s + sh, n.y - 6 * s);
  ctx.closePath(); ctx.fill();
  if (n.hp > 0 && n.hp < n.maxHp) pips(ctx, n.x, n.y - 38 * s, n.hp, n.maxHp);
}

function drawBush(ctx, n, t) {
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath(); ctx.ellipse(n.x, n.y + 3, 22 * n.size, 7 * n.size, 0, 0, Math.PI * 2); ctx.fill();
  const sh = n.shake > 0 ? Math.sin(t * 55) * 2 * n.shake : 0;
  const blobs = [[0, -16, 17], [-15, -9, 12], [15, -10, 13], [2, -26, 12]];
  for (const [bx, by, br] of blobs) {
    ctx.fillStyle = n.flash > 0 ? '#f0e2c4' : '#3d5c36';
    ctx.beginPath(); ctx.arc(n.x + (bx + sh) * n.size, n.y + by * n.size, br * n.size, 0, Math.PI * 2); ctx.fill();
  }
  if (n.hp > 0) {
    ctx.fillStyle = '#e8566d';
    for (let i = 0; i < n.berries; i++) {
      const a = i * 2.4 + n.x * 0.01;
      ctx.beginPath();
      ctx.arc(n.x + Math.cos(a) * 13 * n.size + sh, n.y - 15 * n.size + Math.sin(a) * 8 * n.size, 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function pips(ctx, x, y, hp, max) {
  for (let i = 0; i < max; i++) {
    ctx.fillStyle = i < hp ? '#ffd9a0' : 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.arc(x + (i - (max - 1) / 2) * 9, y, 3, 0, Math.PI * 2); ctx.fill();
  }
}

function drawVent(ctx, v, t) {
  const harvested = v.hp <= 0;
  const flare = v.flare || 0;
  const glow = harvested ? 0.14 : 0.55 + Math.sin(v.pulse) * 0.2 + flare * 0.35;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(v.x, v.y, 30 * v.size, 10 * v.size, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a3a30';
  ctx.beginPath(); ctx.ellipse(v.x, v.y - 2, 26 * v.size, 9 * v.size, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(255,120,50,${glow})`;
  ctx.lineWidth = 3 + flare * 2;
  ctx.beginPath();
  ctx.moveTo(v.x - 24 * v.size, v.y);
  ctx.lineTo(v.x - 8 * v.size, v.y - 4 * v.size);
  ctx.lineTo(v.x + 4 * v.size, v.y + 3 * v.size);
  ctx.lineTo(v.x + 22 * v.size, v.y - 3 * v.size);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,190,90,${glow})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(v.x - 6 * v.size, v.y - 3 * v.size);
  ctx.lineTo(v.x + 2 * v.size, v.y - 11 * v.size);
  ctx.stroke();
  if (!harvested) {
    // Ember motes breathe out of the crack so the harvest reads at a glance.
    ctx.fillStyle = '#ffb36b';
    for (let i = 0; i < 3; i++) {
      const ph = (t * 0.7 + i * 0.37 + v.pulse * 0.1) % 1;
      ctx.globalAlpha = 0.85 * (1 - ph);
      ctx.beginPath();
      ctx.arc(v.x + Math.sin(i * 2.4 + t) * 8 * v.size, v.y - 6 - ph * 26 * v.size, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,200,140,0.92)';
    ctx.font = `700 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('EMBER VENT', v.x, v.y - 20 * v.size);
  } else {
    ctx.fillStyle = 'rgba(220,205,180,0.55)';
    ctx.font = `700 9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('VENT COOLING…', v.x, v.y - 18 * v.size);
  }
  if (v.hp > 0 && v.hp < v.maxHp) pips(ctx, v.x, v.y - 30 * v.size, v.hp, v.maxHp);
}

function drawPond(ctx, pond, t) {
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y + 4, pond.r + 6, (pond.r + 6) * 0.52, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2e5a74';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y, pond.r, pond.r * 0.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#4a86a8';
  ctx.beginPath(); ctx.ellipse(pond.x, pond.y - 2, pond.r * 0.82, pond.r * 0.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(200,235,255,0.75)';
  ctx.lineWidth = 1.8;
  for (let i = 0; i < 3; i++) {
    const rr = pond.r * (0.3 + i * 0.2) * (0.9 + Math.sin(pond.shimmer + i) * 0.08);
    ctx.beginPath();
    ctx.ellipse(pond.x, pond.y - 2, rr, rr * 0.48, 0, Math.PI * 0.15, Math.PI * 0.85);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(210,240,255,0.95)';
  ctx.font = `700 10px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('ASH POND — DRINK', pond.x, pond.y - pond.r * 0.5 - 8);
  void t;
}

function drawSnare(ctx, snare) {
  const grow = clamp(snare.builtT, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(snare.x, snare.y + 3, 20, 6.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#5a3a20';
  ctx.lineWidth = 3.4;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(snare.x - 13, snare.y + 2); ctx.lineTo(snare.x - 13, snare.y - 14 * grow); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(snare.x + 13, snare.y + 2); ctx.lineTo(snare.x + 13, snare.y - 14 * grow); ctx.stroke();
  if (snare.armed) {
    ctx.strokeStyle = '#d8c49a';
    ctx.lineWidth = 2.2;
    ctx.beginPath(); ctx.ellipse(snare.x, snare.y - 3, 14 * grow, 5.5 * grow, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = '#ffd98a';
    ctx.font = `700 9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SNARE', snare.x, snare.y - 20);
  } else {
    ctx.strokeStyle = '#a8906a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(snare.x - 13, snare.y - 14); ctx.lineTo(snare.x - 4, snare.y - 24);
    ctx.moveTo(snare.x + 13, snare.y - 14); ctx.lineTo(snare.x + 5, snare.y - 25);
    ctx.stroke();
    ctx.fillStyle = '#ffb36b';
    ctx.font = `800 9.5px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('SPRUNG!', snare.x, snare.y - 30);
  }
}

function drawShelter(ctx, shelter) {
  const grow = clamp(shelter.builtT, 0, 1);
  const x = shelter.x, y = shelter.y;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 4, 34, 9, 0, 0, Math.PI * 2); ctx.fill();
  const h = 44 * grow;
  // Slanted roof of lashed poles over a windbreak wall.
  ctx.fillStyle = '#6e5233';
  ctx.fillRect(x - 28, y - h * 0.55, 56, h * 0.55);
  ctx.fillStyle = '#8a6b45';
  ctx.beginPath();
  ctx.moveTo(x - 34, y - h * 0.5);
  ctx.lineTo(x + 6, y - h);
  ctx.lineTo(x + 34, y - h * 0.78);
  ctx.lineTo(x + 30, y - h * 0.42);
  ctx.lineTo(x - 28, y - h * 0.34);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#5a3a20';
  ctx.lineWidth = 2.4;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath();
    ctx.moveTo(x + i * 11 - 12, y - h * 0.42);
    ctx.lineTo(x + i * 11 + 4, y - h * 0.92);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(20,12,6,0.85)';
  ctx.beginPath(); ctx.ellipse(x + 2, y - 8, 13, 9, 0, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillRect(x - 11, y - 9, 26, 9);
  ctx.fillStyle = 'rgba(255,220,170,0.9)';
  ctx.font = `700 9.5px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('LEAN-TO', x, y - h - 6);
}

function drawWall(ctx, w) {
  const grow = clamp(w.builtT, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(w.x, w.y + 3, 24, 7, 0, 0, Math.PI * 2); ctx.fill();
  const h = 40 * grow;
  for (let i = -2; i <= 2; i++) {
    ctx.fillStyle = w.flash > 0 ? '#f0d9ae' : (i % 2 === 0 ? '#8a5a33' : '#7a4e2c');
    ctx.fillRect(w.x + i * 9 - 4, w.y - h, 8, h);
    ctx.beginPath();
    ctx.moveTo(w.x + i * 9 - 4, w.y - h);
    ctx.lineTo(w.x + i * 9, w.y - h - 6);
    ctx.lineTo(w.x + i * 9 + 4, w.y - h);
    ctx.closePath(); ctx.fill();
  }
  ctx.fillStyle = '#6e4525';
  ctx.fillRect(w.x - 23, w.y - h * 0.62, 46, 5);
  if (w.hp < w.maxHp * 0.5) {
    ctx.strokeStyle = 'rgba(30,18,10,0.8)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(w.x - 8, w.y - h + 4); ctx.lineTo(w.x - 3, w.y - h * 0.5); ctx.lineTo(w.x - 9, w.y - 4);
    ctx.stroke();
  }
  if (w.hp < w.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(w.x - 18, w.y - h - 14, 36, 5);
    ctx.fillStyle = '#c98d54';
    ctx.fillRect(w.x - 17, w.y - h - 13, 34 * clamp(w.hp / w.maxHp, 0, 1), 3);
  }
}

function drawSpikes(ctx, s, t) {
  const grow = s.builtT < 1 ? 0.4 + 0.6 * s.builtT : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(s.x, s.y + 4, 30, 8, 0, 0, Math.PI * 2); ctx.fill();
  // A chevron of sharpened stakes: creatures that press it bleed and slow.
  for (let i = -2; i <= 2; i++) {
    const sx = s.x + i * 12;
    const lean = i * 2.4;
    ctx.fillStyle = s.flash > 0 ? '#f0e2c4' : '#6e4f30';
    ctx.beginPath();
    ctx.moveTo(sx - 5, s.y + 4);
    ctx.lineTo(sx + lean, s.y - 30 * grow);
    ctx.lineTo(sx + 5, s.y + 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = s.flash > 0 ? '#fff6e0' : '#d8c49a';
    ctx.beginPath();
    ctx.moveTo(sx + lean - 2.6, s.y - 22 * grow);
    ctx.lineTo(sx + lean, s.y - 30 * grow);
    ctx.lineTo(sx + lean + 2.6, s.y - 22 * grow);
    ctx.closePath(); ctx.fill();
  }
  ctx.strokeStyle = '#4a3421';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(s.x - 28, s.y - 6); ctx.lineTo(s.x + 28, s.y - 6); ctx.stroke();
  if (s.hp < s.maxHp) pips(ctx, s.x, s.y - 40, Math.ceil(s.hp / 12), 4);
}

function drawBedroll(ctx, b, t) {
  const grow = b.builtT < 1 ? 0.4 + 0.6 * b.builtT : 1;
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath(); ctx.ellipse(b.x, b.y + 5, 26, 8, 0, 0, Math.PI * 2); ctx.fill();
  // Rolled hide bedding with a stitched pillow: sleep here to skip the night.
  ctx.fillStyle = '#8a5a3b';
  roundRect(ctx, b.x - 24, b.y - 8 * grow, 48, 14 * grow, 6); ctx.fill();
  ctx.fillStyle = '#a8764d';
  roundRect(ctx, b.x - 24, b.y - 8 * grow, 48, 6 * grow, 4); ctx.fill();
  ctx.fillStyle = '#e8d5b5';
  roundRect(ctx, b.x + 10, b.y - 11 * grow, 13, 8 * grow, 3); ctx.fill();
  ctx.strokeStyle = 'rgba(74,52,33,0.8)';
  ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(b.x - 8, b.y - 8 * grow); ctx.lineTo(b.x - 8, b.y + 5 * grow); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(b.x + 4, b.y - 8 * grow); ctx.lineTo(b.x + 4, b.y + 5 * grow); ctx.stroke();
}

function drawArrow(ctx, a) {
  const ang = Math.atan2(a.vy, a.vx);
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.rotate(ang);
  ctx.strokeStyle = '#e8d5b5';
  ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(9, 0); ctx.stroke();
  ctx.fillStyle = '#ff9a3d';
  ctx.beginPath(); ctx.moveTo(9, -3.4); ctx.lineTo(16, 0); ctx.lineTo(9, 3.4); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffb36b';
  ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-18, -3.6); ctx.lineTo(-15.5, 0); ctx.lineTo(-18, 3.6); ctx.closePath(); ctx.fill();
  ctx.restore();
}

function flamePath(ctx, x, y, w, h, wob) {
  ctx.beginPath();
  ctx.moveTo(x - w, y);
  ctx.quadraticCurveTo(x - w * 0.7, y - h * 0.55, x + wob, y - h);
  ctx.quadraticCurveTo(x + w * 0.7, y - h * 0.55, x + w, y);
  ctx.quadraticCurveTo(x, y + h * 0.12, x - w, y);
  ctx.closePath();
}

function drawFire(ctx, fire, t) {
  const f = fire;
  const grow = clamp(f.builtT, 0, 1);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(f.x, f.y + 4, 30, 9, 0, 0, Math.PI * 2); ctx.fill();
  // Stone ring
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    ctx.fillStyle = i % 2 ? '#8b939c' : '#757e88';
    ctx.beginPath();
    ctx.ellipse(f.x + Math.cos(a) * 24, f.y + Math.sin(a) * 9 + 2, 6.5, 4.6, a, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs
  ctx.strokeStyle = '#5a3a20';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(f.x - 13, f.y + 2); ctx.lineTo(f.x + 12, f.y - 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(f.x + 13, f.y + 3); ctx.lineTo(f.x - 11, f.y - 5); ctx.stroke();
  if (f.fuel <= 0) {
    ctx.fillStyle = 'rgba(255,120,50,0.35)';
    ctx.beginPath(); ctx.ellipse(f.x, f.y - 2, 9, 3.4, 0, 0, Math.PI * 2); ctx.fill();
    return;
  }
  const s = (0.45 + 0.55 * clamp(f.fuel / 100, 0, 1)) * grow;
  const wob = Math.sin(t * 9) * 3 + Math.sin(t * 23) * 1.4;
  const flick = 1 + Math.sin(t * 13.7) * 0.09;
  ctx.fillStyle = 'rgba(255,110,40,0.9)';
  flamePath(ctx, f.x, f.y - 2, 17 * s, 44 * s * flick, wob);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,170,60,0.95)';
  flamePath(ctx, f.x, f.y - 2, 11.5 * s, 32 * s * flick, wob * 0.7);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,226,150,0.98)';
  flamePath(ctx, f.x, f.y - 2, 6 * s, 20 * s * flick, wob * 0.4);
  ctx.fill();
  // Fuel gauge above the flames
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  roundRect(ctx, f.x - 22, f.y - 58 * s - 12, 44, 7, 3);
  ctx.fill();
  ctx.fillStyle = f.fuel < 20 ? '#ff5a4e' : '#ffab4a';
  roundRect(ctx, f.x - 21, f.y - 58 * s - 11, 42 * clamp(f.fuel / 100, 0, 1), 5, 2);
  ctx.fill();
  ctx.fillStyle = TEXT;
  ctx.font = `700 9px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('FIRE', f.x, f.y - 58 * s - 16);
}

function drawPlayer(ctx, p, t) {
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 2.4 : Math.sin(t * 2.2) * 0.8;
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(1.14, 1.14);
  ctx.translate(-p.x, -p.y);
  const x = p.x, y = p.y - bob;
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y + 4, 15, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  const hurt = p.hurtT > 0;
  // Legs
  const legSwing = p.moving ? Math.sin(p.walkPhase) * 6 : 0;
  ctx.fillStyle = '#3c2c20';
  ctx.fillRect(x - 8 + legSwing * 0.5, y - 12, 6, 13);
  ctx.fillRect(x + 3 - legSwing * 0.5, y - 12, 6, 13);
  // Cloak
  const cloak = hurt ? '#ff8a76' : '#c14e2e';
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(x - 12, y - 6);
  ctx.quadraticCurveTo(x - 13, y - 30, x - 6, y - 38);
  ctx.lineTo(x + 7, y - 38);
  ctx.quadraticCurveTo(x + 13, y - 28, x + 12, y - 6);
  ctx.quadraticCurveTo(x, y - 2, x - 12, y - 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = hurt ? '#ffb09c' : '#e07b4f';
  ctx.beginPath();
  ctx.moveTo(x - 6, y - 38); ctx.lineTo(x + 7, y - 38); ctx.lineTo(x + 9, y - 14); ctx.lineTo(x - 8, y - 14);
  ctx.closePath(); ctx.fill();
  // Backpack
  ctx.fillStyle = '#6e5233';
  ctx.fillRect(x - p.face * 13 - 4, y - 33, 8, 12);
  ctx.fillStyle = '#8a6b45';
  ctx.fillRect(x - p.face * 13 - 4, y - 33, 8, 4);
  // Ash Bow slung on the back once crafted — ranged answers to the hunt.
  if (p.inv.bow > 0) {
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(x - p.face * 12, y - 26, 13, -1.2, 1.2);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(232,213,181,0.85)';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(x - p.face * 12 + Math.cos(-1.2) * 13, y - 26 + Math.sin(-1.2) * 13);
    ctx.lineTo(x - p.face * 12 + Math.cos(1.2) * 13, y - 26 + Math.sin(1.2) * 13);
    ctx.stroke();
  }
  // Hood + face
  ctx.fillStyle = hurt ? '#ffd9cc' : '#e8b98a';
  ctx.beginPath(); ctx.arc(x + p.face * 1.5, y - 42, 7.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = cloak;
  ctx.beginPath(); ctx.arc(x, y - 44, 9.4, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
  ctx.fillRect(x - 9.4, y - 45, 4.6, 10);
  ctx.fillRect(x + 4.8, y - 45, 4.6, 10);
  ctx.fillStyle = '#2a1c12';
  ctx.beginPath(); ctx.arc(x + p.face * 4.4, y - 41.6, 1.3, 0, Math.PI * 2); ctx.fill();
  // Lantern arm (left hand) with warm glow dot — a lit torch replaces it.
  ctx.strokeStyle = cloak;
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - p.face * 8, y - 30); ctx.lineTo(x - p.face * 14, y - 20); ctx.stroke();
  if (p.torchT > 0) {
    const txp = x - p.face * 16, typ = y - 22;
    ctx.strokeStyle = '#5a3a20';
    ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(txp, typ + 8); ctx.lineTo(txp - p.face * 2, typ - 6); ctx.stroke();
    const wob = Math.sin(t * 11) * 1.6;
    ctx.fillStyle = 'rgba(255,130,45,0.95)';
    flamePath(ctx, txp - p.face * 2, typ - 5, 6.5, 17, wob);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,220,140,0.98)';
    flamePath(ctx, txp - p.face * 2, typ - 5, 3.4, 10, wob * 0.6);
    ctx.fill();
  } else if (p.inv.lantern > 0) {
    // Ember Lantern: a caged ember that never dies and keeps the cold off.
    const lx = x - p.face * 16, ly = y - 19;
    ctx.fillStyle = 'rgba(255,150,60,0.22)';
    ctx.beginPath(); ctx.arc(lx, ly + 2, 15 + Math.sin(t * 6) * 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#3a2c1c';
    ctx.lineWidth = 2;
    ctx.strokeRect(lx - 4.6, ly - 3, 9.2, 11);
    ctx.fillStyle = '#ffb36b';
    ctx.shadowColor = '#ff8c3b'; ctx.shadowBlur = 9;
    ctx.beginPath(); ctx.arc(lx, ly + 2.4, 3.1, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    ctx.fillStyle = '#3a2c1c';
    ctx.fillRect(x - p.face * 17.5, y - 20, 7, 9);
    ctx.fillStyle = '#ffd98a';
    ctx.fillRect(x - p.face * 16, y - 18.4, 4, 5.6);
  }
  // Tool arm + swing arc
  const swingP = p.swingT > 0 ? 1 - p.swingT / 0.24 : 0;
  const armAng = p.swingT > 0 ? lerp(-1.9, 0.7, swingP) : 0.5 + Math.sin(t * 2.2) * 0.06;
  const ax = x + p.face * 9, ay = y - 31;
  const hx = ax + Math.cos(armAng) * 13 * p.face, hy = ay + Math.sin(armAng) * 13;
  ctx.strokeStyle = cloak;
  ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(hx, hy); ctx.stroke();
  if (p.swingT > 0) {
    ctx.strokeStyle = `rgba(255,235,200,${0.55 * (1 - swingP)})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y - 22, 34, p.aim - 1.1 + swingP * 1.4, p.aim - 0.2 + swingP * 1.4);
    ctx.stroke();
  }
  if (p.inv.blade > 0) {
    // The Ember Blade: a glowing edge that trails sparks as it swings.
    const dirA = p.face > 0 ? armAng : Math.PI - armAng;
    const tipX = hx + Math.cos(dirA) * 24;
    const tipY = hy + Math.sin(dirA) * 24 - 7;
    ctx.strokeStyle = '#4a3421';
    ctx.lineWidth = 3.4;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx - Math.cos(dirA) * 5, hy - Math.sin(dirA) * 5 + 2); ctx.lineTo(hx, hy); ctx.stroke();
    ctx.strokeStyle = '#ff9a3d';
    ctx.shadowColor = '#ff8c3b';
    ctx.shadowBlur = 12;
    ctx.lineWidth = 4.6;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.strokeStyle = '#ffe2a8';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.shadowBlur = 0;
  } else if (p.inv.axe > 0) {
    const dirA = p.face > 0 ? armAng : Math.PI - armAng;
    const tipX = hx + Math.cos(dirA) * 17;
    const tipY = hy + Math.sin(dirA) * 17 - 6;
    ctx.strokeStyle = '#8a5a33';
    ctx.lineWidth = 3.6;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx - Math.cos(dirA) * 4, hy - Math.sin(dirA) * 4 + 2); ctx.lineTo(tipX, tipY); ctx.stroke();
    ctx.fillStyle = '#c8cfd6';
    ctx.beginPath();
    ctx.moveTo(tipX, tipY - 7);
    ctx.lineTo(tipX + p.face * 8, tipY - 3);
    ctx.lineTo(tipX + p.face * 7, tipY + 4);
    ctx.lineTo(tipX - p.face * 1, tipY + 2);
    ctx.closePath(); ctx.fill();
  } else if (p.eatT > 0) {
    drawItemIcon(ctx, HOTBAR[p.selected] === 'cooked' ? 'cooked' : 'berry', x + p.face * 8, y - 36, 18);
  }
  ctx.restore();
}

function drawWraith(ctx, e, t) {
  const fade = clamp(1 - e.fade, 0, 1);
  const bobY = Math.sin(e.bob) * 3.4;
  const x = e.x, y = e.y + bobY;
  const scale = e.kind === 'wraithlet' ? 0.74 : 1.34;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(scale, scale);
  ctx.translate(-e.x, -e.y);
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(e.x, e.y + 8, 14, 5, 0, 0, Math.PI * 2); ctx.fill();
  const body = e.flash > 0 ? '#d9f2ff' : '#232f4d';
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x - 13, y + 6);
  ctx.quadraticCurveTo(x - 16, y - 26, x - 7, y - 40);
  ctx.quadraticCurveTo(x, y - 47, x + 7, y - 40);
  ctx.quadraticCurveTo(x + 16, y - 26, x + 13, y + 6);
  for (let i = 0; i < 4; i++) {
    const wx = x + 10 - i * 6.6;
    ctx.lineTo(wx - 3, y + 2 + Math.sin(t * 6 + i * 1.4 + e.bob) * 3);
    ctx.lineTo(wx - 6.6, y + 6);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(174,233,255,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#33436b';
  ctx.beginPath(); ctx.arc(x, y - 38, 8.6, Math.PI, Math.PI * 2); ctx.fill();
  // Glowing eyes — the wraith's signature at a glance.
  ctx.fillStyle = '#d6f4ff';
  ctx.shadowColor = '#7fd4ff';
  ctx.shadowBlur = 15;
  ctx.beginPath(); ctx.arc(x - 3.9, y - 36, 2.9, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 3.9, y - 36, 2.9, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  // Claw arms reaching forward
  ctx.strokeStyle = body;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  const reach = Math.sin(t * 3.1 + e.bob) * 3;
  ctx.beginPath(); ctx.moveTo(x - 11, y - 24); ctx.lineTo(x - 17, y - 12 + reach); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 11, y - 24); ctx.lineTo(x + 17, y - 12 - reach); ctx.stroke();
  ctx.restore();
  if (e.hp < e.maxHp) enemyBar(ctx, e, y - 56);
}

function drawHound(ctx, e, t) {
  const fade = clamp(1 - e.fade, 0, 1);
  const x = e.x, y = e.y;
  const dir = e.vx >= 0 ? 1 : -1;
  const trot = Math.sin(e.bob) * 4;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1.18, 1.18);
  ctx.translate(-x, -y);
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x, y + 5, 17, 5.5, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = e.flash > 0 ? '#ffe2c4' : '#4a4238';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 10, y - 6); ctx.lineTo(x - 12 + trot, y + 3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 9, y - 6); ctx.lineTo(x + 11 - trot, y + 3); ctx.stroke();
  ctx.fillStyle = e.flash > 0 ? '#fff0d9' : '#776a58';
  ctx.beginPath(); ctx.ellipse(x, y - 13, 19, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = e.flash > 0 ? '#ffffff' : '#8a7c66';
  ctx.beginPath(); ctx.ellipse(x + dir * 17, y - 19, 8.6, 6.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(x + dir * 12, y - 24); ctx.lineTo(x + dir * 15, y - 30); ctx.lineTo(x + dir * 18, y - 24);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ff8a6e';
  ctx.shadowColor = '#ff8c3b';
  ctx.shadowBlur = 10;
  ctx.beginPath(); ctx.arc(x + dir * 20, y - 20, 2.4, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#ff8c3b';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(x - 8, y - 17); ctx.lineTo(x - 2, y - 12); ctx.lineTo(x + 4, y - 16);
  ctx.stroke();
  ctx.strokeStyle = '#4a4238';
  ctx.lineWidth = 3.4;
  ctx.beginPath(); ctx.moveTo(x - dir * 18, y - 15); ctx.quadraticCurveTo(x - dir * 26, y - 20 + Math.sin(t * 7) * 2, x - dir * 28, y - 12); ctx.stroke();
  ctx.restore();
  if (e.hp < e.maxHp) enemyBar(ctx, e, y - 36);
}

function enemyBar(ctx, e, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.55)';
  ctx.fillRect(e.x - 17, y, 34, 5);
  ctx.fillStyle = '#ff7a5c';
  ctx.fillRect(e.x - 16, y + 1, 32 * clamp(e.hp / e.maxHp, 0, 1), 3);
}

function drawMatriarch(ctx, boss, t) {
  const fade = clamp(1 - boss.fade, 0, 1);
  const bobY = Math.sin(boss.bob) * 4.5;
  const x = boss.x, y = boss.y + bobY;
  ctx.save();
  ctx.globalAlpha = fade;
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(boss.x, boss.y + 14, 42, 12, 0, 0, Math.PI * 2); ctx.fill();
  // A vast tattered shroud, twice a wraith's height, hemmed with ember cracks.
  const body = boss.flash > 0 ? '#ffe2c4' : '#2a1e33';
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(x - 38, y + 14);
  ctx.quadraticCurveTo(x - 48, y - 66, x - 20, y - 104);
  ctx.quadraticCurveTo(x, y - 124, x + 20, y - 104);
  ctx.quadraticCurveTo(x + 48, y - 66, x + 38, y + 14);
  for (let i = 0; i < 6; i++) {
    const wx = x + 32 - i * 13;
    ctx.lineTo(wx - 6, y + 4 + Math.sin(t * 5 + i * 1.3 + boss.bob) * 5);
    ctx.lineTo(wx - 13, y + 14);
  }
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(255,150,70,0.6)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Ember cracks crawling up the shroud.
  ctx.strokeStyle = `rgba(255,140,50,${0.55 + Math.sin(t * 3.2) * 0.2})`;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(x - 18, y + 8); ctx.lineTo(x - 10, y - 26); ctx.lineTo(x - 16, y - 52);
  ctx.moveTo(x + 14, y + 10); ctx.lineTo(x + 8, y - 20); ctx.lineTo(x + 16, y - 46);
  ctx.stroke();
  // Crown of cinder spikes.
  ctx.fillStyle = boss.flash > 0 ? '#fff3da' : '#3d2b47';
  for (let i = -2; i <= 2; i++) {
    const hgt = 22 - Math.abs(i) * 4;
    ctx.beginPath();
    ctx.moveTo(x + i * 11 - 5, y - 106);
    ctx.lineTo(x + i * 11, y - 106 - hgt);
    ctx.lineTo(x + i * 11 + 5, y - 106);
    ctx.closePath(); ctx.fill();
  }
  // Burning eyes and a furnace mouth — readable across the whole clearing.
  ctx.fillStyle = '#ffb36b';
  ctx.shadowColor = '#ff8c3b';
  ctx.shadowBlur = 22;
  ctx.beginPath(); ctx.arc(x - 11, y - 94, 5.4, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + 11, y - 94, 5.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ff7a3d';
  ctx.beginPath(); ctx.ellipse(x, y - 78, 9, 4.6 + Math.sin(t * 4.4) * 1.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  // Long claw arms, reaching.
  ctx.strokeStyle = body;
  ctx.lineWidth = 9;
  ctx.lineCap = 'round';
  const reach = Math.sin(t * 2.6 + boss.bob) * 6;
  ctx.beginPath(); ctx.moveTo(x - 32, y - 62); ctx.lineTo(x - 52, y - 30 + reach); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 32, y - 62); ctx.lineTo(x + 52, y - 30 - reach); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,180,110,0.85)';
  ctx.lineWidth = 2.4;
  for (const sgn of [-1, 1]) {
    const hx2 = x + sgn * 52, hy2 = y - 30 + (sgn < 0 ? reach : -reach);
    for (let c = -1; c <= 1; c++) {
      ctx.beginPath(); ctx.moveTo(hx2, hy2); ctx.lineTo(hx2 + sgn * 7 + c * 3, hy2 + 9); ctx.stroke();
    }
  }
  ctx.restore();
}

function drawRabbit(ctx, a, t) {
  const hopY = -Math.abs(Math.sin(a.hop)) * 6;
  const x = a.x, y = a.y + hopY;
  ctx.save();
  ctx.globalAlpha = a.alpha;
  ctx.fillStyle = 'rgba(0,0,0,0.24)';
  ctx.beginPath(); ctx.ellipse(a.x, a.y + 3, 11, 3.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d8cdb8';
  ctx.beginPath(); ctx.ellipse(x, y - 7, 11, 7.4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(x + a.face * 9, y - 12, 5.2, 0, Math.PI * 2); ctx.fill();
  // Tall ears — a rabbit, unmistakably, never a wraith.
  ctx.strokeStyle = '#d8cdb8';
  ctx.lineWidth = 3;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x + a.face * 8, y - 16); ctx.lineTo(x + a.face * 6, y - 27); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + a.face * 11, y - 16); ctx.lineTo(x + a.face * 12, y - 27); ctx.stroke();
  ctx.fillStyle = '#fff6e6';
  ctx.beginPath(); ctx.arc(x - a.face * 11, y - 9, 3.2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2c20';
  ctx.beginPath(); ctx.arc(x + a.face * 11, y - 13, 1.2, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  void t;
}

function drawDeer(ctx, a, t) {
  const x = a.x, y = a.y;
  const trot = Math.sin(a.step) * 3.4;
  const graze = a.grazeT > 0;
  ctx.save();
  ctx.globalAlpha = a.alpha;
  ctx.fillStyle = 'rgba(0,0,0,0.26)';
  ctx.beginPath(); ctx.ellipse(x, y + 4, 20, 5.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a6f52';
  ctx.lineWidth = 3.6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 12, y - 10); ctx.lineTo(x - 13 + trot, y + 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x + 11, y - 10); ctx.lineTo(x + 12 - trot, y + 2); ctx.stroke();
  ctx.fillStyle = '#b08d63';
  ctx.beginPath(); ctx.ellipse(x, y - 17, 21, 10.6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c4a075';
  ctx.beginPath(); ctx.ellipse(x - 4, y - 19, 12, 7, 0, 0, Math.PI * 2); ctx.fill();
  // Neck and antlered head; grazing lowers it to the ash grass.
  const hx = x + a.face * 22, hy = graze ? y - 8 : y - 28;
  ctx.strokeStyle = '#b08d63';
  ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(x + a.face * 15, y - 20); ctx.lineTo(hx, hy + 4); ctx.stroke();
  ctx.fillStyle = '#c4a075';
  ctx.beginPath(); ctx.ellipse(hx + a.face * 3, hy, 7.4, 5.4, a.face * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#e2d3b4';
  ctx.lineWidth = 2;
  for (const s of [0, 1]) {
    const bx = hx - a.face * 2 + s * 4 * a.face;
    ctx.beginPath();
    ctx.moveTo(bx, hy - 4);
    ctx.lineTo(bx - a.face * 2, hy - 13);
    ctx.lineTo(bx + a.face * 3, hy - 17);
    ctx.stroke();
  }
  ctx.fillStyle = '#3a2c20';
  ctx.beginPath(); ctx.arc(hx + a.face * 6, hy - 1, 1.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a6f52';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - a.face * 20, y - 20); ctx.lineTo(x - a.face * 24, y - 13 + Math.sin(t * 5) * 1.6); ctx.stroke();
  ctx.restore();
}

function drawPickup(ctx, pk, t) {
  const bob = Math.sin(t * 4 + pk.x * 0.05) * 2.4;
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(pk.x, pk.y + 3, 9, 3.4, 0, 0, Math.PI * 2); ctx.fill();
  drawItemIcon(ctx, pk.item, pk.x, pk.y - 6 + bob, 22);
  if (pk.n > 1) {
    ctx.fillStyle = TEXT;
    ctx.font = `700 11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`×${pk.n}`, pk.x + 11, pk.y - 12 + bob);
  }
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  dark.width = VIEW_W;
  dark.height = VIEW_H;
  const dctx = dark.getContext('2d');

  function drawGround(state) {
    const cam = state.cam;
    ctx.fillStyle = '#85765f';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    for (const p of state.world.patches) {
      if (p.x + p.r < cam.x || p.x - p.r > cam.x + VIEW_W || p.y + p.r < cam.y || p.y - p.r > cam.y + VIEW_H) continue;
      // Three ground moods: dry ash, pale drift, and mossy green vale floor.
      ctx.fillStyle = p.tone > 0.72 ? 'rgba(105,122,84,0.42)' : p.tone > 0.4 ? 'rgba(116,100,82,0.5)' : 'rgba(162,146,120,0.45)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y, p.r, p.r * 0.62, p.tone * 2, 0, Math.PI * 2); ctx.fill();
    }
    // Worn dirt trails under everything else.
    for (const path of state.world.paths || []) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.strokeStyle = 'rgba(196,172,138,0.55)';
      ctx.lineWidth = 30;
      ctx.beginPath();
      path.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
      ctx.strokeStyle = 'rgba(172,148,114,0.5)';
      ctx.lineWidth = 17;
      ctx.beginPath();
      path.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
      ctx.stroke();
    }
    for (const d of state.world.decor) {
      if (d.x < cam.x - 30 || d.x > cam.x + VIEW_W + 30 || d.y < cam.y - 30 || d.y > cam.y + VIEW_H + 30) continue;
      if (d.kind === 'tuft') {
        ctx.strokeStyle = 'rgba(214,203,178,0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = -1; i <= 1; i++) {
          ctx.moveTo(d.x + i * 3, d.y);
          ctx.quadraticCurveTo(d.x + i * 4.4, d.y - 6 * d.s, d.x + i * 5.4 + Math.sin(state.time * 1.6 + d.x) * 1.4, d.y - 10 * d.s);
        }
        ctx.stroke();
      } else if (d.kind === 'pebble') {
        ctx.fillStyle = 'rgba(105,98,88,0.9)';
        ctx.beginPath(); ctx.ellipse(d.x, d.y, 4.4 * d.s, 3 * d.s, d.r, 0, Math.PI * 2); ctx.fill();
      } else if (d.kind === 'crack') {
        ctx.strokeStyle = 'rgba(70,56,44,0.75)';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(d.x - 12 * d.s, d.y);
        ctx.lineTo(d.x - 3 * d.s, d.y + 3 * d.s);
        ctx.lineTo(d.x + 5 * d.s, d.y - 2 * d.s);
        ctx.lineTo(d.x + 13 * d.s, d.y + 2 * d.s);
        ctx.stroke();
      } else if (d.kind === 'drift') {
        ctx.fillStyle = 'rgba(196,182,158,0.5)';
        ctx.beginPath(); ctx.ellipse(d.x, d.y, 20 * d.s, 7 * d.s, d.r, 0, Math.PI * 2); ctx.fill();
      } else if (d.kind === 'grass') {
        ctx.fillStyle = 'rgba(110,132,88,0.5)';
        ctx.beginPath(); ctx.ellipse(d.x, d.y, 15 * d.s, 6 * d.s, d.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(126,152,96,0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (let i = -2; i <= 2; i++) {
          ctx.moveTo(d.x + i * 3.4, d.y);
          ctx.quadraticCurveTo(d.x + i * 4.6, d.y - 7 * d.s, d.x + i * 6 + Math.sin(state.time * 1.8 + d.x + i) * 1.6, d.y - 12 * d.s);
        }
        ctx.stroke();
      } else if (d.kind === 'flower') {
        ctx.strokeStyle = 'rgba(110,140,90,0.9)';
        ctx.lineWidth = 1.4;
        ctx.beginPath(); ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + Math.sin(d.r) * 3, d.y - 8 * d.s); ctx.stroke();
        ctx.fillStyle = d.hue > 0.5 ? '#e8a2c0' : '#f2d492';
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + d.r;
          ctx.beginPath(); ctx.arc(d.x + Math.cos(a) * 3.2 * d.s, d.y - 9 * d.s + Math.sin(a) * 3.2 * d.s, 2.1 * d.s, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#ff9a5c';
        ctx.beginPath(); ctx.arc(d.x, d.y - 9 * d.s, 1.7 * d.s, 0, Math.PI * 2); ctx.fill();
      } else if (d.kind === 'mushroom') {
        ctx.fillStyle = '#e8dcc4';
        ctx.fillRect(d.x - 1.8 * d.s, d.y - 6 * d.s, 3.6 * d.s, 6 * d.s);
        ctx.fillStyle = d.hue > 0.5 ? '#c96f4a' : '#a86a8a';
        ctx.beginPath(); ctx.arc(d.x, d.y - 6 * d.s, 6 * d.s, Math.PI, 0); ctx.fill();
        ctx.fillStyle = 'rgba(255,240,210,0.9)';
        ctx.beginPath(); ctx.arc(d.x - 2 * d.s, d.y - 9 * d.s, 1.3 * d.s, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(232,222,200,0.9)';
        ctx.lineWidth = 2.2;
        ctx.beginPath(); ctx.arc(d.x, d.y, 6 * d.s, 0.3, Math.PI * 1.2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(d.x + 7 * d.s, d.y + 2); ctx.lineTo(d.x + 15 * d.s, d.y - 3 * d.s); ctx.stroke();
      }
    }
    // World edge: a ring of cold ember cracks.
    ctx.strokeStyle = 'rgba(255,120,50,0.35)';
    ctx.lineWidth = 3;
    ctx.strokeRect(14, 14, WORLD_W - 28, WORLD_H - 28);
    ctx.restore();
  }

  function drawEntities(state) {
    const cam = state.cam;
    const t = state.time;
    ctx.save();
    ctx.translate(-cam.x, -cam.y);
    for (const pond of state.world.ponds) drawPond(ctx, pond, t);
    const drawables = [];
    for (const n of state.world.nodes) {
      drawables.push({
        y: n.y,
        draw: () => (n.kind === 'tree' ? drawTree(ctx, n, t)
          : n.kind === 'rock' ? drawRock(ctx, n)
            : n.kind === 'vent' ? drawVent(ctx, n, t)
              : drawBush(ctx, n, t)),
      });
    }
    for (const w of state.walls) drawables.push({ y: w.y, draw: () => drawWall(ctx, w) });
    for (const s of state.spikes || []) drawables.push({ y: s.y, draw: () => drawSpikes(ctx, s, t) });
    for (const b of state.bedrolls || []) drawables.push({ y: b.y, draw: () => drawBedroll(ctx, b, t) });
    for (const s of state.shelters) drawables.push({ y: s.y, draw: () => drawShelter(ctx, s) });
    for (const sn of state.snares) drawables.push({ y: sn.y, draw: () => drawSnare(ctx, sn) });
    if (state.fire) drawables.push({ y: state.fire.y, draw: () => drawFire(ctx, state.fire, t) });
    for (const pk of state.pickups) drawables.push({ y: pk.y, draw: () => drawPickup(ctx, pk, t) });
    for (const a of state.wildlife) {
      if (a.alpha <= 0.02) continue;
      drawables.push({ y: a.y, draw: () => (a.kind === 'rabbit' ? drawRabbit(ctx, a, t) : drawDeer(ctx, a, t)) });
    }
    for (const e of state.enemies) drawables.push({ y: e.y, draw: () => (e.kind === 'hound' ? drawHound(ctx, e, t) : drawWraith(ctx, e, t)) });
    if (state.boss) drawables.push({ y: state.boss.y, draw: () => drawMatriarch(ctx, state.boss, t) });
    drawables.push({ y: state.player.y, draw: () => drawPlayer(ctx, state.player, t) });
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw();
    for (const a of state.arrows || []) drawArrow(ctx, a);
    // Wall placement ghost while the craft menu is open.
    if (state.craftOpen) {
      const p = state.player;
      const wx = p.x + Math.cos(p.aim) * 52;
      const wy = p.y + Math.sin(p.aim) * 40 + 6;
      ctx.save();
      ctx.globalAlpha = 0.45;
      drawWall(ctx, { x: wx, y: wy, hp: 46, maxHp: 46, flash: 0, builtT: 1 });
      ctx.restore();
    }
    // Particles
    for (const pt of state.particles) {
      const a = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.globalAlpha = a;
      ctx.fillStyle = pt.color;
      ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.size * (pt.grow ? 1.6 - a * 0.6 : 1), 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Floaters
    ctx.textAlign = 'center';
    for (const f of state.floaters) {
      const a = clamp(f.life / f.maxLife, 0, 1);
      ctx.globalAlpha = Math.min(1, a * 1.6);
      ctx.font = `800 ${f.size}px ${FONT}`;
      ctx.strokeStyle = 'rgba(20,12,6,0.85)';
      ctx.lineWidth = 3.4;
      ctx.strokeText(f.text, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, f.x, f.y);
    }
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  function drawLighting(state) {
    const darkness = state.phase.darkness;
    const cam = state.cam;
    // Warm sky wash for dusk/dawn.
    const [r, g, b] = state.phase.tint;
    ctx.fillStyle = `rgba(${r},${g},${b},${state.phase.name === 'DUSK' || state.phase.name === 'DAWN' ? 0.1 : 0.03})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (darkness > 0.02) {
      dctx.clearRect(0, 0, VIEW_W, VIEW_H);
      dctx.fillStyle = `rgba(7,9,26,${0.88 * darkness})`;
      dctx.fillRect(0, 0, VIEW_W, VIEW_H);
      dctx.globalCompositeOperation = 'destination-out';
      const hole = (wx, wy, rad, strength) => {
        const sx = wx - cam.x, sy = wy - cam.y;
        const grad = dctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
        grad.addColorStop(0, `rgba(0,0,0,${strength})`);
        grad.addColorStop(0.65, `rgba(0,0,0,${strength * 0.55})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        dctx.fillStyle = grad;
        dctx.beginPath(); dctx.arc(sx, sy, rad, 0, Math.PI * 2); dctx.fill();
      };
      const lightR = fireLightRadius(state.fire);
      if (state.fire && lightR > 0) hole(state.fire.x, state.fire.y - 14, lightR, 0.96);
      const torchLit = state.player.torchT > 0;
      const lanternLit = state.player.inv.lantern > 0;
      hole(state.player.x, state.player.y - 22, lanternLit ? 215 : torchLit ? 185 : 105, lanternLit ? 0.94 : torchLit ? 0.92 : 0.8);
      const eruption = state.weather && state.weather.kind === 'eruption';
      for (const v of state.world.vents) hole(v.x, v.y, (eruption ? 96 : 56) * v.size, eruption ? 0.72 : 0.5);
      // Creature eyes are emissive: each pair punches a small halo through the night so a threat never hides inside the darkness overlay.
      for (const e of state.enemies) {
        if (e.kind === 'hound') hole(e.x + (e.vx >= 0 ? 20 : -20), e.y - 20, 34, 0.62);
        else hole(e.x, e.y - 36 + Math.sin(e.bob) * 3.4, e.kind === 'wraithlet' ? 26 : 38, 0.6);
      }
      if (state.boss) hole(state.boss.x, state.boss.y - 94 + Math.sin(state.boss.bob) * 4.5, 74, 0.72);
      dctx.globalCompositeOperation = 'source-over';
      ctx.drawImage(dark, 0, 0);
      // Additive warm glow over the lit pools.
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const glow = (wx, wy, rad, alpha) => {
        const sx = wx - cam.x, sy = wy - cam.y;
        const grad = ctx.createRadialGradient(sx, sy, 0, sx, sy, rad);
        grad.addColorStop(0, `rgba(255,150,60,${alpha})`);
        grad.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(sx, sy, rad, 0, Math.PI * 2); ctx.fill();
      };
      if (state.fire && lightR > 0) glow(state.fire.x, state.fire.y - 16, lightR * 0.9, 0.16 + Math.sin(state.time * 11) * 0.02);
      glow(state.player.x, state.player.y - 24, state.player.inv.lantern > 0 ? 175 : state.player.torchT > 0 ? 150 : 60, state.player.inv.lantern > 0 ? 0.16 : state.player.torchT > 0 ? 0.14 : 0.07);
      if (state.boss) glow(state.boss.x, state.boss.y - 60, 130, 0.08);
      ctx.restore();
    }
    // Night weather, screen-space: ash storms rake the frame with slanted
    // streaks; eruptions breathe an orange pulse from the horizon.
    if (state.weather && state.weather.kind === 'ash-storm') {
      ctx.strokeStyle = 'rgba(230,218,195,0.5)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      for (let i = 0; i < 46; i++) {
        const seed = i * 137.5;
        const speed = 340 + (i % 5) * 46;
        const x = ((seed + state.time * speed) % (VIEW_W + 160)) - 80;
        const y = ((seed * 1.7 + state.time * speed * 0.62) % (VIEW_H + 80)) - 40;
        ctx.moveTo(x, y);
        ctx.lineTo(x - 26, y + 16);
      }
      ctx.stroke();
    } else if (state.weather && state.weather.kind === 'eruption') {
      const pulse = 0.05 + Math.sin(state.time * 2.6) * 0.025;
      ctx.fillStyle = `rgba(255,110,40,${pulse})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    // Drifting ash weather, screen-space, always falling.
    ctx.fillStyle = 'rgba(235,225,205,0.5)';
    for (const a of state.ash) {
      ctx.globalAlpha = a.alpha;
      ctx.beginPath(); ctx.arc(a.x, a.y, a.size, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Vignette + hurt pulse.
    const vg = ctx.createRadialGradient(VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.42, VIEW_W / 2, VIEW_H / 2, VIEW_H * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(10,6,3,0.34)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    if (state.player.hurtT > 0) {
      ctx.fillStyle = `rgba(200,40,30,${state.player.hurtT * 0.4})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
    if (state.player.hp < 30 && !state.player.dead) {
      const pulse = 0.08 + Math.sin(state.time * 5) * 0.04;
      ctx.fillStyle = `rgba(180,30,25,${pulse})`;
      ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    }
  }

  function drawThreatMarkers(state) {
    const cam = state.cam;
    const threats = state.boss ? [...state.enemies, state.boss] : state.enemies;
    for (const e of threats) {
      const sx = e.x - cam.x, sy = e.y - cam.y;
      if (sx > -20 && sx < VIEW_W + 20 && sy > -20 && sy < VIEW_H + 20) continue;
      const mx = clamp(sx, 26, VIEW_W - 26);
      const my = clamp(sy, 26, VIEW_H - 26);
      const isBoss = e.kind === 'matriarch';
      ctx.fillStyle = 'rgba(20,12,20,0.8)';
      ctx.beginPath(); ctx.arc(mx, my, isBoss ? 15 : 11, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = isBoss ? '#ff4a3d' : e.kind === 'hound' ? '#ff8c3b' : '#7fd4ff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = isBoss ? '#ffb36b' : e.kind === 'hound' ? '#ff6a4e' : '#aee9ff';
      ctx.beginPath(); ctx.arc(mx - 3.4, my, 1.9, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + 3.4, my, 1.9, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawMinimap(state) {
    const mx = 16, my = 206, mw = 262, mh = 132;
    panel(ctx, mx, my, mw, mh);
    ctx.fillStyle = '#ffb36b';
    ctx.font = `800 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('ASHFALL MAP', mx + 12, my + 15);
    ctx.fillStyle = TEXT_DIM;
    ctx.font = `600 9.5px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('● you  ● fire  ● boss', mx + mw - 12, my + 15);
    const ix = mx + 10, iy = my + 24, iw = mw - 20, ih = mh - 34;
    ctx.fillStyle = 'rgba(12,9,7,0.75)';
    roundRect(ctx, ix, iy, iw, ih, 5);
    ctx.fill();
    ctx.strokeStyle = 'rgba(176,122,69,0.6)';
    ctx.lineWidth = 1;
    ctx.stroke();
    const toX = (wx) => ix + (wx / WORLD_W) * iw;
    const toY = (wy) => iy + (wy / WORLD_H) * ih;
    // Viewport window
    ctx.strokeStyle = 'rgba(243,227,194,0.35)';
    ctx.strokeRect(toX(state.cam.x), toY(state.cam.y), (VIEW_W / WORLD_W) * iw, (VIEW_H / WORLD_H) * ih);
    for (const pond of state.world.ponds) {
      ctx.fillStyle = '#4aa3d8';
      ctx.beginPath(); ctx.arc(toX(pond.x), toY(pond.y), 3.4, 0, Math.PI * 2); ctx.fill();
    }
    for (const v of state.world.vents) {
      if (v.hp <= 0) continue;
      ctx.fillStyle = '#ff9a3d';
      ctx.beginPath(); ctx.arc(toX(v.x), toY(v.y), 2.2, 0, Math.PI * 2); ctx.fill();
    }
    for (const s of state.shelters) {
      ctx.fillStyle = '#c98d54';
      ctx.fillRect(toX(s.x) - 2.4, toY(s.y) - 2.4, 4.8, 4.8);
    }
    if (state.fire && state.fire.fuel > 0) {
      ctx.fillStyle = '#ffb36b';
      ctx.shadowColor = '#ff8c3b';
      ctx.shadowBlur = 7;
      ctx.beginPath(); ctx.arc(toX(state.fire.x), toY(state.fire.y), 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    for (const e of state.enemies) {
      ctx.fillStyle = e.kind === 'hound' ? '#ff8a6e' : '#aee9ff';
      ctx.beginPath(); ctx.arc(toX(e.x), toY(e.y), 2.1, 0, Math.PI * 2); ctx.fill();
    }
    if (state.boss) {
      const pulse = 4 + Math.sin(state.time * 6) * 1.2;
      ctx.fillStyle = '#ff4a3d';
      ctx.shadowColor = '#ff4a3d';
      ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.arc(toX(state.boss.x), toY(state.boss.y), pulse, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#2a1c12';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.arc(toX(state.player.x), toY(state.player.y), 3.8, 0, Math.PI * 2); ctx.fill();
    ctx.stroke();
  }

  function drawBossBar(state) {
    const info = matriarchHealthBar(state);
    if (!info) return;
    const w = 440, x = (VIEW_W - w) / 2, y = 80;
    panel(ctx, x, y, w, 40);
    ctx.fillStyle = '#ffb36b';
    ctx.font = `800 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(info.name, VIEW_W / 2, y + 14);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    roundRect(ctx, x + 14, y + 23, w - 28, 11, 4);
    ctx.fill();
    const grad = ctx.createLinearGradient(x, y, x, y + 40);
    grad.addColorStop(0, '#ff7a3d');
    grad.addColorStop(1, '#c23a2e');
    ctx.fillStyle = grad;
    roundRect(ctx, x + 15, y + 24, (w - 30) * info.frac, 9, 3);
    ctx.fill();
    ctx.fillStyle = TEXT;
    ctx.font = `700 10.5px ${FONT}`;
    ctx.fillText(`${info.hp} / ${info.maxHp}`, VIEW_W / 2, y + 29);
  }

  function drawHud(state) {
    const p = state.player;
    // Survival panel: four labelled bars with numbers.
    panel(ctx, 16, 14, 262, 126);
    ctx.fillStyle = TEXT;
    ctx.font = `800 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('EMBERFALL', 28, 29);
    ctx.fillStyle = TEXT_DIM;
    ctx.font = `600 10.5px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(`SCORE ${state.score}`, 266, 29);
    ctx.textAlign = 'left';
    bar(ctx, 28, 40, 238, 18, p.hp / p.maxHp, '#e0524a', '♥ HEALTH', p.hp);
    bar(ctx, 28, 62, 238, 18, p.hunger / p.maxHunger, '#e8a33d', '◆ HUNGER', p.hunger);
    bar(ctx, 28, 84, 238, 18, p.thirst / p.maxThirst, '#4aa3d8', '● THIRST', p.thirst);
    bar(ctx, 28, 106, 238, 18, p.warmth / p.maxWarmth, '#ff8c3b', '▲ WARMTH', p.warmth);
    // Night tracker + active weather event, under the survival bars.
    panel(ctx, 16, 148, 262, 50);
    const nightsDone = clamp(state.day - 1, 0, 5);
    const dots = ('●'.repeat(nightsDone) + '○'.repeat(5 - nightsDone)).split('').join(' ');
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffd98a';
    ctx.font = `800 13px ${FONT}`;
    ctx.fillText(`SURVIVE 5 NIGHTS  ${dots}`, 28, 164);
    ctx.fillStyle = state.weather && state.weather.kind !== 'calm' ? '#ffb36b' : TEXT_DIM;
    ctx.font = `700 11.5px ${FONT}`;
    ctx.fillText(`EVENT: ${state.weather ? state.weather.label : 'ASHFALL CALM'}`, 28, 184);
    drawMinimap(state);
    // Day dial
    panel(ctx, VIEW_W / 2 - 104, 14, 208, 58);
    ctx.fillStyle = TEXT;
    ctx.font = `800 16px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(`DAY ${state.day}`, VIEW_W / 2, 32);
    ctx.fillStyle = state.phase.isNight ? '#aee9ff' : '#ffb36b';
    ctx.font = `700 12.5px ${FONT}`;
    ctx.fillText(state.phase.name, VIEW_W / 2, 54);
    // Sun / moon arc
    const prog = state.phase.t / 150;
    const ax = VIEW_W / 2 - 66 + prog * 132;
    const ay = 62 - Math.sin(prog * Math.PI) * 12;
    ctx.fillStyle = state.phase.isNight ? '#dfe9ff' : '#ffd98a';
    ctx.beginPath(); ctx.arc(ax, ay - 8, 5, 0, Math.PI * 2); ctx.fill();
    if (state.phase.isNight) {
      ctx.fillStyle = 'rgba(30,21,15,0.9)';
      ctx.beginPath(); ctx.arc(ax + 2.6, ay - 10, 4.2, 0, Math.PI * 2); ctx.fill();
    }
    drawBossBar(state);
    // Objective
    panel(ctx, VIEW_W - 292, 14, 276, 58);
    ctx.fillStyle = '#ffb36b';
    ctx.font = `800 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('OBJECTIVE', VIEW_W - 278, 30);
    ctx.fillStyle = TEXT;
    ctx.font = `600 13px ${FONT}`;
    wrapText(state.objective, VIEW_W - 278, 50, 250, 16);
    // Hotbar
    for (const slot of hotbarRects()) {
      const selected = HOTBAR[p.selected] === slot.item;
      ctx.fillStyle = selected ? 'rgba(70,42,22,0.94)' : PANEL;
      roundRect(ctx, slot.x, slot.y, slot.w, slot.h, 8);
      ctx.fill();
      ctx.strokeStyle = selected ? '#ffb36b' : PANEL_EDGE;
      ctx.lineWidth = selected ? 2.6 : 1.6;
      ctx.stroke();
      const dimmed = slot.item === 'axe' && p.inv.axe === 0;
      if (dimmed) ctx.globalAlpha = 0.32;
      drawItemIcon(ctx, slot.item, slot.x + slot.w / 2, slot.y + 24, 30);
      ctx.globalAlpha = 1;
      ctx.fillStyle = TEXT_DIM;
      ctx.font = `700 9.5px ${FONT}`;
      ctx.textAlign = 'center';
      const SHORT = { wood: 'WOOD', stone: 'STONE', berry: 'BERRIES', cooked: 'COOKED', ember: 'EMBER', axe: 'AXE' };
      ctx.fillText(SHORT[slot.item], slot.x + slot.w / 2, slot.y + 46);
      ctx.fillStyle = TEXT;
      ctx.font = `800 13px ${FONT}`;
      ctx.textAlign = 'right';
      const count = slot.item === 'axe' ? (p.inv.axe > 0 ? '✓' : '—') : String(p.inv[slot.item]);
      ctx.fillText(count, slot.x + slot.w - 6, slot.y + 13);
      ctx.textAlign = 'left';
      ctx.fillStyle = TEXT_DIM;
      ctx.font = `700 10px ${FONT}`;
      ctx.fillText(String(HOTBAR.indexOf(slot.item) + 1), slot.x + 6, slot.y + 13);
    }
    // Carried-light + weapon ownership tags, above the hotbar.
    if (p.torchT > 0 || p.inv.blade > 0 || p.inv.lantern > 0 || p.inv.bow > 0) {
      ctx.fillStyle = '#ffb36b';
      ctx.font = `800 12px ${FONT}`;
      ctx.textAlign = 'center';
      const tags = [];
      if (p.inv.lantern > 0) tags.push('EMBER LANTERN');
      else if (p.torchT > 0) tags.push(`TORCH ${Math.ceil(p.torchT)}s`);
      if (p.inv.blade > 0) tags.push('EMBER BLADE');
      if (p.inv.bow > 0) tags.push('ASH BOW');
      ctx.fillText(tags.join('   ·   '), VIEW_W / 2, VIEW_H - 94);
    }
    // Controls hint
    ctx.fillStyle = 'rgba(243,227,194,0.85)';
    ctx.font = `600 11px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('WASD move · Click/E gather & fight · C craft · F eat · 1–6 select', 16, VIEW_H - 11);
    ctx.textAlign = 'right';
    ctx.fillText(`Kills ${p.kills} · Gathered ${p.gathered}`, VIEW_W - 16, VIEW_H - 11);
    // Banner
    if (state.bannerT > 0) {
      const a = clamp(state.bannerT / 0.6, 0, 1);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = TEXT;
      ctx.font = `800 26px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(20,12,6,0.9)';
      ctx.lineWidth = 5;
      ctx.strokeText(state.banner, VIEW_W / 2, 142);
      ctx.fillText(state.banner, VIEW_W / 2, 142);
      ctx.restore();
    }
    if (state.craftOpen) drawCraft(state);
  }

  function wrapText(text, x, y, maxW, lineH) {
    const words = text.split(' ');
    let line = '';
    let ly = y;
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        ctx.fillText(line, x, ly);
        line = w;
        ly += lineH;
      } else line = test;
    }
    if (line) ctx.fillText(line, x, ly);
  }

  function drawCraft(state) {
    const w = 352, h = 40 + RECIPES.length * 35 + 22;
    const x = VIEW_W - w - 14, y = 84;
    panel(ctx, x, y, w, h);
    ctx.fillStyle = '#ffb36b';
    ctx.font = `800 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('CRAFT & BUILD — 12 RECIPES', x + 14, y + 19);
    ctx.fillStyle = TEXT_DIM;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText('Click a recipe or press its key (1–9, 0, -, =)', x + 14, y + 34);
    for (const [i, r] of craftRects().entries()) {
      const recipe = r.recipe;
      const afford = canAfford(state.player, recipe);
      const fireOk = recipe.id !== 'cook' || nearFire(state);
      const owned = (recipe.id === 'axe' && state.player.inv.axe > 0) || (recipe.id === 'blade' && state.player.inv.blade > 0)
        || (recipe.id === 'bow' && state.player.inv.bow > 0) || (recipe.id === 'lantern' && state.player.inv.lantern > 0);
      ctx.fillStyle = afford && fireOk && !owned ? 'rgba(84,54,28,0.9)' : 'rgba(40,30,22,0.7)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 7);
      ctx.fill();
      ctx.strokeStyle = afford && fireOk && !owned ? '#ffb36b' : 'rgba(176,122,69,0.5)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = TEXT;
      ctx.font = `800 12.5px ${FONT}`;
      ctx.fillText(`${CRAFT_KEYS[i]}. ${recipe.name}${owned ? '  ✓' : ''}`, r.x + 10, r.y + 14);
      ctx.fillStyle = afford ? '#a8d66a' : '#e08a7a';
      ctx.font = `700 11px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText(costText(recipe), r.x + r.w - 10, r.y + 14);
      ctx.textAlign = 'left';
      ctx.fillStyle = TEXT_DIM;
      ctx.font = `600 10px ${FONT}`;
      ctx.fillText(recipe.id === 'cook' && !fireOk ? 'Stand by a lit campfire to cook.' : recipe.blurb, r.x + 10, r.y + 27);
    }
    ctx.fillStyle = TEXT_DIM;
    ctx.font = `600 11px ${FONT}`;
    ctx.fillText('Builds are placed where you aim.  C closes.', x + 14, y + h - 10);
  }

  function drawTitle(state) {
    ctx.fillStyle = 'rgba(12,8,5,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb36b';
    ctx.font = `800 64px ${FONT}`;
    ctx.strokeStyle = 'rgba(30,14,4,0.9)';
    ctx.lineWidth = 8;
    ctx.strokeText('EMBERFALL', VIEW_W / 2, 168);
    ctx.fillText('EMBERFALL', VIEW_W / 2, 168);
    ctx.fillStyle = TEXT;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText('Gather by day. Build before dark. The wraiths fear your fire.', VIEW_W / 2, 204);
    panel(ctx, VIEW_W / 2 - 250, 232, 500, 168);
    ctx.font = `600 14.5px ${FONT}`;
    ctx.fillStyle = TEXT;
    const lines = [
      'WASD / Arrows — move        Mouse — aim',
      'Click or E — gather & fight   C — craft & build',
      'F — eat selected food        1–6 — hotbar',
      'E by the fire — feed it wood',
      '',
      'Drink at ash ponds. Stay warm by fire, shelter, torch.',
      'Harvest embers at vents. Night 3: the Matriarch rises.',
    ];
    lines.forEach((line, i) => ctx.fillText(line, VIEW_W / 2, 262 + i * 20));
    const pulse = 0.72 + Math.sin(state.time * 3.4) * 0.28;
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.fillStyle = '#ffd98a';
    ctx.font = `800 20px ${FONT}`;
    ctx.fillText('CLICK OR PRESS ENTER TO SURVIVE', VIEW_W / 2, 452);
    ctx.restore();
  }

  function drawGameOver(state) {
    ctx.fillStyle = 'rgba(10,5,4,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8a76';
    ctx.font = `800 44px ${FONT}`;
    ctx.fillText('THE ASH CLAIMS YOU', VIEW_W / 2, 190);
    ctx.fillStyle = TEXT;
    ctx.font = `600 17px ${FONT}`;
    ctx.fillText(`You survived to Day ${state.day} · Score ${state.score}`, VIEW_W / 2, 232);
    ctx.fillText(`Creatures banished ${state.player.kills} · Resources gathered ${state.player.gathered}`, VIEW_W / 2, 260);
    ctx.fillStyle = '#ffd98a';
    ctx.font = `800 19px ${FONT}`;
    ctx.fillText('PRESS R TO TRY AGAIN', VIEW_W / 2, 320);
  }

  return {
    draw(state) {
      ctx.save();
      if (state.shakeT > 0) {
        const m = state.shakeMag * (state.shakeT / 0.22);
        ctx.translate((Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
      }
      drawGround(state);
      drawEntities(state);
      drawLighting(state);
      drawThreatMarkers(state);
      ctx.restore();
      drawHud(state);
      if (state.mode === 'title') drawTitle(state);
      if (state.mode === 'over') drawGameOver(state);
    },
  };
}
