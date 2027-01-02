const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg', calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const START = [['waffle', 'waffle'], ['ramen', 'ramen'], ['figs', 'fig plate'], ['pasta', 'creamy pasta'], ['shrimp', 'shrimp salad'], ['latte', 'latte'], ['noodles', 'cold noodles'], ['pizza', 'arugula pizza'], ['toast', 'toast']].map(([k, n]) => ({ n, src: `food/${k}.webp`, had: [] }));

// the whole menu lives in this browser, photos too
let dishes = START; try { dishes = JSON.parse(localStorage.homeMenu) || START; } catch {}
const keep = () => { try { localStorage.homeMenu = JSON.stringify(dishes); return true; } catch { return false; } };

// ---- doodled frames: little loops or little spikes, drawn to fit whatever is inside
function frame(w, h, kind, seed = 1) {
  const r = i => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5; return v - Math.floor(v) - .5; }, per = 2 * (w + h), n = Math.round(per / (kind == 'loop' ? 23 : 17)), pt = (u, off) => {
    let d = ((u % 1) + 1) % 1 * per; for (const [L, x, y, dx, dy] of [[w, 0, 0, 1, 0], [h, w, 0, 0, 1], [w, w, h, -1, 0], [h, 0, h, 0, -1]]) { if (d <= L) return [x + dx * d + dy * off, y + dy * d - dx * off]; d -= L; } return [0, 0]; };
  let p = ''; const f = v => v.map(a => a.toFixed(1)).join(' ');
  for (let i = 0; i <= n; i++) { const u = i / n;
    if (kind == 'loop') { const a = pt(u + r(i) * .002, 0), s = 1 / n; if (!i) p = 'M' + f(a); else p += `C${f(pt(u + s * .5, 15 + r(i) * 5))} ${f(pt(u - s * 1.5, 15 + r(i + 9) * 5))} ${f(a)}`; }
    else p += (i ? 'L' : 'M') + f(pt(u, i % 2 ? 7 + r(i) * 6 : -3 + r(i) * 3)); }
  return p + 'Z';
}
function dress(el, kind, fill) {
  const w = el.offsetWidth, h = el.offsetHeight; if (!w) return; el.querySelector(':scope>svg')?.remove();
  const s = document.createElementNS(NS, 'svg'); s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('aria-hidden', 'true');
  const p = document.createElementNS(NS, 'path'); p.setAttribute('d', frame(w, h, kind, w + h)); p.setAttribute('fill', fill); p.setAttribute('stroke', '#1B1716'); p.setAttribute('stroke-width', 2.6); p.setAttribute('stroke-linejoin', 'round'); s.append(p); el.prepend(s);
}
const show = id => { ['menu', 'one', 'add'].forEach(s => $(s).hidden = s != id); document.querySelectorAll('.b').forEach((b, i) => dress(b, 'spike', i % 2 ? '#C9D6B8' : '#E7A1B5')); document.querySelectorAll('.f').forEach(f => dress(f, 'loop', '#FFFDF8')); scrollTo(0, 0); };
// tally marks, five to a bundle
function tally(n) {
  let p = '', x = 4; for (let i = 0; i < Math.min(n, 25); i++) { const w = Math.sin(i * 7.3) * 2; if (i % 5 == 4) { p += `M${x - 34} ${23 + w}L${x - 1} ${7 + w}`; x += 8; } else { p += `M${x + w} 4L${x - w} 27`; x += 8; } }
  return n ? `<svg viewBox="0 0 ${x + 2} 30" fill="none" stroke="#B4607A" stroke-width="3" stroke-linecap="round" aria-hidden="true"><path d="${p}"/></svg>` : '';
}
const times = n => n ? `had ${n == 1 ? 'once' : n == 2 ? 'twice' : n + ' times'}` : 'not yet';
let on = 0;
function grid() {
  $('grid').replaceChildren(...dishes.map((d, i) => { const b = document.createElement('button'); b.className = 'dish'; b.type = 'button'; b.innerHTML = `<span class="pl"><img alt=""></span><b></b><span class="tl">${tally(d.had.length)}</span>`;
    b.querySelector('img').src = d.src; b.querySelector('b').textContent = d.n; b.setAttribute('aria-label', `${d.n}, ${times(d.had.length)}`); b.onclick = () => open_(i); return b; }));
}
function open_(i) { on = i; const d = dishes[i]; $('nm').textContent = d.n; $('big').src = d.src; $('times').innerHTML = tally(d.had.length) + times(d.had.length); show('one'); }
$('had').onclick = () => { dishes[on].had.push(new Date().toISOString().slice(0, 10)); keep(); open_(on); };
$('bye').onclick = () => { dishes.splice(on, 1); keep(); home(); };
const home = (m = '') => { grid(); show('menu'); $('msg').textContent = m; }; $('back').onclick = $('no').onclick = () => home();

// pick for me: the ones you've had least get more tickets
const tickets = () => { const most = Math.max(...dishes.map(d => d.had.length)); return dishes.flatMap((d, i) => Array(1 + Math.min(6, most - d.had.length)).fill(i)); };
let spinning = false;
$('pick').onclick = async () => {
  if (spinning || !dishes.length) return; spinning = true; const t = tickets(), win = t[Math.floor(Math.random() * t.length)], els = [...document.querySelectorAll('.dish')];
  const mark = i => els.forEach((e, j) => { e.classList.toggle('on', j == i); e.classList.toggle('off', j != i); });
  if (!calm) for (let s = 0, i = win; s < 16; s++) { i = (win + 16 - s) % els.length; mark(i); await new Promise(r => setTimeout(r, 50 + s * s * 1.3)); }
  mark(win); $('msg').textContent = `you're having ${dishes[win].n}!`; els[win].scrollIntoView({ block: 'center', behavior: calm ? 'auto' : 'smooth' }); await new Promise(r => setTimeout(r, 1800)); els.forEach(e => e.classList.remove('on', 'off')); spinning = false;
};

// ---- cutting the plate out of a photo
let pic = null, px = 0, py = 0; const cv = $('crop'), R = 350;
function look() {
  const g = cv.getContext('2d'), z = Math.max(800 / pic.width, 800 / pic.height) * $('zoom').value, w = pic.width * z, h = pic.height * z, ry = R * $('tilt').value;
  px = Math.max(-w / 2, Math.min(w / 2, px)); py = Math.max(-h / 2, Math.min(h / 2, py));
  g.fillStyle = '#FFFDF8'; g.fillRect(0, 0, 800, 800); g.drawImage(pic, 400 - w / 2 + px, 400 - h / 2 + py, w, h);
  g.fillStyle = '#F7F2EAc4'; g.beginPath(); g.rect(0, 0, 800, 800); g.moveTo(400 + R, 400); g.ellipse(400, 400, R, ry, 0, 0, Math.PI * 2); g.fill('evenodd'); g.beginPath(); g.ellipse(400, 400, R, ry, 0, 0, Math.PI * 2); g.setLineDash([22, 16]); g.lineWidth = 7; g.strokeStyle = '#1B1716'; g.stroke(); g.setLineDash([]);
  return { z, w, h, ry };
}
function cutOut() {
  const { w, h, ry } = look(), out = document.createElement('canvas'), s = 460 / (R * 2); out.width = 460; out.height = Math.round(ry * 2 * s); const g = out.getContext('2d');
  g.ellipse(230, out.height / 2, 229, out.height / 2 - 1, 0, 0, Math.PI * 2); g.clip(); g.drawImage(pic, (-w / 2 + px + R) * s, (-h / 2 + py + ry) * s, w * s, h * s); return out.toDataURL('image/webp', .82);
}
const load = img => { pic = img; px = py = 0; $('zoom').value = 1; $('tilt').value = 1; $('name').value = ''; show('add'); look(); };
$('new').onclick = () => $('file').click();
$('file').onchange = async () => { const f = $('file').files[0]; $('file').value = ''; if (!f) return; try { const im = new Image(); im.src = URL.createObjectURL(f); await im.decode(); const k = Math.min(1, 2000 / Math.max(im.width, im.height)), c = document.createElement('canvas'); c.width = im.width * k; c.height = im.height * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(im.src); load(c); } catch { $('msg').textContent = 'that photo won’t open here. try a jpg or png!'; } };
let grab = null; cv.onpointerdown = e => { cv.setPointerCapture?.(e.pointerId); grab = [e.clientX, e.clientY]; }; cv.onpointermove = e => { if (!grab) return; const k = 800 / cv.clientWidth; px += (e.clientX - grab[0]) * k; py += (e.clientY - grab[1]) * k; grab = [e.clientX, e.clientY]; look(); }; cv.onpointerup = cv.onpointercancel = () => grab = null;
$('zoom').oninput = $('tilt').oninput = look;
$('save').onclick = () => { dishes.push({ n: $('name').value.trim() || 'mystery dish', src: cutOut(), had: [] }); if (keep()) return home('it’s on the menu!'); dishes.pop(); home('your browser is out of room. take a dish off first!'); };
addEventListener('resize', () => show(['menu', 'one', 'add'].find(s => !$(s).hidden)));
grid(); document.fonts.ready.then(() => show('menu')); show('menu');
