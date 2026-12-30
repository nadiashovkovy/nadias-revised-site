// Every sound is synthesized with Web Audio, so there are no audio files to load.
let ac, out, nz, muted = false;
export const mute = () => { muted = !muted; if (out) out.gain.value = muted ? 0 : .6; return muted; };
export function wake() {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { ac = new A(); } catch { return; }
  out = ac.createGain(); out.gain.value = muted ? 0 : .6; out.connect(ac.destination); nz = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
const tone = (f, g, t, at = 0, hold = 0, type = 'sine') => { const n = ac.currentTime + at, o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.value = f; v.gain.setValueAtTime(0, n); v.gain.linearRampToValueAtTime(g, n + .003); v.gain.setValueAtTime(g, n + .003 + hold); v.gain.exponentialRampToValueAtTime(.0003, n + .003 + hold + t); o.connect(v).connect(out); o.start(n); o.stop(n + hold + t + .05); };
const hiss = (f, q, g, t, at = 0) => { const n = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(); s.buffer = nz; b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; v.gain.setValueAtTime(g, n); v.gain.exponentialRampToValueAtTime(.0003, n + t); s.connect(b).connect(v).connect(out); s.start(n, Math.random() * .5, t + .05); };
const ROW = [697, 770, 852, 941], COL = [1209, 1336, 1477], PAD = '123456789*0#', SC = [0, 2, 4, 7, 9];
const S = {
  key: c => { hiss(3200, 1.5, .25, .02); const i = PAD.indexOf(c); if (i >= 0) { tone(ROW[Math.floor(i / 3)], .07, .04, 0, .12); tone(COL[i % 3], .07, .04, 0, .12); } else tone(880, .05, .06); },
  off: i => { hiss(2400, 2, .3, .03); tone(330 * 2 ** ((SC[i % 5] + 12 * Math.floor(i / 5)) / 12), .06, .5, .02); },
  on: () => { hiss(1500, 2, .35, .035); tone(190, .12, .07); },
  flip: () => { hiss(2600, 1.2, .3, .03); hiss(1300, 1, .5, .05, .13); tone(150, .22, .09, .13); },
  shut: () => { hiss(1800, .9, .8, .05); tone(120, .35, .12); tone(1900, .03, .25, .01); },
  snap: () => { hiss(3400, 1, .5, .03); hiss(2200, 1, .4, .05, .09); },
  buzz: () => { for (const a of [0, .45]) { tone(172, .10, .03, a, .3, 'square'); tone(86, .12, .03, a, .3, 'triangle'); } },
};
export const play = (k, a) => { if (ac && !muted) S[k]?.(a); };
