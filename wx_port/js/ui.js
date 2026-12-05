'use strict';
const ST = require('./state.js');
const platform = require('./platform.js');
const Phys = require('./physics.js');
const storage = require('./storage.js');
const daily = require('./daily.js');
const { clamp, LEVELS, TW_N, posWord, solve } = Phys;

const FONT = '-apple-system,"PingFang SC","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
function font(bold, size) { return (bold ? 'bold ' : '') + size + 'px ' + FONT; }

let hooks = {};
function setHooks(h) { hooks = h || {}; }

function compact() { return ST.H < 700; }
function clickSfx() { if (hooks.sfx) hooks.sfx('click'); }

function rr(ctx, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function hit(id, x, y, w, h, onClick, clip) {
  ST.hits.push({ id: id, x: x, y: y, w: w, h: h, onClick: onClick, clip: clip || null });
}

function inClip(h, x, y) {
  if (!h.clip) return true;
  const c = h.clip;
  return x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h;
}

function hitAt(x, y) {
  for (let i = ST.hits.length - 1; i >= 0; i--) {
    const h = ST.hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h && inClip(h, x, y)) return h;
  }
  return null;
}

function touchXY(e) {
  const t = (e.changedTouches && e.changedTouches[0]) || (e.touches && e.touches[0]) || e;
  return { x: t.clientX, y: t.clientY };
}

function scrollKey() {
  if (ST.settingsOpen) return 'settings';
  if (ST.confirm) return 'confirm';
  if (ST.state === 'levels') return 'levels';
  if (ST.state === 'guide') return 'guide';
  if (ST.state === 'daily') return 'daily';
  if (ST.state === 'result') return 'result';
  if (ST.state === 'menu') return 'menu';
  return null;
}

function isUiHit(h) {
  if (ST.settingsOpen || ST.confirm) return true;
  return !!(h && (h.id === 'gear' || (typeof h.id === 'string' && h.id.indexOf('set-') === 0) || (typeof h.id === 'string' && h.id.indexOf('sw-') === 0)));
}

function pointerDown(e) {
  const p = touchXY(e);
  const h = hitAt(p.x, p.y);
  const consume = isUiHit(h);
  const key = consume ? null : scrollKey();
  ST.pointer = {
    x: p.x, y: p.y, sx: p.x, sy: p.y,
    scrolling: false,
    key: key,
    startScroll: key ? (ST.scroll[key] || 0) : 0,
    uiHit: consume
  };
  return consume || (ST.state !== 'run' && ST.state !== 'ceremony');
}

function pointerMove(e) {
  const ptr = ST.pointer;
  if (!ptr) return false;
  const p = touchXY(e);
  ptr.x = p.x; ptr.y = p.y;
  if (ptr.key && Math.abs(p.y - ptr.sy) > 8) {
    ptr.scrolling = true;
    const max = ST.scrollMax && ST.scrollMax[ptr.key] || 0;
    ST.scroll[ptr.key] = clamp(ptr.startScroll - (p.y - ptr.sy), 0, max);
  }
  return ptr.scrolling;
}

function pointerUp(e) {
  const ptr = ST.pointer;
  ST.pointer = null;
  if (!ptr) return false;
  const p = touchXY(e);
  if (ptr.scrolling) return true;
  if (ST.state === 'ceremony' && !(ST.CER && ST.CER.done)) return false;
  const h = hitAt(p.x, p.y);
  // 设置打开时：点控件生效，点空白关闭设置，绝不触发跳水
  if (ST.settingsOpen || ST.confirm) {
    if (h && h.onClick) { h.onClick(); return true; }
    if (ST.settingsOpen && !ST.confirm) ST.settingsOpen = false;
    return true;
  }
  // 点中齿轮（按下或抬起）只开设置，不触发跳水点击
  if (ptr.uiHit || (h && h.id === 'gear')) {
    if (h && h.onClick) h.onClick();
    else if (ptr.uiHit) {
      ST.settingsOpen = true;
      if (hooks.audioInit) hooks.audioInit();
    }
    return true;
  }
  if (ST.state === 'run') return false;
  if (h && h.onClick) { h.onClick(); return true; }
  return ST.state !== 'run';
}

function drawStars(ctx, cx, y, n, size, gap) {
  size = size || 22;
  gap = gap == null ? size * 0.85 : gap;
  ctx.font = font(true, size);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const total = gap * 4;
  const x0 = cx - total / 2;
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < n ? '#f5b301' : '#d3dde4';
    ctx.fillText('★', x0 + i * gap, y);
  }
}

function pillCode(ctx, text, x, y, fs) {
  fs = fs || 15;
  ctx.font = font(true, fs);
  const tw = ctx.measureText(text).width;
  const w = tw + 20, h = fs + 8;
  ctx.fillStyle = '#0a6fb0';
  rr(ctx, x - w / 2, y - h / 2, w, h, 8); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  return h;
}

function drawBtn(ctx, id, x, y, w, h, label, kind, onClick, clip) {
  kind = kind || 'orange';
  const g = ctx.createLinearGradient(x, y, x, y + h);
  if (kind === 'blue') { g.addColorStop(0, '#5bb8ef'); g.addColorStop(1, '#0a8fd8'); ctx.shadowColor = '#066aa3'; }
  else if (kind === 'daily') { g.addColorStop(0, '#8a7cff'); g.addColorStop(1, '#5a4be0'); ctx.shadowColor = '#3b2fb3'; }
  else { g.addColorStop(0, '#ffb340'); g.addColorStop(1, '#ff7a1a'); ctx.shadowColor = '#c85a0a'; }
  ctx.save();
  ctx.shadowOffsetY = 4; ctx.shadowBlur = 0;
  ctx.fillStyle = g;
  rr(ctx, x, y, w, h, h / 2); ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff';
  ctx.font = font(true, kind === 'sm' || h <= 36 ? (compact() ? 13 : 14) : (compact() ? 16 : 18));
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 - 1);
  hit(id, x, y, w, h, function () { clickSfx(); onClick && onClick(); }, clip);
}

function wrapText(ctx, text, maxW) {
  const lines = [];
  String(text).split('\n').forEach(para => {
    let line = '';
    for (const ch of para) {
      const t = line + ch;
      if (ctx.measureText(t).width > maxW && line) { lines.push(line); line = ch; }
      else line = t;
    }
    lines.push(line);
  });
  return lines;
}

function howLines(lv) {
  const sol = solve(lv);
  const posN = posWord(lv.pos) + (lv.pos === 'D' ? '（自由式翻腾段用抱膝）' : '');
  const lines = [
    ['1', '点击屏幕：起跳'],
    ['2', '起跳后马上点击：' + posN + '，开始快速翻腾'],
    ['3', '右侧周数到约 ' + sol.openTurns.toFixed(1) + ' 周（离水约 ' + Math.max(0.5, sol.openH).toFixed(1) + ' 米）时点击：打开身体']
  ];
  if (lv.tw) lines.push(['4', '打开后立刻点击：' + TW_N[lv.tw] + '，要在入水前转完']);
  return lines;
}

function homeHow() {
  return [
    ['1', '点一下：起跳'],
    ['2', '再点一下：抱膝 / 屈体，快速翻腾'],
    ['3', '再点一下：打开身体，转速变慢，垂直入水'],
    ['4', '高级关卡：打开后再点一下 转体']
  ];
}

function drawHowBox(ctx, x, y, w, steps, foot, fs) {
  fs = fs || (compact() ? 12.5 : 14.5);
  ctx.font = font(false, fs);
  const lh = fs * 1.65;
  const pad = 10;
  let textH = 0;
  const wrapped = steps.map(s => {
    const lines = wrapText(ctx, s[1], w - pad * 2 - 22);
    textH += lines.length * lh;
    return { n: s[0], lines: lines };
  });
  if (foot) {
    ctx.font = font(false, fs - 1);
    const fl = wrapText(ctx, foot, w - pad * 2);
    textH += 6 + fl.length * (fs - 1) * 1.5;
    wrapped._foot = fl;
  }
  const h = pad * 2 + textH;
  ctx.fillStyle = '#eef7fd';
  rr(ctx, x, y, w, h, 12); ctx.fill();
  let cy = y + pad + lh * 0.45;
  wrapped.forEach(s => {
    const ny = cy + (s.lines.length - 1) * lh * 0.5;
    ctx.fillStyle = '#0a6fb0';
    ctx.beginPath(); ctx.arc(x + pad + 8, ny, 8, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.font = font(true, 11);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(s.n, x + pad + 8, ny + 0.5);
    ctx.fillStyle = '#16324a';
    ctx.font = font(false, fs);
    ctx.textAlign = 'left';
    s.lines.forEach((ln, i) => {
      // emphasize keywords already baked into the string; highlight 起跳 etc by leaving as-is
      ctx.fillText(ln, x + pad + 22, cy + i * lh);
    });
    cy += s.lines.length * lh;
  });
  if (wrapped._foot) {
    cy += 4;
    ctx.fillStyle = '#5b7890';
    ctx.font = font(false, fs - 1);
    ctx.textAlign = 'left';
    wrapped._foot.forEach((ln, i) => ctx.fillText(ln, x + pad, cy + i * (fs - 1) * 1.5));
  }
  return h;
}

function drawCard(ctx, x, y, w, h) {
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 24; ctx.shadowOffsetY = 8;
  ctx.fillStyle = 'rgba(255,255,255,0.97)';
  rr(ctx, x, y, w, h, 20); ctx.fill();
  ctx.restore();
}

function cardBox() {
  const ins = platform.inset();
  const top = ins.top + (compact() ? 6 : 10);
  const bot = ins.bottom + (compact() ? 8 : 12);
  const w = Math.min(ST.W * 0.92, 430);
  const x = (ST.W - w) / 2;
  const maxH = ST.H - top - bot;
  return { x: x, y: top, w: w, h: maxH, top: top, bot: bot, pad: compact() ? 12 : 16 };
}

function beginScrollCard(ctx, box, key, contentH) {
  const max = Math.max(0, contentH - box.h + 8);
  ST.scrollMax = ST.scrollMax || {};
  ST.scrollMax[key] = max;
  ST.scroll[key] = clamp(ST.scroll[key] || 0, 0, max);
  drawCard(ctx, box.x, box.y, box.w, box.h);
  ctx.save();
  rr(ctx, box.x, box.y, box.w, box.h, 20);
  ctx.clip();
  ctx.translate(0, -ST.scroll[key]);
  return { clip: { x: box.x, y: box.y, w: box.w, h: box.h }, y0: box.y + box.pad, innerW: box.w - box.pad * 2, x0: box.x + box.pad };
}

function endScrollCard(ctx) { ctx.restore(); }

function paintGearIcon(ctx, cx, cy, r, fill, hole) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = fill;
  const teeth = 8;
  const inner = r * 0.62;
  const toothW = r * 0.36;
  ctx.beginPath();
  ctx.arc(0, 0, inner, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < teeth; i++) {
    ctx.save();
    ctx.rotate(i * Math.PI * 2 / teeth);
    rr(ctx, -toothW / 2, -r, toothW, r - inner * 0.3, Math.min(2.4, toothW * 0.28));
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = hole;
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.28, 0, 7);
  ctx.fill();
  ctx.restore();
}

function drawGear(ctx) {
  // 颁奖动画进行中不显示，避免挡住演出；结束后再显示
  if (ST.state === 'ceremony' && !(ST.CER && ST.CER.done)) return;
  const g = platform.gearLayout();
  const x = g.x, y = g.y, w = g.w, h = g.h;
  const rad = Math.round(Math.min(w, h) * 0.28);
  // 浅色实心底 + 细描边，深色矢量齿轮（不用浅色 emoji）
  ctx.fillStyle = 'rgba(22,50,74,0.18)';
  rr(ctx, x + 1, y + 2, w, h, rad);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  rr(ctx, x, y, w, h, rad);
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = '#b7c4ce';
  ctx.stroke();
  paintGearIcon(ctx, x + w / 2, y + h / 2, Math.min(w, h) * 0.32, '#16324a', '#ffffff');
  const ht = g.hit || g;
  hit('gear', ht.x, ht.y, ht.w, ht.h, function () {
    ST.settingsOpen = true;
    if (hooks.audioInit) hooks.audioInit();
  });
}

function drawSwitch(ctx, id, x, y, on, onToggle) {
  const w = 56, h = 32;
  ctx.fillStyle = on ? '#0aa35a' : '#c9d6df';
  rr(ctx, x, y, w, h, 16); ctx.fill();
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.arc(on ? x + 43 : x + 16, y + 16, 13, 0, 7); ctx.fill();
  hit(id, x, y, w, h, onToggle);
}

function drawSettings(ctx) {
  ctx.fillStyle = 'rgba(4,28,48,0.45)';
  ctx.fillRect(0, 0, ST.W, ST.H);
  const w = Math.min(ST.W * 0.88, 360);
  const h = compact() ? 300 : 312;
  const x = (ST.W - w) / 2, y = (ST.H - h) / 2;
  drawCard(ctx, x, y, w, h);
  const cx = x + w / 2;
  ctx.fillStyle = '#16324a';
  ctx.font = font(true, 22);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('设置', cx, y + 36);
  const rows = [
    { id: 'sw-music', icon: '🎵', title: '背景音乐', sub: '轻松循环的背景旋律', on: !!ST.settings.music, tog: function () { ST.settings.music = !ST.settings.music; storage.saveSettings(); if (hooks.audioInit) hooks.audioInit(); if (hooks.applySettings) hooks.applySettings(); } },
    { id: 'sw-sfx', icon: '🔊', title: '音效', sub: '起跳、翻腾、入水、星星、按钮', on: !!ST.settings.sfx, tog: function () { ST.settings.sfx = !ST.settings.sfx; storage.saveSettings(); if (hooks.audioInit) hooks.audioInit(); if (hooks.applySettings) hooks.applySettings(); } }
  ];
  rows.forEach((r, i) => {
    const ry = y + 70 + i * 64;
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = font(true, 16);
    ctx.fillStyle = '#16324a';
    ctx.fillText(r.icon + ' ' + r.title, x + 20, ry);
    ctx.font = font(false, 12);
    ctx.fillStyle = '#5b7890';
    ctx.fillText(r.sub, x + 20, ry + 20);
    drawSwitch(ctx, r.id, x + w - 20 - 56, ry + 2, r.on, r.tog);
  });
  ctx.fillStyle = '#5b7890';
  ctx.font = font(false, 13);
  ctx.textAlign = 'center';
  const note = '可随时开关。跳水时点齿轮打开设置，点其他地方仍是起跳或翻腾。若没有声音，点一下屏幕后再试。';
  wrapText(ctx, note, w - 40).forEach((ln, i) => ctx.fillText(ln, cx, y + h - 118 + i * 18));
  drawBtn(ctx, 'set-close', cx - 70, y + h - 52, 140, 40, '完成', 'orange', function () { ST.settingsOpen = false; });
}

function drawConfirm(ctx) {
  const c = ST.confirm;
  if (!c) return;
  ctx.fillStyle = 'rgba(4,28,48,0.5)';
  ctx.fillRect(0, 0, ST.W, ST.H);
  const w = Math.min(ST.W * 0.86, 340), h = 180;
  const x = (ST.W - w) / 2, y = (ST.H - h) / 2;
  drawCard(ctx, x, y, w, h);
  ctx.fillStyle = '#16324a';
  ctx.font = font(true, 16);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const lines = wrapText(ctx, c.message || '确定？', w - 36);
  lines.forEach((ln, i) => ctx.fillText(ln, x + w / 2, y + 50 + i * 22));
  const bw = 110, bh = 40, gap = 12;
  const bx = x + w / 2 - (bw * 2 + gap) / 2;
  drawBtn(ctx, 'confirm-no', bx, y + h - 58, bw, bh, '取消', 'blue', function () {
    const fn = c.onNo; ST.confirm = null; if (fn) fn();
  });
  drawBtn(ctx, 'confirm-yes', bx + bw + gap, y + h - 58, bw, bh, '确定', 'orange', function () {
    const fn = c.onYes; ST.confirm = null; if (fn) fn();
  });
}

function drawMenu(ctx) {
  const box = cardBox();
  const key = 'menu';
  // measure roughly then draw; use generous contentH
  const contentH = compact() ? 560 : 620;
  const sc = beginScrollCard(ctx, box, key, contentH);
  const cx = box.x + box.w / 2;
  let y = sc.y0 + 8;
  ctx.fillStyle = '#16324a';
  ctx.font = font(true, compact() ? 30 : 36);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('完美跳水', cx, y + 8);
  y += compact() ? 32 : 40;
  ctx.font = font(false, compact() ? 13 : 14);
  ctx.fillStyle = '#5b7890';
  ctx.fillText('30 关 · 只用点击 · 比完成度', cx, y);
  y += compact() ? 16 : 20;
  const foot = '每关满分 10 分：6 分过关（3 星），8 分良好（4 星），10 分完美（5 星）。过关才能解锁下一关。每关开始前会先看一遍示范。';
  const hh = drawHowBox(ctx, sc.x0, y, sc.innerW, homeHow(), foot, compact() ? 12 : 14);
  y += hh + (compact() ? 10 : 14);
  const bw = Math.min(200, sc.innerW);
  drawBtn(ctx, 'btnStart', cx - bw / 2, y, bw, compact() ? 42 : 46, '开始闯关', 'orange', function () { hooks.openLevels && hooks.openLevels(); }, sc.clip);
  y += compact() ? 54 : 60;
  drawBtn(ctx, 'btnDaily', cx - bw / 2, y, bw, compact() ? 42 : 46, '📅 每日挑战', 'daily', function () { hooks.openDaily && hooks.openDaily(); }, sc.clip);
  y += compact() ? 58 : 64;
  const t = daily.dailyToday(), lv = LEVELS[t.idx], me = daily.myBest(t.date);
  ctx.font = font(false, compact() ? 12.5 : 13.5);
  ctx.fillStyle = '#16324a';
  ctx.textAlign = 'center';
  ctx.fillText('今日 ' + lv.code + ' ' + lv.cn + (me ? ' · 我的最佳 ' + daily.fmt1(me.best) : ''), cx, y);
  y += 20;
  ctx.fillStyle = '#7a8fa1';
  ctx.fillText('每天 0 点换题 · 还剩 ' + daily.countdownText(), cx, y);
  y += 24;
  const info = '已解锁 ' + ST.prog.unlocked + ' / 30 关 · 共 ' + storage.totalStars() + ' 颗星' + (ST.prog.champ ? ' · 🏆 已通关' : '');
  ctx.fillStyle = '#5b7890';
  ctx.font = font(false, 13);
  ctx.fillText(info, cx, y);
  y += 16;
  if (ST.prog.champ) {
    y += 8;
    drawBtn(ctx, 'btnCer', cx - 90, y, 180, 40, '🏆 颁奖仪式', 'blue', function () { hooks.startCeremony && hooks.startCeremony(); }, sc.clip);
    y += 48;
  }
  y += box.pad;
  ST.scrollMax[key] = Math.max(0, (y - box.y) - box.h + ST.scroll[key]);
  endScrollCard(ctx);
}

function drawLevels(ctx) {
  const box = cardBox();
  const cols = 5;
  const gap = compact() ? 6 : 8;
  const cellW = (box.w - box.pad * 2 - gap * (cols - 1)) / cols;
  const cellH = compact() ? 56 : 70;
  const rows = Math.ceil(LEVELS.length / cols);
  const head = compact() ? 120 : 140;
  const contentH = head + rows * (cellH + gap) + 150;
  const sc = beginScrollCard(ctx, box, 'levels', contentH);
  const cx = box.x + box.w / 2;
  let y = sc.y0;
  ctx.fillStyle = '#16324a';
  ctx.font = font(true, compact() ? 22 : 24);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('选择关卡', cx, y + 4);
  y += 26;
  ctx.font = font(false, 13);
  ctx.fillStyle = '#5b7890';
  ctx.fillText('已解锁 ' + ST.prog.unlocked + ' / 30 · 共 ' + storage.totalStars() + ' / 150 颗星', cx, y);
  y += 16;
  drawBtn(ctx, 'btnDailyLv', sc.x0, y, sc.innerW, 36, '📅 每日挑战（全部动作都能玩）', 'daily', function () { hooks.openDaily && hooks.openDaily(); }, sc.clip);
  y += 48;
  LEVELS.forEach((lv, i) => {
    const col = i % cols, row = Math.floor(i / cols);
    const x = sc.x0 + col * (cellW + gap);
    const cy = y + row * (cellH + gap);
    const locked = lv.no > ST.prog.unlocked;
    const cur = lv.no === ST.prog.unlocked;
    if (locked) ctx.fillStyle = '#e3e8ec';
    else {
      const g = ctx.createLinearGradient(x, cy, x, cy + cellH);
      g.addColorStop(0, '#e9f5fc'); g.addColorStop(1, '#cfe8f7');
      ctx.fillStyle = g;
    }
    rr(ctx, x, cy, cellW, cellH, 12); ctx.fill();
    if (cur) { ctx.strokeStyle = '#ff7a1a'; ctx.lineWidth = 2; rr(ctx, x, cy, cellW, cellH, 12); ctx.stroke(); }
    ctx.font = font(true, 18);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = locked ? '#a9b6bf' : '#0a6fb0';
    ctx.fillText(locked ? '🔒' : String(lv.no), x + cellW / 2, cy + 14);
    if (!locked) drawStars(ctx, x + cellW / 2, cy + 30, ST.prog.stars[lv.no] || 0, 9, 8);
    ctx.font = font(true, 10);
    ctx.fillStyle = locked ? '#9fb0bc' : '#0a6fb0';
    ctx.fillText(lv.code, x + cellW / 2, cy + (locked ? 36 : 44));
    ctx.font = font(false, 9.5);
    ctx.fillStyle = '#5b7890';
    ctx.fillText(lv.h + '米', x + cellW / 2, cy + cellH - 10);
    if (!locked) {
      hit('lv-' + lv.no, x, cy, cellW, cellH, function () { clickSfx(); hooks.startDemo && hooks.startDemo(i); }, sc.clip);
    }
  });
  y += rows * (cellH + gap) + 10;
  const bw = Math.min(200, sc.innerW * 0.7);
  drawBtn(ctx, 'btnLvBack', cx - bw / 2, y, bw, 36, '返回首页', 'blue', function () { hooks.toMenu && hooks.toMenu(); }, sc.clip);
  y += 46;
  drawBtn(ctx, 'btnReset', cx - bw / 2, y, bw, 36, '重置进度', 'blue', function () {
    ST.confirm = {
      message: '确定要清除全部闯关进度吗？',
      onYes: function () {
        ST.prog = { unlocked: 1, stars: {}, best: {}, champ: false };
        storage.save();
        hooks.openLevels && hooks.openLevels();
      }
    };
  }, sc.clip);
  y += 46;
  if (ST.prog.champ) {
    drawBtn(ctx, 'btnCerLv', cx - bw / 2, y, bw, 36, '🏆 颁奖仪式', 'blue', function () { hooks.startCeremony && hooks.startCeremony(); }, sc.clip);
    y += 46;
  }
  ST.scrollMax.levels = Math.max(0, (y + box.pad - box.y) - box.h + (ST.scroll.levels || 0));
  endScrollCard(ctx);
}

function drawGuide(ctx) {
  const lv = LEVELS[ST.lvIdx];
  const box = cardBox();
  const sc = beginScrollCard(ctx, box, 'guide', compact() ? 560 : 620);
  const cx = box.x + box.w / 2;
  let y = sc.y0;
  ctx.fillStyle = '#5b7890';
  ctx.font = font(false, 13);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('第 ' + lv.no + ' 关 · ' + lv.h + ' 米跳台', cx, y);
  y += 22;
  pillCode(ctx, lv.code, cx, y, 16);
  y += 26;
  ctx.fillStyle = '#16324a';
  ctx.font = font(true, compact() ? 22 : 24);
  ctx.fillText(lv.cn, cx, y);
  y += 20;
  const hh = drawHowBox(ctx, sc.x0, y, sc.innerW, howLines(lv), null, compact() ? 12 : 14);
  y += hh + 10;
  ctx.fillStyle = '#5b7890';
  ctx.font = font(false, 13);
  const goals = '目标：翻腾 ' + lv.turns + ' 周后头朝下、身体垂直入水\n满分要求：入水角度偏差 ≤ ' + lv.tol + '°，打开高度 ≥ ' + lv.openIdeal + ' 米';
  wrapText(ctx, goals, sc.innerW).forEach((ln, i) => { ctx.fillText(ln, cx, y); y += 18; });
  y += 6;
  const best = ST.prog.best[lv.no] != null ? ST.prog.best[lv.no].toFixed(1) + ' 分' : '暂无';
  ctx.fillText('最好成绩：' + best, cx - 50, y);
  drawStars(ctx, cx + 70, y, ST.prog.stars[lv.no] || 0, 14, 14);
  y += 24;
  const bw = Math.min(200, sc.innerW);
  drawBtn(ctx, 'btnPlay', cx - bw / 2, y, bw, compact() ? 42 : 46, '开始挑战', 'orange', function () { hooks.startPlay && hooks.startPlay(); }, sc.clip);
  y += compact() ? 54 : 58;
  const smw = Math.min(130, (sc.innerW - 8) / 2);
  drawBtn(ctx, 'btnReplay', cx - smw - 4, y, smw, 36, '再看示范', 'blue', function () { hooks.startDemo && hooks.startDemo(ST.lvIdx); }, sc.clip);
  drawBtn(ctx, 'btnToLv', cx + 4, y, smw, 36, '关卡列表', 'blue', function () { hooks.openLevels && hooks.openLevels(); }, sc.clip);
  y += 50;
  ST.scrollMax.guide = Math.max(0, (y + box.pad - box.y) - box.h + (ST.scroll.guide || 0));
  endScrollCard(ctx);
}

function diffStars(ctx, n, x, y) {
  ctx.font = font(true, 14);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  let s = '';
  for (let i = 0; i < 5; i++) s += '★';
  // draw individually for color
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = i < n ? '#f5b301' : '#d3dde4';
    ctx.fillText('★', x + i * 14, y);
  }
}

function drawDailyTag(ctx, date, cx, y) {
  const t = '📅 每日挑战 · ' + daily.bjDateCN(date);
  ctx.font = font(true, 12.5);
  const tw = ctx.measureText(t).width + 24;
  ctx.fillStyle = '#eeecff';
  rr(ctx, cx - tw / 2, y - 12, tw, 24, 12); ctx.fill();
  ctx.fillStyle = '#4a3fd0';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(t, cx, y);
}

function drawStat(ctx, x, y, w, h, small, val, hi) {
  ctx.fillStyle = hi ? '#fff3e6' : '#f1f6fa';
  rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = font(false, 11.5);
  ctx.fillStyle = '#5b7890';
  ctx.fillText(small, x + w / 2, y + 14);
  ctx.font = font(true, 22);
  ctx.fillStyle = hi ? '#ff7a1a' : '#0a6fb0';
  ctx.fillText(val, x + w / 2, y + h - 18);
}

function drawDaily(ctx) {
  const D = ST.DAILY || daily.dailyToday();
  const lv = LEVELS[D.idx];
  const me = daily.myBest(D.date);
  const box = cardBox();
  const sc = beginScrollCard(ctx, box, 'daily', compact() ? 620 : 680);
  const cx = box.x + box.w / 2;
  let y = sc.y0 + 4;
  drawDailyTag(ctx, D.date, cx, y + 6);
  y += 32;
  pillCode(ctx, lv.code, cx, y, 16);
  y += 26;
  ctx.fillStyle = '#16324a';
  ctx.font = font(true, compact() ? 22 : 24);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(lv.cn, cx, y);
  y += 22;
  ctx.font = font(false, 13);
  ctx.fillStyle = '#5b7890';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const dx = sc.x0 + 4;
  ctx.fillText('难度', dx, y);
  diffStars(ctx, daily.dailyDiff(lv), dx + 32, y);
  ctx.fillStyle = '#5b7890';
  ctx.font = font(false, 13);
  ctx.fillText('· ' + lv.h + ' 米跳台 · 目标 ' + lv.turns + ' 周' + (lv.tw ? ' + ' + TW_N[lv.tw] : ''), dx + 32 + 5 * 14 + 4, y);
  y += 20;
  const hh = drawHowBox(ctx, sc.x0, y, sc.innerW, howLines(lv), null, compact() ? 12 : 14);
  y += hh + 8;
  ctx.fillStyle = '#5b7890';
  ctx.font = font(false, 13);
  ctx.textAlign = 'center';
  wrapText(ctx, '满分 100 分（与闯关同样评分，10 分制 ×10）· 不限次数，取今日最高分', sc.innerW).forEach(ln => { ctx.fillText(ln, cx, y); y += 18; });
  y += 4;
  const sw = (sc.innerW - 8) / 2, sh = 56;
  drawStat(ctx, sc.x0, y, sw, sh, '今日最佳', me ? daily.fmt1(me.best) : '—', true);
  drawStat(ctx, sc.x0 + sw + 8, y, sw, sh, '已挑战', (me ? me.attempts : 0) + ' 次', false);
  y += sh + 14;
  const bw = Math.min(200, sc.innerW);
  drawBtn(ctx, 'btnDPlay', cx - bw / 2, y, bw, compact() ? 42 : 46, '开始挑战', 'orange', function () { hooks.startPlay && hooks.startPlay(); }, sc.clip);
  y += compact() ? 54 : 58;
  const smw = Math.min(130, (sc.innerW - 8) / 2);
  drawBtn(ctx, 'btnDDemo', cx - smw - 4, y, smw, 36, '再看示范', 'blue', function () { hooks.startDemo && hooks.startDemo(D.idx); }, sc.clip);
  drawBtn(ctx, 'btnDBack', cx + 4, y, smw, 36, '返回首页', 'blue', function () { hooks.toMenu && hooks.toMenu(); }, sc.clip);
  y += 50;
  ctx.fillStyle = '#7a8fa1';
  ctx.font = font(false, 12);
  ctx.fillText('下一题将在 ' + daily.countdownText() + ' 后更新（北京时间 0 点）', cx, y);
  y += 24;
  ST.scrollMax.daily = Math.max(0, (y + box.pad - box.y) - box.h + (ST.scroll.daily || 0));
  endScrollCard(ctx);
}

function rowsOf(lv, r) {
  const rows = [
    ['翻腾周数', r.turns.toFixed(2) + ' / ' + lv.turns],
    ['入水角度偏差', r.failed ? '—' : Math.round(r.angErr) + '°' + (Math.round(r.angErr) > 0 ? (r.dev > 0 ? '（转过了）' : '（转不够）') : '')],
    ['打开高度', (r.openH == null || r.notOpen) ? '没有打开' : r.openH.toFixed(1) + ' 米（要求 ≥ ' + lv.openIdeal + '）']
  ];
  if (lv.tw) rows.push(['转体', r.twistMiss <= 0 ? '完成' : '没完成']);
  return rows;
}

function drawRows(ctx, x, y, w, rows) {
  ctx.font = font(false, 13);
  rows.forEach((row, i) => {
    const ry = y + i * 24;
    ctx.fillStyle = i % 2 ? 'rgba(10,111,176,0.04)' : 'transparent';
    rr(ctx, x, ry, w, 24, 6); ctx.fill();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillStyle = '#5b7890';
    ctx.fillText(row[0], x + 8, ry + 12);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#16324a';
    ctx.fillText(row[1], x + w - 8, ry + 12);
  });
  return rows.length * 24;
}

function drawResult(ctx) {
  const r = ST.lastRes;
  if (!r) return;
  const dailyMode = !!ST.DAILY;
  const lv = (ST.d && ST.d.lv) || LEVELS[ST.lvIdx];
  const box = cardBox();
  // result sits toward the bottom like the web overlay
  const est = compact() ? 390 : 520;
  const h = Math.min(box.h * (compact() ? 0.72 : 0.78), est);
  const yBox = box.y + box.h - h;
  const box2 = { x: box.x, y: yBox, w: box.w, h: h, pad: box.pad };
  const sc = beginScrollCard(ctx, box2, 'result', est);
  const cx = box.x + box.w / 2;
  let y = sc.y0;
  if (dailyMode) {
    drawDailyTag(ctx, ST.DAILY.date, cx, y + 6);
    y += 26;
    ctx.font = font(false, 13);
    ctx.fillStyle = '#5b7890';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(lv.code + '  ' + lv.cn, cx, y);
    y += 22;
  } else {
    ctx.fillStyle = '#5b7890';
    ctx.font = font(false, 13);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('第 ' + lv.no + ' 关 · ' + lv.code + '  ' + lv.cn, cx, y);
    y += 22;
  }
  drawStars(ctx, cx, y + 8, r.stars, dailyMode ? 22 : 30, dailyMode ? 22 : 30);
  y += dailyMode ? 36 : 44;
  if (!dailyMode) {
    ctx.fillStyle = '#0a6fb0';
    ctx.font = font(true, compact() ? 30 : 34);
    ctx.textAlign = 'center';
    ctx.fillText(r.sc.toFixed(1) + '  / 10 分', cx, y);
    y += compact() ? 30 : 34;
  }
  const meta = ST.lastDailyRes;
  let lab = r.label;
  if (dailyMode && meta && meta.improved && meta.attempts > 1) lab += ' · 🎉 刷新今日最佳！';
  ctx.fillStyle = r.color;
  ctx.font = font(true, 22);
  ctx.fillText(lab, cx, y);
  y += 28;
  if (dailyMode) {
    const sw = (sc.innerW - 8) / 2, sh = 56;
    const sc100 = meta && meta.sc100 != null ? meta.sc100 : daily.pts100(r.raw);
    drawStat(ctx, sc.x0, y, sw, sh, '本次得分', daily.fmt1(sc100), false);
    drawStat(ctx, sc.x0 + sw + 8, y, sw, sh, '今日最佳', (meta && meta.best != null) ? daily.fmt1(meta.best) : '—', true);
    y += sh + 8;
    if (meta && !meta.ok) {
      const why = ({ score: '分数异常', date: '日期已变更', duration: '用时异常', rate: '提交太频繁' }[meta.reason] || meta.reason);
      ctx.fillStyle = '#fff5e8';
      rr(ctx, sc.x0, y, sc.innerW, 32, 10); ctx.fill();
      ctx.fillStyle = '#a5560a';
      ctx.font = font(false, 13);
      ctx.fillText('本次成绩未计入（' + why + '）', cx, y + 16);
      y += 40;
    }
  }
  y += drawRows(ctx, sc.x0, y, sc.innerW, rowsOf(lv, r)) + 8;
  if (r.tip) {
    ctx.fillStyle = '#fff5e8';
    const tipLines = wrapText((ctx.font = font(false, 13.5), ctx), r.tip, sc.innerW - 20);
    const th = tipLines.length * 18 + 14;
    rr(ctx, sc.x0, y, sc.innerW, th, 10); ctx.fill();
    ctx.fillStyle = '#a5560a';
    ctx.textAlign = 'center';
    tipLines.forEach((ln, i) => ctx.fillText(ln, cx, y + 11 + i * 18));
    y += th + 8;
  }
  if (!dailyMode) {
    if (ST.unlockedNew) {
      ctx.fillStyle = '#0aa35a';
      ctx.font = font(true, 14);
      ctx.fillText('已解锁第 ' + (lv.no + 1) + ' 关！', cx, y + 6);
      y += 22;
    }
    if (lv.no === 30 && r.passed) {
      ctx.fillStyle = '#0aa35a';
      ctx.font = font(true, 14);
      ctx.fillText('恭喜通关全部 30 关！' + (ST.firstChamp ? '即将开始颁奖仪式…' : ''), cx, y + 6);
      y += 22;
    }
    if (ST.prog.champ && lv.no === 30) {
      drawBtn(ctx, 'btnCerRes', cx - 100, y, 200, 40, '🏆 颁奖仪式', 'orange', function () { hooks.startCeremony && hooks.startCeremony(); }, sc.clip);
      y += 50;
    }
    const hasNext = lv.no < 30 && ST.prog.unlocked > lv.no;
    const bw = hasNext ? Math.min(130, (sc.innerW - 8) / 2) : Math.min(200, sc.innerW);
    if (hasNext) {
      drawBtn(ctx, 'btnRetry', cx - bw - 4, y, bw, 42, '再试一次', 'orange', function () { hooks.startPlay && hooks.startPlay(); }, sc.clip);
      drawBtn(ctx, 'btnNextLv', cx + 4, y, bw, 42, '下一关', 'orange', function () { hooks.startDemo && hooks.startDemo(ST.lvIdx + 1); }, sc.clip);
    } else {
      drawBtn(ctx, 'btnRetry', cx - bw / 2, y, bw, 42, '再试一次', 'orange', function () { hooks.startPlay && hooks.startPlay(); }, sc.clip);
    }
    y += 52;
    const smw = Math.min(130, (sc.innerW - 8) / 2);
    drawBtn(ctx, 'btnDemo2', cx - smw - 4, y, smw, 36, '看示范', 'blue', function () { hooks.startDemo && hooks.startDemo(ST.lvIdx); }, sc.clip);
    drawBtn(ctx, 'btnLv2', cx + 4, y, smw, 36, '关卡列表', 'blue', function () { hooks.openLevels && hooks.openLevels(); }, sc.clip);
    y += 48;
  } else {
    const bw = Math.min(200, sc.innerW);
    drawBtn(ctx, 'btnDRetry', cx - bw / 2, y, bw, 42, '再来一次', 'orange', function () { hooks.startPlay && hooks.startPlay(); }, sc.clip);
    y += 52;
    const smw = Math.min(130, (sc.innerW - 8) / 2);
    drawBtn(ctx, 'btnDRDemo', cx - smw - 4, y, smw, 36, '看示范', 'blue', function () { hooks.startDemo && hooks.startDemo(ST.DAILY.idx); }, sc.clip);
    drawBtn(ctx, 'btnDRMenu', cx + 4, y, smw, 36, '返回首页', 'blue', function () { hooks.toMenu && hooks.toMenu(); }, sc.clip);
    y += 48;
    ctx.fillStyle = '#7a8fa1';
    ctx.font = font(false, 12);
    const att = meta && meta.attempts != null ? meta.attempts : 0;
    ctx.fillText('第 ' + att + ' 次挑战 · 下一题 ' + daily.countdownText() + ' 后更新', cx, y);
    y += 22;
  }
  ST.scrollMax.result = Math.max(0, (y + box2.pad - box2.y) - box2.h + (ST.scroll.result || 0));
  endScrollCard(ctx);
}

function drawCerCard(ctx) {
  if (!(ST.CER && ST.CER.done)) return;
  const ins = platform.inset();
  const w = Math.min(ST.W * 0.92, 430);
  const x = (ST.W - w) / 2;
  const h = compact() ? 118 : 126;
  const y = ST.H - ins.bottom - h - 8;
  drawCard(ctx, x, y, w, h);
  const cx = x + w / 2;
  ctx.fillStyle = '#5b7890';
  ctx.font = font(false, 13);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('全部 30 关通关 · 共 ' + storage.totalStars() + ' / 150 颗星', cx, y + 22);
  const bw = Math.min(150, (w - 48) / 2);
  drawBtn(ctx, 'btnCerMenu', cx - bw - 6, y + 44, bw, 42, '返回菜单', 'orange', function () { hooks.toMenu && hooks.toMenu(); });
  drawBtn(ctx, 'btnCerAgain', cx + 6, y + 44, bw, 42, '再看一次', 'blue', function () { hooks.startCeremony && hooks.startCeremony(); });
}

function draw() {
  ST.hits = [];
  const ctx = ST.ctx;
  if (!ctx) return;
  const st = ST.state;
  if (st === 'menu') drawMenu(ctx);
  else if (st === 'levels') drawLevels(ctx);
  else if (st === 'guide') drawGuide(ctx);
  else if (st === 'daily') drawDaily(ctx);
  else if (st === 'result') drawResult(ctx);
  else if (st === 'ceremony') drawCerCard(ctx);
  if (ST.settingsOpen) drawSettings(ctx);
  if (ST.confirm) drawConfirm(ctx);
  drawGear(ctx);
}

module.exports = {
  setHooks, draw, pointerDown, pointerMove, pointerUp, hitAt, FONT, font, howLines
};
