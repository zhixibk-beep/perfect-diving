'use strict';
const platform = require('./platform.js');

function bind(handlers) {
  platform.onTouchStart(handlers.start);
  if (handlers.move) platform.onTouchMove(handlers.move);
  if (handlers.end) {
    platform.onTouchEnd(handlers.end);
    platform.onTouchCancel(handlers.end);
  }
}

module.exports = { bind };
