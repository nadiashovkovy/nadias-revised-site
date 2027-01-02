const $ = id => document.getElementById(id);
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const MONTHS = 'january february march april may june july august september october november december'.split(' ');
const INKS = [['pink', '#E7A1B5'], ['sage', '#C9D6B8'], ['cream', '#F1E2B8'], ['silver', '#D9DCE1'], ['brown', '#B9A797']];

// everything stays in this browser
let me = { cover: 0, who: '', days: {}, notes: {} };
try { me = { ...me, ...JSON.parse(localStorage.journal2027 || '{}') }; } catch {}
const save = () => { try { localStorage.journal2027 = JSON.stringify(me); } catch {} };

// ---- old engravings, cut out like stickers. [left, top, width, tilt] for each month
const ART = { jan: [196, 20, 112, 3], feb: [186, 34, 128, -4], mar: [196, 26, 112, 4], apr: [212, 8, 92, 9], may: [222, 14, 82, 10], jun: [176, 22, 136, -8], jul: [204, 20, 104, 6], aug: [204, 22, 106, -7], sep: [206, 14, 100, 4], oct: [184, 36, 128, -3], nov: [196, 22, 114, 5], dec: [206, 12, 104, -4] };
const art = (k, [x, y, w, r]) => `<img class="art" src="art/${k}.webp" alt="" draggable="false" style="left:${x}px;top:${y}px;width:${w}px;transform:rotate(${r}deg)">`;
Object.keys(ART).forEach(k => { new Image().src = `art/${k}.webp`; });
const HEARTS = ['M18 29C4 20 3 7 12 6C16 6 18 9 18 13C19 9 22 5 26 6C34 8 32 20 18 29Z', 'M18 30C3 22 2 9 10 6C15 5 18 9 19 13C20 8 24 4 28 7C34 12 31 22 18 30Z'];

// ---- pages
const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
function page(i) {
  if (!i) return `<div class="pg cover"><h2><span>20</span><span>27</span></h2>${art('feb', [176, 14, 138, 6])}${art('may', [20, 196, 96, -12])}${art('jun', [150, 292, 160, 12])}<input class="who" maxlength="18" autocomplete="off" aria-label="Your name" placeholder="your name" value="${esc(me.who)}"></div>`;
  const m = i - 1, first = new Date(2027, m, 1).getDay(), n = new Date(2027, i, 0).getDate();
  let days = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map(d => `<span>${d}</span>`).join('') + '<i></i>'.repeat(first);
  for (let d = 1; d <= n; d++) { const on = me.days[i + '-' + d]; days += `<button type="button" data-d="${i}-${d}" aria-pressed="${!!on}" aria-label="${MONTHS[m]} ${d}">${on ? heart(d) : ''}<b>${d}</b></button>`; }
  const k = MONTHS[m].slice(0, 3);
  return `<div class="pg"><h2>${k}</h2>${art(k, ART[k])}<div class="cal${first + n > 35 ? ' six' : ''}">${days}</div><textarea data-n="${i}" rows="2" maxlength="90" aria-label="Notes for ${MONTHS[m]}" placeholder="notes">${esc(me.notes[i] || '')}</textarea></div>`;
}
const heart = d => `<svg viewBox="0 0 36 34" aria-hidden="true"><path d="${HEARTS[d % 2]}" fill="${d % 3 ? '#A82C5E' : '#5E8FB5'}" stroke="#F3C9CF" stroke-width="3" stroke-linejoin="round"/></svg>`;

// ---- the page turn: the page is cut into strips, and each strip bends a little more than the last
const STRIPS = 12; let at = 0, busy = false, strips = [];
function cut(i) {
  const w = $('book').clientWidth, sw = w / STRIPS; let box = $('turn'); box.innerHTML = ''; strips = [];
  for (let s = 0; s < STRIPS; s++) {
    const st = document.createElement('div'); st.className = 'st'; st.style.cssText = `left:${s ? sw : 0}px;width:${sw + 1.2}px`;
    st.innerHTML = `<div class="fc"><div style="position:absolute;left:${-s * sw}px;top:0;width:${w}px;height:100%">${page(i)}</div><div class="sh"></div></div><div class="fc bk"><div class="sh"></div></div>`;
    st.querySelectorAll('input,textarea,button').forEach(e => e.tabIndex = -1);
    box.append(st); strips.push(st); box = st;
  }
}
function bend(u) { // u: 0 is flat, 1 is turned all the way over
  const turn = -178 * u, curl = Math.sin(u * Math.PI) * 74; let a = 0;
  strips.forEach((st, s) => {
    const r = s ? -curl / STRIPS * (1.7 - s * .12) : turn + curl * .62; a += r;
    st.style.transform = `rotateY(${r}deg)`;
    const dark = Math.abs(Math.sin(a * Math.PI / 180)) * .2; st.querySelectorAll(':scope>.fc>.sh').forEach(e => e.style.opacity = dark);
  });
}
const ease = u => u < .5 ? 4 * u ** 3 : 1 - (2 - 2 * u) ** 3 / 2;
const label = i => i ? MONTHS[i - 1] : 'the cover';
function rest() {
  $('turn').innerHTML = ''; strips = []; $('next').innerHTML = ''; $('here').innerHTML = page(at); $('here').style.visibility = '';
  $('where').textContent = label(at); $('prev').disabled = !at; $('fwd').disabled = at == 12;
  $('inks').innerHTML = at ? '<p>tap a good day to put a heart on it</p>' : INKS.map(([n, c], i) => `<button type="button" data-c="${i}" style="background:${c}" aria-label="${n} cover" aria-pressed="${i == me.cover}"></button>`).join('');
}
const top_ = (to, from) => { const front = Math.min(to, from), back_ = Math.max(to, from); cut(front); $('here').style.visibility = 'hidden'; $('next').innerHTML = page(back_); };
function go(to, from = null, ms = 850) {
  if (busy || to < 0 || to > 12) return; document.activeElement?.blur?.();
  if (calm) { at = to; return rest(); }
  const fwd = to > at; if (from == null) { top_(to, at); from = fwd ? 0 : 1; } busy = true; const end = fwd ? 1 : 0, t0 = performance.now();
  requestAnimationFrame(function f(now) { const u = Math.min(1, Math.max(0, (now - t0) / ms)); bend(from + (end - from) * ease(u)); if (u < 1) return requestAnimationFrame(f); at = to; busy = false; rest(); });
}
$('fwd').onclick = () => go(at + 1); $('prev').onclick = () => go(at - 1);
addEventListener('keydown', e => { if (e.target.matches('input,textarea')) return; if (e.key == 'ArrowRight') go(at + 1); if (e.key == 'ArrowLeft') go(at - 1); });

// swipe: the page follows your finger
let drag = null;
$('book').addEventListener('pointerdown', e => { if (!busy && !e.target.matches('input,textarea')) drag = { x: e.clientX, y: e.clientY, d: 0, u: 0 }; });
addEventListener('pointermove', e => {
  if (!drag || busy) return; const dx = e.clientX - drag.x;
  if (!drag.d) { if (Math.abs(dx) < 10 || calm) return; if (Math.abs(e.clientY - drag.y) > Math.abs(dx)) return drag = null; drag.d = dx < 0 ? 1 : -1; if (at + drag.d < 0 || at + drag.d > 12) return drag = null; top_(at + drag.d, at); getSelection()?.removeAllRanges(); }
  const k = Math.min(.95, Math.max(0, -dx * drag.d / $('book').clientWidth * .9)); drag.u = drag.d > 0 ? k : 1 - k; drag.k = k; bend(drag.u);
});
const drop = () => { if (!drag) return; const d = drag; drag = null; if (!d.d) return;
  if (d.k > .22) { const ms = 260 + 420 * (1 - d.k); return go(at + d.d, d.u, ms); }
  busy = true; const t0 = performance.now(); requestAnimationFrame(function f(n) { const u = Math.min(1, Math.max(0, (n - t0) / 220)), e = d.d > 0 ? 0 : 1; bend(d.u + (e - d.u) * u); if (u < 1) return requestAnimationFrame(f); busy = false; rest(); }); };
addEventListener('pointerup', drop); addEventListener('pointercancel', drop);

// ---- writing in it
const paint = () => document.documentElement.style.setProperty('--cover', INKS[me.cover]?.[1] || INKS[0][1]);
$('here').addEventListener('input', e => { if (e.target.matches('.who')) me.who = e.target.value; else if (e.target.dataset.n) me.notes[e.target.dataset.n] = e.target.value; save(); });
$('here').addEventListener('click', e => { const b = e.target.closest('[data-d]'); if (!b) return; const k = b.dataset.d, on = !me.days[k]; if (on) me.days[k] = 1; else delete me.days[k]; save(); b.setAttribute('aria-pressed', on); b.querySelector('svg')?.remove(); if (on) b.insertAdjacentHTML('afterbegin', heart(+k.split('-')[1])); });
$('inks').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (!b) return; me.cover = +b.dataset.c; save(); paint(); rest(); });
let rg = ''; for (let i = 0; i < 9; i++) { const y = 30 + i * 51; rg += `<circle cx="33" cy="${y}" r="5" fill="#3a302c"/><path d="M33 ${y}C26 ${y - 17} 4 ${y - 16} 4 ${y - 3}C4 ${y + 8} 20 ${y + 8} 27 ${y + 3}" fill="none" stroke="#8d8782" stroke-width="5.5" stroke-linecap="round"/><path d="M31 ${y - 3}C25 ${y - 15} 5 ${y - 14} 4.5 ${y - 3}C5 ${y + 7} 19 ${y + 8} 26 ${y + 3}" fill="none" stroke="#F4F4F6" stroke-width="2" stroke-linecap="round"/>`; }
$('rings').innerHTML = rg; paint(); rest();
