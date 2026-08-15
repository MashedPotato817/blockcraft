// 程序化音效：用 WebAudio 生成挖掘/放置的短噪声，无外部音频文件。

import { blockSoundCategory } from './soundmap.js';

let ctx = null;

export function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
}

function burst(duration, freq, gainVal) {
  if (!ctx) return;
  const rate = ctx.sampleRate;
  const n = Math.max(1, Math.floor(rate * duration));
  const buf = ctx.createBuffer(1, n, rate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;

  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainVal, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  src.connect(filter).connect(g).connect(ctx.destination);
  src.start();
}

export function playBreak() {
  ensureAudio();
  burst(0.12, 900, 0.5);
}

export function playPlace() {
  ensureAudio();
  burst(0.09, 420, 0.45);
}

const FREQ = { stone: 500, dirt: 300, grass: 340, sand: 240, gravel: 380, wood: 720, glass: 2200, leaves: 460, snow: 280 };

export function playBreakFor(id) {
  ensureAudio();
  burst(0.12, FREQ[blockSoundCategory(id)] || 500, 0.5);
}

export function playPlaceFor(id) {
  ensureAudio();
  burst(0.09, (FREQ[blockSoundCategory(id)] || 500) * 0.7, 0.42);
}

// 脚步/踩踏音（低频短促噪声，按材质略调频率）
export function playStep(category = 'dirt') {
  ensureAudio();
  const f = { dirt: 260, grass: 300, sand: 200, gravel: 340, stone: 420, wood: 520 }[category] || 280;
  burst(0.05, f, 0.18);
}
