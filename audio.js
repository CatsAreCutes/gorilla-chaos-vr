/* Small synthesized sound effects for the roulette table. No audio files needed. */
let AC = null, noiseBuf = null;

function ctx() {
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    if (AC.state === 'suspended') AC.resume();
    return AC;
  } catch (e) { return null; }
}
function noise(c) {
  if (!noiseBuf) {
    noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 1.5), c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}
function burst(c, t, dur, vol, f0, f1, type) {
  const src = c.createBufferSource(); src.buffer = noise(c);
  const f = c.createBiquadFilter(); f.type = type || 'lowpass';
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f); f.connect(g); g.connect(c.destination);
  src.start(t, Math.random() * 0.5); src.stop(t + dur + 0.05);
}
function tone(c, t, f0, f1, dur, vol, type) {
  const o = c.createOscillator(), g = c.createGain();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t); o.stop(t + dur + 0.02);
}

export const audioCtx = ctx;
export const audio = {
  muted: false,
  /* revolver shot: sharp crack, low thump, and a room tail */
  shot() {
    const c = !this.muted && ctx(); if (!c) return;
    const t = c.currentTime;
    burst(c, t, 0.5, 0.6, 7000, 300, 'lowpass');
    burst(c, t, 0.06, 0.5, 9000, 2500, 'highpass');
    tone(c, t, 120, 35, 0.4, 0.7, 'sine');
    burst(c, t + 0.09, 0.9, 0.16, 1800, 150, 'lowpass');
  },
  /* hammer falls on an empty chamber */
  click() {
    const c = !this.muted && ctx(); if (!c) return;
    const t = c.currentTime;
    tone(c, t, 2600, 1800, 0.018, 0.12, 'square');
    tone(c, t + 0.035, 1500, 900, 0.03, 0.1, 'square');
    burst(c, t, 0.03, 0.12, 5000, 1500, 'bandpass');
  },
  /* cylinder spinning: a ratchet that slows down */
  spin(dur = 0.9) {
    const c = !this.muted && ctx(); if (!c) return;
    const t = c.currentTime;
    let at = 0, gap = 0.035;
    while (at < dur) {
      tone(c, t + at, 1700 + Math.random() * 500, 1100, 0.012, 0.045, 'square');
      at += gap; gap *= 1.09;
    }
  },
  cock() {
    const c = !this.muted && ctx(); if (!c) return;
    const t = c.currentTime;
    tone(c, t, 1400, 800, 0.02, 0.07, 'square');
    tone(c, t + 0.07, 1900, 1200, 0.02, 0.07, 'square');
  },
  thud() {
    const c = !this.muted && ctx(); if (!c) return;
    const t = c.currentTime;
    tone(c, t, 90, 40, 0.25, 0.4, 'sine');
    burst(c, t, 0.12, 0.2, 800, 150, 'lowpass');
  },
  splat() {
    const c = !this.muted && ctx(); if (!c) return;
    burst(c, c.currentTime, 0.16, 0.15, 900, 200, 'bandpass');
  },
  bell() {
    const c = !this.muted && ctx(); if (!c) return;
    const t = c.currentTime;
    [880, 1318, 1760].forEach((f, i) => tone(c, t + i * 0.12, f, f * 0.99, 0.6, 0.06, 'triangle'));
  }
};
