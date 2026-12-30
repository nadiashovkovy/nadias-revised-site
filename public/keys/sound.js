// Every sound is made from maths, so there are no audio files to load.
// Each of the 33 keys has its own sound in each of the three sets: rain, vinyl and piano.
export const ROWS = [[...'qwertyuiop'], [..."asdfghjkl'"], [...'zxcvbnm,.?'], ['back', 'space', 'enter']];
const F = n => 440 * 2 ** ((n - 69) / 12), TAU = Math.PI * 2;
const PENT = [65, 67, 69, 72, 74, 77, 79, 81, 84, 86]; // F major pentatonic
let sd = 3; const rnd = () => { sd = (sd * 16807) % 2147483647; return sd / 1073741823.5 - 1; };

export function engine(ctx, dest = ctx.destination) {
  const SR = ctx.sampleRate, cache = new Map(), beds = {};
  // ---------- small building blocks, all writing into a Float32Array ----------
  const buf = s => new Float32Array(Math.ceil(s * SR));
  // a ringing mode: a sine that dies away
  const ring = (o, f, g, dec, at = 0, atk = .001) => { const a = Math.floor(at * SR), w = TAU * f / SR, r = Math.exp(-dec / SR), k = 2 * r * Math.cos(w), at1 = atk * SR; let y1 = -g * Math.sin(w) / r, y2 = -g * Math.sin(2 * w) / (r * r); for (let i = a, n = 0; i < o.length; i++, n++) { const y = k * y1 - r * r * y2; y2 = y1; y1 = y; o[i] += y * (n < at1 ? n / at1 : 1); } return o; };
  // filtered noise burst: low and high are one-pole cutoffs
  const puff = (o, g, dec, low, high = 20, at = 0, atk = .001) => { const a = Math.floor(at * SR), kl = 1 - Math.exp(-TAU * low / SR), kh = 1 - Math.exp(-TAU * high / SR); let l = 0, l2 = 0, h = 0; for (let i = a; i < o.length; i++) { const t = (i - a) / SR; l += kl * (rnd() - l); l2 += kl * (l - l2); h += kh * (l2 - h); o[i] += (l2 - h) * g * Math.exp(-t * dec) * Math.min(1, t / atk); } return o; };
  // a bubble closing in water: the pitch climbs as it shrinks
  const blip = (out, freq, gain, decay, at = 0, up = .5) => {
    const start = Math.floor(at * SR); let phase = 0;
    for (let i = start; i < out.length; i++) {
      const t = (i - start) / SR;
      // a raindrop: the pitch climbs as it rings
      const bend = 1 + up * (1 - Math.exp(-16 * t));
      phase += TAU * freq * bend / SR;
      const fade = Math.exp(-t * decay);
      out[i] += Math.sin(phase) * gain * fade;
    }
    return out;
  };
  const sweep = (o, f0, f1, k, g, dec, at = 0) => { const a = Math.floor(at * SR); let p = 0; for (let i = a; i < o.length; i++) { const t = (i - a) / SR; p += TAU * (f1 + (f0 - f1) * Math.exp(-t * k)) / SR; o[i] += Math.sin(p) * g * Math.exp(-t * dec) * Math.min(1, t / .001); } return o; };
  const lowpass = (o, f) => { const k = 1 - Math.exp(-TAU * f / SR); let a = 0, b = 0; for (let i = 0; i < o.length; i++) { a += k * (o[i] - a); b += k * (a - b); o[i] = b; } return o; };
  const dust = (o, g, n) => { for (let i = 0; i < n; i++) { const a = Math.floor((rnd() * .5 + .5) * (o.length - 300)), v = g * (.3 + .7 * Math.abs(rnd())); for (let j = 0; j < 40; j++) o[a + j] += rnd() * v * Math.exp(-j / 7); } return o; };

  // ---------- rain: water, glass jars, then an umbrella ----------
  const rain = (id, r, c) => {
    if (r === 0) { const o = buf(.7), f = F(PENT[c] + 7); blip(o, f, .5, 17); blip(o, f * 1.5, .16, 30, .052); puff(o, .5, 260, 9000, 1500); return o; }
    if (r === 1) { const o = buf(1.5), f = F(PENT[c]); ring(o, f, .42, 5.2); ring(o, f * 2.74, .15, 11); ring(o, f * 5.2, .06, 22); blip(o, f * 1.02, .10, 24, .03); puff(o, .4, 300, 9000, 2000); return o; }
    if (r === 2) { const o = buf(.6), f = F([41, 43, 45, 48, 50, 53, 55, 57, 60, 62][c]); sweep(o, f * 1.9, f, 60, .62, 15); ring(o, f * 1.59, .2, 24); puff(o, 2.2, 55, 2600, 300); return o; }
    if (id === 'space') { const o = buf(.9); puff(o, 1.5, 13, 3600, 500, 0, .012); for (let i = 0; i < 9; i++) blip(o, 500 + 900 * Math.abs(rnd()), .13, 32, .02 + i * .03 + .02 * Math.abs(rnd())); return o; }
    if (id === 'enter') { const o = buf(3.4); puff(o, 24, 1.5, 95, 28, 0, .28); puff(o, 12, 2.6, 150, 40, .5, .2); puff(o, .8, 11, 4200, 600, 0, .01); for (const [i, n] of [77, 81, 84, 89].entries()) blip(o, F(n), .22, 9, .03 + i * .075, .2); return o; }
    const o = buf(.7); for (let i = 0; i < 6; i++) blip(o, 1700 - i * 190, .22, 40, i * .05, -.3); return o;
  };
  // ---------- vinyl: chopped chords, dusty drums, a hand on the record ----------
  const epiano = (out, f) => { ring(out, f, .20, 3.2, 0, .006); ring(out, f * 1.004, .10, 3.6, 0, .006); ring(out, f * 2, .055, 6, 0, .004); ring(out, f * 7.02, .03, 26); };
  const tremolo = (out, hz, depth) => { for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.5) * (1 - depth * (.5 + .5 * Math.sin(TAU * hz * i / SR))); };
  const chord = (notes, len = 1.25) => {
    const out = buf(len);
    // a dusty chord, straight off the record
    for (const n of notes) epiano(out, F(n));
    tremolo(out, 5.2, .16);
    lowpass(out, 3400);
    dust(out, .1, 5);
    return out;
  };
  const bass = (n, l = .7) => { const o = buf(l), f = F(n); ring(o, f, .75, 5, 0, .005); ring(o, f * 2, .2, 9, 0, .004); ring(o, f * 3, .06, 14); return lowpass(o, 1500); };
  const pluck = n => { const o = buf(.8), N = Math.round(SR / F(n)), d = new Float32Array(N); for (let i = 0; i < N; i++) d[i] = rnd(); let l = 0; for (let i = 0; i < o.length; i++) { const j = i % N, v = d[j]; d[j] = .4965 * (v + d[(j + 1) % N]); l += .22 * (v - l); o[i] = l * .85 * Math.exp(-i / SR * 3); } return dust(o, .06, 3); };
  const scratch = (path, len) => { const o = buf(len), src = chord([57, 60, 64, 69], .8); puff(src, .9, 1.2, 4200, 700); for (let i = 0, x = 0, l = 0; i < o.length; i++) { const u = i / o.length, v = path(u); x += v; const p = ((x % 14000) + 14000) % 14000 + 200, a = Math.floor(p), s = src[a] + (src[a + 1] - src[a]) * (p - a); l += .4 * (s - l); o[i] = l * 1.1 * Math.min(1, Math.abs(v) * 1.1) * Math.min(1, u * 40, (1 - u) * 14); } return o; };
  const VINYL = {
    a: () => chord([57, 60, 64, 67, 71]), e: () => chord([53, 60, 64, 67, 69]), i: () => chord([50, 60, 65, 69, 76]), o: () => chord([48, 62, 64, 69, 76]), u: () => chord([46, 60, 62, 65, 69]),
    b: () => { const o = buf(.6); sweep(o, 150, 44, 34, 1, 7.5); puff(o, .6, 180, 3000); return o; }, d: () => { const o = buf(.4); sweep(o, 190, 62, 45, .8, 13); puff(o, .5, 200, 5000, 400); return o; },
    s: () => { const o = buf(.4); sweep(o, 260, 178, 50, .38, 20); puff(o, 2.1, 17, 6800, 900); return lowpass(o, 7500); }, c: () => { const o = buf(.4); for (const t of [0, .011, .024]) puff(o, .9, 120, 5200, 1000, t); puff(o, .9, 24, 4600, 1000, .03); return o; },
    t: () => puff(buf(.12), 3, 62, 13000, 6000), h: () => puff(buf(.5), 2.1, 13, 12000, 5600), n: () => puff(buf(.2), 2.2, 34, 9000, 4200, 0, .022), r: () => { const o = buf(.2); ring(o, 1720, .3, 70); ring(o, 890, .26, 60); return puff(o, .4, 240, 6000, 900); },
    l: () => { const o = buf(.5); sweep(o, 330, 247, 50, .62, 13); return puff(o, .5, 160, 2600, 200); }, k: () => { const o = buf(.5); sweep(o, 450, 330, 50, .55, 16); return puff(o, .5, 160, 2600, 200); },
    m: () => bass(41), g: () => bass(36), z: () => bass(29, 1), w: () => pluck(65), f: () => pluck(69), j: () => pluck(72), y: () => pluck(74), v: () => { const o = buf(1.4), f = F(77); ring(o, f, .4, 3.4); ring(o, f * 4, .1, 9); for (let i = 0; i < o.length; i++) o[i] *= 1 - .4 * (.5 + .5 * Math.sin(TAU * 6 * i / SR)); return dust(o, .06, 4); },
    p: () => scratch(u => 1.7 * Math.sin(TAU * u), .30), q: () => scratch(u => 1.9 * Math.sin(TAU * 2 * u), .42), x: () => scratch(u => 2.1 * (1 - u), .22),
    ',': () => dust(buf(.25), .9, 7), '.': () => { const o = buf(.2); return puff(o, 1.2, 90, 2600, 300); }, "'": () => { const o = buf(.4); for (let i = 0; i < 5; i++) ring(o, 5200 + i * 830, .07, 22); return o; }, '?': () => { const o = buf(.6); sweep(o, 300, 620, 5, .3, 6); return dust(o, .1, 3); },
    space: () => { const o = buf(.45); sweep(o, 120, 48, 36, .72, 11); return puff(o, .3, 160, 2200); }, back: () => scratch(u => -3.4 * (1 - u * .5), .5),
    enter: () => { const s = chord([41, 53, 60, 64, 67, 72], 2.6), o = buf(2.2); let x = 0; for (let i = 0; i < o.length; i++) { const t = i / SR, v = t < .75 ? 1 : Math.max(0, 1 - (t - .75) / 1.2) ** 1.3; x += v; const a = Math.floor(x); o[i] = (s[a] + (s[a + 1] - s[a]) * (x - a)) * 1.25; } sweep(o, 140, 44, 34, .8, 8); return o; },
  };
  const vinyl = id => { const o = VINYL[id](); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * 1.25) * .8; return o; };
  // ---------- piano: melody on top, two notes in the middle, the left hand at the bottom ----------
  const note = (out, n, g, at = 0) => {
    const f = F(n), B = .00035 * 2 ** ((n - 60) / 14), harmonics = Math.min(14, Math.floor(9000 / f)), bright = .62 + (72 - n) * .004;
    const loud = k => g * bright ** (k - 1) * (.55 + .45 * Math.abs(Math.sin(Math.PI * k / 7.6))) * .5, fade = k => (.85 + (n - 40) * .028) * (1 + k * .42);
    const string = (o, fk, a, d) => { ring(o, fk, a * .62, d * 1.9, at, .0025); ring(o, fk * 1.0006, a * .5, d * .62, at, .003); };
    // inharmonicity: real strings run sharp
    for (let k = 1; k <= harmonics; k++) {
      const fk = f * k * Math.sqrt(1 + B * k * k);
      string(out, fk, loud(k), fade(k));
    }
    puff(out, g * .75, 90, 1900 + n * 12, 120, at); ring(out, 98, g * .10, 38, at); return out;
  };
  const piano = (id, r, c) => {
    if (r === 0) return note(buf(2.8), PENT[c], .52);
    if (r === 1) { const [a, b] = [[53, 60], [55, 62], [57, 64], [60, 65], [60, 67], [62, 69], [64, 72], [65, 72], [69, 76], [72, 81]][c], o = note(buf(3), a, .30); return note(o, b, .34, .008); }
    if (r === 2) { const n = [29, 31, 33, 36, 38, 41, 43, 45, 48, 50][c], o = note(buf(3.4), n, .42); return note(o, n + 12, .26, .004); }
    if (id === 'space') { const o = note(buf(2.4), 53, .20); return puff(o, .9, 26, 320, 40); }
    if (id === 'enter') { const o = buf(4.6);[29, 41, 48, 57, 64, 67, 72, 77].forEach((n, i) => note(o, n, i < 2 ? .34 : .25, i * .038)); return o; }
    const o = buf(2);[84, 81, 79, 77, 74, 72].forEach((n, i) => note(o, n, .26, i * .055)); return o;
  };
  const MAKE = { rain, vinyl, piano }, GAIN = { rain: .62, vinyl: .62, piano: .74 }, WET = { rain: .34, vinyl: .10, piano: .30 };
  // ---------- mixer ----------
  const master = ctx.createGain(), comp = ctx.createDynamicsCompressor(), room = ctx.createConvolver(); master.gain.value = .9; comp.threshold.value = -14; comp.ratio.value = 3; comp.attack.value = .004; comp.release.value = .16; master.connect(comp).connect(dest); room.connect(master);
  { const n = Math.floor(SR * 1.7), ir = ctx.createBuffer(2, n, SR); for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let l = 0; for (let i = 0; i < n; i++) { const t = i / SR; l += (.5 - .24 * Math.min(1, t)) * (rnd() - l); d[i] = l * Math.exp(-t * 3.9) * Math.min(1, t / .012); } } room.buffer = ir; }
  const toBuf = a => { const n = Math.min(a.length, Math.floor(.02 * SR)); for (let i = 0; i < n; i++) a[a.length - 1 - i] *= i / n; const b = ctx.createBuffer(1, a.length, SR); b.copyToChannel(a, 0); return b; };
  const get = (set, id) => { const k = set + id; if (!cache.has(k)) { const r = ROWS.findIndex(q => q.includes(id)), c = ROWS[r].indexOf(id); cache.set(k, toBuf(MAKE[set](id, r, c))); } return cache.get(k); };
  const panOf = id => { const r = ROWS.findIndex(q => q.includes(id)); return r === 3 ? 0 : (ROWS[r].indexOf(id) - 4.5) / 4.5 * .5; };
  const play = (set, id, when = ctx.currentTime, vel = 1) => { const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(), w = ctx.createGain(); s.buffer = get(set, id); g.gain.value = GAIN[set] * vel; p.pan.value = panOf(id); w.gain.value = WET[set]; s.connect(g).connect(p); p.connect(master); p.connect(w).connect(room); s.start(when); };
  // the quiet layer under each set: rain outside, a needle in a groove
  const bedBuf = set => { const len = set === 'vinyl' ? 1.8 : 6, n = Math.floor(len * SR), x = Math.floor(.4 * SR), b = ctx.createBuffer(2, n, SR);
    for (let ch = 0; ch < 2; ch++) { const o = new Float32Array(n + x);
      if (set === 'rain') { puff(o, .32, 0, 5200, 700); puff(o, .5, 0, 500, 90); for (let i = 0; i < 230; i++) blip(o.subarray(Math.floor(Math.abs(rnd()) * (n - 4000)), n + x).subarray(0, 3500), 900 + 3200 * Math.abs(rnd()) ** 2, .018 + .035 * Math.abs(rnd()) ** 3, 55, 0, .3); }
      else { puff(o, .05, 0, 6000, 900); ring(o, 50, .012, 0); dust(o, .16, 26); dust(o, .45, 4); }
      const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = i < x ? o[i] * (i / x) + o[n + i] * (1 - i / x) : o[i]; } return b; };
  const bed = (set, level, when = ctx.currentTime, tau = .25) => { if (!beds[set]) { if (!level) return; const s = ctx.createBufferSource(), g = ctx.createGain(); s.buffer = bedBuf(set); s.loop = true; g.gain.value = 0; s.connect(g).connect(master); s.start(when); beds[set] = g; } beds[set].gain.setTargetAtTime(level, when, tau); };
  return { play, bed, get, master };
}
