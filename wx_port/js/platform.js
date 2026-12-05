'use strict';
// 所有 wx.* 调用集中在这里，游戏逻辑不要直接写 wx。
function api() {
  if (typeof wx !== 'undefined') return wx;
  throw new Error('wx 不存在：小游戏环境未注入，或未加载 devshim');
}

function getWindowInfo() {
  const wxapi = api();
  if (typeof wxapi.getWindowInfo === 'function') return wxapi.getWindowInfo();
  // 旧基础库回退
  const s = wxapi.getSystemInfoSync();
  return {
    pixelRatio: s.pixelRatio,
    windowWidth: s.windowWidth,
    windowHeight: s.windowHeight,
    screenWidth: s.screenWidth,
    screenHeight: s.screenHeight,
    statusBarHeight: s.statusBarHeight || 0,
    safeArea: s.safeArea || { left: 0, right: s.windowWidth, top: 0, bottom: s.windowHeight, width: s.windowWidth, height: s.windowHeight }
  };
}

function createCanvas() { return api().createCanvas(); }

function createOffscreenCanvas() {
  // 官方：第一次 createCanvas 是上屏，之后是离屏。
  return api().createCanvas();
}

function onWindowResize(fn) {
  const wxapi = api();
  if (typeof wxapi.onWindowResize === 'function') wxapi.onWindowResize(fn);
}

function onTouchStart(fn) { api().onTouchStart(fn); }
function onTouchMove(fn) { if (typeof api().onTouchMove === 'function') api().onTouchMove(fn); }
function onTouchEnd(fn) { if (typeof api().onTouchEnd === 'function') api().onTouchEnd(fn); }
function onTouchCancel(fn) { if (typeof api().onTouchCancel === 'function') api().onTouchCancel(fn); }

function showModal(opt) {
  const wxapi = api();
  if (typeof wxapi.showModal === 'function') return wxapi.showModal(opt);
}

function bottomPad() {
  const info = getWindowInfo();
  const sa = info.safeArea;
  if (sa && typeof sa.bottom === 'number') return Math.max(0, info.windowHeight - sa.bottom);
  return 0;
}

function inset() {
  // 有齿轮的界面用 contentTopPad，避免卡片盖住下移后的按钮。关卡内 HUD 仍走 topPad()。
  return { top: contentTopPad(), bottom: Math.max(12, bottomPad()), left: 0, right: 0, cap: menuButtonRect(), info: getWindowInfo(), gear: gearLayout() };
}

function getStorageSync(key) {
  try {
    const v = api().getStorageSync(key);
    if (v === '' || v == null) return null;
    return typeof v === 'string' ? v : JSON.stringify(v);
  } catch (e) { return null; }
}

function setStorageSync(key, value) {
  try { api().setStorageSync(key, value); } catch (e) {}
}

function removeStorageSync(key) {
  try { api().removeStorageSync(key); } catch (e) {}
}

function createWebAudioContext() {
  const wxapi = api();
  if (typeof wxapi.createWebAudioContext === 'function') return wxapi.createWebAudioContext();
  return null;
}

function getFileSystemManager() { return api().getFileSystemManager(); }

function onHide(fn) { if (typeof api().onHide === 'function') api().onHide(fn); }
function onShow(fn) { if (typeof api().onShow === 'function') api().onShow(fn); }
function onAudioInterruptionBegin(fn) {
  if (typeof api().onAudioInterruptionBegin === 'function') api().onAudioInterruptionBegin(fn);
}
function onAudioInterruptionEnd(fn) {
  if (typeof api().onAudioInterruptionEnd === 'function') api().onAudioInterruptionEnd(fn);
}

function menuButtonRect() {
  const info = getWindowInfo();
  const W = info.windowWidth || 375;
  const status = (typeof info.statusBarHeight === 'number' && info.statusBarHeight > 0)
    ? info.statusBarHeight
    : ((info.safeArea && info.safeArea.top) || 20);
  // 按窗口宽度估算，不用某一机型的固定左右坐标
  const fbH = 32;
  const fbW = Math.min(96, Math.max(80, W * 0.232));
  const margin = Math.max(7, W * 0.021);
  const fbTop = status + 4;
  const fallback = {
    width: fbW,
    height: fbH,
    top: fbTop,
    right: W - margin,
    bottom: fbTop + fbH,
    left: W - margin - fbW
  };
  const wxapi = api();
  if (typeof wxapi.getMenuButtonBoundingClientRect === 'function') {
    try {
      const r = wxapi.getMenuButtonBoundingClientRect();
      if (r && r.width > 0 && typeof r.left === 'number' && r.left > 0 && r.left < W) {
        const height = r.height > 0 ? r.height : fbH;
        const top = typeof r.top === 'number' ? r.top : fbTop;
        return {
          width: r.width,
          height: height,
          top: top,
          right: typeof r.right === 'number' ? r.right : (r.left + r.width),
          bottom: typeof r.bottom === 'number' && r.bottom > top ? r.bottom : (top + height),
          left: r.left
        };
      }
    } catch (e) {}
  }
  return fallback;
}

// 设置齿轮：白色实心底、深色图标。放在胶囊正下方偏左（关卡条右侧、温度计上方）。
// 全部用胶囊矩形和窗口信息换算，不写死单一机型像素。
function gearLayout() {
  const cap = menuButtonRect();
  const info = getWindowInfo();
  const W = info.windowWidth || 375;
  const H = info.windowHeight || 667;
  const capH = Math.max(24, cap.height || 32);
  const capLeft = (typeof cap.left === 'number') ? cap.left : Math.max(8, W - 96);
  const capRight = (typeof cap.right === 'number') ? cap.right : (capLeft + (cap.width || 87));
  const capBottom = (typeof cap.bottom === 'number') ? cap.bottom : ((typeof cap.top === 'number' ? cap.top : 24) + capH);
  const size = Math.round(Math.min(56, Math.max(44, capH * 1.28)));
  const gapY = Math.round(Math.max(6, capH * 0.25));
  const shiftLeft = Math.round(Math.max(4, capH * 0.2));
  let x = capLeft - shiftLeft;
  let y = capBottom + gapY;
  // 给左侧关卡信息条留出空间，同时尽量落在胶囊下方
  const minLeft = Math.max(8, Math.min(W * 0.42, capLeft - size - 8));
  if (x < minLeft) x = minLeft;
  if (x + size > W - 8) x = Math.max(minLeft, W - 8 - size);
  if (y < 4) y = 4;
  // 避开右侧周数条（温度计）顶部：HUD 中该条大约在 topPad()+86
  const thermoTop = topPad() + 86;
  if (y + size > thermoTop - 6) y = Math.max(capBottom + 4, thermoTop - 6 - size);
  if (y + size > H - 8) y = Math.max(4, H - 8 - size);
  const hitPad = Math.round(Math.max(3, size * 0.08));
  let hx = x - hitPad, hy = y - hitPad, hw = size + hitPad * 2, hh = size + hitPad * 2;
  const overlapX = !(hx + hw <= capLeft || hx >= capRight);
  if (overlapX && hy < capBottom + 2) {
    const dy = capBottom + 2 - hy;
    hy += dy; hh -= dy;
  }
  if (hx < 0) { hw += hx; hx = 0; }
  if (hy < 0) { hh += hy; hy = 0; }
  if (hh < size) { hy = y; hh = size; }
  if (hw < size) { hx = x; hw = size; }
  return {
    x: x, y: y, w: size, h: size, size: size,
    hit: { x: hx, y: hy, w: hw, h: hh },
    cap: cap, gapY: gapY, shiftLeft: shiftLeft
  };
}

function topPad() {
  const info = getWindowInfo();
  const sa = (info.safeArea && info.safeArea.top) || info.statusBarHeight || 0;
  const cap = menuButtonRect();
  return Math.max(sa, cap.bottom || 0) + 8;
}

function contentTopPad() {
  const g = gearLayout();
  return Math.max(topPad(), g.y + g.h + 8);
}

// 读代码包内文件为 ArrayBuffer。真机上 readFileSync 可能抛 "not node js file system"，优先异步 readFile。
function toArrayBuffer(data) {
  if (!data) return null;
  if (typeof ArrayBuffer !== 'undefined' && data instanceof ArrayBuffer) return data;
  if (typeof ArrayBuffer !== 'undefined' && ArrayBuffer.isView && ArrayBuffer.isView(data)) {
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  }
  return data;
}

function readPackageFile(filePath, success, fail) {
  let fs;
  try { fs = getFileSystemManager(); } catch (e) { if (fail) fail(e); return; }
  const paths = [];
  if (filePath) {
    paths.push(filePath);
    if (filePath.charAt(0) === '/') {
      const alt = filePath.slice(1);
      if (paths.indexOf(alt) < 0) paths.push(alt);
    } else {
      const alt = '/' + filePath;
      if (paths.indexOf(alt) < 0) paths.push(alt);
    }
  }
  const doneOk = (data) => {
    const buf = toArrayBuffer(data);
    if (buf) success(buf);
    else if (fail) fail(new Error('empty file ' + filePath));
  };
  const failAll = (e) => { if (fail) fail(e || new Error('readFile failed ' + filePath)); };
  const trySync = () => {
    if (typeof fs.readFileSync !== 'function') { failAll(); return; }
    for (let i = 0; i < paths.length; i++) {
      try { doneOk(fs.readFileSync(paths[i])); return; } catch (e) {}
    }
    failAll();
  };
  const tryAsync = (i) => {
    if (typeof fs.readFile !== 'function') { trySync(); return; }
    if (i >= paths.length) { trySync(); return; }
    try {
      fs.readFile({
        filePath: paths[i],
        success: res => doneOk(res && res.data),
        fail: () => tryAsync(i + 1)
      });
    } catch (e) { tryAsync(i + 1); }
  };
  tryAsync(0);
}

// 毫秒时基：有 performance.now 用单调时钟，没有则退到 Date.now()。差值单位都是毫秒，可直接相减。
function now() {
  if (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') {
    return performance.now();
  }
  return Date.now();
}

function requestFrame(canvas, cb) {
  if (canvas && typeof canvas.requestAnimationFrame === 'function') return canvas.requestAnimationFrame(cb);
  if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
  return setTimeout(() => cb(now()), 16);
}

// 开启胶囊「转发给朋友 / 分享到朋友圈」。API 缺失时不摔。
function enableShare() {
  if (typeof wx === 'undefined') return;
  const wxapi = wx;
  try {
    if (typeof wxapi.showShareMenu === 'function') {
      wxapi.showShareMenu({
        menus: ['shareAppMessage', 'shareTimeline']
      });
    }
    if (typeof wxapi.onShareAppMessage === 'function') {
      wxapi.onShareAppMessage(() => {
        return { title: '一点起跳，完美入水！' };
      });
    }
    if (typeof wxapi.onShareTimeline === 'function') {
      wxapi.onShareTimeline(() => {
        return { title: '一点起跳，完美入水！' };
      });
    }
  } catch (e) {}
}

module.exports = {
  api, getWindowInfo, createCanvas, createOffscreenCanvas, onWindowResize,
  onTouchStart, onTouchMove, onTouchEnd, onTouchCancel,
  getStorageSync, setStorageSync, removeStorageSync,
  createWebAudioContext, getFileSystemManager,
  onHide, onShow, onAudioInterruptionBegin, onAudioInterruptionEnd,
  menuButtonRect, gearLayout, topPad, contentTopPad, bottomPad, inset, showModal, now, requestFrame,
  readPackageFile, enableShare
};
