/* 浏览器最小 wx shim，仅供本仓库无头验证。不要打进小游戏包。 */
(function (global) {
  'use strict';
  let screenCanvas = null;
  const storagePrefix = 'wxshim:';
  const touchStart = [];
  const touchMove = [];
  const touchEnd = [];
  const resizeListeners = [];
  const hideListeners = [];
  const showListeners = [];

  function ensureCss() {
    if (document.getElementById('wx-shim-style')) return;
    const st = document.createElement('style');
    st.id = 'wx-shim-style';
    st.textContent = 'html,body{margin:0;height:100%;background:#0b3d5c;overflow:hidden}#wx-root{position:fixed;inset:0}#wx-root canvas{display:block;width:100%;height:100%}';
    document.head.appendChild(st);
  }

  function root() {
    ensureCss();
    let el = document.getElementById('wx-root');
    if (!el) {
      el = document.createElement('div');
      el.id = 'wx-root';
      document.body.appendChild(el);
    }
    return el;
  }

  function addRAF(canvas) {
    if (typeof canvas.requestAnimationFrame !== 'function') {
      canvas.requestAnimationFrame = function (cb) { return requestAnimationFrame(cb); };
      canvas.cancelAnimationFrame = function (id) { return cancelAnimationFrame(id); };
    }
    return canvas;
  }

  const wx = {
    createCanvas() {
      const c = document.createElement('canvas');
      addRAF(c);
      if (!screenCanvas) {
        screenCanvas = c;
        root().appendChild(c);
        c.style.width = '100%';
        c.style.height = '100%';
      }
      return c;
    },
    getWindowInfo() {
      const w = global.__WX_WIDTH || window.innerWidth || 390;
      const h = global.__WX_HEIGHT || window.innerHeight || 844;
      const pr = window.devicePixelRatio || 1;
      return {
        pixelRatio: pr,
        windowWidth: w,
        windowHeight: h,
        screenWidth: w,
        screenHeight: h,
        statusBarHeight: 24,
        safeArea: { left: 0, right: w, top: 24, bottom: h - 16, width: w, height: h - 40 },
        screenTop: 0
      };
    },
    getSystemInfoSync() { return wx.getWindowInfo(); },
    onWindowResize(fn) { resizeListeners.push(fn); },
    onTouchStart(fn) { touchStart.push(fn); },
    onTouchMove(fn) { touchMove.push(fn); },
    onTouchEnd(fn) { touchEnd.push(fn); },
    onTouchCancel(fn) { touchEnd.push(fn); },
    offTouchStart(fn) {
      const i = touchStart.indexOf(fn);
      if (i >= 0) touchStart.splice(i, 1);
    },
    getStorageSync(key) {
      try {
        const v = localStorage.getItem(storagePrefix + key);
        return v == null ? '' : v;
      } catch (e) { return ''; }
    },
    setStorageSync(key, value) {
      localStorage.setItem(storagePrefix + key, typeof value === 'string' ? value : JSON.stringify(value));
    },
    removeStorageSync(key) {
      localStorage.removeItem(storagePrefix + key);
    },
    createWebAudioContext() {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      return new AC();
    },
    createInnerAudioContext() {
      const a = new Audio();
      return {
        src: '',
        startTime: 0,
        autoplay: false,
        loop: false,
        volume: 1,
        play() { if (this.src) { a.src = this.src; a.volume = this.volume; a.loop = this.loop; a.play(); } },
        pause() { a.pause(); },
        stop() { a.pause(); a.currentTime = 0; },
        destroy() { a.pause(); a.src = ''; },
        onEnded() {}, onError() {}, onPlay() {}
      };
    },
    getFileSystemManager() {
      function fetchBuf(filePath) {
        let url = filePath;
        if (!/^https?:|^data:|^blob:|^file:/i.test(filePath)) {
          if (filePath.charAt(0) !== '/') url = '/' + filePath;
        }
        const xhr = new XMLHttpRequest();
        xhr.open('GET', url, false);
        xhr.responseType = 'arraybuffer';
        xhr.send(null);
        if (xhr.status !== 200 && xhr.status !== 0) throw new Error('readFile ' + filePath + ' ' + xhr.status);
        return xhr.response;
      }
      return {
        readFileSync(filePath) { return fetchBuf(filePath); },
        // 真机 readFile 是异步的。同步 XHR 不能设 responseType=arraybuffer（Chrome 会抛 InvalidAccessError），所以这里用异步 XHR。
        readFile(opt) {
          let url = opt.filePath;
          if (!/^https?:|^data:|^blob:|^file:/i.test(url)) {
            if (url.charAt(0) !== '/') url = '/' + url;
          }
          const xhr = new XMLHttpRequest();
          xhr.open('GET', url, true);
          xhr.responseType = 'arraybuffer';
          xhr.onload = function () {
            if (xhr.status === 200 || xhr.status === 0) {
              if (opt.success) opt.success({ data: xhr.response });
            } else if (opt.fail) {
              opt.fail({ errMsg: 'readFile ' + opt.filePath + ' ' + xhr.status });
            }
          };
          xhr.onerror = function () {
            if (opt.fail) opt.fail({ errMsg: 'readFile ' + opt.filePath + ' network' });
          };
          try { xhr.send(null); } catch (e) { if (opt.fail) opt.fail({ errMsg: String(e) }); }
        }
      };
    },
    getMenuButtonBoundingClientRect() {
      if (global.__WX_MENU_BUTTON) {
        const r = global.__WX_MENU_BUTTON;
        return { width: r.width, height: r.height, top: r.top, right: r.right, bottom: r.bottom, left: r.left };
      }
      const w = global.__WX_WIDTH || window.innerWidth || 390;
      return { width: 87, height: 32, top: 24, right: w - 8, bottom: 56, left: w - 8 - 87 };
    },
    onHide(fn) { hideListeners.push(fn); },
    onShow(fn) { showListeners.push(fn); },
    onAudioInterruptionBegin() {},
    onAudioInterruptionEnd() {},
    showModal(opt) {
      const ok = typeof confirm === 'function' ? confirm((opt && (opt.content || opt.title)) || '') : true;
      if (ok && opt && opt.success) opt.success({ confirm: true, cancel: false });
      else if (opt && opt.success) opt.success({ confirm: false, cancel: true });
    },
    _touchEv(clientX, clientY) {
      return { touches: [{ clientX: clientX, clientY: clientY, identifier: 0 }], changedTouches: [{ clientX: clientX, clientY: clientY, identifier: 0 }], timeStamp: Date.now() };
    },
    _emitTouch(clientX, clientY) {
      const ev = wx._touchEv(clientX, clientY);
      touchStart.forEach(fn => fn(ev));
    },
    _emitTouchMove(clientX, clientY) {
      const ev = wx._touchEv(clientX, clientY);
      touchMove.forEach(fn => fn(ev));
    },
    _emitTouchEnd(clientX, clientY) {
      const ev = wx._touchEv(clientX, clientY);
      ev.touches = [];
      touchEnd.forEach(fn => fn(ev));
    },
    _tap(clientX, clientY) {
      wx._emitTouch(clientX, clientY);
      wx._emitTouchEnd(clientX, clientY);
    },
    _setSize(w, h) {
      global.__WX_WIDTH = w;
      global.__WX_HEIGHT = h;
      const root = document.getElementById('wx-root');
      if (root) { root.style.width = w + 'px'; root.style.height = h + 'px'; }
      document.documentElement.style.width = w + 'px';
      document.documentElement.style.height = h + 'px';
      document.body.style.width = w + 'px';
      document.body.style.height = h + 'px';
      const info = wx.getWindowInfo();
      resizeListeners.forEach(fn => fn({ size: { windowWidth: info.windowWidth, windowHeight: info.windowHeight } }));
    },
    _emitHide() { hideListeners.forEach(fn => fn()); },
    _emitShow() { showListeners.forEach(fn => fn()); }
  };

  function bindDom() {
    const xy = ev => ev.changedTouches && ev.changedTouches[0] ? ev.changedTouches[0] : ev;
    document.addEventListener('pointerdown', ev => { ev.preventDefault(); const t=xy(ev); wx._emitTouch(t.clientX, t.clientY); }, { passive: false });
    document.addEventListener('pointermove', ev => { const t=xy(ev); wx._emitTouchMove(t.clientX, t.clientY); }, { passive: true });
    document.addEventListener('pointerup', ev => { const t=xy(ev); wx._emitTouchEnd(t.clientX, t.clientY); }, { passive: true });
    document.addEventListener('touchstart', ev => { ev.preventDefault(); const t=xy(ev); wx._emitTouch(t.clientX, t.clientY); }, { passive: false });
    document.addEventListener('touchend', ev => { const t=xy(ev); wx._emitTouchEnd(t.clientX, t.clientY); }, { passive: true });
    window.addEventListener('resize', () => {
      const info = wx.getWindowInfo();
      resizeListeners.forEach(fn => fn({ size: { windowWidth: info.windowWidth, windowHeight: info.windowHeight } }));
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) wx._emitHide(); else wx._emitShow();
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bindDom);
  else bindDom();

  global.wx = wx;
  if (typeof GameGlobal === 'undefined') global.GameGlobal = global;
})(typeof window !== 'undefined' ? window : globalThis);
