import * as THREE from 'three';
import { envMap, clamp, lerp, smooth, noise, fbm, tex, softBox, glow, G as LIGHT, bake, drop, srand } from './base.js';
import { makeDoll } from './doll.js';
import { W as WORLDS, empty, kindOf, NAMES } from './worlds.js';
import { makeGlobe, setBase, BASES, SNOWS, FLOOR, U, lines } from './globe.js';
import { play, wake, mute, log } from './sound.js';
const $ = i => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, N = 9;

// ---------- what gets saved ----------
const START = ['run a 5k', 'read 12 books', 'see japan', 'learn guitar', 'ship a side project', 'save $5,000', 'cook for my friends', 'go camping', 'sleep 8 hours'];
const LOOKS = { hair: ['#3B2218', '#1F1720', '#7A4426', '#C98A4B', '#E7C98B', '#B5452F', '#A89C90'], cut: ['waves', 'long', 'bob', 'bun', 'curly'], skin: ['#F2CDB6', '#EBB994', '#D79C72', '#B0744C', '#80502F', '#58351F'], eyes: ['#6E8CA3', '#4a2c1c', '#8a6238', '#6F8560'], top: ['#F6F1E9', '#E7A1B5', '#C9D6B8', '#A89C90', '#6B4A3C', '#3A3330', '#8E2A4D', '#8FA9B8'], glasses: ['no', 'yes'], necklace: ['yes', 'no'] };
const LABEL = { hair: 'hair', cut: 'cut', skin: 'skin', eyes: 'eyes', top: 'knit', glasses: 'glasses', necklace: 'necklace', base: 'base', snow: 'what falls inside' };
const st = { me: { hair: '#3B2218', cut: 'waves', skin: '#F2CDB6', eyes: '#6E8CA3', top: '#F6F1E9', glasses: 'no', necklace: 'yes' }, goals: START.map(t => ({ t, k: '', d: false })), base: 'walnut', snow: 'snow', own: false };
const KEY = 'shake-on-it-1', save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch { } };
try { const o = JSON.parse(localStorage.getItem(KEY)); if (o?.goals) { st.goals = st.goals.map((_, i) => { const g = o.goals[i] || {}; return { t: String(g.t || '').slice(0, 44), k: NAMES.includes(g.k) ? g.k : '', d: !!g.d && !!g.t }; }); for (const k in st.me) if (LOOKS[k].includes(o.me?.[k])) st.me[k] = o.me[k]; if (BASES[o.base]) st.base = o.base; if (SNOWS.includes(o.snow)) st.snow = o.snow; st.own = !!o.own; } } catch { }
const kind = g => g.t.trim() ? g.k || kindOf(g.t) : '';

// ---------- the room ----------
const cv = $('gl'), R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' }); R.toneMapping = THREE.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.shadowMap.autoUpdate = false;
const scene = new THREE.Scene(); scene.background = new THREE.Color('#1B1716'); scene.environment = envMap(R);
const key = new THREE.DirectionalLight('#fff0e0', 2.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = .012; key.shadow.bias = -.0005; key.shadow.radius = 4; const fill = new THREE.DirectionalLight('#ffeada', .5), hemi = new THREE.HemisphereLight('#fff2e4', '#5a463a', .55); fill.position.set(3, 1.5, 9); scene.add(key, key.target, fill, hemi);
const std = o => glow(new THREE.MeshStandardMaterial(o));
const plaster = tex(512, 512, (u, v) => { const k = 205 + 46 * (fbm(u * 4, v * 4, 5) - .5) + 10 * (noise(u * 200, v * 200) - .5); return [k, k * .975, k * .95]; }); plaster.wrapS = plaster.wrapT = THREE.MirroredRepeatWrapping; plaster.repeat.set(5, 5);
const wall = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), std({ map: plaster, color: '#8b7d72', roughness: .96 })); wall.position.z = -1.55; wall.receiveShadow = true; scene.add(wall);
const wt = tex(1024, 256, (u, v) => { const g = fbm(u * 5, v * 26, 4), k = noise(u * 6, v * 120), c = clamp(g * .9 + k * .2 - .12); return [lerp(78, 128, c), lerp(58, 98, c), lerp(48, 80, c)]; }); const shelfM = std({ map: wt, roughness: .5 }), shelves = [0, 1, 2].map(() => { const m = new THREE.Mesh(softBox(30, .26, 2.75, .05, 4), shelfM); m.castShadow = m.receiveShadow = true; scene.add(m); return m; });
// late light from a window, falling across the wall
const beam = (() => { const c = document.createElement('canvas'); c.width = 512; c.height = 640; const x = c.getContext('2d'); x.filter = 'blur(9px)'; x.fillStyle = '#ffdcb4'; x.transform(1, .16, -.10, 1, 90, 20); for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) x.fillRect(i * 150, j * 160, 132, 142); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; const m = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 9.5), new THREE.MeshBasicMaterial({ map: t, transparent: true, opacity: .2, blending: THREE.AdditiveBlending, depthWrite: false })); m.position.z = -1.53; scene.add(m); return m; })();

// ---------- nine globes, one character ----------
srand(41); const globes = Array.from({ length: N }, (_, i) => makeGlobe(i)); globes.forEach(o => scene.add(o.g));
const doll = makeDoll(st.me), D = 1.16; doll.nod.scale.setScalar(1.30); doll.root.scale.setScalar(D);
const SKY = { run: '#e8d3c6', read: '#d8c3b4', ship: '#b9bccb', japan: '#ecc9cd', save: '#d5d3c0', music: '#b8a1a5', dinner: '#e3c3a6', sleep: '#8c89a3', camp: '#a9b1b0', garden: '#d3dcc4', drive: '#e9cdb4', grad: '#e6cdd0', star: '#9a93ad' };
const pose = (o, t) => { const [p, ex] = o.w.pose(t); doll.pose(p, ex === 'open' && t % 3.3 < .12 ? 'closed' : ex); };
const snapWho = o => { if (o.still) { drop(o.still); o.who.remove(o.still); o.still = null; } if (!o.w.at) return; const s = doll.root.parent; s?.remove(doll.root); doll.root.position.set(0, 0, 0); pose(o, .9); o.still = bake(doll.root); o.still.scale.setScalar(D); s?.add(doll.root); o.who.add(o.still); if (o === live) o.still.visible = false; };
let live = null; const goLive = o => { if (live === o) return; if (live?.still) live.still.visible = true; live = o; if (o.w.at) { o.who.add(doll.root); if (o.still) o.still.visible = false; } else doll.root.parent?.remove(doll.root); };
function fillGlobe(i, grow) { // build the world a goal asks for
  const o = globes[i], g = st.goals[i], k = kind(g); o.plate(g.t.trim()); if (o.k === k) return; o.k = k; if (o === live) { doll.root.parent?.remove(doll.root); } if (o.stuff) { drop(o.stuff); o.world.remove(o.stuff); }
  const w = o.w = k ? WORLDS[k]() : empty(), s = o.stuff = new THREE.Group(); s.add(bake(w.g)); drop(w.g); if (w.live) s.add(w.live); o.world.add(s); o.who.visible = !!w.at; o.world.rotation.y = w.turn || 0; if (w.at) { const [x, y, z, ry, rx] = w.at; o.who.position.set(x, y, z); o.who.rotation.set(rx || 0, ry, 0, 'YXZ'); }
  if (o.prop) { o.who.remove(o.prop); drop(o.prop); o.prop = null; } if (w.prop) { const q = new THREE.Group(); q.add(w.prop); q.scale.setScalar(D); o.prop = q; o.who.add(q); }
  o.bm.uniforms.sky.value.set(SKY[k] || '#ddd0c6'); w.tick?.(o.t, o.lit); if (live === o) { live = null; snapWho(o); goLive(o); } else snapWho(o); if (grow) { o.grow = 0; o.energy = Math.max(o.energy, .55); o.swirl += 1.4; play('grow'); }
}
const dress = () => { doll.dress(st.me); globes.forEach(snapWho); };
const setSnow = () => globes.forEach(o => { o.kind(st.snow); o.size(st.snow === 'snow' ? 1 : st.snow === 'petals' ? 1.9 : 2.1); });

// ---------- layout and camera ----------
const cam = new THREE.PerspectiveCamera(19, 1, .5, 90); let WW = 1, HH = 1, cols = 3, rows = 3, open = -1, view = 'shelf', box = [0, 0, 1, 1]; const SX = 2.42, SY = 3.02, C = { x: 0, y: 0, d: 40, cx: .5, cy: .5, e: .05 }; const opt = { lift: 0, top: 78, pad: 1, zoom: 1, ox: 0, oy: 0, d: 0, hold: null, room: 0 };
const spot = i => { const r = Math.floor(i / cols), n = r === rows - 1 ? N - cols * (rows - 1) : cols, c = i % cols; return V((c - (n - 1) / 2) * SX, ((rows - 1) / 2 - r) * SY, 0); };
function size() { WW = innerWidth; HH = innerHeight; const wide = WW > HH * 1.12; cols = wide ? 5 : 3; rows = wide ? 2 : 3; R.setPixelRatio(Math.min(opt.dpr || 2, devicePixelRatio || 1)); R.setSize(WW, HH, false); globes.forEach((o, i) => o.g.position.copy(spot(i))); shelves.forEach((s, i) => { s.position.set(i * 1.7, ((rows - 1) / 2 - i) * SY + FLOOR - .13, .02); }); beam.position.set(wide ? -1.5 : -.6, wide ? .4 : 1.0, -1.53); R.shadowMap.needsUpdate = true; frame(true); }
const free = () => { // the part of the screen no card is covering
  if (view === 'pic') return [0, 0, WW, HH]; const el = view === 'open' ? $('card') : view === 'write' ? $('write') : !$('panel').hidden ? $('panel') : null, side = WW >= 900; if (side) return [0, view === 'shelf' ? 88 : 0, el ? WW - el.offsetWidth - WW * .05 : WW, HH - (view === 'shelf' && !el ? 70 : 0)];
  return [0, view === 'shelf' ? opt.top : 50, WW, HH - opt.lift - (el ? el.offsetHeight + 26 : 74)]; };
function goal() { const b = free(), w = b[2] - b[0], h = b[3] - b[1], T = 2 * Math.tan(cam.fov * PI / 360); let g; if (open < 0) { const nw = cols * SX + .25, nh = rows * SY + .1; g = { x: 0, y: -.12, d: Math.max(nw * HH / w / T, nh * HH / h / T) / opt.zoom, e: .045 }; } else { const p = globes[open].g.position; g = { x: p.x, y: p.y - .14, d: Math.max(2.24 * HH / w / T, 2.62 * HH / h / T) / opt.zoom, e: .13 }; } g.cx = (b[0] + b[2]) / 2 / WW; g.cy = (b[1] + b[3]) / 2 / HH; return opt.hold ? { ...g, ...opt.hold } : g; }
let dv = {}; function frame(cut, dt = 0) { const g = goal(); for (const k in g) { if (cut) { C[k] = g[k]; dv[k] = 0; } else { const w = opt.speed || 5.6; dv[k] = (dv[k] || 0) + ((g[k] - C[k]) * w * w - 2 * w * (dv[k] || 0)) * dt; C[k] += dv[k] * dt; } } }
function place() { cam.aspect = WW / HH; const e = C.e + opt.oy, a = opt.ox; cam.position.set(C.x + Math.sin(a) * Math.cos(e) * C.d, C.y + Math.sin(e) * C.d, Math.cos(a) * Math.cos(e) * C.d); cam.lookAt(C.x, C.y, 0); cam.setViewOffset(WW, HH, (.5 - C.cx) * WW, (.5 - C.cy) * HH, WW, HH); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); U.px.value = HH * R.getPixelRatio() / Math.tan(cam.fov * PI / 360) ; }

// ---------- time ----------
let T = 0, night = 0; const cW = new THREE.Color('#ffecd8'), cN = new THREE.Color('#93a0cf');
function step(dt) {
  T += dt; const n = st.goals.filter(g => g.d).length / N; night += (smooth(0, 1, n) * .92 - night) * (1 - Math.exp(-dt * 1.6)); const Q = opt.night ?? night;
  globes.forEach((o, i) => { const g = st.goals[i]; o.lit += ((g.d ? 1 : 0) - o.lit) * (1 - Math.exp(-dt * 2.6)); if (Math.abs(o.lit - (g.d ? 1 : 0)) < .002) o.lit = g.d ? 1 : 0; o.step(dt); if (i !== open && !o.held) { const w = Math.round(o.spin / (2 * PI)) * 2 * PI; o.spin += (w - o.spin) * (1 - Math.exp(-dt * 3)); } o.w.tick?.(o.t, o.lit); o.w.L.emissiveIntensity = .35 + .25 * Q + 2.0 * o.lit; LIGHT.uG.value[i] = o.lit * lerp(1.05, 1.75, Q); });
  if (live?.w.at) pose(live, live.t);
  U.night.value = Q; key.intensity = lerp(2.5, .16, Q); key.color.copy(cW).lerp(cN, Q); fill.intensity = lerp(1.05, .10, Q); hemi.intensity = lerp(.55, .10, Q); scene.environmentIntensity = lerp(.55, .10, Q); beam.material.opacity = .26 * (1 - Q); shelfM.envMapIntensity = 1;
  frame(false, dt);
}
const tmp = V();
function draw() {
  place(); const near = open >= 0 && Math.abs(C.d - goal().d) < C.d * .5, hh = C.d * Math.tan(cam.fov * PI / 360), r = near ? 3.3 : Math.ceil(Math.min(17, Math.max(hh, hh * WW / HH) * 1.12 + 1)), c = near ? globes[open].g.position : V(0, 0, 0); key.target.position.copy(c); key.position.copy(c).add(tmp.set(-4.6, 7.2, 9.5)); const s = key.shadow.camera; if (s.right !== r) { s.left = s.bottom = -r; s.right = s.top = r; s.near = -8; s.far = 34; s.updateProjectionMatrix(); R.shadowMap.needsUpdate = true; } if (near || opt.film || globes.some(o => o.kick > .02 || o.grow < 1 || Math.abs(o.dspin) > .02)) R.shadowMap.needsUpdate = true;
  globes.forEach((o, i) => { o.tilt.updateWorldMatrix(true, false); LIGHT.uP.value[i].set(0, .28, .72).applyMatrix4(o.tilt.matrixWorld).applyMatrix4(cam.matrixWorldInverse); }); R.render(scene, cam);
}

// ---------- the page ----------
const count = () => { const n = st.goals.filter(g => g.d).length; $('count').textContent = n === N ? 'all nine lit' : n ? `${n} of ${N} lit` : 'tap a globe'; };
function show(v) { view = v; document.body.dataset.view = v; if (open >= 0) { const g = st.goals[open]; $('name').textContent = g.t; $('did').textContent = g.d ? 'i did it ✓' : 'i did it'; $('did').classList.toggle('on', g.d); } }
function look(i) { panel(null); open = i; goLive(globes[i]); play('clink'); if (st.goals[i].t.trim()) show('open'); else { show('write'); $('goal').value = ''; $('goal').focus({ preventScroll: true }); } }
function shelf() { if (open >= 0 && !st.goals[open].t.trim()) st.goals[open].d = false; open = -1; show('shelf'); count(); save(); }
$('back').onclick = shelf;
function done(i) { const g = st.goals[i]; g.d = !g.d; if (g.d) { globes[i].shake(.75); globes[i].kick = .25; play('lit', st.goals.filter(q => q.d).length - 1); } save(); count(); }
$('did').onclick = () => { done(open); show('open'); };
$('shake').onclick = () => { globes[open].shake(1); play('shake'); };
$('edit').onclick = () => { $('goal').value = st.goals[open].t; show('write'); $('goal').focus({ preventScroll: true }); };
let wait = 0; const typed = (i, v) => { st.goals[i].t = v.slice(0, 44); st.goals[i].k = ''; st.own = true; if (!v.trim()) st.goals[i].d = false; globes[i].plate(v.trim()); clearTimeout(wait); wait = setTimeout(() => { fillGlobe(i, true); save(); count(); }, 420); };
const flush = () => { clearTimeout(wait); st.goals.forEach((_, i) => fillGlobe(i, true)); save(); };
$('goal').oninput = e => { if (open >= 0) typed(open, e.target.value); }; $('goal').onkeydown = e => { if (e.key === 'Enter') $('ok').click(); e.stopPropagation(); };
$('ok').onclick = () => { flush(); $('goal').blur(); if (st.goals[open].t.trim()) show('open'); else shelf(); };
$('other').onclick = () => { const g = st.goals[open]; if (!g.t.trim()) return; clearTimeout(wait); g.k = NAMES[(NAMES.indexOf(kind(g)) + 1) % NAMES.length]; fillGlobe(open, true); save(); };
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
function pick(name, list, cur, set) { const r = el('div', 'r'); r.append(el('i', '', LABEL[name])); for (const v of list) { const hex = name === 'base' ? BASES[v] : v[0] === '#' ? v : '', b = el('button', hex ? 'c' : 'w', hex ? undefined : v); if (hex) b.style.background = hex; b.setAttribute('aria-label', `${LABEL[name]} ${v}`); b.setAttribute('aria-pressed', cur === v); b.onclick = () => { set(v); [...r.querySelectorAll('button')].forEach(q => q.setAttribute('aria-pressed', q === b)); play('tap'); save(); }; r.append(b); } return r; }
let tab = null; function panel(p) {
  tab = p; $('panel').hidden = !p; document.body.classList.toggle('panel', !!p); if (!p) return; const b = $('pb'); b.textContent = ''; $('ph').textContent = { goals: 'my goals', me: 'dress me', globes: 'my globes' }[p];
  if (p === 'goals') { if (!st.own) b.append(el('p', 'note', 'These nine are examples. Type over them and the worlds change.')); st.goals.forEach((g, i) => { const r = el('div', 'g'), n = el('input'), k = el('button', g.d ? 'y' : ''); n.value = g.t; n.maxLength = 44; n.id = 'g' + i; n.placeholder = 'empty globe'; n.setAttribute('aria-label', 'goal ' + (i + 1)); n.oninput = () => { typed(i, n.value); k.className = g.d ? 'y' : ''; }; n.onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') { const x = $('g' + (i + 1)); x ? x.focus() : n.blur(); } }; n.onblur = flush; k.append(el('i')); k.setAttribute('role', 'checkbox'); k.setAttribute('aria-label', 'i did it: goal ' + (i + 1)); k.setAttribute('aria-checked', g.d); k.onclick = () => { if (!g.t.trim()) return; done(i); k.className = g.d ? 'y' : ''; k.setAttribute('aria-checked', g.d); }; r.append(n, k); b.append(r); }); const e = el('div', 'end'), c = el('button', 'w', 'empty the shelf'); let sure = 0; c.onclick = () => { if (!sure) { sure = 1; c.textContent = 'tap again to clear all nine'; return; } st.goals.forEach(g => { g.t = g.k = ''; g.d = false; }); st.own = true; flush(); count(); panel('goals'); }; e.append(c); b.append(e); }
  if (p === 'me') for (const k in LOOKS) b.append(pick(k, LOOKS[k], st.me[k], v => { st.me[k] = v; dress(); }));
  if (p === 'globes') { b.append(pick('base', Object.keys(BASES), st.base, v => { st.base = v; setBase(v); }), pick('snow', SNOWS, st.snow, v => { st.snow = v; setSnow(); globes.forEach(o => o.shake(.7)); })); const e = el('div', 'end'), s = el('button', 'w', 'sound: on'); s.onclick = () => { s.textContent = mute() ? 'sound: off' : 'sound: on'; }; const a = el('button', 'w', 'shake them all'); a.onclick = () => { globes.forEach(o => o.shake(1)); play('shake'); }; e.append(a, s); b.append(e); }
}
document.querySelectorAll('#bar [data-p]').forEach(b => { b.onclick = () => { if (b.dataset.p === 'me') { look(1); show('shelf'); panel('me'); } else panel(b.dataset.p); }; }); $('x').onclick = () => { panel(null); shelf(); };
async function picture() { // a portrait picture of the shelf, drawn big enough to post
  await document.fonts.ready; const keep = [WW, HH, view, open]; panel(null); open = -1; view = 'pic'; const pr = R.getPixelRatio(); WW = 1080; HH = 1440; cols = rows = 3; R.setPixelRatio(1); R.setSize(1080, 1440, false); globes.forEach((o, i) => o.g.position.copy(spot(i))); shelves.forEach((s, i) => s.position.set(i * 1.7, (1 - i) * SY + FLOOR - .13, .02)); const old = { ...C }; frame(true); C.cy = .555; C.d *= 1.10; R.shadowMap.needsUpdate = true; draw(); const c = document.createElement('canvas'); c.width = 1080; c.height = 1440; const x = c.getContext('2d'); x.drawImage(cv, 0, 0); x.fillStyle = '#ECE6DD'; x.textAlign = 'center'; x.font = '132px "Instrument Serif",serif'; x.fillText('my 2027', 540, 148); $('shot').src = c.toDataURL('image/jpeg', .93); $('pic').hidden = false; [WW, HH, view, open] = keep; Object.assign(C, old); R.setPixelRatio(pr); size(); show('shelf'); }
$('snap').onclick = picture; $('px').onclick = () => { $('pic').hidden = true; };

// ---------- touch ----------
const ray = new THREE.Raycaster(), hit = e => { place(); ray.setFromCamera(new THREE.Vector2(e.clientX / WW * 2 - 1, 1 - e.clientY / HH * 2), cam); const h = ray.intersectObjects(scene.children, true).find(q => q.object.userData.globe !== undefined); return h ? h.object.userData.globe : -1; };
let dr = null; cv.onpointerdown = e => { wake(); document.activeElement?.blur?.(); dr = { x: e.clientX, y: e.clientY, sx: e.clientX, m: 0, t: performance.now(), f: 0, s: 0 }; cv.setPointerCapture(e.pointerId); };
cv.onpointermove = e => { if (!dr) return; const dx = e.clientX - dr.x, dy = e.clientY - dr.y, n = performance.now(), v = Math.hypot(dx, dy) / Math.max(4, n - dr.t); dr.m += Math.abs(dx) + Math.abs(dy); dr.x = e.clientX; dr.y = e.clientY; dr.t = n; if (open >= 0) { const o = globes[open]; o.spin += dx * .009; o.dspin = lerp(o.dspin, dx * .009 / .016, .3); if (v > 1.1) { const d = Math.sign(dx || dy); if (d !== dr.s) { dr.s = d; if (++dr.f > 2) { o.shake(.45); play('shake'); } } } } };
cv.onpointerup = e => { const d = dr; dr = null; if (!d || d.m > 9) return; const i = hit(e); if (open < 0) { if (i >= 0) look(i); } else if (i === open) { globes[open].shake(.8); play('shake'); } else shelf(); }; cv.onpointercancel = () => { dr = null; };
addEventListener('pointerdown', wake, { once: true });
addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (e.key === 'Escape') { panel(null); if (open >= 0) shelf(); } if (open >= 0 && view === 'open') { if (e.key === ' ' && e.target === document.body) { e.preventDefault(); $('shake').click(); } const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (d) look((open + d + N) % N); } else if (/^[1-9]$/.test(e.key) && view === 'shelf') look(+e.key - 1); });
addEventListener('resize', size);

// ---------- begin ----------
await Promise.all(['italic 60px "Instrument Serif"', '60px "Instrument Serif"'].map(f => document.fonts.load(f))).catch(() => {});
setBase(st.base); setSnow(); st.goals.forEach((_, i) => fillGlobe(i)); goLive(globes[1]); st.goals.forEach((g, i) => { globes[i].lit = g.d ? 1 : 0; }); night = smooth(0, 1, st.goals.filter(g => g.d).length / N) * .92; count(); size(); step(1 / 60); draw(); $('load').style.opacity = 0; setTimeout(() => $('load').remove(), 700);
window.app = { step, draw, size, st, opt, globes, look, shelf, done, fillGlobe, dress, show, panel, C, cam, log, frame, setSnow, typed, flush, R, get open() { return open; }, get T() { return T; }, goLive };
let last = 0, slow = 0; const loop = t => { const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if ($('pic').hidden) { step(dt); draw(); } if (T < 12 && dt > .034 && ++slow === 40 && R.getPixelRatio() > 1.25) { opt.dpr = 1.25; size(); } requestAnimationFrame(loop); }; if (location.hash !== '#still') requestAnimationFrame(loop);
