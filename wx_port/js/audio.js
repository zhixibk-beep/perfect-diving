'use strict';
const platform = require('./platform.js');
const ST = require('./state.js');
const Phys = require('./physics.js');
const { score, wrap180 } = Phys;

const AU = { ctx: null, master: null, music: null, sfx: null, noise: null, timer: null, nextT: 0, step: 0, clips: null, clipErr: null, lastPlayed: null };
const MUSIC_VOL = 0.11, SFX_VOL = 0.55;
const MTF = n => 440 * Math.pow(2, (n - 69) / 12);
const CHORDS = [[48, 60, 64, 67], [45, 57, 60, 64], [41, 57, 60, 65], [43, 55, 59, 62]];
const MEL = [76, null, 79, 76, 74, null, 72, null, 72, null, 74, 76, null, 74, 72, null, 69, null, 72, 74, 76, null, 74, null, 74, 76, null, 72, 74, null, null, null];
const BPM = 96, STU = 60 / BPM / 2;

function audioInit() {
  if (AU.ctx) {
    if (AU.ctx.state === 'suspended' && (ST.settings.music || ST.settings.sfx)) {
      try { AU.ctx.resume(); } catch (e) {}
    }
    return;
  }
  const c = platform.createWebAudioContext();
  if (!c) return;
  AU.ctx = c;
  AU.master = c.createGain(); AU.master.gain.value = 0.8;
  const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4;
  AU.master.connect(comp); comp.connect(c.destination);
  AU.music = c.createGain(); AU.sfx = c.createGain();
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 2600;
  AU.music.connect(lp); lp.connect(AU.master); AU.sfx.connect(AU.master);
  const len = c.sampleRate * 1.5, b = c.createBuffer(1, len, c.sampleRate), ch = b.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  AU.noise = b;
  decodeClips(c);
  applySettings();
}

function decodeClips(c) {
  AU.clips = {};
  ['good', 'bad'].forEach(k => {
    const filePath = 'audio/entry_' + k + '.mp3';
    const ok = buf => { AU.clips[k] = buf; };
    const bad = () => { AU.clipErr = (AU.clipErr || '') + k + ' '; };
    const load = data => {
      try {
        const p = c.decodeAudioData(data, ok, bad);
        if (p && p.catch) p.catch(bad);
      } catch (e) { bad(); }
    };
    try {
      platform.readPackageFile(filePath, load, bad);
    } catch (e) { bad(); }
  });
}

function goodAng(lv) { return lv.tol + lv.fall * (1 - 0.55 / 0.75); }

function entryClip(d) {
  if (ST.mode === 'demo') return 'good';
  const r = score(d);
  return (!r.notOpen && !r.failed && r.angErr <= goodAng(d.lv)) ? 'good' : 'bad';
}

function applySettings() {
  if (!AU.ctx) return;
  const t = AU.ctx.currentTime;
  AU.music.gain.cancelScheduledValues(t); AU.music.gain.value = ST.settings.music ? MUSIC_VOL : 0;
  AU.sfx.gain.cancelScheduledValues(t); AU.sfx.gain.value = ST.settings.sfx ? SFX_VOL : 0;
  if (ST.settings.music) startMusic(); else stopMusic();
  if (!ST.settings.music && !ST.settings.sfx) {
    if (AU.ctx.state === 'running') AU.ctx.suspend();
  } else if (AU.ctx.state === 'suspended') {
    AU.ctx.resume();
  }
}

function tone(dest, f, t0, dur, type, vol, att, f2) {
  const c = AU.ctx, o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(f, t0);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + (att || 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
}

function noise(dest, t0, dur, vol, ftype, f1, f2, q) {
  const c = AU.ctx, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain();
  s.buffer = AU.noise;
  fl.type = ftype || 'lowpass'; fl.Q.value = q || 1;
  fl.frequency.setValueAtTime(f1, t0);
  if (f2) fl.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.03, dur * 0.3));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  s.connect(fl); fl.connect(g); g.connect(dest);
  s.start(t0, Math.random() * 0.3); s.stop(t0 + dur + 0.05);
}

function musicTick() {
  const c = AU.ctx; if (!c || !ST.settings.music) return;
  while (AU.nextT < c.currentTime + 0.25) {
    const t = AU.nextT, i = AU.step % 32, bar = Math.floor(i / 8), ch = CHORDS[bar], k = i % 8;
    if (k === 0) tone(AU.music, MTF(ch[0]), t, STU * 7, 'sine', 0.55, 0.02);
    if (k === 4) tone(AU.music, MTF(ch[0] + 12), t, STU * 3, 'sine', 0.25, 0.02);
    const arp = [1, 2, 3, 2, 1, 2, 3, 2][k];
    tone(AU.music, MTF(ch[arp]), t, STU * 1.6, 'triangle', 0.22, 0.008);
    const m = MEL[(i + (Math.floor(AU.step / 32) % 2) * 0) % 32];
    if (m && Math.floor(AU.step / 32) % 2 === 1) tone(AU.music, MTF(m), t, STU * 1.9, 'sine', 0.3, 0.015);
    if (k % 2 === 0) noise(AU.music, t, 0.03, 0.05, 'highpass', 7000);
    AU.step++; AU.nextT += STU;
  }
}

function startMusic() {
  if (!AU.ctx || AU.timer) return;
  AU.nextT = AU.ctx.currentTime + 0.1;
  AU.timer = setInterval(musicTick, 90);
  musicTick();
}
function stopMusic() { if (AU.timer) { clearInterval(AU.timer); AU.timer = null; } }

const SFX = {
  click() { const t = AU.ctx.currentTime; tone(AU.sfx, 880, t, 0.07, 'sine', 0.25, 0.003, 1320); },
  board() {
    const t = AU.ctx.currentTime;
    tone(AU.sfx, 160, t, 0.22, 'sine', 0.6, 0.004, 55);
    noise(AU.sfx, t, 0.08, 0.25, 'lowpass', 1200);
    tone(AU.sfx, 520, t + 0.03, 0.12, 'triangle', 0.12, 0.005, 780);
  },
  whoosh(hi) { const t = AU.ctx.currentTime; noise(AU.sfx, t, 0.32, 0.32, 'bandpass', hi ? 900 : 500, hi ? 3200 : 1800, 1.4); },
  twist() { const t = AU.ctx.currentTime; noise(AU.sfx, t, 0.45, 0.25, 'bandpass', 1500, 4500, 2.2); },
  entry(kind) {
    const t = AU.ctx.currentTime, buf = AU.clips && AU.clips[kind];
    if (buf) {
      const s = AU.ctx.createBufferSource(), g = AU.ctx.createGain();
      s.buffer = buf; g.gain.value = kind === 'good' ? 1.0 : 0.95;
      s.connect(g); g.connect(AU.sfx); s.start(t);
      AU.lastPlayed = { clip: kind, src: 'sample', dur: +buf.duration.toFixed(2), at: +t.toFixed(3) };
      return;
    }
    const q = kind === 'good' ? 1 : 0.2;
    AU.lastPlayed = { clip: kind, src: 'synth' };
    if (q > 0.85) { noise(AU.sfx, t, 0.25, 0.35, 'highpass', 2500); tone(AU.sfx, 300, t, 0.12, 'sine', 0.15, 0.005, 120); }
    else {
      const k = 1 - q;
      noise(AU.sfx, t, 0.35 + 0.7 * k, 0.35 + 0.45 * k, 'lowpass', 1800 + 1500 * k, 300);
      tone(AU.sfx, 140, t, 0.25 + 0.25 * k, 'sine', 0.3 + 0.3 * k, 0.005, 50);
    }
    noise(AU.sfx, t + 0.15, 1.0, 0.08, 'lowpass', 700, 200);
  },
  star(i) {
    const t = AU.ctx.currentTime, f = MTF(72 + [0, 4, 7, 12, 16][i]);
    tone(AU.sfx, f, t, 0.35, 'triangle', 0.3, 0.004); tone(AU.sfx, f * 2, t, 0.25, 'sine', 0.1, 0.004);
  },
  pass(perfect) {
    const t = AU.ctx.currentTime, ns = perfect ? [72, 76, 79, 84, 88] : [72, 76, 79, 84];
    ns.forEach((n, i) => tone(AU.sfx, MTF(n), t + i * 0.1, 0.4, 'triangle', 0.3, 0.006));
    tone(AU.sfx, MTF(60), t, 0.6, 'sine', 0.25, 0.01);
  },
  fail() {
    const t = AU.ctx.currentTime;
    tone(AU.sfx, MTF(67), t, 0.3, 'triangle', 0.28, 0.01);
    tone(AU.sfx, MTF(63), t + 0.22, 0.5, 'triangle', 0.28, 0.01, MTF(60));
  }
};

function sfx(name, ...a) {
  if (!AU.ctx || !ST.settings.sfx || AU.ctx.state !== 'running') return;
  try { SFX[name](...a); } catch (e) {}
}

function bindLifecycle() {
  const pause = () => { if (AU.ctx) try { AU.ctx.suspend(); } catch (e) {} };
  const resume = () => { if (AU.ctx && (ST.settings.music || ST.settings.sfx)) try { AU.ctx.resume(); } catch (e) {} };
  platform.onHide(pause);
  platform.onShow(resume);
  platform.onAudioInterruptionBegin(pause);
  platform.onAudioInterruptionEnd(resume);
}

function playFanfare() {
  if (!AU.ctx || !ST.settings.sfx || AU.ctx.state !== 'running') return false;
  const t0 = AU.ctx.currentTime + 0.05;
  const seq = [[0, [72], 0.16], [0.18, [76], 0.16], [0.36, [79], 0.16], [0.54, [84], 0.62], [1.3, [77, 81, 84], 0.42], [1.8, [79, 83, 86], 0.42], [2.35, [76, 79, 84, 88], 1.7]];
  for (const [dt, ns, du] of seq) for (const n of ns) {
    tone(AU.sfx, MTF(n), t0 + dt, du, 'square', 0.05, 0.012);
    tone(AU.sfx, MTF(n), t0 + dt, du * 1.1, 'triangle', 0.13, 0.01);
  }
  tone(AU.sfx, MTF(43), t0 + 0.54, 0.6, 'sine', 0.35, 0.005, MTF(36));
  tone(AU.sfx, MTF(43), t0 + 2.35, 0.9, 'sine', 0.4, 0.005, MTF(36));
  noise(AU.sfx, t0 + 2.35, 1.3, 0.10, 'highpass', 5000);
  return true;
}
function playCheer() {
  if (!AU.ctx || !ST.settings.sfx || AU.ctx.state !== 'running') return;
  const t = AU.ctx.currentTime;
  noise(AU.sfx, t, 2.6, 0.10, 'bandpass', 1300, 900, 0.7);
  noise(AU.sfx, t + 0.2, 2.2, 0.05, 'bandpass', 2600, 1800, 1.2);
}
function duckMusic(on) {
  if (!AU.ctx || !AU.music) return;
  const t = AU.ctx.currentTime;
  const base = ST.settings.music ? MUSIC_VOL : 0;
  AU.music.gain.cancelScheduledValues(t);
  AU.music.gain.setTargetAtTime(base * (on ? 0.25 : 1), t, 0.3);
}

module.exports = { AU, audioInit, applySettings, sfx, entryClip, goodAng, bindLifecycle, wrap180, playFanfare, playCheer, duckMusic, MUSIC_VOL };

