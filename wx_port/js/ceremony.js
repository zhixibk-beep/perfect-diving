'use strict';
const ST = require('./state.js');
const platform = require('./platform.js');
const Phys = require('./physics.js');
const storage = require('./storage.js');
const audio = require('./audio.js');
const { clamp, P, fk, comOf, dir, L_TORSO } = Phys;

const SHOW_FLAG = true;
const FLAG_RED = '#EE1C25', FLAG_YEL = '#FFFF00';
const CER_END = 10.5;
const PODIUM = [
  { x0: -1.65, x1: -0.55, h: 0.6, n: '2', c: '#b9c2cb' },
  { x0: -0.55, x1: 0.55, h: 1.0, n: '1', c: '#d9a92a' },
  { x0: 0.55, x1: 1.65, h: 0.42, n: '3', c: '#c47a3a' }
];
function ease(k) { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }

const CER = {
  T: 0, done: false, conf: [], fw: [], fwN: 0, flagK: 0,
  fanfare: false, cheer: false, ms: 0, msN: 0, tok: 0,
  flag: null, flagKey: ''
};
ST.CER = CER;

let gfx = null;
function setGfx(g) { gfx = g; }

let hooks = {};
function setHooks(h) { hooks = h; }

function startCeremony() {
  ST.DAILY = null;
  CER.tok++;
  try { audio.audioInit(); } catch (e) {}
  Object.assign(CER, {
    T: 0, done: false, conf: [], fw: [], fwN: 0, flagK: 0,
    fanfare: false, cheer: false, ms: 0, msN: 0
  });
  ST.d = null;
  ST.state = 'ceremony';
  ST.settingsOpen = false;
  ST.confirm = null;
  ST.cerDue = null;
  audio.duckMusic(true);
}

function endCeremony() {
  if (CER.done) return;
  CER.done = true;
  CER.T = Math.max(CER.T, CER_END);
  CER.flagK = 1;
  if (!CER.conf.length) spawnConfetti();
  try { audio.applySettings(); } catch (e) {}
}

function skipCeremony() {
  if (ST.state === 'ceremony' && !CER.done) endCeremony();
}

function spawnConfetti() {
  const cols = ['#ff4f6d', '#ffd23f', '#3ec1ff', '#5ee08a', '#ffffff', '#ff9a3c', '#b98cff'];
  const W = ST.W, H = ST.H;
  CER.conf = [];
  for (let i = 0; i < 64; i++) {
    CER.conf.push({
      x: Math.random() * W, y: -Math.random() * H * 0.5 - 8,
      vy: 55 + Math.random() * 70, ph: Math.random() * 6.3,
      sw: 18 + Math.random() * 26, sp: 3 + Math.random() * 5,
      w: 5 + Math.random() * 4, h: 3 + Math.random() * 2.5,
      c: cols[i % cols.length]
    });
  }
}
function spawnFirework(fx_, fy_) {
  const cols = ['#ffd23f', '#ff6b8b', '#7fe3ff', '#ffffff'];
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * 6.283 + Math.random() * 0.3, v = 55 + Math.random() * 35;
    CER.fw.push({ x: fx_, y: fy_, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1.25, c: cols[(i + CER.fwN) % cols.length] });
  }
  CER.fwN++;
}

function updateCeremony(dt) {
  const T0 = CER.T;
  if (!CER.done) { CER.T += dt; if (CER.T >= CER_END) endCeremony(); }
  const T = CER.T;
  if (!CER.fanfare && T >= 3.0 && T0 < 3.0 + 0.5) { CER.fanfare = audio.playFanfare() || 'muted'; }
  if (!CER.cheer && T >= 4.4) { CER.cheer = true; audio.playCheer(); if (!CER.conf.length) spawnConfetti(); }
  const FWT = [4.5, 5.4, 6.3], FWP = [[0.2, 0.33], [0.8, 0.40], [0.22, 0.25]];
  for (let i = 0; i < 3; i++) if (CER.fwN === i && T >= FWT[i] && !CER.done) spawnFirework(FWP[i][0] * ST.W, FWP[i][1] * ST.H);
  if (SHOW_FLAG) CER.flagK = CER.done ? 1 : ease((T - 3.4) / 5.2);
  for (const p of CER.conf) { p.y += p.vy * dt; p.ph += p.sp * dt; if (p.y > ST.H + 10) { p.y = -10 - Math.random() * 40; p.x = Math.random() * ST.W; } }
  for (const p of CER.fw) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 45 * dt; p.vx *= 1 - 0.9 * dt; p.life -= dt; }
  CER.fw = CER.fw.filter(p => p.life > 0);
}

function poseOf(o) { return Object.assign({}, P.stand, o); }
function cerDiver(T) {
  const walk = (ph) => {
    const s = Math.sin(ph);
    return [
      poseOf({ t: 3, s: 178 - 24 * s, e: 14, hip: 26 * s, k: Math.max(0, 38 * Math.sin(ph + 1.2)), pf: 0 }),
      poseOf({ t: 3, s: 178 + 24 * s, e: 14, hip: -26 * s, k: Math.max(0, 38 * Math.sin(ph + 1.2 + Math.PI)), pf: 0 })
    ];
  };
  const hopP = k => {
    const b = Math.sin(Math.PI * k);
    const p = poseOf({ t: 8 * b, s: 178 - 40 * b, e: 20, hip: 40 * b, k: 55 * b, pf: 20 * b });
    return [p, Object.assign({}, p, { hip: 30 * b, k: 60 * b })];
  };
  let x, g, ps;
  if (T < 1.3) { const k = T / 1.3; x = -3.4 + 1.35 * k; g = 0; ps = walk(T * 9.5); }
  else if (T < 1.8) { const k = (T - 1.3) / 0.5; x = -2.05 + 0.9 * k; g = 0.6 * ease(k) + 0.32 * Math.sin(Math.PI * k); ps = hopP(k); }
  else if (T < 2.2) { const k = (T - 1.8) / 0.4; x = -1.15 + 0.45 * k; g = 0.6; ps = walk(T * 9.5); }
  else if (T < 2.7) { const k = (T - 2.2) / 0.5; x = -0.7 + 0.7 * k; g = 0.6 + 0.4 * ease(k) + 0.28 * Math.sin(Math.PI * k); ps = hopP(k); }
  else {
    x = 0; g = 1.0;
    const land = clamp(1 - (T - 2.7) / 0.25, 0, 1);
    const st = poseOf({ k: 22 * land, hip: 18 * land, t: 4 * land });
    const kv = ease((T - 4.3) / 0.5), wv = Math.sin((T - 4.3) * 6.5);
    const pN = Object.assign({}, st, { s: 178 + (20 + 16 * wv - 178) * kv, e: 10 * kv + 8 * (1 - kv), t: st.t - 3 * kv });
    const pF = Object.assign({}, st, { s: 178 + (-12 - 178) * kv, e: 6, t: st.t - 3 * kv });
    ps = [pN, pF];
  }
  return { x, g, pN: ps[0], pF: ps[1] };
}

function drawCerDiver(cd) {
  const ctx = ST.ctx;
  const { drawArm, drawLeg, drawTorso, drawHead, sx, sy, SKIN, SKIN_D, SUIT, SUIT_D } = gfx;
  const o = fk(cd.pN), of = fk(cd.pF, 'cer'), c = comOf(o);
  let mn = 1e9;
  for (const q of [o, of]) for (const k of ['an', 'to', 'he']) mn = Math.min(mn, q[k][1]);
  const yC = cd.g + (c[1] - mn) + 0.02;
  ctx.save();
  ctx.translate(sx(cd.x), sy(yC));
  ctx.scale(ST.S, -ST.S);
  ctx.translate(-c[0], -c[1]);
  drawArm(of, SKIN_D, true); drawLeg(of, SKIN_D, SUIT_D); drawTorso(o, o.angles); drawHead(o, o.angles); drawLeg(o, SKIN, SUIT);
  const T = CER.T;
  if (T >= 2.9) {
    const u = dir(o.angles.t), n = [u[1], -u[0]];
    const chest = [o.hip[0] + u[0] * L_TORSO * 0.7 + n[0] * 0.13, o.hip[1] + u[1] * L_TORSO * 0.7 + n[1] * 0.13];
    const k = ease((T - 2.9) / 1.3), above = [o.hd[0] + 0.12, o.hd[1] + 0.6];
    const disc = [above[0] + (chest[0] - above[0]) * k, above[1] + (chest[1] - above[1]) * k];
    const nb = [o.nk[0] - n[0] * 0.035, o.nk[1] - n[1] * 0.035], nf = [o.nk[0] + n[0] * 0.04, o.nk[1] + n[1] * 0.04];
    const top = [disc[0], disc[1] + 0.32];
    const r1 = [top[0] + (nb[0] - top[0]) * k - 0.03 * (1 - k), top[1] + (nb[1] - top[1]) * k];
    const r2 = [top[0] + (nf[0] - top[0]) * k + 0.03 * (1 - k), top[1] + (nf[1] - top[1]) * k];
    ctx.lineCap = 'round'; ctx.strokeStyle = '#1f6fd6'; ctx.lineWidth = 0.026;
    ctx.beginPath(); ctx.moveTo(r1[0], r1[1]); ctx.lineTo(disc[0], disc[1] + 0.04); ctx.lineTo(r2[0], r2[1]); ctx.stroke();
    ctx.fillStyle = '#c28a12'; ctx.beginPath(); ctx.arc(disc[0], disc[1], 0.058, 0, 7); ctx.fill();
    ctx.fillStyle = '#f6c935'; ctx.beginPath(); ctx.arc(disc[0], disc[1], 0.047, 0, 7); ctx.fill();
    ctx.fillStyle = '#ffe27a'; ctx.beginPath(); ctx.arc(disc[0] - 0.012, disc[1] + 0.012, 0.02, 0, 7); ctx.fill();
    if (k >= 1) {
      const tw = 0.5 + 0.5 * Math.sin(T * 5);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * tw) + ')';
      const g = 0.03 + 0.025 * tw, px = disc[0] + 0.03, py = disc[1] + 0.035;
      ctx.beginPath();
      ctx.moveTo(px, py + g); ctx.lineTo(px + g * 0.22, py + g * 0.22); ctx.lineTo(px + g, py);
      ctx.lineTo(px + g * 0.22, py - g * 0.22); ctx.lineTo(px, py - g); ctx.lineTo(px - g * 0.22, py - g * 0.22);
      ctx.lineTo(px - g, py); ctx.lineTo(px - g * 0.22, py + g * 0.22); ctx.closePath(); ctx.fill();
    }
  }
  drawArm(o, SKIN, false);
  ctx.restore();
}

function star5(x, cx, cy, r, a0) {
  x.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (a0 + i * 36) * Math.PI / 180, rr = i % 2 ? r * 0.381966 : r;
    x.lineTo(cx + rr * Math.cos(a), cy + rr * Math.sin(a));
  }
  x.closePath(); x.fill();
}
function bakeFlag(fw) {
  const c = platform.createOffscreenCanvas();
  c.width = Math.round(fw * ST.DPR);
  c.height = Math.round(c.width * 2 / 3);
  const x = c.getContext('2d');
  x.setTransform(c.width / 30, 0, 0, c.height / 20, 0, 0);
  x.fillStyle = FLAG_RED; x.fillRect(0, 0, 30, 20); x.fillStyle = FLAG_YEL;
  star5(x, 5, 5, 3, -90);
  for (const [cx, cy] of [[10, 2], [12, 4], [12, 7], [10, 9]]) star5(x, cx, cy, 1, Math.atan2(5 - cy, 5 - cx) * 180 / Math.PI);
  return c;
}
function flagGeom() {
  const fw = Math.round(Math.min(ST.W * 0.3, 160)), fh = fw * 2 / 3;
  const px = Math.min(ST.W * 0.62, ST.W - fw - 14), top = ST.H * 0.165;
  return { fw, fh, px, top, bottom: gfx.sy(0) };
}
function drawFlagPole() {
  const ctx = ST.ctx;
  const g = flagGeom(), key = g.fw + 'x' + ST.DPR;
  if (CER.flagKey !== key) { CER.flag = bakeFlag(g.fw); CER.flagKey = key; }
  ctx.fillStyle = '#c9d1d8'; ctx.fillRect(g.px - 3, g.top, 5, g.bottom - g.top);
  ctx.fillStyle = '#eef2f5'; ctx.fillRect(g.px - 1.5, g.top, 1.5, g.bottom - g.top);
  ctx.fillStyle = '#e0b23a'; ctx.beginPath(); ctx.arc(g.px - 0.5, g.top - 4, 5, 0, 7); ctx.fill();
  if (CER.T < 3.4 && !CER.done) return;
  const y0 = gfx.sy(PODIUM[2].h) - g.fh - 6, fy = y0 + (g.top + 4 - y0) * CER.flagK;
  ctx.globalAlpha = CER.done ? 1 : clamp((CER.T - 3.4) / 0.3, 0, 1);
  ctx.drawImage(CER.flag, g.px + 2, fy, g.fw, g.fh);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(90,100,110,0.6)'; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(g.px + 2, g.top); ctx.lineTo(g.px + 2, fy); ctx.moveTo(g.px + 2, fy + g.fh); ctx.lineTo(g.px + 2, g.bottom); ctx.stroke();
}

function renderCeremony() {
  if (!gfx) return;
  const t0 = platform.now();
  const ctx = ST.ctx, W = ST.W, H = ST.H;
  const { sx, sy, baseS, bakeBg, BGL, txt } = gfx;
  ST.S = baseS() * 0.95;
  ST.cam.x = 0; ST.cam.y = 0.3 * H / ST.S;
  if (BGL.w !== W || BGL.h !== H || BGL.dpr !== ST.DPR || !BGL.sky) bakeBg();
  const hy = H * 0.62, top = hy - BGL.skyH;
  if (top > 0) { ctx.fillStyle = '#2f86dc'; ctx.fillRect(0, 0, W, top + 1); }
  ctx.drawImage(BGL.sky, 0, top, W, BGL.skyH);
  ctx.drawImage(BGL.sea, 0, hy, W, BGL.seaH);
  const gy = sy(0);
  if (SHOW_FLAG) drawFlagPole();
  ctx.fillStyle = '#efe4cf'; ctx.fillRect(0, gy, W, H - gy);
  ctx.fillStyle = '#d9ccb2'; ctx.fillRect(0, gy, W, 4);
  ctx.fillStyle = 'rgba(150,125,90,0.25)';
  for (let i = 1; i < 6; i++) { const y = gy + (H - gy) * i / 6; ctx.fillRect(0, y, W, 1.5); }
  for (const st of PODIUM) {
    const X0 = sx(st.x0), X1 = sx(st.x1), Y = sy(st.h);
    ctx.fillStyle = '#f7f9fb'; ctx.fillRect(X0, Y, X1 - X0, gy - Y);
    ctx.fillStyle = '#dfe6ed'; ctx.fillRect(X1 - 5, Y, 5, gy - Y);
    ctx.fillStyle = st.c; ctx.fillRect(X0, Y, X1 - X0, 6);
    txt(st.n, (X0 + X1) / 2, (Y + gy) / 2 + 3, Math.min(44, (gy - Y) * 0.55), st.c, false);
  }
  drawCerDiver(cerDiver(CER.T));
  if (CER.conf.length) {
    for (const p of CER.conf) {
      const w = p.w * Math.abs(Math.cos(p.ph));
      ctx.fillStyle = p.c;
      ctx.fillRect(p.x + Math.sin(p.ph * 0.7) * p.sw * 0.3 - w / 2, p.y, w + 0.5, p.h);
    }
  }
  for (const p of CER.fw) {
    ctx.globalAlpha = clamp(p.life / 0.6, 0, 1);
    ctx.fillStyle = p.c;
    ctx.fillRect(p.x - 1.6, p.y - 1.6, 3.2, 3.2);
  }
  ctx.globalAlpha = 1;
  const ta = clamp((CER.T - 4.4) / 0.6, 0, 1);
  if (ta > 0) {
    ctx.globalAlpha = ta;
    txt('恭喜通关！冠军', W / 2, H * 0.085, Math.min(34, W / 11), '#e8a400', true);
    txt('全部 30 关 · 共 ' + storage.totalStars() + ' / 150 颗星', W / 2, H * 0.14, Math.min(17, W / 22), '#0a4f86', true);
    ctx.globalAlpha = 1;
  }
  if (!CER.done && CER.T > 1.0) {
    ctx.globalAlpha = 0.7;
    txt('点击跳过', W - 44, H - 18, 12, '#5b6b78', false);
    ctx.globalAlpha = 1;
  }
  const dt = platform.now() - t0;
  CER.ms += dt; CER.msN++;
  ST.FPS.draw = +(CER.ms / CER.msN).toFixed(2);
}

function isDone() { return !!CER.done; }
function seek(t) {
  if (ST.state !== 'ceremony') startCeremony();
  const target = Math.max(0, t);
  if (target < CER.T) startCeremony();
  let guard = 0;
  while (CER.T < target && guard++ < 2000) updateCeremony(1 / 30);
  return CER.T;
}

module.exports = {
  CER, CER_END, setGfx, setHooks, startCeremony, endCeremony, skipCeremony,
  updateCeremony, renderCeremony, isDone, seek
};
