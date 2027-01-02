const $ = id => document.getElementById(id), INKS = ['#1B1716', '#D4708E', '#8FA676'], NS = 'http://www.w3.org/2000/svg';
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

// ---- the whole trick: squish the note and keep it after the # in the link
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());
async function pack(note) {
  const small = await through(new TextEncoder().encode(JSON.stringify(note)), new CompressionStream('deflate-raw'));
  return btoa(String.fromCharCode(...small)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function unpack(text) {
  const bytes = Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const n = JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw'))));
  const s = (v, max) => String(v ?? '').slice(0, max);
  const d = (Array.isArray(n.d) ? n.d : []).slice(0, 200).map(l => [Math.min(2, Math.max(0, l[0] | 0)), ...l.slice(1, 1201).map(v => Math.min(290, Math.max(0, +v || 0)))]);
  return { t: s(n.t, 30), w: s(n.w, 60), n: s(n.n, 500), d };
}

const dressAll = () => {};

// ---- drawing. a line is [ink, x, y, x, y, ...] on a 290 x 200 pad
let lines = [], ink = 0, now = null;
function draw(cv, ls, upTo = 1e9) {
  const k = devicePixelRatio || 1, w = cv.clientWidth, h = cv.clientHeight; if (cv.width != Math.round(w * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
  const g = cv.getContext('2d'), z = cv.width / 290; g.setTransform(z, 0, 0, z, 0, 0); g.clearRect(0, 0, 290, 200); g.lineCap = g.lineJoin = 'round'; g.lineWidth = 4.5;
  for (const [c, ...p] of ls) { if (upTo <= 0) break; g.strokeStyle = INKS[c]; g.beginPath(); g.moveTo(p[0], p[1]); if (p.length < 4) g.lineTo(p[0] + .1, p[1]);
    for (let i = 2; i < p.length && upTo > 0; i += 2, upTo--) g.quadraticCurveTo(p[i - 2], p[i - 1], (p[i - 2] + p[i]) / 2, (p[i - 1] + p[i + 1]) / 2); g.stroke(); }
}
const pad = $('pad'), at = e => { const r = pad.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / r.width * 290), Math.round((e.clientY - r.top) / r.height * 200)]; };
pad.onpointerdown = e => { pad.setPointerCapture?.(e.pointerId); lines.push(now = [ink, ...at(e)]); draw(pad, lines); };
pad.onpointermove = e => { if (!now) return; const [x, y] = at(e), n = now.length; if (Math.hypot(x - now[n - 2], y - now[n - 1]) < 4 || n > 1198) return; now.push(x, y); draw(pad, lines); };
pad.onpointerup = pad.onpointercancel = () => now = null;
$('undo').onclick = () => { lines.pop(); draw(pad, lines); };
INKS.forEach((c, i) => { const b = document.createElement('button'); b.className = 'ink'; b.type = 'button'; b.style.background = c; b.setAttribute('aria-label', ['black', 'pink', 'green'][i] + ' ink'); b.setAttribute('aria-pressed', i == 0);
  b.onclick = () => { ink = i; document.querySelectorAll('.ink').forEach((q, j) => q.setAttribute('aria-pressed', j == i)); }; $('undo').before(b); });

const link = async () => location.href.split('#')[0] + '#' + await pack({ t: $('to').value.trim(), w: $('wh').value.trim(), n: $('no').value.trim(), d: lines });
$('make').onclick = async () => {
  if (!$('no').value.trim() && !lines.length) { $('msg').textContent = 'write or draw something first!'; return; }
  const url = await link();
  try { await navigator.clipboard.writeText(url); $('msg').textContent = 'copied! go send it to them.'; } catch { $('msg').textContent = url; }
};

// ---- the envelope
const env = (o = 0) => `<span class="sheet" style="transform:translate(-50%, ${-Math.max(0, Math.min(1, o / 1.6)) * 60}%) rotate(${-1.5 + o}deg)"></span><img src="art/envelope.webp" alt="" draggable="false">`;
const run = (ms, f) => new Promise(done => { if (calm) { f(1); return done(); } const t0 = performance.now(), go = () => { const u = Math.min(1, (performance.now() - t0) / ms); f(u); u < 1 ? requestAnimationFrame(go) : done(); }; go(); });
const show = id => { ['write', 'open', 'card'].forEach(s => $(s).hidden = s != id); dressAll(); scrollTo(0, 0); };

async function start() {
  const h = location.hash.slice(1); let note = null;
  if (h) try { note = await unpack(h); } catch { $('msg').textContent = 'that link got cut off. ask them to send it again!'; }
  if (!note) { show('write'); draw(pad, lines); return; }
  show('open'); $('when').textContent = note.w ? 'open when ' + note.w : 'a note for ' + (note.t || 'you'); $('env').innerHTML = env(0);
  $('env').onclick = async () => {
    $('env').onclick = null; $('hint').textContent = ''; await run(1100, u => $('env').innerHTML = env(u * 2));
    $('hi').textContent = note.t ? 'hi ' + note.t + '!' : 'hi!'; $('txt').textContent = note.n; $('pic').hidden = !note.d.length; show('card');
    const n = note.d.reduce((a, l) => a + l.length / 2, 0); await run(Math.min(3200, 500 + n * 14), u => draw($('pic'), note.d, n * u)); draw($('pic'), note.d);
  };
}
$('back').onclick = () => { history.replaceState(null, '', location.pathname + location.search); start(); };
addEventListener('hashchange', start); addEventListener('resize', () => { dressAll(); draw(pad, lines); });
document.fonts.ready.then(dressAll); start();
