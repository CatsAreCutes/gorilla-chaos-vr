/* Synthesized Christmas music: public-domain carols played on a music-box style synth. No audio files. */
import { audioCtx } from './audio.js';

const N = (s, d) => [s, d];
const JINGLE = { bpm: 150, notes: [
  N(4, 1), N(4, 1), N(4, 2), N(4, 1), N(4, 1), N(4, 2), N(4, 1), N(7, 1), N(0, 1.5), N(2, 0.5), N(4, 4),
  N(5, 1), N(5, 1), N(5, 1.5), N(5, 0.5), N(5, 1), N(4, 1), N(4, 1), N(4, 0.5), N(4, 0.5), N(4, 1), N(2, 1), N(2, 1), N(4, 1), N(2, 2), N(7, 2)] };
const WISH = { bpm: 125, notes: [
  N(7, 1), N(12, 1), N(12, 0.5), N(14, 0.5), N(12, 0.5), N(11, 0.5), N(9, 1), N(9, 1), N(9, 1), N(14, 1), N(14, 0.5), N(16, 0.5), N(14, 0.5), N(12, 0.5),
  N(11, 1), N(7, 1), N(7, 1), N(16, 1), N(16, 0.5), N(17, 0.5), N(16, 0.5), N(14, 0.5), N(12, 1), N(9, 1), N(7, 0.5), N(7, 0.5), N(9, 1), N(14, 1), N(11, 1), N(12, 2)] };
const DECK = { bpm: 135, notes: [
  N(12, 1.5), N(11, 0.5), N(9, 1), N(7, 1), N(5, 1), N(7, 1), N(9, 1), N(5, 1), N(7, 0.5), N(9, 0.5), N(11, 0.5), N(7, 0.5), N(9, 1.5), N(7, 0.5), N(5, 1), N(4, 1), N(2, 2)] };
const SONGS = [JINGLE, WISH, DECK];
const BASE = 261.63;                       // middle C
const hz = s => BASE * Math.pow(2, s / 12);

let timer = null, nextT = 0, songI = 0, noteI = 0, master = null, vol = 0.5, wanted = false;

function bell(c, t, f, dur, v) {
  for (const [m, a, d] of [[1, 1, 1], [2.01, 0.35, 0.5], [3.98, 0.12, 0.25]]) {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = f * m;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v * a, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur * d + 0.25);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur * d + 0.3);
  }
}
function pump() {
  const c = audioCtx();
  if (!c || !master) return;
  while (nextT < c.currentTime + 0.4) {
    const song = SONGS[songI], beat = 60 / song.bpm;
    if (noteI >= song.notes.length) { noteI = 0; songI = (songI + 1) % SONGS.length; nextT += beat * 2; continue; }
    const [semi, d] = song.notes[noteI];
    bell(c, nextT, hz(semi), d * beat, 0.16);
    if (noteI % 4 === 0) bell(c, nextT, hz(semi - 24), beat * 2, 0.1);   // soft low bell underneath
    nextT += d * beat; noteI++;
  }
}
export const music = {
  get on() { return wanted; },
  start() {
    wanted = true;
    const c = audioCtx();
    if (!c) return;
    if (!master) { master = c.createGain(); master.connect(c.destination); }
    master.gain.cancelScheduledValues(c.currentTime);
    master.gain.setTargetAtTime(vol, c.currentTime, 0.4);
    if (!timer) { nextT = c.currentTime + 0.1; timer = setInterval(pump, 120); }
  },
  stop() {
    wanted = false;
    const c = audioCtx();
    if (master && c) master.gain.setTargetAtTime(0, c.currentTime, 0.25);
    if (timer) { clearInterval(timer); timer = null; }
  },
  toggle() { if (wanted) music.stop(); else music.start(); return wanted; },
  setVolume(v) { vol = v; const c = audioCtx(); if (wanted && master && c) master.gain.setTargetAtTime(v, c.currentTime, 0.4); }
};
