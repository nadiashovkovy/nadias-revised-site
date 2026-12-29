// Every sound is synthesized with Web Audio, so there are no audio files to load.
let ac, out, nz, loops = {};
export let muted = false;
export function mute() { muted = !muted; if (out) out.gain.value = muted ? 0 : .7; return muted; }
export function wake() {
  if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; }
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
  try { ac = new A(); } catch { return; }
  out = ac.createGain(); out.gain.value = muted ? 0 : .7; out.connect(ac.destination);
  nz = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = nz.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}
function burst(f, q, g, t, type = 'bandpass', f2 = f, at = 0) {
  if (!ac) return; const n = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain();
  s.buffer = nz; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, n); b.frequency.exponentialRampToValueAtTime(f2, n + t); b.Q.value = q;
  v.gain.setValueAtTime(0, n); v.gain.linearRampToValueAtTime(g, n + .006); v.gain.exponentialRampToValueAtTime(.0004, n + t); s.connect(b).connect(v).connect(out); s.start(n, Math.random()); s.stop(n + t + .05);
}
function tone(f, g, t, f2 = f, type = 'sine', at = 0) {
  if (!ac) return; const n = ac.currentTime + at, o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, n); o.frequency.exponentialRampToValueAtTime(f2, n + t);
  v.gain.setValueAtTime(0, n); v.gain.linearRampToValueAtTime(g, n + .005); v.gain.exponentialRampToValueAtTime(.0004, n + t); o.connect(v).connect(out); o.start(n); o.stop(n + t + .05);
}
export const log = []; // a film script can read which sound played when
const S = {
  tap: () => tone(520, .12, .08, 380), plop: () => { tone(210 + Math.random() * 60, .3, .12, 90); burst(900, 1, .12, .06); }, tick: () => tone(1500, .05, .05, 1200),
  slice: () => { burst(5200, 1.4, .3, .2, 'bandpass', 2300); tone(150, .4, .1, 70, 'sine', .14); burst(700, .8, .3, .05, 'lowpass', 300, .14); },
  good: () => { tone(660, .12, .28); tone(990, .1, .4, 990, 'sine', .08); }, thud: () => { tone(110, .45, .16, 60); burst(400, .7, .16, .08); }, clink: () => { tone(2350, .07, .5); tone(3480, .04, .35); },
  star: k => tone([523, 659, 784, 988, 1175][k], .13, .55, undefined, 'triangle'), sprinkle: () => burst(7000 + Math.random() * 2500, 6, .09, .03)
};
export function play(k, a) { log.push([k, a]); if (S[k]) S[k](a); }
export function loop(k, on, x = 1) {
  if (!!loops[k] !== !!on) log.push([k, on ? 'on' : 'off']);
  if (!ac) { loops[k] = on ? 1 : 0; return; }
  let l = loops[k]; if (l === 1) l = 0;
  if (on && !l) {
    const s = ac.createBufferSource(), b = ac.createBiquadFilter(), v = ac.createGain(), o = ac.createOscillator(), og = ac.createGain(); s.buffer = nz; s.loop = true; b.type = 'bandpass';
    const [f, q, w, r] = { grain: [4200, .9, 900, 17], liquid: [780, 2.4, 330, 9], squeeze: [520, 3, 120, 5], stir: [900, 1.1, 260, 3] }[k];
    b.frequency.value = f; b.Q.value = q; o.frequency.value = r; og.gain.value = w; o.connect(og).connect(b.frequency); v.gain.value = 0; s.connect(b).connect(v).connect(out); s.start(0, Math.random()); o.start(); l = loops[k] = { s, v, o };
  }
  if (l && l.v) { l.v.gain.setTargetAtTime(on ? { grain: .2, liquid: .34, squeeze: .16, stir: .3 }[k] * x : 0, ac.currentTime, .05); if (!on) { l.s.stop(ac.currentTime + .4); l.o.stop(ac.currentTime + .4); loops[k] = 0; } } else if (!on) loops[k] = 0;
}
