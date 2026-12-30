import * as THREE from 'three';
import { envMap, clamp } from './base.js';
import { makePhone, swing, PIECES } from './phone.js';
import { play, wake, mute } from './sound.js';
import { openCamera, closeCamera, isLive, shrink } from './camera.js';
import { drawStars } from './stars.js';
const $ = i => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI, N = PIECES.length, TOP = N - 1;
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
await Promise.all(['500 20px Inter', '20px "JetBrains Mono"', '60px "Instrument Serif"', 'italic 60px "Instrument Serif"'].map(f => document.fonts.load(f))).catch(() => {});

// ---------- light, shadow and stars ----------
const cv = $('gl'), R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' }); R.toneMapping = THREE.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
R.setClearColor(0, 0);
const scene = new THREE.Scene(); scene.environment = envMap(R); scene.environmentIntensity = 1.05;
const key = new THREE.DirectionalLight('#ffe9d2', 2.7); key.position.set(-16, 34, 12); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -17, right: 17, top: 24, bottom: -17, near: 4, far: 80 }); key.shadow.normalBias = .03; key.shadow.bias = -.0006; key.shadow.radius = 5; key.target.position.set(0, 5, 2); const rim = new THREE.DirectionalLight('#ffd5c8', .9); rim.position.set(14, 10, -18); scene.add(key, key.target, rim, new THREE.HemisphereLight('#fff2e4', '#5a463a', .4));
const table = new THREE.Mesh(new THREE.PlaneGeometry(300, 300), new THREE.ShadowMaterial({ color: '#5b3a35', opacity: .15 })); table.rotation.x = -PI / 2; table.receiveShadow = true; scene.add(table);
const sky = $('sky').getContext('2d'), STARS = [[.09, .27, .055, -.2, .2], [.92, .2, .042, .25, .5], [.93, .53, .062, -.1, .8], [.06, .56, .036, .3, 1.1], [.8, .115, .024, .1, 1.3]];

// ---------- the phone ----------
const P = makePhone(), FLOOR = -1.24; P.root.rotation.x = -PI / 2; P.root.position.set(0, -FLOOR, -4.67); scene.add(P.root);
const now = () => { const d = new Date(), f = o => d.toLocaleString('en', o).toLowerCase(); return { time: `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')}`, date: `${f({ weekday: 'short' })} ${d.getDate()} ${f({ month: 'short' })}` }; };
const PAINT = [['dusty pink', '#dc8fa6', '#eab3c1'], ['sage', '#a9bb93', '#bccaa9'], ['bone', '#e2d9cc', '#ece6dd'], ['espresso', '#4a3933', '#6a564d']];
function paint(i) { P.M.shell.color.set(PAINT[i][1]); P.M.inner.color.set(PAINT[i][2]); }

// ---------- where the camera looks. x, y, z are the point in the world, h is how many centimetres fit from top to bottom ----------
const cam = new THREE.PerspectiveCamera(24, 1, 1, 260), C = { x: 0, y: 2, z: 0, h: 20, az: -.5, el: .55, cx: .5, cy: .5 }; let WW = 1, HH = 1, dpr = 2;
function size() { WW = innerWidth; HH = innerHeight; R.setPixelRatio(Math.min(dpr, devicePixelRatio || 1)); R.setSize(WW, HH, false); $('sky').width = WW * R.getPixelRatio(); $('sky').height = HH * R.getPixelRatio(); }
function place() { const d = C.h / 2 / Math.tan(cam.fov * PI / 360), c = Math.cos(C.el); cam.aspect = WW / HH; cam.position.set(C.x + Math.sin(C.az) * c * d, C.y + Math.sin(C.el) * d, C.z + Math.cos(C.az) * c * d); cam.lookAt(C.x, C.y, C.z); cam.setViewOffset(WW, HH, (.5 - C.cx) * WW, (.5 - C.cy) * HH, WW, HH); cam.updateMatrixWorld(); }

// ---------- what you do to it ----------
const s = { off: 0, pick: -1, lid: 0, open: true, typed: '', az: 0, el: 0, zoom: 1, dirty: 9, manual: false }, idx = {}; PIECES.forEach((p, i) => { idx[p[0]] = i; const o = p[4], q = P.parts[p[0]]; q.rx = o.rx || 0; q.ry = o.ry || 0; q.lift.set(o.x || 0, o.y || 0, 0); q.z = 0; q.wait = 0; }); const press = {};
const goal = i => { const o = PIECES[i]; if (i >= s.off) return 0; return o[3] - (s.off >= TOP ? 0 : PIECES[s.off - 1][3] - 2); };
function setOff(n) { n = clamp(n, 0, TOP); if (n === s.off) return; const old = s.off; s.off = n; s.typed = ''; if (n && s.open) { s.open = false; play('shut'); } const m = Math.abs(n - old); PIECES.forEach((p, i) => { const q = P.parts[p[0]], ch = n > old ? i >= old && i < n : i >= n && i < old; q.wait = ch && m > 1 ? (n > old ? (i - old) * .05 : (old - 1 - i) * .035) : 0; q.say = ch; }); s.shut = n === 0; s.pick = n ? n - 1 : -1; ui(); }
// ---------- the webcam ----------
const cam3 = { mode: '', shot: null, wall: null, flash: 0, file: false };
function paintScreen() { const live = cam3.mode === 'live'; P.screen({ ...now(), typed: s.typed, photo: live || cam3.mode === 'still' ? cam3.shot : cam3.wall, cam: cam3.mode, flash: cam3.flash, l: live ? 'snap' : cam3.mode ? 'retake' : 'menu', r: live ? 'stop' : cam3.mode ? 'keep' : 'names' }); s.dirty = 9; }
function camMode(m) { if (m !== 'live') closeCamera(); cam3.mode = m; if (!m) cam3.flash = 0; paintScreen(); ui(); }
async function camera() {
  if (cam3.mode === 'live') { shrink(cam3.src, true, cam3.shot); cam3.flash = 1; play('snap'); camMode('still'); return; }
  if (cam3.mode === 'still') { cam3.wall = cam3.shot; cam3.shot = null; play('off', 6); camMode(''); return; }
  if (cam3.file) { $('file').click(); return; }
  try { try { sessionStorage.setItem('cam', Date.now()); } catch { } cam3.src = await openCamera(); try { sessionStorage.removeItem('cam'); } catch { } cam3.shot = shrink(cam3.src, true); s.typed = ''; play('off', 3); camMode('live'); }
  catch (e) { closeCamera(); cam3.file = true; cam3.why = e?.name === 'NotAllowedError' ? 'the camera is off for this page. a photo works too.' : 'no camera here. a photo works too.'; ui(); }
}
$('file').onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; const i = new Image(), u = URL.createObjectURL(f); i.onload = () => { cam3.shot = shrink(i, false); URL.revokeObjectURL(u); camMode('still'); }; i.onerror = () => { URL.revokeObjectURL(u); cam3.why = 'that photo didn’t open. try another one.'; ui(); }; i.src = u; };
function flip() { if (s.off) { setOff(0); s.then = true; return; } s.open = !s.open; s.typed = ''; if (!s.open && cam3.mode) camMode(''); play(s.open ? 'flip' : 'shut'); ui(); }
function dial(c) { press[c] = 1; play('key', c); if (cam3.mode) { if (c === 'ok' || c === (cam3.mode === 'live' ? 'menu' : 'names')) camera(); else if (cam3.mode === 'live' ? c === 'names' || c === 'end' : c === 'end') camMode(''); else if (c === 'menu') { camMode(''); camera(); } return; } if (c === 'end') s.typed = ''; else if ('123456789*0#'.includes(c)) s.typed = (s.typed + c).slice(-10); else if (c === 'call' && s.typed) { play('buzz'); s.buzz = .9; } paintScreen(); }
let camBack = false; try { camBack = Date.now() - sessionStorage.getItem('cam') < 9e4; sessionStorage.removeItem('cam'); } catch { }
function ui() {
  const p = PIECES[s.pick], n = s.off; $('count').textContent = n === 0 ? `${N} pieces inside` : n === TOP ? `all ${N} pieces` : `${n} off, ${N - n} to go`;
  $('name').textContent = p ? p[1] : cam3.mode === 'live' ? 'you, on a flip phone' : cam3.mode ? 'got it' : 'all in one piece'; $('fact').textContent = p ? p[2] : cam3.mode === 'live' ? 'your webcam at 176 by 220, in 16-bit color. it never leaves this page.' : cam3.mode ? '0.04 megapixels. a classic.' : s.open ? cam3.why || (camBack ? 'the camera’s allowed now. tap it once more.' : 'press the keys, or turn on the camera.') : 'take it apart from the lid down.';
  $('next').textContent = n === TOP ? 'snap it shut' : 'take a piece off'; $('back').textContent = n ? 'put one back' : cam3.mode === 'live' ? 'take the picture' : cam3.mode ? 'set as wallpaper' : cam3.file ? 'use a photo' : 'use my webcam'; $('flip').textContent = s.open && !n ? 'flip it shut' : 'flip it open'; $('all').disabled = n === TOP; s.dirty = 9;
}
$('next').onclick = () => { wake(); setOff(s.off === TOP ? 0 : s.off + 1); }; $('back').onclick = () => { wake(); if (s.off) return setOff(s.off - 1); if (!s.open) { s.open = true; play('flip'); } camera(); }; $('flip').onclick = () => { wake(); flip(); }; $('all').onclick = () => { wake(); setOff(TOP); }; $('snd').onclick = e => { wake(); const m = mute(); e.target.textContent = m ? 'sound off' : 'sound on'; e.target.setAttribute('aria-pressed', !m); };
PAINT.forEach(([n, c], i) => { const b = document.createElement('button'); b.setAttribute('aria-label', n); b.setAttribute('aria-pressed', !i); b.innerHTML = `<i style="background:${c}"></i>`; b.onclick = () => { paint(i); document.querySelectorAll('#paint button').forEach((q, j) => q.setAttribute('aria-pressed', i === j)); s.dirty = 9; }; $('paint').append(b); });

function frameGoal() { // fit whatever is on show into the space the card leaves free
  const wide = WW >= 900, card = $('card'), w = wide ? WW - card.offsetWidth - 60 : WW, top = wide ? 40 : 92, h = wide ? HH - 80 : HH - card.offsetHeight - 26 - top, n = s.off, tall = n ? goal(0) + 2 : 0; const g = {};
  if (n) { const e = .40; g.el = e; g.az = -.62; g.x = 0; g.z = 0; g.y = tall / 2; const vis = tall * Math.cos(e) + 8.8 * Math.sin(e) + 1.5; g.h = Math.max(vis * HH / h, 11.5 * HH / w); }
  else if (s.open) { g.el = .86; g.az = -.34; g.x = 0; g.z = -4.9; g.y = 1.6; g.h = Math.max(17.5 * HH / h, 11.5 * HH / w); } else { g.el = .72; g.az = -.52; g.x = -.5; g.z = 0; g.y = .8; g.h = Math.max(11 * HH / h, 11.5 * HH / w); }
  g.cx = w / 2 / WW; g.cy = (top + h / 2) / HH; g.az += s.az; g.el = clamp(g.el + s.el, .06, 1.45); g.h /= s.zoom; return g;
}
let T = 0, grab = 0; const lid = { angle: 1, speed: 0 };
const hinge = (to, dt) => { swing(lid, to, dt); if (lid.angle < 0) { lid.angle = 0; lid.speed *= -.18; } if (lid.angle > 1.03) { lid.angle = 1.03; lid.speed *= -.2; } s.lid = lid.angle; };
function step(dt) {
  T += dt; let busy = 0; const f = 1 - Math.exp(-dt * (calm ? 60 : 7));
  // the lid is a spring that tips over at halfway
  const to = s.open ? 1 : 0; hinge(to, dt); busy += Math.abs(lid.speed) + Math.abs(to - s.lid);
  let home = true; PIECES.forEach((p, i) => { const q = P.parts[p[0]], on = i < s.off && s.lid < .05; if (q.wait > 0) { q.wait -= dt; busy = 1; home = home && q.k < .01; return; } const tk = on ? 1 : 0, z = on ? goal(i) + (s.pick === i && s.off === TOP ? .5 : 0) : q.z; if (q.say && (on || i >= s.off)) { play(on ? 'off' : 'on', TOP - i); q.say = false; } q.z += (z - q.z) * f; q.k += (tk - q.k) * (on ? f : 1 - Math.exp(-dt * 13)); if (!on && q.k < .004) { q.k = 0; q.z = 0; } q.lift.z = q.z; busy += Math.abs(tk - q.k) + Math.abs(z - q.z); if (q.k > .01) home = false; });
  if (s.shut && home) { s.shut = false; play('shut'); if (s.then) { s.then = false; setTimeout(flip, 260); } }
  if (cam3.mode === 'live') { busy = 1; if ((grab += dt) > 1 / 24) { grab = 0; if (!isLive()) camMode(''); else { shrink(cam3.src, true, cam3.shot); paintScreen(); } } } if (cam3.flash > 0) { cam3.flash = Math.max(0, cam3.flash - dt * 3); paintScreen(); busy = 1; }
  if (s.buzz > 0) { s.buzz -= dt; P.root.position.x = Math.sin(T * 170) * .035; busy = 1; } else P.root.position.x = 0;
  if (P.parts.motor.k > .5 && !calm) { P.weight.rotation.z += dt * 16; busy += .1; }
  for (const c in press) { press[c] *= Math.exp(-dt * 9); if (press[c] < .01) delete press[c]; busy = 1; } for (const c in P.keys) P.keys[c].position.z = -.09 * Math.min(1, (press[c] || 0) * 1.4);
  P.st.lid = s.lid; P.pose(); P.strap(Math.min(dt, 1 / 40), FLOOR); const g = frameGoal(); for (const k in g) { const d = g[k] - C[k]; C[k] += d * (calm ? 1 : 1 - Math.exp(-dt * 6)); busy += Math.abs(d); } s.dirty = busy > .004 ? 6 : s.dirty - 1;
}
const draw = () => { place(); R.render(scene, cam); };

// ---------- touch ----------
const ray = new THREE.Raycaster(), touches = new Map(); let mv = 0, gap = 0;
const hit = e => { ray.setFromCamera(new THREE.Vector2(e.clientX / WW * 2 - 1, 1 - e.clientY / HH * 2), cam); return ray.intersectObject(P.root, true)[0]?.object.userData || {}; };
cv.onpointerdown = e => { wake(); if (!touches.size) mv = 0; touches.set(e.pointerId, [e.clientX, e.clientY]); cv.setPointerCapture(e.pointerId); gap = 0; };
cv.onpointermove = e => { const p = touches.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; mv += Math.abs(dx) + Math.abs(dy); if (touches.size === 1) { s.az -= dx * .008; s.el = clamp(s.el + dy * .006, -1, 1); } else { const [a, b] = [...touches.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (gap) s.zoom = clamp(s.zoom * d / gap, .7, 4); gap = d; } s.dirty = 9; };
cv.onpointerup = e => { const one = touches.size === 1; touches.delete(e.pointerId); gap = 0; if (!one || mv > 8) return; const h = hit(e); if (s.off) { const i = idx[h.part]; if (i !== undefined && (i < s.off || s.off === TOP)) { s.pick = i; play('off', TOP - i); ui(); } else if (i !== undefined) setOff(s.off + 1); } else if (s.open && h.key && P.keys[h.key]) dial(h.key); else if (h.part) flip(); };
cv.onpointercancel = e => { touches.delete(e.pointerId); gap = 0; }; cv.addEventListener('wheel', e => { e.preventDefault(); s.zoom = clamp(s.zoom * Math.exp(-e.deltaY * .0012), .7, 4); s.dirty = 9; }, { passive: false });
addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; if (e.key === 'ArrowRight') setOff(s.off + 1); else if (e.key === 'ArrowLeft') setOff(s.off - 1); else if (s.open && !s.off && /^[0-9*#]$/.test(e.key)) dial(e.key); });
addEventListener('resize', () => { size(); skied = false; s.dirty = 9; });

// ---------- begin ----------
paint(0); s.lid = 1; P.st.lid = 1; paintScreen(); P.pose(); P.strap(1 / 60, FLOOR, true); for (let i = 0; i < 90; i++) P.strap(1 / 60, FLOOR); size(); ui(); Object.assign(C, frameGoal()); draw(); $('load').style.opacity = 0; setTimeout(() => $('load').remove(), 700);
drawStars(sky, sky.canvas.width, sky.canvas.height, 9, STARS);
window.app = { P, cam3, sky, drawStars, shrink, THREE, lid, hinge, C, s, V, step, draw, place, size, setOff, flip, dial, ui, PIECES, scene, cam, R, FLOOR, key, now };
document.addEventListener('visibilitychange', () => { if (document.hidden && cam3.mode === 'live') camMode(''); }); addEventListener('pagehide', closeCamera);
let skied = false, last = 0, slow = 0, min = ''; const loop = t => { const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; const m = now().time; if (m !== min) { min = m; paintScreen(); } if (!calm || !skied) { skied = true; drawStars(sky, sky.canvas.width, sky.canvas.height, t / 1000, STARS); } if (s.dirty > 0) { step(dt / 2); step(dt / 2); draw(); if (dt > .034 && ++slow === 40 && dpr > 1.25) { dpr = 1.25; size(); } } requestAnimationFrame(loop); }; if (location.hash !== '#still') requestAnimationFrame(loop);
