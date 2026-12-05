/* 同步 CommonJS 加载器，仅供浏览器验证。 */
(function (global) {
  'use strict';
  const cache = Object.create(null);
  let currentDir = '/';

  function resolve(id) {
    if (!/\.js$/i.test(id)) id += '.js';
    let path;
    if (id.startsWith('./') || id.startsWith('../')) {
      path = currentDir.replace(/\/$/, '') + '/' + id;
    } else if (id.charAt(0) === '/') {
      path = id;
    } else {
      path = '/' + id;
    }
    const parts = path.split('/');
    const out = [];
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      if (p === '' || p === '.') continue;
      if (p === '..') out.pop();
      else out.push(p);
    }
    return '/' + out.join('/');
  }

  function req(id) {
    const path = resolve(id);
    if (cache[path]) return cache[path].exports;
    const xhr = new XMLHttpRequest();
    xhr.open('GET', path, false);
    xhr.send(null);
    if (xhr.status !== 200 && xhr.status !== 0) throw new Error('require failed: ' + path + ' status ' + xhr.status);
    const prev = currentDir;
    currentDir = path.split('/').slice(0, -1).join('/') || '/';
    const module = { exports: {} };
    cache[path] = module;
    const fn = new Function('require', 'module', 'exports', '__filename', '__dirname', xhr.responseText + '\n//# sourceURL=' + path);
    fn(req, module, module.exports, path, currentDir);
    currentDir = prev;
    return module.exports;
  }

  global.require = req;
  global.__require_setRoot = function (dir) { currentDir = dir || '/'; };
  global.__require_cache = cache;
})(typeof window !== 'undefined' ? window : globalThis);
