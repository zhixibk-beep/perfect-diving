'use strict';
const ST = require('./state.js');
const platform = require('./platform.js');
const Phys = require('./physics.js');
const audio = require('./audio.js');
const storage = require('./storage.js');
const daily = require('./daily.js');
const ceremony = require('./ceremony.js');

function install(api) {
  const { LEVELS, solve, simulate, score, lowY, TUCK_DELAY } = Phys;
  const T = {
    ev: s => { throw new Error('__T.ev 已禁用'); },
    LEVELS,
    solve,
    simulate: (i, o) => {
      const lv = LEVELS[i];
      const dd = simulate(lv, o);
      const r = score(dd);
      return {
        sc: r.sc, stars: r.stars, label: r.label, color: r.color,
        angErr: +r.angErr.toFixed(1),
        openH: dd.openH == null ? null : +dd.openH.toFixed(2),
        viol: dd.maxViol, turns: +r.turns.toFixed(2),
        raw: r.raw, pts100: daily.pts100(r.raw),
        failed: !!r.failed, notOpen: !!r.notOpen, passed: !!r.passed
      };
    },
    state: () => ({
      state: ST.state, mode: ST.mode, phase: ST.d && ST.d.phase,
      rot: ST.d && ST.d.rot, airT: ST.d && ST.d.airT,
      entered: ST.d && ST.d.entered, viol: ST.d && ST.d.maxViol,
      lvIdx: ST.lvIdx, low: ST.d && ST.d.phase !== 'ready' ? lowY(ST.d) : null,
      lastRes: ST.lastRes && { sc: ST.lastRes.sc, stars: ST.lastRes.stars, label: ST.lastRes.label, passed: ST.lastRes.passed, color: ST.lastRes.color, raw: ST.lastRes.raw },
      lastDailyRes: ST.lastDailyRes && JSON.parse(JSON.stringify(ST.lastDailyRes)),
      unlockedNew: !!ST.unlockedNew, firstChamp: !!ST.firstChamp,
      daily: ST.DAILY && { date: ST.DAILY.date, idx: ST.DAILY.idx },
      champ: !!(ST.prog && ST.prog.champ),
      cer: ST.CER && { T: ST.CER.T, done: ST.CER.done, flagK: ST.CER.flagK },
      settingsOpen: !!ST.settingsOpen,
      drawErr: ST.drawErr || null,
      gear: (typeof platform !== 'undefined' && platform.gearLayout) ? platform.gearLayout() : null,
      cap: (typeof platform !== 'undefined' && platform.menuButtonRect) ? platform.menuButtonRect() : null,
      W: ST.W, H: ST.H
    }),
    audio: () => ({
      ctx: !!audio.AU.ctx, state: audio.AU.ctx && audio.AU.ctx.state,
      settings: Object.assign({}, ST.settings)
    }),
    prog: () => JSON.parse(JSON.stringify(ST.prog)),
    entryLog: () => JSON.parse(JSON.stringify(ST.ENTRY_LOG)),
    clips: () => ({ decoded: Object.keys(audio.AU.clips || {}), err: audio.AU.clipErr || null }),
    fps: () => ({
      fps: ST.FPS.fps, ms: ST.FPS.ms, draw: ST.FPS.draw,
      byState: JSON.parse(JSON.stringify(ST.FPS.byState)),
      note: 'browser/shim, not WeChat device'
    }),
    hits: () => ST.hits.map(h => ({ id: h.id, x: +h.x.toFixed(1), y: +h.y.toFixed(1), w: +h.w.toFixed(1), h: +h.h.toFixed(1) })),
    tap: id => {
      const h = ST.hits.find(x => x.id === id);
      if (h && h.onClick) { h.onClick(); return true; }
      return false;
    },
    startPlay: i => { api.startPlay(i == null ? undefined : i); return true; },
    startDemo: i => { api.startDemo(i == null ? 0 : i); return true; },
    autoPlay: i => api.autoPlay(i == null ? 0 : i),
    applySimulated: (i, opt) => {
      const r = api.applySimulated(i, opt);
      return r && { sc: r.sc, stars: r.stars, label: r.label, passed: r.passed, color: r.color, raw: r.raw };
    },
    clearAllWithSolver: () => {
      const out = [];
      ST.DAILY = null;
      for (let i = 0; i < 30; i++) {
        const r = api.applySimulated(i);
        out.push({ no: i + 1, sc: r.sc, stars: r.stars, passed: r.passed, label: r.label });
      }
      return { results: out, champ: !!ST.prog.champ, firstChamp: !!ST.firstChamp, cerDue: ST.cerDue, unlocked: ST.prog.unlocked };
    },
    applyDaily: opt => {
      if (!ST.DAILY) ST.DAILY = daily.dailyToday();
      const r = api.applySimulated(ST.DAILY.idx, opt);
      return {
        sc: r.sc, stars: r.stars, label: r.label, color: r.color, raw: r.raw,
        pts100: daily.pts100(r.raw),
        daily: ST.lastDailyRes && JSON.parse(JSON.stringify(ST.lastDailyRes))
      };
    },
    dailyLowOpt: () => {
      const D = ST.DAILY || daily.dailyToday();
      const lv = LEVELS[D.idx];
      return { tuckAt: TUCK_DELAY, openRot: 40 };
    },
    openDaily: force => { api.openDaily(!!force); return T.state(); },
    toMenu: () => { api.toMenu(); return true; },
    openLevels: () => { api.openLevels(); return true; },
    startCeremony: () => { ceremony.startCeremony(); return true; },
    seekCeremony: t => { ceremony.seek(t); return T.state(); },
    skipCeremony: () => { ceremony.skipCeremony(); return T.state(); },
    grantAllPerfect: () => {
      ST.prog.unlocked = 30; ST.prog.champ = true;
      for (let i = 1; i <= 30; i++) { ST.prog.stars[i] = 5; ST.prog.best[i] = 10; }
      storage.save();
      return T.prog();
    },
    setFps: v => { ST.SHOW_FPS = !!v; return ST.SHOW_FPS; },
    save: () => { storage.save(); return T.prog(); },
    reloadProg: () => { ST.prog = storage.load(); return T.prog(); },
    dailyBest: date => daily.myBest(date || daily.bjDate(daily.nowMs())),
    dailyToday: () => daily.dailyToday(),
    setNow: ms => daily.setNow(ms),
    resetFpsByState: () => { ST.FPS.byState = {}; return true; },
    skipDemo: () => {
      if (ST.state === 'run' && ST.mode === 'demo') {
        if (ST.DAILY) api.showDailyIntro(); else api.showGuide();
        return true;
      }
      return false;
    },
    flushCerDue: () => {
      if (ST.cerDue != null && ST.cerTok === ceremony.CER.tok) {
        ST.cerDue = null;
        ceremony.startCeremony();
        return true;
      }
      return false;
    }
  };
  const root = (typeof GameGlobal !== 'undefined') ? GameGlobal : (typeof globalThis !== 'undefined' ? globalThis : {});
  root.__T = T;
  if (typeof window !== 'undefined') window.__T = T;
  return T;
}

module.exports = { install };
