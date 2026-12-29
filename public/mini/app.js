import * as THREE from 'three';
import { envMap, clamp, lerp, smooth } from './base.js';
import { makeDoll, REST } from './doll.js';
import { makeRoom } from './room.js';
const $ = i => document.getElementById(i), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), PI = Math.PI;

// ---------- the list ----------
const START = ['drink some water', 'read ten pages', 'stretch', 'fix one bug', 'text a friend back', 'go to bed on time'];
const LOOKS = { hair: ['#3B2218', '#1F1720', '#7A4426', '#C98A4B', '#E7C98B', '#B5452F', '#A89C90'], skin: ['#F2CDB6', '#EBB994', '#D79C72', '#B0744C', '#80502F', '#58351F'], top: ['#F6F1E9', '#E7A1B5', '#C9D6B8', '#A89C90', '#6B4A3C', '#3A3330', '#8E2A4D', '#8FA9B8'], cut: ['waves', 'long', 'bob', 'bun', 'curly'], eyes: ['#6E8CA3', '#4a2c1c', '#8a6238', '#6F8560'], glasses: ['no', 'yes'], necklace: ['yes', 'no'] };
const NAMES = { hair: 'hair', skin: 'skin', top: 'knit', cut: 'cut', eyes: 'eyes', glasses: 'glasses', necklace: 'necklace' };
let me = { hair: LOOKS.hair[0], skin: LOOKS.skin[0], top: '#F6F1E9', cut: 'waves', eyes: LOOKS.eyes[0], glasses: 'no', necklace: 'yes' }, todos = START.map(t => ({ t, d: false }));
const KEY = 'mini-me-1', save = () => { try { localStorage.setItem(KEY, JSON.stringify({ me, todos })); } catch { } };
try { const o = JSON.parse(localStorage.getItem(KEY)); if (o?.todos?.length) { todos = o.todos.slice(0, 7).map(x => ({ t: String(x.t), d: !!x.d })); if (o.me?.eyes) for (const k in me) if (LOOKS[k].includes(o.me[k])) me[k] = o.me[k]; } } catch { }
const KINDS = [['sleep', /\b(sleep|bed|nap|rest)\b/i], ['water', /water|drink|hydrat|tea|matcha|coffee|plant/i], ['read', /read|book|study|chapter|pages|class|homework|essay|write|journal/i], ['code', /code|bug|build|ship|deploy|commit|work|email|laptop|apply|project|slides/i], ['friend', /text|call|friend|mom|dad|reply|message|birthday/i], ['move', /stretch|walk|run|gym|yoga|workout|outside|dance|move|clean|laundry/i]];
const kindOf = t => (KINDS.find(k => k[1].test(t)) || ['move'])[0];
const SAY = { water: 'hydrated.', read: 'one more chapter.', move: 'knees: loud.', code: 'it was a semicolon.', friend: 'they say hi.', sleep: 'see you tomorrow.' };
const PIECE = { water: 'plant', read: 'shelf', move: 'rug', code: 'desk', friend: 'lights', sleep: 'bed' };

// ---------- scene ----------
const cv = $('c'), R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
R.toneMapping = THREE.NeutralToneMapping; R.shadowMap.enabled = true;
const scene = new THREE.Scene(); scene.environment = envMap(R);
const key = new THREE.DirectionalLight('#ffeedd', 2.4); key.position.set(3.2, 7, 5.6); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); Object.assign(key.shadow.camera, { left: -4.6, right: 4.6, top: 4.2, bottom: -4.2, near: 1, far: 18 }); key.shadow.normalBias = .018; key.shadow.bias = -.0004; key.shadow.radius = 5;
const hemi = new THREE.HemisphereLight('#fff6ec', '#7a6353', .6), bulbA = new THREE.PointLight('#ffc48c', 0, 7, 1.6), bulbB = new THREE.PointLight('#ffc48c', 0, 7, 1.6), lampL = new THREE.PointLight('#ffae5e', 0, 4, 1.8); bulbA.position.set(-1.5, 2.3, .6); bulbB.position.set(.4, 2.3, -1.5); lampL.position.set(1.02, .95, -2.6); const fill = new THREE.DirectionalLight('#fff1e6', .8); fill.position.set(5, 3.2, 5.6); scene.add(fill, key, hemi, bulbA, bulbB, lampL);
const room = makeRoom(); scene.add(room.g); const doll = makeDoll(me); doll.root.rotation.order = 'YXZ'; scene.add(doll.root);
const fade = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), q = x.createRadialGradient(64, 64, 0, 64, 64, 64); q.addColorStop(0, 'rgba(24,12,6,.62)'); q.addColorStop(.4, 'rgba(24,12,6,.34)'); q.addColorStop(1, 'rgba(24,12,6,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128); const m = new THREE.Mesh(new THREE.PlaneGeometry(.9, .72), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false })); m.rotation.x = -PI / 2; scene.add(m); return m; })();
for (const o of [room.cup, room.book, room.phone]) { o.visible = false; scene.add(o); }

// ---------- what mini me can do ----------
const CAM = PI / 4, HUB = [.55, .95];
let T = 0, S = { x: HUB[0], z: HUB[1], y: 0, ry: CAM, rx: 0, cov: 0, ex: 'open', p: { ...REST } }, from = null, segs = [], seg = null, st = 0, note = null, now = null, queue = [];
const rug = () => got.rug ? .038 : 0;
const st0 = (o = {}, ex = 'open') => ({ p: { ...REST, ...o }, ex });
const breathe = p => { const b = Math.sin(T * 1.7); p.br = 1 + .007 * b; p.Ly += .004 * b; p.Ry += .004 * b; return p; };
const idle = () => { const s = Math.sin(T * .55), o = st0({ hx: -.17, hy: .14 * Math.sin(T * .43), hz: .035 * Math.sin(T * .7), lz: .018 * s, Lz: .05 + .012 * Math.sin(T * .9), Rz: .05 - .012 * Math.sin(T * .9) }); breathe(o.p); return o; };
const PATHS = { water: [[1.35, 1.7], [1.90, 2.16]], read: [[-.65, 1.55], [-1.30, 2.03]], move: [[.55, .95]], friend: [[.55, .95]], code: [[-.02, -.9], [-.05, -2.08], [-.95, -2.12]], sleep: [[.75, -.2], [1.06, -1.35]] };
const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
const walk = pts => { let P = [[S.x, S.z], ...pts].filter((p, i, a) => !i || Math.hypot(p[0] - a[i - 1][0], p[1] - a[i - 1][1]) > .06); const D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1])); const L = D.at(-1); if (L < .08) return null; const v = 2.05, dur = L / v + .35, at = s => { s = clamp(s, 0, L); let i = 1; while (i < P.length - 1 && D[i] < s) i++; const t = (s - D[i - 1]) / (D[i] - D[i - 1]); return [lerp(P[i - 1][0], P[i][0], t), lerp(P[i - 1][1], P[i][1], t)]; };
  const round = s => { const a = at(s - .16), b = at(s), c = at(s + .16); return [(a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4]; };
  return { dur, blend: .18, walk: 1, fn: (t, u) => { const e = u < .12 ? u * u / .24 : u > .88 ? 1 - (1 - u) ** 2 / .24 : u - .06, s = clamp(e / .88) * L, a = round(s), m = at(s - .12), n = at(s + .22), k = smooth(0, .1, u) * (1 - smooth(.9, 1, u)), f = s / 1.0 * 2 * PI, c = Math.cos(f), sn = Math.sin(f), o = st0({ fLz: .25 * c * k, fRz: -.25 * c * k, fLy: .10 * Math.max(0, -sn) * k, fRy: .10 * Math.max(0, sn) * k, fLp: -.5 * c * Math.max(0, -sn) * k, fRp: .5 * c * Math.max(0, sn) * k, py: .80 + (.012 * Math.cos(2 * f) - .022) * k, Lz: .045 - .19 * c * k, Rz: .045 + .19 * c * k, Ly: .765 + .02 * k, Ry: .765 + .02 * k, tw: .09 * c * k, lx: .05 * k, lz: .015 * sn * k, hy: -.06 * c * k }); return { ...o, x: a[0], z: a[1], ry: Math.atan2(n[0] - m[0], n[1] - m[1]), turn: 11 }; } }; };
const local = v => { const c = Math.cos(S.ry), s = Math.sin(S.ry), x = v.x - S.x, z = v.z - S.z; return V(x * c - z * s, v.y - S.y, x * s + z * c); };
const hop = () => ({ dur: .62, blend: .10, fn: (t, u) => { const j = Math.sin(PI * clamp((u - .18) / .64)), q = .05 * (Math.exp(-(((u - .1) / .09) ** 2)) + Math.exp(-(((u - .9) / .09) ** 2))), y = .13 * Math.max(0, j); const a = smooth(.1, .4, u) * (1 - smooth(.7, 1, u)); return { ...st0({ hx: -.14, py: .80 - q + y, fLy: y, fRy: y, fLp: .5 * j * a, fRp: .5 * j * a, Lx: lerp(-.205, -.30, a), Ly: lerp(.752, 1.32, a), Lz: lerp(.045, .16, a), Rx: lerp(.205, .30, a), Ry: lerp(.752, 1.32, a), Rz: lerp(.045, .16, a) }, 'happy'), ry: CAM, turn: 9 }; } });
const hold = (dur, fn, blend = .4) => ({ dur, blend, fn });
const ACT = {
  water: () => { const h = room.cupHome, seat = { x: 1.90, z: 2.16, ry: 1.72 }; return [
    hold(.75, (t, u) => { const w = local(V(h.x, h.y + .05, h.z)); prop(room.cup, 1, h.x, h.y, h.z); return { ...st0({ lx: .16, Rx: w.x, Ry: w.y, Rz: w.z - .04, hx: .22, hy: .1 }, 'down'), ...seat }; }, .45),
    hold(1.75, (t, u) => { const k = smooth(.0, .32, u) * (1 - smooth(.86, 1, u)) ; const o = { ...st0({ Rx: lerp(.2, .075, k), Ry: lerp(1.05, 1.285, k), Rz: lerp(.3, .235, k), hx: -.16 * k, ex: .5 }, k > .8 ? 'sip' : 'open'), x: 1.90, z: 2.16, ry: CAM + .12, turn: 9 }; hand(room.cup, 1, V(-.012, -.01, .045), -.25 - 1.0 * smooth(.5, 1, k)); return o; }, .4),
    hold(.8, (t, u) => { const k = 1 - smooth(.55, .7, u), w = local(V(h.x, h.y + .05, h.z)); if (u < .6) hand(room.cup, 1, V(-.012, -.01, .045), 0); else prop(room.cup, 1, h.x, h.y, h.z); return { ...st0({ lx: .16 * k, Rx: lerp(.205, w.x, k), Ry: lerp(.752, w.y, k), Rz: lerp(.045, w.z - .04, k), hx: .2 * k }, 'happy'), ...seat }; }, .35)]; },
  read: () => { const [cx, cz, yaw] = room.chairAt, f = [Math.sin(yaw), Math.cos(yaw)], fr = { x: cx + f[0] * .56, z: cz + f[1] * .56, ry: yaw, turn: 9 }, sit = { x: cx + f[0] * .10, z: cz + f[1] * .10, ry: yaw }; return [
    hold(.4, () => ({ ...st0(), ...fr }), .3),
    hold(3.0, (t, u) => { const k = smooth(.12, .3, u), tn = Math.exp(-(((t - 2.0) / .13) ** 2)); bookAt(k, tn); return { ...st0({ py: .565, lx: -.10, fLz: .42, fRz: .44, fLx: -.09, fRx: .10, Lx: lerp(-.22, -.10, k), Ly: lerp(.62, .84, k), Lz: lerp(.10, .30, k), Rx: lerp(.22, .10 - .10 * tn, k), Ry: lerp(.62, .84 + .04 * tn, k), Rz: lerp(.10, .30, k), hx: .30 * k, hy: .10 * Math.sin(t * 1.5), ez: .3 }, 'down'), ...sit }; }, .55),
    hold(.45, () => ({ ...st0({ hx: 0 }, 'happy'), ...fr }), .45)]; },
  move: () => [
    hold(1.55, (t, u) => { const k = smooth(0, .28, u), s = Math.sin(clamp((u - .25) / .72) * 2 * PI); return { ...st0({ py: .80 + .01 * k, Lx: lerp(-.3, -.33, k) - .20 * s * k, Ly: lerp(1.1, 1.62, k), Lz: .06, Rx: lerp(.3, .33, k) - .20 * s * k, Ry: lerp(1.1, 1.62, k), Rz: .06, lz: .30 * s * k, hz: .12 * s * k, ex: .6 }, 'closed'), x: HUB[0], z: HUB[1], ry: CAM }; }, .35),
    hold(1.75, (t, u) => { const k = smooth(0, .25, u) * (1 - smooth(.86, 1, u)), b = .02 * Math.sin(t * 5); return { ...st0({ py: .80 - .17 * k + b * k, fLx: lerp(-.085, -.40, k), fRx: lerp(.085, .40, k), fLz: 0, fRz: .02, Lx: lerp(-.205, -.58, k), Ly: lerp(.752, 1.02, k), Lz: .02, Rx: lerp(.205, .58, k), Ry: lerp(.752, 1.02, k), Rz: .02, hx: -.10 * k, hy: .55 * k, lz: -.05 * k, ez: .5 }, 'open'), x: HUB[0], z: HUB[1], ry: CAM - .15 }; }, .35)],
  code: () => { const D = room.pieces.desk.userData.at, sit = { x: D.x, z: D.z - .52, ry: 0, turn: 9 }; return [
    hold(3.3, (t, u) => { const a = Math.sin(t * 21), b = Math.sin(t * 17 + 1.3), win = smooth(.74, .82, u) * (1 - smooth(.95, 1, u)); return { ...st0({ py: .59, lx: .15, fLz: .30, fRz: .26, Lx: lerp(-.075 + .012 * Math.sin(t * 5), -.25, win), Ly: lerp(.805 + .012 * Math.max(0, a), 1.36, win), Lz: lerp(.345, .12, win), Rx: lerp(.075 + .012 * Math.sin(t * 4 + 2), .25, win), Ry: lerp(.805 + .012 * Math.max(0, b), 1.36, win), Rz: lerp(.345, .12, win), hx: lerp(.20, -.02, win), hy: .07 * Math.sin(t * 2.1), ex: .15 }, win > .4 ? 'happy' : 'down'), ...sit }; }, .55),
    hold(.4, () => ({ ...st0(), x: D.x + .5, z: D.z - .50, ry: PI / 2, turn: 9 }), .4)]; },
  friend: () => [
    hold(3.0, (t, u) => { const w = smooth(.06, .16, u) * (1 - smooth(.90, 1, u)), k = Math.sin(t * 11); hand(room.phone, 1, V(-.004, -.025, .022), 0, 1); return { ...st0({ Rx: lerp(.205, .19, w), Ry: lerp(.752, 1.28, w), Rz: lerp(.045, .33, w), Lx: lerp(-.205, -.36 + .07 * k, w), Ly: lerp(.752, 1.50, w), Lz: lerp(.045, .12, w), hx: -.12 * w, hz: -.07 * w, hy: .16 * w, lz: .03 * k * w }, 'happy'), x: HUB[0], z: HUB[1], ry: CAM - .1 }; }, .35)],
  sleep: () => { const e = { x: 1.50, z: -1.55, ry: -PI / 2 + .35, turn: 8 }, b = { x: 1.72, z: -1.02, y: .53, rx: -PI / 2, ry: 0 }; return [
    hold(1.0, (t, u) => ({ ...st0({ py: .635, fLz: .36, fRz: .36, Ly: .72, Ry: .72, Lx: -.24, Rx: .24, Lz: .02, Rz: .02, hx: .10 }, u > .55 ? 'closed' : 'open'), ...e }), .5),
    { ...hold(2.2, (t, u) => ({ ...st0({ hx: .30, Lx: -.13, Rx: .13, Ly: .86, Ry: .86, Lz: .14, Rz: .14, py: .79 }, 'closed'), ...b, cov: 1 }), 1.15), sleep: 1 }]; },
};
// props ride in a hand, or sit somewhere
const props = []; const prop = (o, on, x, y, z) => props.push(() => { o.visible = !!on; o.position.set(x, y, z); o.rotation.set(0, 0, 0); });
const hand = (o, i, off, tilt, face) => props.push(() => { const a = doll.arms[i], w = a.tip.clone().add(off).applyMatrix4(doll.root.matrixWorld); o.visible = true; o.position.copy(w); o.rotation.order = 'YXZ'; o.rotation.set(face ? -.15 : tilt, S.ry + (face ? PI - .25 : 0), 0); });
const bookAt = (k, tn) => props.push(() => { const o = room.book, m = doll.arms[0].tip.clone().add(doll.arms[1].tip).multiplyScalar(.5); m.x = 0; m.y = .885; m.z = .37; m.applyMatrix4(doll.root.matrixWorld); o.visible = k > .25; o.position.copy(m); o.rotation.order = 'YXZ'; o.rotation.set(.75, S.ry + PI, 0); o.scale.setScalar(smooth(.25, .5, k)); });

// ---------- queue ----------
const got = {}, drop = {}; const place = (k, quick) => { if (got[k]) return; got[k] = 1; drop[k] = quick ? 9 : 0; room.pieces[k].visible = true; };
for (const k in room.pieces) room.pieces[k].visible = false;
let asleep = false, night = 0, prog = 0, focus = 0;
const run = kind => { note = null; now = kind; segs = [hop(), walk0(kind), ...ACT[kind]()]; };
const walk0 = kind => ({ lazy: () => walk(PATHS[kind]) });
const next = () => { while (segs.length) { let s = segs.shift(); if (s.lazy) s = s.lazy(); if (!s) continue; return s; } return null; };
const begin = s => { from = { ...S, p: { ...S.p } }; seg = s; st = 0; if (s.sleep) asleep = true; };
let done = null;
const tick = i => { const o = todos[i]; o.d = !o.d; if (o.d) { const k = kindOf(o.t); let pc = PIECE[k]; if (k !== 'sleep' && got[pc]) pc = Object.values(PIECE).find(x => x !== 'bed' && !got[x] && !queue.some(q => q.pc === x)) || pc; queue.push({ k, pc }); if (todos.every(x => x.d) && k !== 'sleep' && !queue.some(q => q.k === 'sleep')) queue.push({ k: 'sleep', pc: 'bed' }); } save(); list(o.d ? i : -1); ev('tick'); };
const newDay = () => { todos.forEach(o => o.d = false); queue = []; for (const k in got) { delete got[k]; room.pieces[k].visible = false; } segs = []; note = null; now = null; if (asleep) { asleep = false; begin(hold(.9, () => ({ ...idle(), x: 1.0, z: -1.2, ry: CAM }), .9)); segs = [{ lazy: () => walk([[.75, -.2], HUB]) }]; } else if (S.x !== HUB[0]) { seg = null; segs = [{ lazy: () => walk([HUB]) }]; } save(); list(); };
const evs = []; const ev = n => evs.push([T, n]);
const ang = (a, b, k) => a + wrap(b - a) * k;
function step(dt) {
  T += dt; props.length = 0;
  if (seg && st >= seg.dur && !seg.sleep) { seg = null; }
  if (!seg) { const s = next(); if (s) begin(s); else if (queue.length && !asleep) { const q = queue.shift(); done = q; place(q.pc); ev('drop'); run(q.k); begin(next()); } else { if (now && now !== 'sleep') { now = null; ev('idle'); } if (!asleep && (Math.abs(S.x - HUB[0]) > .1 || Math.abs(S.z - HUB[1]) > .1) && !segs.length) { const back = { water: [[1.35, 1.7]], read: [[-.65, 1.55]], code: [[-.05, -2.1], [-.02, -.9]] }[done?.k] || []; const w = walk([...back, HUB]); if (w) begin(w); } } }
  let g; if (seg) { st += dt; g = seg.fn(st, clamp(st / seg.dur)); if (now && !seg.walk && st < dt * 1.5 && segs.length < ACT[now]().length && !note) note = { t: SAY[now], a: T }; } else { if (!from || from.k !== 'idle') { from = { ...S, p: { ...S.p }, k: 'idle' }; st = 0; } st += dt; g = { ...idle(), x: HUB[0], z: HUB[1], ry: CAM }; }
  const B = seg ? seg.blend : .45, k = smooth(0, B, st), kp = seg?.walk ? smooth(0, .25, st) : k; for (const n in REST) S.p[n] = lerp(from.p[n], g.p[n], kp);
  S.x = g.x === undefined ? S.x : seg?.walk ? g.x : lerp(from.x, g.x, k); S.z = g.z === undefined ? S.z : seg?.walk ? g.z : lerp(from.z, g.z, k); S.y = lerp(from.y, g.y || 0, k); S.rx = lerp(from.rx, g.rx || 0, k); S.cov = lerp(from.cov || 0, g.cov || 0, smooth(B * .35, B * 1.3, st));
  if (g.turn) S.ry = ang(S.ry, g.ry, 1 - Math.exp(-dt * g.turn)); else S.ry = ang(from.ry, g.ry ?? from.ry, k);
  let ex = k > .5 || seg?.walk ? g.ex : S.ex; S.ex = ex; if (ex === 'open' && (T % 3.3) < .12) ex = 'closed';
  const onRug = rug() * smooth(1.35, 1.05, Math.abs(S.x - .55)) * smooth(1.05, .8, Math.abs(S.z - .95));
  doll.root.position.set(S.x, S.y + onRug, S.z); doll.root.rotation.set(S.rx, S.ry, 0); doll.pose(S.p, ex); doll.root.updateMatrixWorld(); fade.position.set(S.x, .012 + onRug, S.z); fade.visible = S.y < .05; fade.material.opacity = 1 - 1.6 * Math.max(0, S.p.fLy > .02 && S.p.fRy > .02 ? S.p.fLy * 3 : 0);
  for (const o of [room.cup, room.book, room.phone]) o.visible = false; if (got.plant && now !== 'water') prop(room.cup, 1, room.cupHome.x, room.cupHome.y, room.cupHome.z); for (const f of props) f(); if (got.plant) room.cup.visible = drop.plant > .5;
  if (S.cov !== S.c0) { room.duvetSet(S.cov); S.c0 = S.cov; room.pinkPillow.position.x = .10 + .16 * S.cov;  }
  // pieces fall in, squash a little and settle
  for (const n in got) { if (n === 'lights' && drop[n] <= 3) { drop[n] += dt; const c = room.pieces.lights.children[0].children, m = c.length; c.forEach((o, i) => { const q = clamp((drop[n] - i / m * 1.1) / .28); if (o.geometry?.type === 'TubeGeometry') { o.visible = q > 0; return; } o.scale.setScalar(Math.max(.001, q < 1 ? q * (1 + .8 * (1 - q)) : 1)); if (o.isMesh && o.geometry.type === 'SphereGeometry') o.scale.y *= 1.25; }); continue; } if (drop[n] > 3) { room.pieces[n].scale.setScalar(1); room.pieces[n].position.y = 0; continue; } drop[n] += dt; const t = drop[n], m = room.pieces[n], F = .42, a = clamp(t / F), h = n === 'lights' ? .7 : 1.9; let y = h * (1 - a * a), q = 0; if (t > F) { const s = t - F; y = Math.abs(Math.sin(s * 13)) * .10 * Math.exp(-s * 8); q = .10 * Math.exp(-s * 9) * Math.cos(s * 24); if (!m.userData.hit) { m.userData.hit = 1; ev('land'); } } else m.userData.hit = 0; const g0 = smooth(0, .16, t), at = m.userData.at; m.scale.set(g0 * (1 + q * .6), g0 * (1 - q), g0 * (1 + q * .6)); m.position.set(0, y, 0); if (n !== 'lights') { m.position.x = at.x * (1 - m.scale.x); m.position.z = at.z * (1 - m.scale.z); } }
  // the day moves with the list
  const fr = todos.length ? todos.filter(o => o.d).length / todos.length : 0; prog += (Math.min(.72, fr * .8) - prog) * (1 - Math.exp(-dt * .9)); night += ((asleep ? 1 : 0) - night) * (1 - Math.exp(-dt * 1.5)); const N = smooth(.05, .95, night), gd = smooth(.2, .7, prog) * (1 - N);
  room.sky(lerp(prog, 1, N)); key.intensity = lerp(2.15 - .3 * gd, .16, N); key.color.set('#fff0e0').lerp(cA.set('#ffc890'), gd * .75).lerp(cB.set('#8fa0d8'), N); hemi.intensity = lerp(.62, .16, N); fill.intensity = lerp(.85, .10, N); hemi.color.set('#fff6ec').lerp(cB, N); scene.environmentIntensity = lerp(.60, .13, N); room.sun.material.opacity = (.42 + .12 * gd) * (1 - N); room.sun.material.color.set('#ffffff').lerp(cA, gd); room.sun.position.x = -.9 + .5 * prog;
  const L = got.lights ? 1 : 0; room.bulbM.emissiveIntensity = lerp(.8 + .5 * gd, 3.2, N); bulbA.intensity = L * lerp(.15 + .5 * gd, 4.6, N); bulbB.intensity = L * lerp(.15 + .5 * gd, 4.2, N); lampL.intensity = got.bed ? 2.6 * N : 0; for (const o of [room.nightLamp, room.deskLamp]) o.material.emissiveIntensity = 1.3 * N; room.scr.material.color.set('#f3dcc8').multiplyScalar(lerp(1, .12, N));
  const tf = now || !$('p').hidden ? 1 : 0; focus += (tf - focus) * (1 - Math.exp(-dt * 2.2)); fx += (S.x - fx) * (1 - Math.exp(-dt * 2.6)); fz += (S.z - fz) * (1 - Math.exp(-dt * 2.6));
}
const cA = new THREE.Color('#ffc890'), cB = new THREE.Color('#8fa0d8'); let fx = HUB[0], fz = HUB[1];

// ---------- camera ----------
const cam = new THREE.PerspectiveCamera(18, 1, 1, 200), opt = { zoom: 1.75, lean: .78, az: 0, el: 0 }; let W = 1, H = 1, box = [0, 0, 1, 1], drag = null, az = 0, el = 0;
function size() { W = innerWidth; H = innerHeight; const q = Math.min(2, devicePixelRatio || 1); R.setPixelRatio(q); R.setSize(W, H, false); const wide = W > 820, l = wide && !document.body.classList.contains('film') ? $('s').getBoundingClientRect().right : 0; box = wide ? [l * .92, 0, W, H] : [0, 0, W, H - Math.min(H * .53, $('s').offsetHeight + 8)]; }
function draw() {
  az += (opt.az - az) * .12; el += (opt.el - el) * .12; const bw = box[2] - box[0], bh = box[3] - box[1], a = CAM + az, e = .50 + el, z = lerp(1, opt.zoom, smooth(0, 1, focus)), t = V(lerp(0, fx, opt.lean * focus), lerp(1.02, .92, focus), lerp(0, fz, opt.lean * focus));
  // frame an 8.7 x 6 window, whatever the shape of the free area
  const fit = Math.max(6.35 / (bh / H), 9.0 / (bw / W) / (W / H)), d = fit / z / (2 * Math.tan(cam.fov * PI / 360)); cam.aspect = W / H; cam.position.copy(t).add(V(Math.cos(e) * Math.sin(a), Math.sin(e), Math.cos(e) * Math.cos(a)).multiplyScalar(d)); cam.lookAt(t); cam.setViewOffset(W, H, (W - box[0] - box[2]) / 2, (H - box[1] - box[3]) / 2, W, H); cam.updateProjectionMatrix();
  R.render(scene, cam); const n = $('n'); if (note && T - note.a < 2.6) { const h = V(0, S.rx ? 1.35 : (me.cut === 'bun' ? 1.90 : 1.74) - (.80 - S.p.py), S.rx ? .55 : 0).applyMatrix4(doll.root.matrixWorld).project(cam), k = smooth(0, .22, T - note.a) * (1 - smooth(2.35, 2.6, T - note.a)); if (n.textContent !== note.t) n.textContent = note.t; n.style.opacity = k; n.style.transform = `translate(${(h.x * .5 + .5) * W}px,${(-h.y * .5 + .5) * H}px) translate(-50%,-100%) rotate(-2deg) scale(${.8 + .2 * k})`; } else n.style.opacity = 0;
  document.body.style.setProperty('--n', smooth(.05, .95, night));
}

// ---------- page ----------
function list(fresh = -1) { const l = $('l'); l.textContent = ''; todos.forEach((o, i) => { const li = document.createElement('li'); li.className = o.d ? i === fresh ? 'd n' : 'd' : ''; const b = document.createElement('button'); b.className = 'k'; b.setAttribute('role', 'checkbox'); b.setAttribute('aria-checked', o.d); b.setAttribute('aria-label', 'done: ' + o.t); b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.6 4.8L19.5 7"/></svg>'; b.onclick = () => { if (!asleep || o.d) tick(i); }; const t = document.createElement('span'); t.className = 't'; t.contentEditable = 'plaintext-only'; t.spellcheck = false; t.setAttribute('role', 'textbox'); t.setAttribute('aria-label', 'to-do'); t.textContent = o.t; t.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); t.blur(); } e.stopPropagation(); }; t.onblur = () => { const v = t.textContent.trim().slice(0, 40); if (v) o.t = v; else todos.splice(i, 1); save(); list(); }; const x = document.createElement('button'); x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'remove'); x.onclick = () => { todos.splice(i, 1); save(); list(); }; li.append(b, t, x); l.append(li); }); if (todos.length < 7) { const li = document.createElement('li'); li.className = 'add'; const b = document.createElement('button'); b.textContent = '+ add one'; b.onclick = () => { todos.push({ t: 'new to-do', d: false }); list(); const t = [...l.querySelectorAll('.t')].at(-1); t.focus(); getSelection().selectAllChildren(t); }; li.append(b); l.append(li); } $('q').textContent = todos.filter(o => o.d).length + ' of ' + todos.length; }
function panel() { const p = $('p'); p.textContent = ''; for (const k in LOOKS) { const r = document.createElement('div'); r.className = 'r'; const h = document.createElement('i'); h.textContent = NAMES[k]; r.append(h); for (const v of LOOKS[k]) { const b = document.createElement('button'); b.setAttribute('aria-label', k + ' ' + v); b.setAttribute('aria-pressed', me[k] === v); if (v[0] === '#') { b.className = 'c'; b.style.background = v; } else { b.className = 'w'; b.textContent = v; } b.onclick = () => { me[k] = v; doll.dress(me); save(); panel(); ev('dress'); if (!now && !asleep && !seg) { note = null; begin(hop()); } }; r.append(b); } p.append(r); } }
$('dress').onclick = () => { const p = $('p'); p.hidden = !p.hidden; $('l').hidden = !p.hidden; $('dress').textContent = p.hidden ? 'dress me' : 'back to the list'; $('q').hidden = !p.hidden; $('h').textContent = p.hidden ? 'today' : 'mini me'; panel(); };
$('day').onclick = newDay;
let auto = 0; const film = on => { document.body.classList.toggle('film', on); size(); if (on) { newDay(); auto = 1; } else auto = 0; };
addEventListener('keydown', e => { if (e.target.isContentEditable) return; if (e.key === ' ') { e.preventDefault(); film(!auto); } if (e.key === 'f') document.documentElement.requestFullscreen?.(); if (e.key === 'Escape' && auto) film(false); });
cv.onpointerdown = e => { drag = [e.clientX, e.clientY, opt.az, opt.el]; cv.setPointerCapture(e.pointerId); }; cv.onpointermove = e => { if (!drag) return; opt.az = clamp(drag[2] - (e.clientX - drag[0]) * .003, -.6, .6); opt.el = clamp(drag[3] + (e.clientY - drag[1]) * .002, -.22, .3); }; cv.onpointerup = cv.onpointercancel = () => { drag = null; opt.az = opt.el = 0; };
addEventListener('resize', size);
todos.forEach(o => { if (o.d) { const k = kindOf(o.t); let pc = PIECE[k]; if (got[pc]) pc = Object.values(PIECE).find(x => x !== 'bed' && !got[x]) || pc; place(pc, 1); } }); if (todos.length && todos.every(o => o.d)) { place('bed', 1); segs = [ACT.sleep()[1]]; night = .9; }
prog = Math.min(.72, .8 * todos.filter(o => o.d).length / Math.max(1, todos.length)); list(); size(); step(1 / 60); draw(); $('load').remove();
document.fonts?.ready.then(size);
window.mini = { step, draw, size, opt, evs, get T() { return T; }, get S() { return S; }, get now() { return now; }, get busy() { return !!(seg || queue.length || segs.length); }, get asleep() { return asleep; }, get night() { return night; }, got, tick, newDay, doll, scene, cam, R, me, todos: () => todos, focusOff: () => { focus = 0; } };
window.ok = 1;
let last = 0; const loop = t => { const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; if (auto) { auto += dt; if (!now && !queue.length && !seg && auto > 1.2) { const i = todos.findIndex(o => !o.d); if (i >= 0) { tick(i); auto = .6; } } } step(dt); draw(); requestAnimationFrame(loop); }; if (location.hash !== '#still') requestAnimationFrame(loop);
