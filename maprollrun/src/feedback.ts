// Sound and vibration for things that happen on the board. Everything is synthesised, so there are no files to load.
import { moveSeconds } from './timing';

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
    const fresh = !ctx;
    ctx ??= new AC();
    if (ctx.state === 'suspended') void ctx.resume();
    if (fresh) void loadSamples();
  } catch { /* no audio */ }
}

// Real sound files can replace any synthesised sound: list them in public/sounds/manifest.json as { "crash": "crash.mp3" }.
const samples = new Map<string, AudioBuffer>();
async function loadSamples() {
  try {
    const base = import.meta.env.BASE_URL;
    const res = await fetch(`${base}sounds/manifest.json`);
    if (!res.ok) return;
    const list = (await res.json()) as Record<string, string>;
    await Promise.all(Object.entries(list).map(async ([name, file]) => {
      try {
        const r = await fetch(`${base}sounds/${file}`);
        if (r.ok && ctx) samples.set(name, await ctx.decodeAudioData(await r.arrayBuffer()));
      } catch { /* keep the synthesised sound */ }
    }));
  } catch { /* no manifest */ }
}

// the supplied bus horn and dice are recorded quietly, so they get a lift
const SAMPLE_GAIN: Record<string, number> = { 'move-C': 1, 'move-B': 2.6, dice: 1.3 };

/** `dur` plays only the first part of the recording, fading out at the end, so a short move gets a short sound. */
function playSample(name: string, vol: number, dur?: number): boolean {
  const buf = samples.get(name);
  if (!buf || !ctx) return false;
  const src = ctx.createBufferSource(), g = ctx.createGain();
  const peak = vol * (SAMPLE_GAIN[name] ?? 1);
  src.buffer = buf; g.gain.value = peak;
  src.connect(g).connect(ctx.destination);
  if (dur != null && dur < buf.duration) {
    const t = ctx.currentTime, fade = Math.min(0.25, dur / 3);
    g.gain.setValueAtTime(peak, t + Math.max(0, dur - fade));
    g.gain.linearRampToValueAtTime(0, t + dur);
    src.start(0, 0, dur);
  } else src.start();
  return true;
}

export function buzz(pattern: number[]) {
  if (!on) return;
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

let level = 1; // volume multiplier for the sound being built

function tone(freq: number, at: number, dur: number, type: OscillatorType, vol0: number, slideTo?: number) {
  if (!ctx) return;
  const vol = vol0 * level;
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

function noise(at: number, dur: number, vol0: number, from: number, to: number, q = 1) {
  if (!ctx) return;
  const vol = vol0 * level;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf;
  f.type = 'bandpass';
  f.Q.value = q;
  f.frequency.setValueAtTime(from, ctx.currentTime + at);
  f.frequency.exponentialRampToValueAtTime(to, ctx.currentTime + at + dur);
  g.gain.setValueAtTime(vol, ctx.currentTime + at);
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + at + dur);
  src.connect(f).connect(g).connect(ctx.destination);
  src.start(ctx.currentTime + at);
}

const STEP_EVERY = 0.17; // seconds between footsteps; a walker's move on screen takes the same time per space

/** `count` footsteps from `start` seconds on, alternating feet. */
function footfalls(start: number, count: number) {
  for (let i = 0; i < count; i++) {
    const at = start + i * STEP_EVERY, foot = i % 2;
    noise(at, 0.07, 0.5, foot ? 520 : 380, 160, 1.2);
    tone(foot ? 105 : 85, at, 0.07, 'sine', 0.45, 55);
    noise(at + 0.035, 0.03, 0.12, 3200, 1800, 2); // heel scuff
  }
}

export type Sfx =
  | 'keyfound' | 'move-H' | 'move-C' | 'move-B'
  | 'crash' | 'thud' | 'alarm' | 'whoosh' | 'chime' | 'fanfare' | 'tick' | 'blocked' | 'dice' | 'cardgain'
  | 'card-turbo' | 'card-reverse' | 'card-shield' | 'card-invincible' | 'card-rain' | 'card-swap' | 'card-miss' | 'card-marsh' | 'card-flood';

export const cardSfx = (kind: string): Sfx => {
  if (kind === 'miss1' || kind === 'miss2') return 'card-miss';
  return `card-${kind}` as Sfx;
};

/** Play a sound. `vol` scales it (1 is full). A matching file in public/sounds wins over the synthesised version. */
export function sfx(kind: Sfx, vol = 1, n = 4) {
  if (!on || !ctx) return;
  level = vol;
  if (kind === 'move-C' || kind === 'move-B') {
    // the car's engine start or the bus's horn plays once as the vehicle sets off, then footsteps carry the rest of the journey to the destination
    const buf = samples.get(kind), total = moveSeconds(n);
    if (buf) {
      playSample(kind, vol, buf.duration > total ? total : undefined);
      const rest = total - buf.duration;
      if (rest > 0.12) footfalls(buf.duration, Math.max(1, Math.round(rest / STEP_EVERY)));
      return;
    }
  }
  if (playSample(kind, vol)) return;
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
    case 'alarm':
      tone(880, 0, 0.14, 'square', 0.22);
      tone(660, 0.16, 0.14, 'square', 0.22);
      tone(880, 0.32, 0.14, 'square', 0.22);
      tone(440, 0.48, 0.3, 'sawtooth', 0.2, 300);
      break;
    case 'whoosh':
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
    case 'cardgain': // a card is dealt to you
      for (let i = 0; i < 3; i++) { noise(i * 0.11, 0.07, 0.35, 3500, 1500, 2); tone(900 + i * 220, i * 0.11, 0.08, 'triangle', 0.1); }
      tone(1500, 0.38, 0.35, 'sine', 0.2);
      break;
    case 'keyfound': { // a big moment: rising arpeggio, bell shimmer and a low hit
      [523, 659, 784, 1047, 1319, 1568].forEach((f, i) => { tone(f, i * 0.1, 0.45, 'triangle', 0.3); tone(f * 2, i * 0.1, 0.3, 'sine', 0.1); });
      tone(1568, 0.62, 0.9, 'sine', 0.28);
      tone(2093, 0.66, 0.8, 'sine', 0.14);
      tone(98, 0, 0.5, 'sine', 0.6, 60);
      for (let i = 0; i < 6; i++) noise(0.5 + i * 0.09, 0.08, 0.16, 6000, 3000, 3);
      break;
    }
    case 'move-H': // footsteps, one per space moved (up to ten), alternating feet
      footfalls(0, Math.max(2, Math.min(10, n)));
      break;
    case 'move-C': { // engine pulling away, tyres hissing
      const d = Math.min(1.5, 0.55 + n * 0.06);
      tone(80, 0, d, 'sawtooth', 0.22, 80 + n * 22);
      tone(160, 0, d, 'square', 0.07, 160 + n * 44);
      noise(0.05, d, 0.22, 900, 2600, 0.8);
      tone(70 + n * 20, d - 0.05, 0.25, 'sawtooth', 0.1, 55);
      break;
    }
    case 'move-B': { // heavy diesel rumble and an air-brake hiss at the end
      const d = Math.min(1.6, 0.7 + n * 0.06);
      tone(48, 0, d, 'sawtooth', 0.3, 48 + n * 9);
      tone(96, 0, d, 'square', 0.08, 96 + n * 18);
      noise(0, d, 0.2, 260, 160, 0.7);
      noise(d - 0.05, 0.4, 0.38, 5200, 3200, 0.6);
      break;
    }
    case 'fanfare':
      [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.13, 0.32, 'triangle', 0.3));
      tone(1047, 0.55, 0.6, 'triangle', 0.3);
      break;
    case 'tick':
      tone(1100, 0, 0.05, 'square', 0.12);
      break;
    case 'dice': // dice tumbling and settling: clicks that thin out and fade
      for (let i = 0; i < 9; i++) {
        const at = i * 0.045 + i * i * 0.004;
        noise(at, 0.035, 0.55 * (1 - i / 11), 2600 + Math.random() * 1800, 900, 3);
        tone(1500 + Math.random() * 900, at, 0.02, 'square', 0.06 * (1 - i / 11));
      }
      noise(0.5, 0.06, 0.3, 500, 250, 2);
      break;
    case 'card-turbo': // engine rev
      tone(110, 0, 0.5, 'sawtooth', 0.28, 520);
      tone(220, 0.05, 0.45, 'square', 0.12, 1040);
      noise(0, 0.5, 0.3, 400, 3600);
      break;
    case 'card-reverse': // tape rewind
      tone(1300, 0, 0.5, 'sawtooth', 0.2, 160);
      noise(0, 0.5, 0.35, 2600, 500, 4);
      for (let i = 0; i < 5; i++) tone(700 - i * 90, 0.08 * i, 0.05, 'square', 0.1);
      break;
    case 'card-shield': // metallic raise
      tone(1050, 0, 0.5, 'sine', 0.3);
      tone(1580, 0.02, 0.45, 'triangle', 0.2);
      tone(2100, 0.04, 0.35, 'sine', 0.12);
      noise(0, 0.12, 0.3, 5000, 2500, 3);
      break;
    case 'card-invincible': // sparkle
      [1200, 1500, 1800, 2200, 2600, 3100].forEach((f, i) => tone(f, i * 0.07, 0.3, 'sine', 0.16));
      tone(660, 0, 0.6, 'triangle', 0.12, 1320);
      break;
    case 'card-rain': // rain and a rumble of thunder
      noise(0, 0.9, 0.3, 5200, 3800, 0.7);
      noise(0.25, 0.7, 0.9, 140, 60, 0.6);
      tone(55, 0.25, 0.7, 'sine', 0.5, 35);
      break;
    case 'card-swap': // there and back
      noise(0, 0.25, 0.4, 500, 2800);
      noise(0.22, 0.25, 0.4, 2800, 500);
      tone(400, 0, 0.25, 'triangle', 0.18, 900);
      tone(900, 0.22, 0.25, 'triangle', 0.18, 400);
      break;
    case 'card-miss': // car horn
      tone(440, 0, 0.22, 'square', 0.2); tone(554, 0, 0.22, 'square', 0.2);
      tone(440, 0.3, 0.35, 'square', 0.2); tone(554, 0.3, 0.35, 'square', 0.2);
      noise(0.62, 0.3, 0.25, 3000, 1200, 2);
      break;
    case 'card-marsh': // squelchy mud
      [0, 0.18, 0.36, 0.5].forEach((t, i) => tone(240 - i * 25, t, 0.16, 'sine', 0.5, 70));
      noise(0, 0.7, 0.35, 380, 140, 1.5);
      break;
    case 'card-flood': // rushing water
      noise(0, 0.9, 0.55, 700, 250, 0.8);
      noise(0, 0.25, 0.45, 3800, 1400, 1);
      tone(160, 0.1, 0.7, 'sine', 0.3, 90);
      break;
  }
  level = 1;
}
