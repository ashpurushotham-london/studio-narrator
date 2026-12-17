/** Tiny WebAudio sounds. Nothing is downloaded, and it all respects the mute switch. */
let ctx: AudioContext | null = null;

export const isMuted = () => localStorage.getItem('chaos.muted') === '1';
export const setMuted = (m: boolean) => localStorage.setItem('chaos.muted', m ? '1' : '0');

/** Browsers only allow audio after a tap, so unlock it on the first one. */
export function unlockAudio() {
  try {
    ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
  } catch {
    /* no audio available */
  }
}

/** A two-tone emergency siren that swoops up and down for about two seconds. */
export function playSiren() {
  if (isMuted() || !ctx || ctx.state !== 'running') return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'square';
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(0.12, t0 + 0.05);
  gain.gain.setValueAtTime(0.12, t0 + 1.85);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.1);
  for (let i = 0; i < 4; i++) {
    osc.frequency.setValueAtTime(620, t0 + i * 0.5);
    osc.frequency.linearRampToValueAtTime(980, t0 + i * 0.5 + 0.25);
    osc.frequency.linearRampToValueAtTime(620, t0 + i * 0.5 + 0.5);
  }
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + 2.15);
}
