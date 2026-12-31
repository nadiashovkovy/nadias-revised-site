// Every sound is synthesized with Web Audio, so there are no audio files to load.
let ac, out, nz, muted = false;
export const log = []; // a film script can read which sound played when
export const mute = () => { muted = !muted; if (out) out.gain.value = muted ? 0 : .6; return muted; };
export function wake() {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { ac = new A(); } catch { return; }
  out = ac.createGain(); out.gain.value = muted ? 0 : .6; out.connect(ac.destination); nz = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
const tone = (f, g, t, at = 0) => { if (!ac) return; const n = ac.currentTime + at, o = ac.createOscillator(), v = ac.createGain(); o.frequency.value = f; v.gain.setValueAtTime(0, n); v.gain.linearRampToValueAtTime(g, n + .004); v.gain.exponentialRampToValueAtTime(.0003, n + t); o.connect(v).connect(out); o.start(n); o.stop(n + t + .05); };
const wash = (f, f2, g, t) => { if (!ac) return; const n = ac.currentTime, s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = nz; s.loop = true; b.type = 'bandpass'; b.Q.value = .8; b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(f2, n + t); v.gain.setValueAtTime(0, n); v.gain.linearRampToValueAtTime(g, n + t * .25); v.gain.exponentialRampToValueAtTime(.0003, n + t); s.connect(b).connect(v).connect(out); s.start(n); s.stop(n + t + .05); };
const box = (f, at = 0, g = .12) => { tone(f, g, 1.6, at); tone(f * 3.01, g * .28, .6, at); tone(f * 5.4, g * .1, .25, at); };
const SC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5, 1568];
const S = { tap: () => tone(620, .08, .08), clink: () => { tone(2093, .06, .7); tone(3322, .035, .5); }, shake: () => { wash(2600, 900, .10, .9); tone(1760, .02, .5, .1); tone(2349, .02, .5, .22); }, grow: () => { [0, 2, 4].forEach((k, i) => box(SC[k], i * .07, .07)); }, lit: k => { for (let i = 0; i < 4; i++) box(SC[Math.min(8, (k || 0) + i)], i * .11, .10); } };
export const play = (k, a) => { log.push([k, a]); S[k]?.(a); };
