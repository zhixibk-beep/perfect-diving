'use strict';
// 每日挑战（单机）：北京时间选题，第 11–30 关，前 3 天不重复，只记本地最佳。无排行榜。
const platform = require('./platform.js');
const Phys = require('./physics.js');
const storage = require('./storage.js');
const { clamp, LEVELS } = Phys;

const DAY_MS = 864e5, BJ_OFF = 8 * 3600e3;
let NOW_OFF = 0;
const nowMs = () => Date.now() + NOW_OFF;
const p2 = n => String(n).padStart(2, '0');

function bjDate(ms) {
  const t = new Date(ms + BJ_OFF);
  return t.getUTCFullYear() + '-' + p2(t.getUTCMonth() + 1) + '-' + p2(t.getUTCDate());
}
function bjHM(ms) {
  const t = new Date(ms + BJ_OFF);
  return p2(t.getUTCHours()) + ':' + p2(t.getUTCMinutes());
}
function bjDayStart(date) {
  const a = date.split('-').map(Number);
  return Date.UTC(a[0], a[1] - 1, a[2]) - BJ_OFF;
}
function bjNextMidnight(ms) {
  return (Math.floor((ms + BJ_OFF) / DAY_MS) + 1) * DAY_MS - BJ_OFF;
}
function bjDateCN(date) {
  const a = date.split('-').map(Number);
  return a[1] + '月' + a[2] + '日 周' + '日一二三四五六'[new Date(Date.UTC(a[0], a[1] - 1, a[2])).getUTCDay()];
}
function hms(ms) {
  ms = Math.max(0, ms);
  const s = Math.floor(ms / 1000);
  return p2(Math.floor(s / 3600)) + ':' + p2(Math.floor(s / 60) % 60) + ':' + p2(s % 60);
}
function hash32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16;
  return h >>> 0;
}

const DAILY_FROM = 10;
const DAILY_EPOCH = '2026-01-01';
const dailyMemo = new Map();

function dailyRaw(date, k) {
  return DAILY_FROM + hash32('PerfectDiving|daily|' + date + (k ? '|' + k : '')) % (LEVELS.length - DAILY_FROM);
}
function dailyPick(date) {
  if (dailyMemo.has(date)) return dailyMemo.get(date);
  if (date <= DAILY_EPOCH) return dailyRaw(date, 0);
  let t = bjDayStart(DAILY_EPOCH);
  const end = bjDayStart(date), hist = [];
  let d = DAILY_EPOCH, v = dailyRaw(d, 0);
  for (;;) {
    hist.push(v); dailyMemo.set(d, v);
    if (d === date) return v;
    t += DAY_MS; d = bjDate(t);
    if (dailyMemo.has(d)) { v = dailyMemo.get(d); continue; }
    const recent = hist.slice(-3); let k = 0;
    v = dailyRaw(d, 0);
    while (recent.includes(v) && k < 50) { k++; v = dailyRaw(d, k); }
  }
}
function dailyDiff(lv) { return Math.min(5, Math.ceil(lv.no / 6)); }
function pts100(raw) { return Math.round(clamp(raw, 0, 10) * 100) / 10; }
const fmt1 = v => (Math.round(v * 10) / 10).toFixed(1);

function dLoad() {
  try {
    const raw = platform.getStorageSync(storage.DAILY_KEY);
    const o = raw ? JSON.parse(raw) : null;
    if (o && typeof o === 'object' && !Array.isArray(o)) return o;
  } catch (e) {}
  return {};
}
function dSave(o) {
  const ks = Object.keys(o).filter(k => /^\d{4}-\d\d-\d\d$/.test(k)).sort();
  while (ks.length > 30) delete o[ks.shift()];
  try { platform.setStorageSync(storage.DAILY_KEY, JSON.stringify(o)); } catch (e) {}
}

function dailyToday() {
  const date = bjDate(nowMs());
  return { date, idx: dailyPick(date) };
}
function myBest(date) {
  const e = dLoad()[date];
  if (!e || e.best == null) return null;
  return { best: e.best, ts: e.ts, attempts: e.attempts || 0, seen: !!e.seen };
}
function markSeen(date) {
  const o = dLoad();
  const e = o[date] || {};
  e.seen = true;
  o[date] = e;
  dSave(o);
}
function recordScore(date, sc, ts) {
  if (!(sc >= 0 && sc <= 100)) {
    const me = myBest(date);
    return { ok: false, reason: 'score', best: me && me.best, attempts: (me && me.attempts) || 0, improved: false };
  }
  const today = bjDate(nowMs());
  if (date !== today) {
    const me = myBest(date);
    return { ok: false, reason: 'date', best: me && me.best, attempts: (me && me.attempts) || 0, improved: false };
  }
  const o = dLoad();
  const e = o[date] || { seen: true };
  const improved = e.best == null || sc > e.best;
  if (e.best == null || sc > e.best) { e.best = sc; e.ts = ts; }
  e.attempts = (e.attempts || 0) + 1;
  e.seen = true;
  o[date] = e;
  dSave(o);
  return { ok: true, best: e.best, ts: e.ts, improved, attempts: e.attempts };
}
function countdownText() { return hms(bjNextMidnight(nowMs()) - nowMs()); }
function setNow(ms) { NOW_OFF = ms == null ? 0 : ms - Date.now(); return bjDate(nowMs()); }

module.exports = {
  nowMs, setNow, bjDate, bjHM, bjDateCN, bjNextMidnight, hms,
  dailyPick, dailyDiff, dailyToday, pts100, fmt1,
  dLoad, dSave, myBest, markSeen, recordScore, countdownText, DAILY_FROM
};
