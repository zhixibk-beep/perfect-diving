'use strict';
const platform = require('./platform.js');
const Phys = require('./physics.js');
const ST = require('./state.js');
const { clamp, LEVELS } = Phys;

const SET_KEY = 'diving_v3_settings';
const SAVE_KEY = 'diving_v4_progress';
const OLD_SAVE_KEY = 'diving_v2_progress';
const DAILY_KEY = 'pd_daily_v1';

function loadSettings() {
  try {
    const raw = platform.getStorageSync(SET_KEY);
    const s = raw ? JSON.parse(raw) : null;
    if (s && typeof s.music === 'boolean') return { music: !!s.music, sfx: !!s.sfx };
  } catch (e) {}
  return { music: true, sfx: true };
}

function saveSettings() {
  try { platform.setStorageSync(SET_KEY, JSON.stringify(ST.settings)); } catch (e) {}
}

function cleanProg(s) {
  const o = { unlocked: 1, stars: {}, best: {} };
  if (!s || typeof s !== 'object') return o;
  o.unlocked = clamp(Math.floor(+s.unlocked) || 1, 1, 30);
  o.champ = s.champ === true;
  for (const k in (s.stars || {})) {
    const n = +k, v = +s.stars[k];
    if (n >= 1 && n <= 30 && v > 0) o.stars[n] = clamp(Math.round(v), 0, 5);
  }
  for (const k in (s.best || {})) {
    const n = +k, v = +s.best[k];
    if (n >= 1 && n <= 30 && isFinite(v)) o.best[n] = clamp(v, 0, 10);
  }
  return o;
}

function migrateV3(old) {
  const s = cleanProg(old), o = { unlocked: s.unlocked, stars: {}, best: {}, from: 'v3' };
  LEVELS.forEach(lv => {
    if (s.stars[lv.oldNo] != null) o.stars[lv.no] = s.stars[lv.oldNo];
    if (s.best[lv.oldNo] != null) o.best[lv.no] = s.best[lv.oldNo];
  });
  return o;
}

function load() {
  try {
    const raw = platform.getStorageSync(SAVE_KEY);
    const s = raw ? JSON.parse(raw) : null;
    if (s && s.unlocked) return cleanProg(s);
  } catch (e) {}
  try {
    const raw = platform.getStorageSync(OLD_SAVE_KEY);
    const old = raw ? JSON.parse(raw) : null;
    if (old && old.unlocked) {
      const m = migrateV3(old);
      try { platform.setStorageSync(SAVE_KEY, JSON.stringify(m)); } catch (e) {}
      return cleanProg(m);
    }
  } catch (e) {}
  return { unlocked: 1, stars: {}, best: {} };
}

function save() {
  try { platform.setStorageSync(SAVE_KEY, JSON.stringify(ST.prog)); } catch (e) {}
}

function totalStars() {
  let t = 0;
  for (const k in ST.prog.stars) t += ST.prog.stars[k];
  return t;
}

function init() {
  ST.settings = loadSettings();
  ST.prog = load();
}

module.exports = {
  SET_KEY, SAVE_KEY, OLD_SAVE_KEY, DAILY_KEY,
  loadSettings, saveSettings, cleanProg, migrateV3, load, save, totalStars, init
};
