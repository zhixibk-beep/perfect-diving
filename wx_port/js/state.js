'use strict';
const ST = {
  cv: null,
  ctx: null,
  W: 0,
  H: 0,
  DPR: 1,
  S: 100,
  cam: { x: 0.6, y: 11, z: 1 },
  state: 'menu', // menu | levels | guide | daily | run | result | ceremony
  mode: 'play',
  lvIdx: 0,
  d: null,
  time: 0,
  afterT: 0,
  demoQ: null,
  autoPlay: false,
  popT: null,
  finger: null,
  fx: { p: [], r: [], b: [] },
  lastRes: null,
  lastDailyRes: null, // {sc100, best, improved, attempts, ok, reason}
  unlockedNew: false,
  firstChamp: false,
  menuDiver: null,
  settings: { music: true, sfx: true },
  settingsOpen: false,
  confirm: null, // {message, onYes, onNo}
  prog: null,
  DAILY: null,
  SHOW_FPS: false,
  FPS: { t0: 0, n: 0, fps: 0, ms: 0, draw: 0, drawAcc: 0, drawN: 0, byState: {} },
  last: 0,
  ENTRY_LOG: [],
  rafId: 0,
  drawErr: null,
  hits: [],
  scroll: { levels: 0, result: 0, guide: 0, daily: 0, menu: 0 },
  pointer: null
};
module.exports = ST;
