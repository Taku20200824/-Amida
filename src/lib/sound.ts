/** Tiny synthesized sound effects via the Web Audio API (no audio files needed). */

type Ctx = AudioContext;
let ctx: Ctx | null = null;

function audio(): Ctx | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
    }
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.18) {
  const c = audio();
  if (!c) return;
  const t0 = c.currentTime + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(gain, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(c.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

export const sounds = {
  start() {
    tone(660, 0, 0.12, 'triangle', 0.12);
    tone(880, 0.07, 0.14, 'triangle', 0.1);
  },
  tick() {
    tone(1200, 0, 0.04, 'square', 0.03);
  },
  arrive() {
    tone(784, 0, 0.18, 'sine', 0.14);
    tone(1046.5, 0.08, 0.25, 'sine', 0.12);
  },
  win() {
    const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => tone(f, i * 0.09, 0.32, 'triangle', 0.16));
    tone(1567.98, notes.length * 0.09, 0.6, 'sine', 0.14);
  },
  lose() {
    tone(392, 0, 0.18, 'sine', 0.1);
    tone(311.1, 0.14, 0.3, 'sine', 0.1);
  },
  penalty() {
    tone(180, 0, 0.35, 'sawtooth', 0.1);
    tone(140, 0.18, 0.45, 'sawtooth', 0.1);
  },
  complete() {
    [659.25, 783.99, 987.77, 1318.5].forEach((f, i) => tone(f, i * 0.07, 0.25, 'sine', 0.1));
  },
  click() {
    tone(900, 0, 0.05, 'sine', 0.06);
  },
};

export type SoundName = keyof typeof sounds;
