import { seal, open, roundOf, opensAt, keyUrl } from './seal.js';
import { makeStage } from './letter.js';
const $ = i => document.getElementById(i), calm = matchMedia('(prefers-reduced-motion:reduce)').matches, KEY = 'sealed-letters';
for (const f of ['20px "Instrument Serif"', 'italic 20px "Instrument Serif"', '20px "JetBrains Mono"']) await document.fonts.load(f).catch(() => { });

// the picture is a bonus: if WebGL is missing, the lock still works
let S = null; try { S = makeStage($('gl')); } catch { }
const day = ms => new Date(ms).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ease = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); }, mix = (a, b, t) => a + (b - a) * t;
let pose = () => { }, saved = []; try { const v = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(v)) saved = v.filter(x => typeof x === 'string'); } catch { }

const far = () => Math.max(1, .62 / (innerWidth / innerHeight)); // step back on narrow screens
function idle() { if (!S) return; S.env.g.visible = true; S.seal(1); S.paper.g.visible = false; S.env.g.rotation.y = .3; S.rest(.95, 2.42, -.3); S.look([.1, 7.4 * far(), 5.3 * far()], [0, 0, 1.12]); S.draw(); }
function sealedPose() { idle(); if (!S) return; S.look([.1, 8.4 * far(), 5 * far()], [0, 0, 1.0], 26, -innerHeight * .24); S.draw(); }
function to(v) { document.body.dataset.view = v; pose = v === 'seal' ? () => { } : v === 'sealed' ? sealedPose : idle; pose(); if (v === 'open') mine(); scrollTo(0, 0); }
function size() { if (!S) return; S.size(innerWidth, innerHeight, Math.min(2, devicePixelRatio || 1)); pose(); }
addEventListener('resize', size);
document.querySelectorAll('[data-to]').forEach(b => b.addEventListener('click', () => to(b.dataset.to)));

// ---------- sealing ----------
const play = (sec, f) => new Promise(done => { const t0 = performance.now(); const go = t => { const u = Math.min(1, Math.max(0, (t - t0) / 1000 / sec)); f(u); S.draw(); u < 1 ? requestAnimationFrame(go) : done(); }; requestAnimationFrame(go); });
async function film(text, sealed, year) {
  const k = far(), say = t => { $('say').textContent = t; }; S.wax.mark(String(year)); S.paper.write(text, sealed); S.env.g.visible = S.stamp.visible = S.pour.visible = false; S.env.g.rotation.y = 0; S.paper.g.visible = true; S.paper.fold(0, 0); S.paper.g.position.set(0, .012, 0);
  say('your letter'); let n = 0; await play(3.2, u => { S.paper.lock(ease((u - .15) / .75), n++); if (u > .2) say('now it’s ciphertext'); S.look([0, 8.2 * k, 3 * k], [0, 0, -.05]); });
  S.paper.lock(1); S.env.g.visible = true;
  await play(10, u => { S.seal(u); const a = ease((u - .40) / .22); say(u < .56 ? 'into the envelope' : 'sealed with the year'); S.look([0, mix(9.6, 5.2, a) * k, mix(4.6, 3.8, a) * k], [0, 0, mix(-.75, S.TIP, a)]); });
}
$('write').addEventListener('submit', async e => {
  e.preventDefault(); const text = $('letter').value.trim(), [y, m, d] = $('date').value.split('-').map(Number), at = new Date(y, m - 1, d).getTime(); if (!text) return $('letter').focus();
  $('go').disabled = true;
  try {
    const sealed = await seal(text, at); $('out').value = sealed; saved = [sealed, ...saved].slice(0, 20); try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch { }
    $('when').textContent = `sealed until ${day(at)}`; $('copy').textContent = 'copy sealed letter'; to('seal'); if (S && !calm) await film(text, sealed, y); else S?.wax.mark(String(y));
    $('letter').value = ''; to('sealed');
  } catch { to('write'); $('date').setCustomValidity('That didn’t seal. Try another date.'); $('date').reportValidity(); }
  $('go').disabled = false;
});
$('date').addEventListener('input', () => $('date').setCustomValidity(''));
$('copy').addEventListener('click', async () => { try { await navigator.clipboard.writeText($('out').value); $('copy').textContent = 'copied'; } catch { $('out').focus(); $('out').select(); $('copy').textContent = 'press copy on your keyboard'; } });

// ---------- opening ----------
function mine() { $('mine').replaceChildren(...saved.map(s => { const b = document.createElement('button'); b.type = 'button'; let t; try { t = opensAt(roundOf(s)); } catch { return ''; } b.textContent = day(t); b.setAttribute('aria-label', 'use my letter for ' + day(t)); b.addEventListener('click', () => { $('in').value = s; check(); }); return b; })); }
function check() {
  const s = $('in').value.trim(); $('step2').hidden = true; if (!s) return void ($('info').textContent = '');
  try { const r = roundOf(s), t = opensAt(r), ready = Date.now() >= t; $('info').textContent = ready ? `This one opened on ${day(t)}.` : `Too early. The key for this letter comes out on ${day(t)}.`; if (ready) { $('get').href = keyUrl(r); $('step2').hidden = false; } }
  catch { $('info').textContent = 'That isn’t a whole sealed letter. Copy it again, with the BEGIN and END lines.'; }
}
$('in').addEventListener('input', check);
$('open').addEventListener('submit', async e => {
  e.preventDefault(); const raw = $('key').value, k = /"signature"\s*:\s*"([0-9a-f]+)"/i.exec(raw)?.[1] || /^\s*([0-9a-f]{96})\s*$/i.exec(raw)?.[1]; if (!k) return void ($('info').textContent = 'Paste everything from the drand page. The key is the part called signature.');
  try { $('words').textContent = await open($('in').value.trim(), k); to('read'); } catch { $('info').textContent = 'That key doesn’t fit this letter. Use the link above to get the right one.'; }
});

const tomorrow = new Date(); tomorrow.setDate(tomorrow.getDate() + 1); $('date').min = iso(tomorrow); $('date').max = '2045-12-31';
size(); to('write');
const hot = window.claude?.hot; hot?.snapshot(() => ({ l: $('letter').value, d: $('date').value, i: $('in').value, v: document.body.dataset.view, o: $('out').value, w: $('when').textContent }));
hot?.ready?.(d => { if (!d) return; if (d.l) $('letter').value = d.l; if (d.d) $('date').value = d.d; if (d.i) { $('in').value = d.i; check(); } if (d.o) { $('out').value = d.o; $('when').textContent = d.w; } if (d.v === 'open' || (d.v === 'sealed' && d.o)) to(d.v); });
