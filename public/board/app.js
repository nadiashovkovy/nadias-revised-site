// A vision board that colors itself in. No framework, no server: everything is kept in this browser.
const $ = id => document.getElementById(id), KEY = 'vision-board-2027', DAY = 864e5;
const PICS = { keys: [646, 346, 'a keyboard'], cam: [646, 428, 'a pink film camera'], hike: [570, 700, 'a paper mountain'], case: [340, 646, 'a green suitcase'], deck: [646, 507, 'a record player'], letter: [646, 354, 'a sealed letter'], bowl: [646, 438, 'a poke bowl'] };
// where each piece sits: center x, center y and width in % of the board, then the tilt. t = tall board, w = wide board
const SPOTS = {
  cam: { t: [25, 14, 45, -6], w: [15.5, 20, 26, -6] }, hike: { t: [80, 16, 30, 5], w: [88, 31, 19, 5] },
  case: { t: [13.5, 42, 19, -5], w: [11, 68, 14, -5] }, keys: { t: [27, 69.5, 46, -2], w: [38, 84, 30, -3] },
  bowl: { t: [77, 67, 39, 3], w: [78, 79, 26, 4] }, deck: { t: [22, 90, 31, 3], w: [40, 15, 20, 3] }, letter: { t: [68, 91, 42, -3], w: [64, 15, 21, -4] },
};
const TITLE = { t: [51, 45, 42, 0], w: [50, 50, 28, 0] };
const EXAMPLES = [['cam', 'shoot 10 rolls of film', 10], ['hike', 'hike 10 new trails', 10], ['case', 'take 3 trips', 3], ['keys', 'ship 12 projects', 12], ['bowl', 'host 4 dinners', 4], ['deck', 'record 6 dj mixes', 6], ['letter', 'write 12 substacks', 12]];

// ---------- dates, always in the visitor's own time zone ----------
const pad = n => String(n).padStart(2, '0'), iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const today = () => iso(new Date()), at = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d || 1); };
const short = d => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toLowerCase();
const lastDay = month => { const d = at(month); return new Date(d.getFullYear(), d.getMonth() + 1, 0); };

// ---------- what gets saved ----------
const uid = () => Math.random().toString(36).slice(2, 10);
const goal = (pic, name, target, spot) => ({ id: uid(), name, target, step: 1, by: '2027-12', start: today(), log: [], pic, t: [...spot.t], w: [...spot.w] });
const examples = () => ({ example: true, goals: EXAMPLES.map(([k, name, n]) => goal({ k }, name, n, SPOTS[k])) });
const num = (v, lo, hi, d) => Number.isFinite(+v) && v !== null && v !== '' ? Math.min(hi, Math.max(lo, +v)) : d;
const str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
const isDay = v => /^\d{4}-\d\d-\d\d$/.test(v), isMonth = v => /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
// never trust a saved file: rebuild it field by field
function clean(o) {
  if (!Array.isArray(o?.goals)) return null;
  const spot = (a, d) => [num(a?.[0], 2, 98, d[0]), num(a?.[1], 2, 98, d[1]), num(a?.[2], 8, 80, d[2]), num(a?.[3], -45, 45, d[3])];
  return { example: !!o.example, goals: o.goals.slice(0, 60).filter(g => g && typeof g === 'object').map(g => ({
    id: str(g.id, 20) || uid(), name: str(g.name, 60) || 'my goal', target: num(g.target, 1, 1e6, 1), step: num(g.step, .01, 1e6, 1), by: isMonth(g.by) ? g.by : '2027-12', start: isDay(g.start) ? g.start : today(),
    log: (Array.isArray(g.log) ? g.log : []).slice(-2000).filter(l => isDay(l?.d)).map(l => ({ d: l.d, n: num(l.n, 0, 1e6, 1), note: str(l.note, 140) })),
    pic: PICS[g.pic?.k] ? { k: g.pic.k } : g.pic?.photo ? { photo: str(g.pic.photo, 20) } : { word: 1 }, t: spot(g.t, [50, 50, 34, 0]), w: spot(g.w, [50, 50, 20, 0]),
  })) };
}
let st = null; try { st = clean(JSON.parse(localStorage.getItem(KEY))); } catch { }
st ||= examples();
function save() { try { localStorage.setItem(KEY, JSON.stringify(st)); return true; } catch { say('This browser isn’t letting me save. Download a backup before you close it.'); return false; } }

// photos are too big for localStorage, so they go in IndexedDB
const photos = {}; let dbp;
const db = () => dbp ||= new Promise((ok, no) => { const r = indexedDB.open(KEY, 1); r.onupgradeneeded = () => r.result.createObjectStore('photos'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const store = async (mode, f) => { const t = (await db()).transaction('photos', mode), r = f(t.objectStore('photos')); return new Promise((ok, no) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error); }); };
async function loadPhotos() { for (const g of st.goals) if (g.pic.photo && !photos[g.pic.photo]) { try { const u = await store('readonly', s => s.get(g.pic.photo)); if (u) photos[g.pic.photo] = u; } catch { } } }
// shrink it and give it a white paper border
async function addPhoto(file) {
  const u = URL.createObjectURL(file), im = new Image(); im.src = u; try { await im.decode(); } finally { URL.revokeObjectURL(u); }
  const k = Math.min(1, 800 / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.round(im.naturalWidth * k), h = Math.round(im.naturalHeight * k), b = Math.round(Math.max(w, h) * .035), c = document.createElement('canvas'), x = c.getContext('2d');
  c.width = w + b * 2; c.height = h + b * 2; x.fillStyle = '#FFFDF8'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, b, b, w, h);
  const id = uid(), url = c.toDataURL('image/jpeg', .86); photos[id] = url; try { await store('readwrite', s => s.put(url, id)); } catch { say('That photo shows now, but this browser won’t keep it.'); } return { photo: id };
}
// no picture? the goal itself becomes a strip of pink paper
const words = {};
function wordPic(name) {
  if (words[name]) return words[name]; const c = document.createElement('canvas'), x = c.getContext('2d'), F = '400 92px "Instrument Serif", serif', lines = ['']; x.font = F;
  for (const w of name.split(/\s+/)) { const l = lines[lines.length - 1], n = l ? l + ' ' + w : w; if (l && x.measureText(n).width > 480) lines.push(w); else lines[lines.length - 1] = n; }
  c.width = Math.ceil(Math.max(...lines.map(l => x.measureText(l).width))) + 90; c.height = lines.length * 94 + 64; x.fillStyle = '#E7A1B5'; x.beginPath(); const W = c.width, H = c.height, j = i => Math.abs(Math.sin(i * 12.9) * 9);
  for (let i = 0; i <= W; i += 12) x.lineTo(i, j(i)); for (let i = 0; i <= H; i += 12) x.lineTo(W - j(i + 5), i); for (let i = W; i >= 0; i -= 12) x.lineTo(i, H - j(i + 9)); for (let i = H; i >= 0; i -= 12) x.lineTo(j(i + 2), i); x.fill();
  x.font = F; x.fillStyle = '#1B1716'; x.textAlign = 'center'; lines.forEach((l, i) => x.fillText(l, W / 2, 104 + i * 94)); return words[name] = c.toDataURL();
}
const src = g => g.pic.k ? `img/${g.pic.k}.webp` : photos[g.pic.photo] || wordPic(g.name);

// ---------- the math ----------
const count = g => g.log.reduce((a, l) => a + l.n, 0);
const percent = g => Math.min(100, count(g) / g.target * 100);
function pace(g) {
  const n = count(g); if (n >= g.target) return { done: true, text: 'done!', order: Infinity };
  const a = at(g.start).getTime(), b = Math.max(a + DAY, lastDay(g.by).getTime()), due = new Date(a + (Math.floor(n) + 1) / g.target * (b - a)), late = due < at(today());
  return { late, text: `${late ? 'was due' : 'next by'} ${short(due)}`, order: due.getTime() };
}
const nice = n => (Math.round(n * 100) / 100).toLocaleString('en-US');

// ---------- drawing the page ----------
const el = (tag, o = {}, ...kids) => { const e = Object.assign(document.createElement(tag), o); e.append(...kids); return e; };
const wide = matchMedia('(min-width:900px)'), side = () => wide.matches ? 'w' : 't', board = $('board');
const two = g => { const a = el('img', { src: src(g), alt: '', className: 'bw', draggable: false }), b = el('img', { src: src(g), alt: '', className: 'color', draggable: false }); return [a, b]; };
function place(e, [x, y, w, r]) { Object.assign(e.style, { left: x + '%', top: y + '%', width: w + '%' }); e.style.setProperty('--r', r + 'deg'); }
function drawBoard() {
  board.replaceChildren(); const t = el('div', { className: 'pc title' }, el('img', { src: 'img/title.webp', alt: 'vision board 2027' })); place(t, TITLE[side()]); board.append(t);
  for (const g of st.goals) { const e = el('button', { className: 'pc', type: 'button' }, ...two(g), el('span', { className: 'tag' })); e.dataset.id = g.id; place(e, g[side()]); e.style.setProperty('--p', percent(g) + '%'); board.append(e); paint(g); }
  $('hint').textContent = st.goals.length ? (matchMedia('(pointer:coarse)').matches ? 'Tap a picture to log something. Hold it to move it.' : 'Click a picture to log something. Drag it to move it.') : 'Nothing here yet. Add your first goal.';
}
const piece = g => board.querySelector(`[data-id="${g.id}"]`);
function paint(g) {
  const e = piece(g), n = count(g), done = n >= g.target; if (!e) return; e.style.setProperty('--p', percent(g) + '%');
  const tag = e.querySelector('.tag'); tag.replaceChildren(el('i', { textContent: g.name + ', ' }), `${nice(n)}/${nice(g.target)}`); tag.classList.toggle('full', done); e.setAttribute('aria-label', `${g.name}, ${nice(n)} of ${nice(g.target)}`);
  const s = e.querySelector('.star'); if (done && !s) e.append(el('img', { className: 'star', src: 'img/star.webp', alt: '' })); if (!done) s?.remove();
}
function drawList() {
  $('list').replaceChildren(...st.goals.map(g => [g, pace(g)]).sort((a, b) => a[1].order - b[1].order).map(([g, p]) => {
    const th = el('button', { className: 'th', type: 'button', onclick: () => openGoal(g) }, el('img', { src: src(g), alt: '' })); th.setAttribute('aria-label', 'Open ' + g.name);
    const plus = el('button', { type: 'button', textContent: '+' + nice(g.step), onclick: () => log(g, g.step, '') }); plus.setAttribute('aria-label', `Add ${nice(g.step)} to ` + g.name);
    return el('li', {}, th, el('div', {}, el('b', { textContent: g.name }), el('span', { textContent: `${nice(count(g))} of ${nice(g.target)}, ` }), el('span', { className: p.late ? 'late' : p.done ? 'full' : '', textContent: p.text })), p.done ? '' : plus);
  }));
  $('example').hidden = !st.example; const d = new Date(), a = new Date(2027, 0, 1), n = Math.round((new Date(d.getFullYear(), d.getMonth(), d.getDate()) - a) / DAY) + 1; $('day').textContent = n >= 1 && n <= 365 ? `day ${n} of 365` : 'my 2027';
}
function log(g, n, note) { const was = count(g) >= g.target; g.log.push({ d: today(), n, note }); st.example = false; save(); paint(g); drawList(); if (open === g) openPaint(); if (!was && count(g) >= g.target) say(`${g.name}: done!`); }
let sayT; function say(t) { $('say').textContent = t; $('say').classList.add('on'); clearTimeout(sayT); sayT = setTimeout(() => $('say').classList.remove('on'), 3200); }

// ---------- dragging: a mouse drags right away, a finger holds first so the page can still scroll ----------
let drag = null, skip = false;
const lift = () => { if (!drag) return; drag.on = true; drag.e.classList.add('up'); board.append(drag.e); navigator.vibrate?.(8); };
board.addEventListener('pointerdown', ev => { const e = ev.target.closest('.pc[data-id]'); if (!e || ev.button) return; skip = false; const g = st.goals.find(g => g.id === e.dataset.id), s = g[side()]; drag = { e, g, s, id: ev.pointerId, x: ev.clientX, y: ev.clientY, x0: s[0], y0: s[1] }; if (ev.pointerType !== 'mouse') drag.hold = setTimeout(lift, 260); });
addEventListener('pointermove', ev => {
  if (drag?.id !== ev.pointerId) return; const dx = ev.clientX - drag.x, dy = ev.clientY - drag.y; if (!drag.on) { if (Math.hypot(dx, dy) < 6) return; if (ev.pointerType !== 'mouse') { clearTimeout(drag.hold); drag = null; return; } lift(); }
  const b = board.getBoundingClientRect(); drag.s[0] = num(drag.x0 + dx / b.width * 100, 4, 96); drag.s[1] = num(drag.y0 + dy / b.height * 100, 4, 96); place(drag.e, drag.s);
});
const release = ev => { if (drag?.id !== ev.pointerId) return; clearTimeout(drag.hold); if (drag.on) { drag.e.classList.remove('up'); skip = true; const { g } = drag; st.goals.splice(st.goals.indexOf(g), 1); st.goals.push(g); save(); setTimeout(() => skip = false, 50); } drag = null; };
addEventListener('pointerup', release); addEventListener('pointercancel', release);
board.addEventListener('touchmove', ev => { if (drag?.on) ev.preventDefault(); }, { passive: false });
board.addEventListener('contextmenu', ev => { if (ev.target.closest('.pc')) ev.preventDefault(); });
board.addEventListener('click', ev => { const e = ev.target.closest('.pc[data-id]'); if (e && !skip) openGoal(st.goals.find(g => g.id === e.dataset.id)); });
board.addEventListener('keydown', ev => { const e = ev.target.closest('.pc[data-id]'), m = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key]; if (!e || !m) return; ev.preventDefault(); const s = st.goals.find(g => g.id === e.dataset.id)[side()]; s[0] = num(s[0] + m[0], 4, 96); s[1] = num(s[1] + m[1], 4, 96); place(e, s); save(); });

// ---------- one goal, opened up ----------
const sheet = $('sheet'); let open = null;
function openPaint() {
  const g = open, n = count(g), p = pace(g); $('hero').style.setProperty('--p', percent(g) + '%'); $('n').textContent = `${nice(n)} of ${nice(g.target)}`; $('p').textContent = p.text;
  $('log').replaceChildren(...g.log.map((l, i) => [l, i]).reverse().slice(0, 40).map(([l, i]) => el('li', {}, el('span', { textContent: `${short(at(l.d))}${l.n === 1 ? '' : `, +${nice(l.n)}`}${l.note ? ', ' + l.note : ''}` }), el('button', { type: 'button', textContent: 'undo', onclick: () => { g.log.splice(i, 1); changed(); } }))));
}
const changed = () => { const g = open; st.example = false; save(); paint(g); drawList(); openPaint(); };
function pictures(now, pick) {
  const box = el('div', { className: 'pics' }), file = el('input', { type: 'file', accept: 'image/*', hidden: true }), mark = b => box.querySelectorAll('button').forEach(q => q.setAttribute('aria-pressed', q === b));
  const add = (pic, label, ...kids) => { const b = el('button', { type: 'button', onclick: () => { mark(b); pick(pic); } }, ...kids); b.setAttribute('aria-label', label); b.setAttribute('aria-pressed', JSON.stringify(pic) === JSON.stringify(now)); box.append(b); };
  const up = el('button', { type: 'button', textContent: 'my photo', onclick: () => file.click() }); up.setAttribute('aria-pressed', !!now.photo); box.append(up, file);
  file.onchange = async () => { const f = file.files[0]; file.value = ''; if (!f) return; try { const p = await addPhoto(f); mark(up); pick(p); } catch { say('I couldn’t open that one. Try a jpg or png.'); } };
  add({ word: 1 }, 'The words as the picture', 'just the words'); for (const k in PICS) add({ k }, PICS[k][2], el('img', { src: `img/${k}.webp`, alt: '' })); return box;
}
const field = (label, o) => { const i = el('input', o); return [el('label', {}, label, i), i]; };
const top_ = first => { const x = el('button', { type: 'button', textContent: 'close', onclick: () => sheet.close() }); return el('div', { className: 'top' }, first, x); };
function openGoal(g) {
  open = g; const name = el('input', { id: 'sname', type: 'text', maxLength: 60, value: g.name, autocomplete: 'off' }); name.setAttribute('aria-label', 'Goal');
  name.onchange = () => { g.name = name.value.trim() || g.name; name.value = g.name; redraw(); };
  const hero = el('div', { id: 'hero', className: 'hero' }, ...two(g)), note = el('input', { id: 'note', type: 'text', maxLength: 140, placeholder: 'what did you do?', autocomplete: 'off', enterKeyHint: 'done' }); note.setAttribute('aria-label', 'Note');
  const form = el('form', { className: 'log' }, note, el('button', { className: 'pink', id: 'did', textContent: 'log it' })), [nl, n] = field('how many at a time', { type: 'number', min: .01, step: 'any', value: g.step, inputMode: 'decimal' });
  form.onsubmit = ev => { ev.preventDefault(); log(g, g.step, note.value.trim()); note.value = ''; };
  const [tl, t] = field('goal number', { type: 'number', min: 1, step: 'any', value: g.target, inputMode: 'decimal' }), [bl, b] = field('finish by', { type: 'month', value: g.by });
  n.onchange = () => { g.step = num(n.value, .01, 1e6, g.step); n.value = g.step; changed(); };
  t.onchange = () => { g.target = num(t.value, 1, 1e6, g.target); t.value = g.target; changed(); }; b.onchange = () => { if (isMonth(b.value)) { g.by = b.value; changed(); } };
  const s = g[side()], [wl, w] = field('size', { type: 'range', min: 8, max: 80, value: s[2] }), [rl, r] = field('tilt', { type: 'range', min: -45, max: 45, value: s[3] }); w.oninput = r.oninput = () => { s[2] = +w.value; s[3] = +r.value; place(piece(g), s); save(); };
  const redraw = () => { st.example = false; save(); drawBoard(); drawList(); hero.replaceChildren(...two(g)); openPaint(); };
  const gone = el('button', { type: 'button', textContent: 'remove this goal' }); gone.onclick = () => { if (!gone.dataset.sure) { gone.dataset.sure = 1; gone.textContent = 'tap again to remove it'; return; } st.goals.splice(st.goals.indexOf(g), 1); st.example = false; save(); sheet.close(); drawBoard(); drawList(); };
  sheet.replaceChildren(top_(name), hero, el('p', { className: 'num' }, el('span', { id: 'n' }), el('small', { id: 'p' })), form, el('ul', { id: 'log' }),
    el('details', {}, el('summary', { textContent: 'change this goal' }), el('div', { className: 'two', style: 'margin-top:0' }, tl, bl), el('div', { className: 'two' }, nl, el('span')), el('p', { textContent: 'picture', style: 'margin:14px 0 0;font-size:15px' }), pictures(g.pic, p => { g.pic = p; redraw(); }), el('div', { className: 'two' }, wl, rl), el('div', { className: 'row', style: 'margin-top:10px' }, gone)));
  openPaint(); sheet.showModal(); sheet.scrollTop = 0; sheet.focus();
}
sheet.tabIndex = -1; sheet.addEventListener('close', () => open = null); sheet.addEventListener('click', ev => { if (ev.target === sheet) { const b = sheet.getBoundingClientRect(); if (ev.clientY < b.top || ev.clientY > b.bottom || ev.clientX < b.left || ev.clientX > b.right) sheet.close(); } });
// a new piece goes wherever the board has the most room
function room(k, w, ratio) {
  const H = k === 'w' ? 1000 / 1500 : 1230 / 1000; let best = [50, 50], far = -1; const all = [...st.goals.map(g => g[k]), TITLE[k]];
  for (let y = 12; y <= 88; y += 4) for (let x = 14; x <= 86; x += 4) { const d = Math.min(...all.map(s => Math.hypot(s[0] - x, (s[1] - y) * H) - s[2] * .45)); if (d > far) { far = d; best = [x, y]; } } return [...best, w, Math.round(Math.random() * 10 - 5)];
}
$('add').onclick = () => {
  let pic = { word: 1 }; const [nl, name] = field('what’s the goal?', { id: 'newname', type: 'text', maxLength: 60, placeholder: 'read 20 books', autocomplete: 'off', required: true }), [tl, t] = field('how many?', { id: 'newn', type: 'number', min: 1, step: 'any', value: 1, inputMode: 'decimal' }), [bl, b] = field('finish by', { type: 'month', value: '2027-12' });
  name.oninput = () => { const m = name.value.match(/\d[\d,]*/); if (m && !t.dataset.own) t.value = Math.max(1, +m[0].replace(/,/g, '')); }; t.oninput = () => t.dataset.own = 1;
  const f = el('form', {}, nl, el('div', { className: 'two' }, tl, bl), el('p', { textContent: 'picture', style: 'margin:16px 0 0;font-size:15px' }), pictures(pic, p => pic = p), el('button', { className: 'pink', textContent: 'put it on the board', style: 'width:100%' }));
  f.onsubmit = ev => { ev.preventDefault(); const nm = name.value.trim(); if (!nm) return name.focus(); const g = goal(pic, nm, num(t.value, 1, 1e6, 1), { t: room('t', 34), w: room('w', 20) }); if (isMonth(b.value)) g.by = b.value; st.goals.push(g); st.example = false; save(); sheet.close(); drawBoard(); drawList(); piece(g).focus(); };
  sheet.replaceChildren(top_(el('h2', { id: 'sname', textContent: 'a new goal', style: 'border:0' })), f); sheet.showModal(); name.focus();
};
$('empty').onclick = () => { st = { example: false, goals: [] }; save(); drawBoard(); drawList(); $('add').focus(); };

// ---------- backups ----------
$('save').onclick = () => { const used = {}; for (const g of st.goals) if (photos[g.pic.photo]) used[g.pic.photo] = photos[g.pic.photo]; const u = URL.createObjectURL(new Blob([JSON.stringify({ ...st, photos: used })], { type: 'application/json' })); el('a', { href: u, download: `vision-board-${today()}.json` }).click(); setTimeout(() => URL.revokeObjectURL(u), 9e3); };
$('load').onclick = () => $('loadf').click();
$('loadf').onchange = async ev => { const f = ev.target.files[0]; ev.target.value = ''; if (!f) return; try { const o = JSON.parse(await f.text()), n = clean(o); if (!n) throw 0; for (const g of n.goals) { const u = o.photos?.[g.pic.photo]; if (typeof u === 'string' && u.startsWith('data:image/jpeg;base64,')) { photos[g.pic.photo] = u; await store('readwrite', s => s.put(u, g.pic.photo)).catch(() => { }); } } st = n; save(); drawBoard(); drawList(); say('Your board is back.'); } catch { say('That file isn’t a vision board backup.'); } };

// ---------- stars ----------
const sky = $('sky'), calm = matchMedia('(prefers-reduced-motion:reduce)'); let last = 0;
function stars(t) { if (t - last > 40) { last = t; const w = innerWidth, h = innerHeight; if (sky.width !== w || sky.height !== h) { sky.width = w; sky.height = h; } drawStars(sky.getContext('2d'), w, h, 9 + t / 1000, [], w > 900 ? 22 : 0); } if (!calm.matches && !window.still) requestAnimationFrame(stars); }

const draw = () => { drawBoard(); drawList(); };
wide.addEventListener('change', draw); addEventListener('storage', ev => { if (ev.key === KEY && !sheet.open) { try { const n = clean(JSON.parse(ev.newValue)); if (n) { st = n; loadPhotos().then(draw); } } catch { } } });
document.addEventListener('visibilitychange', () => { if (!document.hidden) drawList(); });
draw(); requestAnimationFrame(stars);
Promise.all([loadPhotos(), document.fonts.load('400 92px "Instrument Serif"').catch(() => { })]).then(() => { for (const k in words) delete words[k]; if (st.goals.some(g => !g.pic.k)) draw(); });
