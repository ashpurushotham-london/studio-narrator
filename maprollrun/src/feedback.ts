// Sound and vibration for things that happen on the board. Everything is synthesised, so there are no files to load.

const KEY = 'maprollrun.feedback';
let ctx: AudioContext | null = null;
let on = localStorage.getItem(KEY) !== 'off';

export const feedbackOn = () => on;
export function setFeedback(v: boolean) {
  on = v;
  localStorage.setItem(KEY, v ? 'on' : 'off');
  if (v) { unlockAudio(); buzz([30]); }
}

/** Browsers only allow sound after a tap, so call this from a tap handler. */
export function unlockAudio() {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch { /* no audio */ }
}

export function buzz(pattern: number[]) {
  if (!on) return;
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

function tone(freq: number, at: number, dur: number, type: OscillatorType, vol: number, slideTo?: number) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, ctx.currentTime + at);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, ctx.currentTime + at + dur);
  g.gain.setValueAtTime(0.0001, ctx.currentTime + at);
  g.gain.exponentialRampToValueAtTime(vol, ctx.currentTime + at + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
  o.connect(g).connect(ctx.destination);
  o.start(ctx.currentTime + at);
  o.stop(ctx.currentTime + at + dur + 0.05);
}

function noise(at: number, dur: number, vol: number, from: number, to: number) {
  if (!ctx) return;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf;
  f.type = 'bandpass';
  f.frequency.setValueAtTime(from, ctx.currentTime + at);
  f.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + at + dur);
  g.gain.setValueAtTime(vol, ctx.currentTime + at);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(ctx.currentTime + at);
}

export type Sfx = 'crash' | 'thud' | 'alarm' | 'whoosh' | 'chime' | 'fanfare' | 'tick' | 'blocked';

export function sfx(kind: Sfx) {
  if (!on || !ctx) return;
  switch (kind) {
    case 'crash': // you were hit
      noise(0, 0.4, 0.9, 1800, 120);
      tone(150, 0, 0.35, 'sine', 0.9, 40);
      tone(520, 0.02, 0.18, 'square', 0.18, 180);
      break;
    case 'thud': // somebody else was hit
      noise(0, 0.22, 0.45, 700, 100);
      tone(120, 0, 0.22, 'sine', 0.6, 45);
      break;
    case 'alarm': // a card was played on you
      tone(880, 0, 0.14, 'square', 0.22);
      tone(660, 0.16, 0.14, 'square', 0.22);
      tone(880, 0.32, 0.14, 'square', 0.22);
      tone(440, 0.48, 0.3, 'sawtooth', 0.2, 300);
      break;
    case 'whoosh': // a card was played
      noise(0, 0.38, 0.5, 300, 3200);
      tone(300, 0, 0.3, 'triangle', 0.12, 900);
      break;
    case 'blocked':
      tone(1200, 0, 0.1, 'triangle', 0.25);
      tone(1800, 0.09, 0.28, 'sine', 0.22);
      break;
    case 'chime':
      tone(660, 0, 0.25, 'sine', 0.3);
      tone(880, 0.09, 0.25, 'sine', 0.3);
      tone(1320, 0.18, 0.4, 'sine', 0.3);
      break;
    case 'fanfare':
      [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.32, 'triangle', 0.3));
      tone(1047, 0.55, 0.6, 'triangle', 0.3);
      break;
    case 'tick':
      tone(1100, 0, 0.05, 'square', 0.12);
      break;
  }
}
