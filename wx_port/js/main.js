'use strict';
const platform = require('./platform.js');
const ST = require('./state.js');
const Phys = require('./physics.js');
const storage = require('./storage.js');
const audio = require('./audio.js');
const render = require('./render.js');
const input = require('./input.js');
const debug = require('./debug.js');
const ui = require('./ui.js');
const daily = require('./daily.js');
const ceremony = require('./ceremony.js');

const { LEVELS, newDiver, solve, simulate, tap, stepPrep, stepAir, score, TUCK_DELAY } = Phys;
const { audioInit, sfx, entryClip, AU, applySettings } = audio;

Phys.refs.getDaily = () => ST.DAILY;

function resetFx() {
  ST.fx = { p: [], r: [], b: [] };
  ST.popT = null;
  ST.afterT = 0;
  ST.finger = null;
}

function toMenu() {
  ST.DAILY = null;
  ST.state = 'menu';
  ST.d = null;
  ST.settingsOpen = false;
  ST.confirm = null;
  ST.cerDue = null;
  ST.menuDiver = ST.menuDiver || newDiver(LEVELS[9]);
  ST.cam.x = 0.8; ST.cam.y = 9.5; ST.S = render.baseS();
  try { applySettings(); } catch (e) {}
}

function openLevels() {
  ST.DAILY = null;
  ST.state = 'levels';
  ST.d = null;
  ST.cerDue = null;
  ST.scroll.levels = ST.scroll.levels || 0;
}

function showGuide() {
  ST.state = 'guide';
  ST.scroll.guide = 0;
}

function showDailyIntro() {
  const D = ST.DAILY || daily.dailyToday();
  ST.DAILY = D;
  ST.lvIdx = D.idx;
  const lv = LEVELS[D.idx];
  ST.d = newDiver(lv);
  resetFx();
  render.updateCam(0, true);
  ST.state = 'daily';
  ST.scroll.daily = 0;
}

function openDaily(forceDemo) {
  ST.DAILY = daily.dailyToday();
  ST.lvIdx = ST.DAILY.idx;
  const e = daily.myBest(ST.DAILY.date);
  if (forceDemo || !(e && e.seen)) {
    daily.markSeen(ST.DAILY.date);
    startDemo(ST.DAILY.idx);
  } else {
    showDailyIntro();
  }
}

function startDemo(i) {
  ST.lvIdx = i;
  const lv = LEVELS[i];
  const sol = solve(lv);
  resetFx();
  ST.d = newDiver(lv);
  ST.mode = 'demo';
  ST.state = 'run';
  ST.autoPlay = false;
  ST.demoDone = false;
  ST.cerDue = null;
  render.updateCam(0, true);
  ST.demoQ = { t: 0, sol: sol, jumped: false, tucked: false, opened: false, twisted: false, openT: null };
}

function startPlay(i) {
  if (ST.DAILY) {
    if (ST.DAILY.date !== daily.bjDate(daily.nowMs())) { openDaily(); return; }
    ST.lvIdx = ST.DAILY.idx;
  } else if (i != null) ST.lvIdx = i;
  const lv = LEVELS[ST.lvIdx];
  resetFx();
  ST.d = newDiver(lv);
  ST.mode = 'play';
  ST.state = 'run';
  ST.demoDone = false;
  ST.lastRes = null;
  ST.lastDailyRes = null;
  ST.unlockedNew = false;
  ST.firstChamp = false;
  ST.cerDue = null;
  render.updateCam(0, true);
  ST.demoQ = ST.autoPlay ? { t: 0, sol: solve(lv), jumped: false, tucked: false, opened: false, twisted: false, openT: null } : null;
}

function autoPlay(i) {
  ST.autoPlay = true;
  if (i != null && !ST.DAILY) ST.lvIdx = i;
  startPlay(i);
  return true;
}

function finishDaily(r) {
  const lv = ST.d.lv, date = ST.DAILY.date, sc100 = daily.pts100(r.raw), ts = daily.nowMs();
  ST.state = 'result';
  ST.lastRes = r;
  const res = daily.recordScore(date, sc100, ts);
  ST.lastDailyRes = {
    sc100: sc100, best: res.best, improved: res.improved,
    attempts: res.attempts, ok: res.ok, reason: res.reason
  };
  ST.scroll.result = 0;
  for (let i = 0; i < r.stars; i++) setTimeout(() => sfx('star', i), 250 + i * 160);
  setTimeout(() => sfx(r.passed ? 'pass' : 'fail', r.sc >= 10), 300 + Math.max(1, r.stars) * 160);
}

function finishDive() {
  const d = ST.d;
  if (ST.mode === 'demo') {
    if (ST.DAILY) showDailyIntro();
    else showGuide();
    return;
  }
  const r = score(d);
  ST.lastRes = r;
  if (ST.DAILY) { finishDaily(r); return; }
  const lv = d.lv;
  const prevStars = ST.prog.stars[lv.no] || 0;
  if (r.stars > prevStars) ST.prog.stars[lv.no] = r.stars;
  if (ST.prog.best[lv.no] == null || r.sc > ST.prog.best[lv.no]) ST.prog.best[lv.no] = r.sc;
  ST.unlockedNew = false;
  if (r.passed && lv.no >= ST.prog.unlocked && lv.no < 30) {
    ST.prog.unlocked = lv.no + 1;
    ST.unlockedNew = true;
  }
  ST.firstChamp = lv.no === 30 && r.passed && !ST.prog.champ;
  if (ST.firstChamp) ST.prog.champ = true;
  storage.save();
  ST.state = 'result';
  ST.scroll.result = 0;
  if (ST.firstChamp) {
    const tok = ++ceremony.CER.tok;
    ST.cerDue = ST.time + 2.8;
    ST.cerTok = tok;
  } else {
    ST.cerDue = null;
  }
  for (let i = 0; i < r.stars; i++) setTimeout(() => sfx('star', i), 250 + i * 160);
  setTimeout(() => sfx(r.passed ? 'pass' : 'fail', r.sc >= 10), 300 + Math.max(1, r.stars) * 160);
}

function applySimulated(i, opt) {
  if (i != null && !ST.DAILY) ST.lvIdx = i;
  const idx = ST.DAILY ? ST.DAILY.idx : ST.lvIdx;
  const lv = LEVELS[idx];
  const o = opt || solve(lv);
  ST.d = simulate(lv, { tuckAt: o.tuckAt != null ? o.tuckAt : TUCK_DELAY, openRot: o.openRot, twDelay: o.twDelay });
  ST.mode = 'play';
  ST.d._tJump = platform.now() - 2000;
  ST.d._tEnt = platform.now();
  finishDive();
  return ST.lastRes;
}

const TAP_TXT = { jump: '起跳！', tuck: '抱膝！', open: '打开！', twist: '转体！' };

function doTap(auto) {
  if (!ST.d || ST.state !== 'run') return;
  if (ST.mode === 'demo' && !auto) return;
  const r = tap(ST.d);
  if (r) {
    if (r === 'jump') ST.d._tJump = platform.now();
    (ST.d.tapLog || (ST.d.tapLog = [])).push({ k: r, airT: +ST.d.airT.toFixed(4), rot: +ST.d.rot.toFixed(2) });
    let t = TAP_TXT[r];
    if (r === 'tuck' && ST.d.lv.pos === 'B') t = '屈体！';
    if (r === 'jump') setTimeout(() => sfx('board'), 330);
    else if (r === 'tuck') sfx('whoosh', false);
    else if (r === 'open') sfx('whoosh', true);
    else if (r === 'twist') sfx('twist');
    ST.popT = { t: (auto ? '👆 点击：' : '') + t, life: 0.9 };
    ST.finger = { life: 0.5 };
  }
}

function onPointerStart(e) {
  audioInit();
  if (ST.state === 'ceremony' && !ceremony.isDone()) { ceremony.skipCeremony(); return; }
  ui.pointerDown(e);
}

function onPointerMove(e) { ui.pointerMove(e); }

function onPointerEnd(e) {
  if (ST.state === 'ceremony' && !ceremony.isDone()) return;
  if (ui.pointerUp(e)) return;
  if (ST.state === 'run') doTap(false);
}

function maybeAutoTap(rdt) {
  const d = ST.d, q = ST.demoQ;
  if (!d || !q) return;
  if (ST.mode !== 'demo' && !ST.autoPlay) return;
  const lv = d.lv;
  q.t += rdt;
  if (!q.jumped && q.t > 0.8) { q.jumped = true; doTap(true); }
  if (d.phase === 'air' && !q.tucked && d.airT >= TUCK_DELAY) { q.tucked = true; doTap(true); }
  if (d.phase === 'tuck' && !q.opened && d.rot >= q.sol.openRot) { q.opened = true; doTap(true); q.openT = d.airT; }
  if (lv.tw && d.phase === 'open' && !q.twisted && d.airT >= q.openT + 0.05) { q.twisted = true; doTap(true); }
}

function sampleFps(rdt) {
  const k = ST.state;
  const b = ST.FPS.byState[k] || (ST.FPS.byState[k] = { n: 0, acc: 0, fps: 0, min: 999, max: 0 });
  b.n++; b.acc += rdt;
  if (b.n >= 15 && b.acc > 0) {
    const fps = b.n / b.acc;
    b.fps = +fps.toFixed(1);
    if (fps < b.min) b.min = +fps.toFixed(1);
    if (fps > b.max) b.max = +fps.toFixed(1);
    b.n = 0; b.acc = 0;
  }
}

function reportDrawError(err) {
  if (ST.drawErr) return;
  ST.drawErr = String((err && err.stack) || err);
  try {
    platform.showModal({ title: '绘制出错', content: ST.drawErr.slice(0, 500), showCancel: false });
  } catch (e) {}
}

function paintDrawError() {
  if (!ST.ctx || !ST.drawErr) return;
  const ctx = ST.ctx;
  ctx.save();
  ctx.setTransform(ST.DPR || 1, 0, 0, ST.DPR || 1, 0, 0);
  const w = Math.min(ST.W - 16, 360);
  ctx.fillStyle = 'rgba(120,0,0,0.88)';
  ctx.fillRect(8, 8, w, 72);
  ctx.fillStyle = '#fff';
  ctx.font = '12px monospace';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const msg = ST.drawErr;
  ctx.fillText(msg.slice(0, 48), 14, 14);
  ctx.fillText(msg.slice(48, 96), 14, 30);
  ctx.fillText(msg.slice(96, 144), 14, 46);
  ctx.restore();
}

function loop(now) {
  try {
  const rdt = Math.min(0.05, (now - ST.last) / 1000);
  ST.last = now;
  ST.time += rdt;
  if (ST.popT) ST.popT.life -= rdt;
  if (ST.finger) ST.finger.life -= rdt;
  if (ST.cerDue != null && ST.state === 'result' && ST.time >= ST.cerDue && ST.cerTok === ceremony.CER.tok) {
    ST.cerDue = null;
    ceremony.startCeremony();
  }
  if (ST.state === 'run' && ST.d) {
    const d = ST.d, lv = d.lv;
    maybeAutoTap(rdt);
    if (d.phase === 'prep') stepPrep(d, rdt);
    else if (d.phase !== 'ready') {
      let gdt = rdt * lv.ts;
      const h = 1 / 480;
      while (gdt > 1e-9) {
        const s = Math.min(h, gdt);
        const was = d.entered;
        if ((ST.mode === 'demo' || ST.autoPlay) && ST.demoQ) {
          if (d.phase === 'air' && !ST.demoQ.tucked && d.airT >= TUCK_DELAY) { ST.demoQ.tucked = true; doTap(true); }
          if (d.phase === 'tuck' && !ST.demoQ.opened && d.rot >= ST.demoQ.sol.openRot) { ST.demoQ.opened = true; doTap(true); ST.demoQ.openT = d.airT; }
        }
        stepAir(d, s);
        gdt -= s;
        if (!was && d.entered) {
          render.spawnSplash();
          ST.afterT = 0;
          d._tEnt = platform.now();
          const ec = entryClip(d);
          const willPlay = !!(AU.ctx && ST.settings.sfx && AU.ctx.state === 'running');
          ST.ENTRY_LOG.push({
            no: lv.no, code: lv.code, mode: ST.mode, clip: ec,
            angErr: +Math.abs(Phys.wrap180(d.entry.rot - lv.target)).toFixed(1),
            goodAng: +audio.goodAng(lv).toFixed(1),
            sfxOn: ST.settings.sfx, played: willPlay,
            decoded: !!(AU.clips && AU.clips[ec])
          });
          AU.lastPlayed = null;
          sfx('entry', ec);
          ST.ENTRY_LOG[ST.ENTRY_LOG.length - 1].result = AU.lastPlayed;
        }
      }
      if (d.entered) { ST.afterT += rdt; if (ST.afterT > 1.6) finishDive(); }
    }
    render.updateCam(rdt, false);
  }
  if (ST.state === 'ceremony') ceremony.updateCeremony(rdt);
  render.updateFx(rdt * 0.9);
  render.render();
  sampleFps(rdt);
  ST.FPS.n++;
  const now2 = platform.now();
  if (now2 - ST.FPS.t0 >= 500) {
    ST.FPS.ms = +((now2 - ST.FPS.t0) / ST.FPS.n).toFixed(2);
    ST.FPS.fps = +(1000 / ST.FPS.ms).toFixed(1);
    ST.FPS.t0 = now2; ST.FPS.n = 0; ST.FPS.drawAcc = 0; ST.FPS.drawN = 0;
  }
  if (ST.SHOW_FPS && ST.ctx) {
    const ctx = ST.ctx;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const fy = ST.H - 60;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(8, fy, 210, 52);
    ctx.fillStyle = '#0f0';
    ctx.font = 'bold 14px monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(ST.FPS.fps + ' FPS', 14, fy + 4);
    ctx.fillStyle = '#cff';
    ctx.font = '12px monospace';
    ctx.fillText(ST.FPS.ms + ' ms  draw ' + ST.FPS.draw, 14, fy + 22);
    ctx.fillStyle = '#fc6';
    ctx.fillText('shim/browser, not WeChat', 14, fy + 36);
    ctx.restore();
  }
  } catch (err) {
    reportDrawError(err);
    try { paintDrawError(); } catch (e) {}
  }
  ST.rafId = platform.requestFrame(ST.cv, loop);
}

function boot(opts) {
  opts = opts || {};
  platform.enableShare();
  storage.init();
  const cv = platform.createCanvas();
  ST.cv = cv;
  ST.ctx = cv.getContext('2d');
  ST.SHOW_FPS = !!opts.showFps;
  ST.FPS.t0 = platform.now();
  ST.last = platform.now();
  ST.state = 'menu';
  render.resize();
  platform.onWindowResize(() => { render.resize(); });
  ST.menuDiver = newDiver(LEVELS[9]);
  ST.cam.x = 0.8; ST.cam.y = 9.5; ST.S = render.baseS();
  audio.bindLifecycle();
  ui.setHooks({
    openLevels: openLevels,
    openDaily: openDaily,
    toMenu: toMenu,
    startDemo: startDemo,
    startPlay: startPlay,
    startCeremony: ceremony.startCeremony,
    audioInit: audioInit,
    applySettings: applySettings,
    sfx: sfx
  });
  ceremony.setHooks({ toMenu: toMenu });
  input.bind({ start: onPointerStart, move: onPointerMove, end: onPointerEnd });
  debug.install({
    startDemo: startDemo, startPlay: startPlay, autoPlay: autoPlay,
    doTap: doTap, finishDive: finishDive, applySimulated: applySimulated,
    toMenu: toMenu, openLevels: openLevels, openDaily: openDaily,
    showGuide: showGuide, showDailyIntro: showDailyIntro,
    startCeremony: ceremony.startCeremony
  });
  platform.requestFrame(ST.cv, loop);
  return ST;
}

module.exports = {
  boot, startDemo, startPlay, autoPlay, doTap, finishDive,
  toMenu, openLevels, openDaily, applySimulated
};
