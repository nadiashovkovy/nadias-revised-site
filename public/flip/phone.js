// A flip phone built from 19 separate pieces. Units are centimetres.
// Phone space: x across, y from the hinge toward the top of the lid, z out of the keypad.
import * as THREE from 'three';
import { clamp, lerp, smooth, noise } from './base.js';
const PI = Math.PI, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), XA = V(1, 0, 0), YA = V(0, 1, 0), ZA = V(0, 0, 1);

// ---------- shapes ----------
// A rounded outline that can be shrunk by any inset, so walls, bevels and floors all line up.
const outline = (w, h, rt, rb, cx, cy, taper = 0, n = 12) => inset => {
  const o = [], C = [[1, 1, rt, 0], [-1, 1, rt, 1], [-1, -1, rb, 2], [1, -1, rb, 3]];
  for (const [sx, sy, r, q] of C) for (let i = 0; i <= n; i++) {
    const a = (q + i / n) * PI / 2, m = Math.max(r, inset), k = Math.max(r - inset, 0), x = sx * (w / 2 - m) + Math.cos(a) * k, y = sy * (h / 2 - m) + Math.sin(a) * k;
    const t = 1 - taper * ((.5 - y / h) ** 2); o.push([cx + x * t, cy + y, Math.cos(a), Math.sin(a)]);
  } return o;
};
// Sweep a cross-section (inset, z) around the outline. Edges sharper than 40 degrees stay crisp.
function loft(line, prof, open) {
  const P = [], N = [], U = [], I = [], rings = prof.map(p => line(p[0])), m = rings[0].length;
  const d = prof.slice(1).map((p, i) => { const a = p[1] - prof[i][1], b = p[0] - prof[i][0], l = Math.hypot(a, b) || 1; return [a / l, b / l]; });
  const nor = (j, s) => { const a = d[s], b = d[j === s ? s - 1 : s + 1]; if (!b || a[0] * b[0] + a[1] * b[1] < .76) return a; const x = a[0] + b[0], y = a[1] + b[1], l = Math.hypot(x, y); return [x / l, y / l]; };
  const xs = rings[0].map(p => p[0]), ys = rings[0].map(p => p[1]), x0 = Math.min(...xs, ...rings[1].map(p => p[0])), x1 = Math.max(...xs, ...rings[1].map(p => p[0])), y0 = Math.min(...ys, ...rings[1].map(p => p[1])), y1 = Math.max(...ys, ...rings[1].map(p => p[1]));
  const put = (x, y, z, a, b, c) => { P.push(x, y, z); N.push(a, b, c); U.push((x - x0) / (x1 - x0), (y - y0) / (y1 - y0)); return P.length / 3 - 1; };
  d.forEach((_, s) => { const base = P.length / 3; for (const j of [s, s + 1]) { const [no, nz] = nor(j, s); rings[j].forEach(([x, y, a, b]) => put(x, y, prof[j][1], a * no, b * no, nz)); } for (let i = 0; i < m; i++) { const a = base + i, b = base + (i + 1) % m; I.push(a, b, a + m, b, b + m, a + m); } });
  if (!open) for (const [r, z, s] of [[rings[0], prof[0][1], -1], [rings.at(-1), prof.at(-1)[1], 1]]) { const cx = r.reduce((q, p) => q + p[0], 0) / m, cy = r.reduce((q, p) => q + p[1], 0) / m, c = put(cx, cy, z, 0, 0, s), b = P.length / 3; r.forEach(p => put(p[0], p[1], z, 0, 0, s)); for (let i = 0; i < m; i++) s > 0 ? I.push(c, b + i, b + (i + 1) % m) : I.push(c, b + (i + 1) % m, b + i); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); return g;
}
const arc = (z, b, up, off = 0) => Array.from({ length: 6 }, (_, i) => { const a = i / 5 * PI / 2; return up ? [off + b - b * Math.cos(a), z - b + b * Math.sin(a)] : [off + b - b * Math.sin(a), z + b - b * Math.cos(a)]; });
const solid = (line, z0, z1, b = .05) => loft(line, [...arc(z0, b, 0), ...arc(z1, b, 1)]);
const tub = (line, z0, z1, b, wall, floor) => loft(line, [...arc(z0, b, 0), [0, z1 - .03], [.03, z1], [wall, z1], [wall + .03, z0 + floor + .1], [wall + .13, z0 + floor]]);
const rr = (w, h, r, cx = 0, cy = 0, n = 8) => outline(w, h, r, r, cx, cy, 0, n);
function plate(line, holes, z0, z1, b = .035) {
  const s = new THREE.Shape(line(b).map(p => new THREE.Vector2(p[0], p[1]))); holes.forEach(h => s.holes.push(new THREE.Path(h(-b).map(p => new THREE.Vector2(p[0], p[1])).reverse())));
  const g = new THREE.ExtrudeGeometry(s, { depth: z1 - z0 - 2 * b, bevelSize: b, bevelThickness: b, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, z0 + b); return crease(g, .72);
}
function crease(g, lim) { // smooth the curved sides of an extruded shape and keep its corners
  const p = g.attributes.position, n = g.attributes.normal, by = new Map(), key = i => `${Math.round(p.getX(i) * 2e3)},${Math.round(p.getY(i) * 2e3)},${Math.round(p.getZ(i) * 2e3)}`, F = [];
  for (let i = 0; i < p.count; i++) { F.push(V().fromBufferAttribute(n, i)); const k = key(i); (by.get(k) || by.set(k, []).get(k)).push(i); }
  for (const l of by.values()) for (const i of l) { if (Math.abs(F[i].z) > .999) continue; const s = V(); for (const j of l) if (F[i].dot(F[j]) > lim) s.add(F[j]); s.normalize(); n.setXYZ(i, s.x, s.y, s.z); } return g;
}
const cyl = (r, h, n = 40, r2 = r) => { const g = new THREE.CylinderGeometry(r2, r, h, n); g.rotateX(PI / 2); return g; };
const barrel = (r, x0, x1, b = .07) => { const p = [[0, x0]]; for (let i = 0; i <= 5; i++) p.push([r - b + b * Math.sin(i / 5 * PI / 2), x0 + b - b * Math.cos(i / 5 * PI / 2)]); for (let i = 0; i <= 5; i++) p.push([r - b + b * Math.cos(i / 5 * PI / 2), x1 - b + b * Math.sin(i / 5 * PI / 2)]); p.push([0, x1]); const g = new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), 48); g.rotateZ(-PI / 2); return g; };

// ---------- drawn surfaces ----------
const canvas = (w, h, f, o = {}) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); f(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; Object.assign(t, o); t.ctx = x; return t; };
const MONO = '"JetBrains Mono",monospace';
let sd = 5; const rnd = () => (sd = sd * 16807 % 2147483647) / 2147483647;
function board(back) {
  return canvas(1024, 1740, (x, w, h) => {
    x.fillStyle = '#4f6650'; x.fillRect(0, 0, w, h); sd = back ? 9 : 5; x.lineCap = 'round';
    for (let i = 0; i < 230; i++) { let a = Math.round(rnd() * 64) * 16, b = Math.round(rnd() * 108) * 16; x.strokeStyle = i % 3 ? '#6c8569' : '#43583f'; x.lineWidth = i % 7 ? 4 : 9; x.beginPath(); x.moveTo(a, b); for (let k = 0; k < 4; k++) { const l = (2 + Math.round(rnd() * 9)) * 16, q = Math.floor(rnd() * 4); if (q === 0) a += l; if (q === 1) b += l; if (q === 2) { a += l * .6; b += l * .6; } if (q === 3) { a -= l * .6; b += l * .6; } x.lineTo(a, b); } x.stroke(); x.fillStyle = '#d2ad62'; x.beginPath(); x.arc(a, b, 7, 0, 7); x.fill(); x.fillStyle = '#2f3f30'; x.beginPath(); x.arc(a, b, 3, 0, 7); x.fill(); }
    if (back) { x.fillStyle = '#e6e0d2'; x.font = `500 34px ${MONO}`; x.fillText('code.by.nadia', 96, h - 84); x.font = `500 24px ${MONO}`; x.fillText('rev 2.7', 96, h - 48); x.strokeStyle = '#e6e0d2'; x.lineWidth = 3; }
  });
}
const label = (w, h, f) => canvas(w, h, f);

// the lid is a damped spring
export function swing(lid, goal, dt) {
  const pull = (goal - lid.angle) * 260;
  lid.speed += (pull - lid.speed * 24) * dt;
  lid.angle += lid.speed * dt;
}

// the cable is a cubic bezier
const bend = (t, a, b, c, d) => {
  const u = 1 - t;
  return u**3 * a + 3 * u*u*t * b
    + 3 * u*t*t * c + t**3 * d;
};

export function makePhone() {
  const M = {
    shell: new THREE.MeshPhysicalMaterial({ color: '#dc8fa6', metalness: .28, roughness: .36, clearcoat: 1, clearcoatRoughness: .09 }),
    inner: new THREE.MeshPhysicalMaterial({ color: '#eab3c1', metalness: .2, roughness: .42, clearcoat: .6, clearcoatRoughness: .2 }),
    chrome: new THREE.MeshStandardMaterial({ color: '#f1f3f6', metalness: .88, roughness: .2 }), steel: new THREE.MeshStandardMaterial({ color: '#b9b6b1', metalness: 1, roughness: .34 }),
    dome: new THREE.MeshPhysicalMaterial({ color: '#e9e4da', metalness: .55, roughness: .3, clearcoat: .6, clearcoatRoughness: .2 }), gold: new THREE.MeshStandardMaterial({ color: '#d9a94f', metalness: 1, roughness: .28 }),
    dark: new THREE.MeshPhysicalMaterial({ color: '#171212', roughness: .3, clearcoat: 1, clearcoatRoughness: .05 }), chip: new THREE.MeshStandardMaterial({ color: '#211c1b', roughness: .62 }), black: new THREE.MeshStandardMaterial({ color: '#2a2321', roughness: .8 }),
    key: new THREE.MeshPhysicalMaterial({ color: '#f3ede3', roughness: .3, clearcoat: .8, clearcoatRoughness: .12, emissive: '#ffd9c4', emissiveIntensity: .04 }), mat: new THREE.MeshPhysicalMaterial({ color: '#d3b9ae', roughness: .55, transparent: true, opacity: .9 }),
    sheet: new THREE.MeshPhysicalMaterial({ color: '#cdbcae', roughness: .3, transparent: true, opacity: .72, clearcoat: 1 }), pcb: new THREE.MeshStandardMaterial({ color: '#4b604a', roughness: .5 }),
    pink: new THREE.MeshPhysicalMaterial({ color: '#e07e9b', roughness: .35, clearcoat: 1 }), sage: new THREE.MeshPhysicalMaterial({ color: '#b5c79f', roughness: .35, clearcoat: 1 }), bone: new THREE.MeshStandardMaterial({ color: '#ece6dd', roughness: .6 }), cell: new THREE.MeshPhysicalMaterial({ color: '#332a27', roughness: .42, clearcoat: .5 }), cord: new THREE.MeshStandardMaterial({ color: '#4a3530', roughness: .9 }),
  };
  const pic = (t, o = {}) => new THREE.MeshStandardMaterial({ map: t, roughness: .5, ...o }), lit = t => new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
  const flat = (w, h, m, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); q.position.set(x, y, z); return q; };
  const root = new THREE.Group(), parts = {}, order = [];
  // each piece turns around its own middle, so everything inside it is stored relative to c
  function part(id, lid, c, items) { const g = new THREE.Group(), i = new THREE.Group(); i.position.set(-c[0], -c[1], -c[2]); g.add(i); items.forEach(o => i.add(o)); root.add(g); g.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; o.userData.part = id; } }); parts[id] = { id, g, mesh: g, home: V(), in: i, lid, c: V(...c), k: 0, lift: V(), rx: 0, ry: 0, rz: 0 }; order.push(id); return parts[id]; }
  const m = (g, mat, x = 0, y = 0, z = 0) => { const q = new THREE.Mesh(g, mat); q.position.set(x, y, z); return q; };
  const behind = (x, y, z, items) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = PI; items.forEach(o => g.add(o)); return g; }; // items on the back face
  const outer = (x, y, z, items) => { const g = behind(x, y, z, items); g.rotation.set(PI, 0, 0); return g; }; // the face you read when the phone is shut

  const W = 4.9, H = 8.3, body = outline(W, H, .42, 1.55, 0, -.52 - H / 2, .06), lidL = (() => { const b = outline(W, H, .42, 1.55, 0, -.52 - H / 2, .06); return i => b(i).map(([x, y, a, c]) => [x, -y, a, -c]).reverse(); })();

  // ---------- screens ----------
  const S = { big: canvas(176, 220, () => {}, { magFilter: THREE.NearestFilter }), small: canvas(128, 88, () => {}, { magFilter: THREE.NearestFilter }) }, sm = { big: lit(S.big), small: lit(S.small) };
  const star4 = (x, a, b, r, c) => { x.fillStyle = c; for (let i = -r; i <= r; i++) { const k = Math.round((r - Math.abs(i)) ** 2 / r * .34); x.fillRect(a + i, b - k, 1, 2 * k + 1); } };
  function screen(o = {}) {
    const x = S.big.ctx, w = 176, h = 220, time = o.time || '3:00'; for (let j = 0; j < h; j += 2) for (let i = 0; i < w; i += 2) { const v = clamp(j / h * 1.08 + (((i / 2 & 1) * 2 + (j / 2 & 1) * 3) % 4 - 1.5) * .035), q = Math.floor(v * 7) / 6; x.fillStyle = `rgb(${lerp(122, 247, q)},${lerp(62, 205, q)},${lerp(88, 196, q)})`; x.fillRect(i, j, 2, 2); }
    if (o.photo) x.drawImage(o.photo, 0, 0);
    x.textAlign = 'center'; x.fillStyle = '#1b1716'; x.fillRect(0, 0, w, 20); x.fillRect(0, h - 24, w, 24); x.fillStyle = '#ece6dd'; for (let i = 0; i < 4; i++) x.fillRect(8 + i * 5, 14 - i * 3, 3, 3 + i * 3); x.strokeStyle = '#ece6dd'; x.strokeRect(147.5, 5.5, 18, 9); x.fillRect(150, 8, 10, 5); x.fillRect(167, 8, 2, 5);
    x.font = `500 13px ${MONO}`; x.textAlign = 'left'; x.fillText(o.l || 'menu', 8, h - 8); x.textAlign = 'right'; x.fillText(o.r || 'names', w - 8, h - 8); x.textAlign = 'center';
    if (o.typed) { x.fillStyle = '#ece6dd'; x.fillRect(12, 74, w - 24, 72); x.fillStyle = '#1b1716'; const t = o.typed; x.font = `500 ${t.length > 7 ? 24 : 34}px ${MONO}`; x.fillText(t, w / 2, 122); }
    else if (o.cam) { if (o.cam === 'live') { x.fillStyle = '#e7a1b5'; x.beginPath(); x.arc(16, 34, 5, 0, 7); x.fill(); x.fillStyle = '#fff'; x.strokeStyle = '#fff'; x.lineWidth = 2; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { x.beginPath(); x.moveTo(88 + a * 46, 108 + b * 34); x.lineTo(88 + a * 46, 108 + b * 48); x.lineTo(88 + a * 32, 108 + b * 48); x.stroke(); } x.lineWidth = 1; } }
    else { if (o.photo) { x.shadowColor = '#1b1716'; x.shadowOffsetX = x.shadowOffsetY = 2; } x.fillStyle = '#fff6ee'; x.font = `500 50px ${MONO}`; x.fillText(time, w / 2, 82); x.font = `500 14px ${MONO}`; x.fillText(o.date || 'wed 30 dec', w / 2, 104); x.shadowColor = 'transparent'; if (!o.photo) { star4(x, 88, 158, 34, '#fffaf2'); star4(x, 130, 130, 13, '#fffaf2'); star4(x, 44, 184, 11, '#fffaf2'); } }
    if (o.flash > 0) { x.fillStyle = `rgba(255,252,246,${o.flash})`; x.fillRect(0, 0, w, h); }
    if (o.glow !== undefined && o.glow < 1) { x.fillStyle = `rgba(18,13,13,${1 - o.glow})`; x.fillRect(0, 0, w, h); } S.big.needsUpdate = true;
    const y = S.small.ctx; y.fillStyle = '#231a1c'; y.fillRect(0, 0, 128, 88); y.fillStyle = '#f3bccb'; y.textAlign = 'center'; y.font = `500 38px ${MONO}`; y.fillText(time, 64, 50); y.font = `500 12px ${MONO}`; y.fillText(o.note || '1 new text', 64, 72); S.small.needsUpdate = true;
  }

  // ---------- the lid, outside in ----------
  const glass = m(solid(outline(3.1, 3.9, 1.5, 1.5, 0, 0, 0, 20), 0, .05, .04), M.dark), ring = m(loft(outline(3.34, 4.14, 1.6, 1.6, 0, 0, 0, 20), [[.0, -.02], [0, .05], [.03, .075], [.09, .075], [.13, .04], [.13, -.02]], true), M.chrome);
  const lens = (r, z) => [m(cyl(r, .1), M.chrome, 0, 0, z), m(cyl(r * .78, .04), M.dark, 0, 0, z + .05), m(new THREE.SphereGeometry(r * .5, 24, 16, 0, 7, 0, 1.1).rotateX(PI / 2), M.dark, 0, 0, z - .1)];
  const win = flat(1.86, 1.28, sm.small, 0, -.45, .056), camOut = new THREE.Group(); camOut.add(...lens(.36, .07)); camOut.position.set(0, 1.12, 0);
  const loop = m(new THREE.TorusGeometry(.13, .04, 10, 24), M.chrome, -2.42, 1.15, -.5); loop.rotation.x = PI / 2;
  part('cover', 1, [0, 4.67, -.6], [m(tub(lidL, -1.02, -.27, .26, .13, .13), M.shell), outer(0, 5.35, -1.01, [glass, ring, win, camOut]), loop]);
  part('clock', 1, [0, 5.8, -.76], [m(solid(rr(2.3, 1.75, .12, 0, 5.8), -.82, -.68, .03), M.steel), outer(0, 5.8, -.825, [flat(2.05, 1.42, sm.small), flat(2.24, 1.68, M.dark, 0, 0, -.003)])]);
  part('camera', 1, [0, 4.25, -.7], [m(solid(rr(.95, .95, .14, 0, 4.25), -.7, -.46, .05), M.chip), m(solid(rr(.5, 1.0, .06, 0, 3.7), -.5, -.47, .01), M.gold), outer(0, 4.25, -.7, [m(cyl(.36, .2), M.black, 0, 0, .06), m(cyl(.3, .06, 40, .24), M.chrome, 0, 0, .17), m(new THREE.SphereGeometry(.21, 24, 16, 0, 7, 0, 1.2).rotateX(PI / 2), M.dark, 0, 0, .06)])]);
  const weight = new THREE.Group(); { const s = new THREE.Shape(); s.absarc(0, 0, .3, -1.35, 1.35); s.lineTo(0, .06); s.lineTo(0, -.06); const g = new THREE.ExtrudeGeometry(s, { depth: .34, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 2, curveSegments: 24 }); weight.add(m(crease(g, .8), M.gold, 0, 0, .52), m(cyl(.05, .5, 16), M.chrome, 0, 0, .55)); }
  const can = new THREE.Group(); can.rotation.x = -PI / 2; can.add(m(cyl(.27, .9), M.chrome), m(cyl(.275, .12), M.steel, 0, 0, -.42), m(cyl(.13, .06), M.steel, 0, 0, .47), weight);
  const wire = (pts, mat) => m(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => V(...p))), 24, .025, 6), mat);
  part('motor', 1, [-1.65, 3.0, -.6], [can, wire([[-.05, -.5, 0], [-.1, -.75, .05], [.1, -.95, .02], [.15, -1.15, 0]], M.pink), wire([[.05, -.5, 0], [.1, -.7, -.04], [-.08, -.95, .04], [-.02, -1.2, 0]], M.black)]);
  can.position.set(0, 0, 0); parts.motor.in.position.set(0, 0, 0);
  part('screen', 1, [0, 5.0, -.38], [m(solid(rr(4.0, 5.5, .16, 0, 5.0), -.5, -.27, .04), M.steel), flat(3.72, 5.2, M.dark, 0, 5.0, -.268), flat(3.6, 4.5, sm.big, 0, 5.14, -.265), behind(0, 5.0, -.503, [flat(3.7, 5.2, pic(label(512, 720, (x, w, h) => { x.fillStyle = '#bdb8b0'; x.fillRect(0, 0, w, h); x.fillStyle = '#ece6dd'; x.fillRect(60, 70, 250, 150); x.fillStyle = '#1b1716'; x.font = `500 26px ${MONO}`; x.fillText('LCD 176x220', 78, 116); x.font = `500 20px ${MONO}`; x.fillText('do not peel', 78, 150); for (let i = 0; i < 40; i++) x.fillRect(78 + i * 5, 168, 1 + (i * 7 % 3), 34); }), { metalness: .5, roughness: .4 }))])]);
  part('ear', 1, [0, 8.15, -.4], [m(solid(rr(1.25, .52, .26, 0, 8.15), -.52, -.28, .05), M.chrome), m(solid(rr(1.0, .32, .16, 0, 8.15), -.3, -.262, .015), M.black)]);
  const bar = m(barrel(.5, -1.22, 1.22), M.inner);
  part('frame', 1, [0, 4.67, -.15], [m(plate(lidL, [rr(3.62, 4.74, .2, 0, 5.14), rr(1.0, .13, .065, 0, 8.15)], -.26, -.05), M.inner), bar, m(solid(rr(1.0, .13, .06, 0, 8.15), -.2, -.16, .01), M.black)]);

  // ---------- the hinge and the cable ----------
  const helix = new THREE.CatmullRomCurve3(Array.from({ length: 150 }, (_, i) => { const a = i / 149 * PI * 2 * 7; return V(-.05 + i / 149 * .72, Math.cos(a) * .24, Math.sin(a) * .24); })), camG = (() => { const g = new THREE.CylinderGeometry(.3, .3, .34, 40, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, .10 + .09 * Math.cos(2 * Math.atan2(p.getZ(i), p.getX(i)))); g.computeVertexNormals(); g.rotateZ(PI / 2); return g; })();
  part('hinge', 0, [1.75, 0, 0], [m(new THREE.TubeGeometry(helix, 420, .045, 8), M.chrome, 1.65), m(barrel(.1, 1.0, 2.52, .02), M.steel), m(barrel(.31, 2.32, 2.5, .03), M.steel), m(camG, M.gold, 1.42), m(barrel(.3, .92, 1.2, .03), M.steel)]);
  const flexT = canvas(128, 256, (x, w, h) => { x.fillStyle = '#c4823c'; x.fillRect(0, 0, w, h); x.fillStyle = '#8f5722'; for (let i = 0; i < 9; i++) x.fillRect(12 + i * 12, 0, 6, h); }), flexM = new THREE.MeshPhysicalMaterial({ map: flexT, side: 2, roughness: .38, clearcoat: .7 }), NF = 34, flexG = new THREE.PlaneGeometry(1, 1, 1, NF), flex = new THREE.Mesh(flexG, flexM); flex.castShadow = flex.receiveShadow = true; flex.userData.part = 'cable'; flex.frustumCulled = false; root.add(flex);
  part('cable', 1, [0, 2.3, -.6], [m(solid(rr(1.5, .9, .1, 0, 2.3), -.64, -.56, .02), flexM), m(solid(rr(1.24, .3, .05, 0, 2.48), -.74, -.62, .03), M.bone), m(solid(rr(1.1, .1, .03, 0, 2.48), -.76, -.72, .01), M.gold), m(solid(rr(1.24, .3, .05, 0, 2.48), -.58, -.5, .02), M.chip)]);

  // ---------- keypad ----------
  const K = [], row = [-4.2, -5.24, -6.28, -7.32]; ['1', '2', '3', '4', '5', '6', '7', '8', '9', '*', '0', '#'].forEach((c, i) => K.push({ c, s: ['', 'abc', 'def', 'ghi', 'jkl', 'mno', 'pqrs', 'tuv', 'wxyz', '', '+', ''][i], x: (i % 3 - 1) * 1.42, y: row[Math.floor(i / 3)], w: 1.26, h: .78, r: .3 }));
  K.push({ c: 'menu', x: -1.62, y: -1.6, w: 1.0, h: .56, r: .26, i: '-' }, { c: 'names', x: 1.62, y: -1.6, w: 1.0, h: .56, r: .26, i: '-' }, { c: 'call', x: -1.62, y: -2.86, w: 1.0, h: .62, r: .28, m: 'sage', i: 'call' }, { c: 'end', x: 1.62, y: -2.86, w: 1.0, h: .62, r: .28, m: 'pink', i: 'end' }, { c: 'ok', x: 0, y: -2.2, w: .74, h: .74, r: .37, i: 'ok' });
  const NAVY = -2.2, hole = k => rr(k.w + .09, k.h + .09, k.r + .04, k.x, k.y), slot = rr(.7, .1, .05, 0, -8.32);
  part('pad', 0, [0, -4.67, -.15], [m(plate(body, [...K.filter(k => k.c !== 'ok').map(hole), rr(1.66, 1.66, .83, 0, NAVY, 14), slot], -.26, -.05), M.inner)]);
  const keyT = k => label(256, 160, (x, w, h) => { x.clearRect(0, 0, w, h); x.fillStyle = '#2a1f1f'; x.textAlign = 'center'; if (k.i === '-') x.fillRect(82, 72, 92, 14); else if (k.i === 'ok') { x.font = `500 74px Inter`; x.fillText('ok', 128, 104); } else if (k.i) { x.translate(128, 80); x.rotate(k.i === 'call' ? -.7 : 0); if (k.i === 'end') x.translate(0, -20); x.lineWidth = 22; x.lineCap = 'round'; x.strokeStyle = '#2a1f1f'; x.beginPath(); x.arc(0, k.i === 'end' ? 62 : -44, 74, k.i === 'end' ? -2.35 : .8, k.i === 'end' ? -.8 : 2.35); x.stroke(); } else { x.font = '500 94px Inter'; x.fillText(k.c, k.s ? 78 : 128, k.c === '*' ? 128 : 112); if (k.s) { x.font = '500 44px Inter'; x.textAlign = 'left'; x.fillText(k.s, 116, 108); } } });
  const keys = {}, mats = K.map(k => { const g = new THREE.Group(), b = m(solid(rr(k.w, k.h, k.r, 0, 0, 10), -.24, .035, .07), M[k.m || 'key']), t = flat(Math.min(k.w, 1.12), Math.min(k.w, 1.12) * .625, new THREE.MeshStandardMaterial({ map: keyT(k), transparent: true, roughness: .6, polygonOffset: true, polygonOffsetFactor: -2 }), 0, 0, .037); g.add(b, t); g.position.set(k.x, k.y, 0); keys[k.c] = g; g.traverse(o => { o.userData.key = k.c; }); return g; });
  const nav = m(loft(rr(1.58, 1.58, .79, 0, NAVY, 16), [[.0, -.24], [0, -.03], [.02, .0], [.06, .025], [.12, .035], [.28, .02], [.36, -.02], [.36, -.24]], true), M.chrome);
  part('keys', 0, [0, -4.67, -.2], [...mats, nav, m(solid(outline(4.5, 7.5, .35, 1.3, 0, -4.75, .05), -.31, -.25, .015), M.mat)]);
  const domes = [], dg = new THREE.SphereGeometry(.62, 28, 8, 0, PI * 2, 0, .56).rotateX(PI / 2).translate(0, 0, -.525); K.forEach(k => { const d = m(dg, M.dome, k.x, k.y, -.375); d.userData.key = k.c; domes.push(d); }); [[0, .6], [0, -.6], [.6, 0], [-.6, 0]].forEach(([a, b]) => { const d = m(dg, M.dome, a, NAVY + b, -.375); d.scale.setScalar(.6); d.position.z = -.38; domes.push(d); });
  part('domes', 0, [0, -4.67, -.37], [m(solid(outline(4.45, 7.4, .3, 1.25, 0, -4.72, .05), -.39, -.35, .01), M.sheet), ...domes]);

  // ---------- the board ----------
  const pl = outline(4.4, 7.7, .3, 1.25, 0, -4.7, .05), face = (t, s) => { const q = new THREE.ShapeGeometry(new THREE.Shape(pl(.02).map(p => new THREE.Vector2(p[0] * s, p[1] + 4.7)))), u = q.attributes.uv, p = q.attributes.position; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / 4.4 + .5, p.getY(i) / 7.7 + .5); return new THREE.Mesh(q, t); };
  const pads = []; K.forEach(k => { const a = new THREE.RingGeometry(.3, .4, 28), b = new THREE.CircleGeometry(.17, 24); pads.push(m(a, M.gold, k.x, k.y, -.415), m(b, M.gold, k.x, k.y, -.415)); });
  const chipT = (a, b) => pic(label(256, 256, (x, w, h) => { x.fillStyle = '#231d1c'; x.fillRect(0, 0, w, h); x.fillStyle = '#b8ada0'; x.font = `500 38px ${MONO}`; x.fillText(a, 30, 120); x.font = `500 24px ${MONO}`; x.fillText(b, 30, 160); x.beginPath(); x.arc(40, 44, 9, 0, 7); x.fill(); }), { roughness: .6 });
  const bk = []; const chip = (x, y, w, h, a, b, t = .1) => { bk.push(m(solid(rr(w, h, .03, x, y, 3), 0, t, .012), M.chip)); if (a) bk.push(flat(Math.min(w, h) * .92, Math.min(w, h) * .92, chipT(a, b), x, y, t + .003)); };
  chip(-.85, 1.35, 1.35, 1.35, 'brain', 'cpu'); chip(1.05, 1.55, 1.0, 1.0, 'memory', '64 mb'); chip(1.05, .45, .7, .55); chip(-.85, -.95, 1.2, 1.0, 'radio', 'gsm'); chip(.95, -.85, .62, .62, '', ''); chip(1.45, -1.5, .35, .5); chip(-1.5, 2.75, .7, .4);
  sd = 21; for (let i = 0; i < 64; i++) { const x = (rnd() - .5) * 3.7, y = 2.7 - rnd() * 4.9, v = rnd() > .5; bk.push(m(solid(rr(v ? .1 : .18, v ? .18 : .1, .015, x, y, 2), 0, .06, .01), i % 3 ? M.bone : M.gold)); }
  bk.push(m(solid(rr(1.3, .34, .05, 0, 3.45, 3), 0, .12, .02), M.bone), m(solid(rr(1.1, .1, .03, 0, 3.45, 3), .1, .14, .01), M.gold)); for (let i = 0; i < 3; i++) bk.push(m(solid(rr(.16, .5, .05, 1.2 + i * .28, -2.15, 3), 0, .16, .03), M.gold));
  const front = face(pic(board(0)), 1); front.position.set(0, -4.7, -.418); const back = behind(0, -4.7, -.5, [face(pic(board(1)), 1), ...bk]);
  part('board', 0, [0, -4.7, -.46], [m(solid(pl, -.498, -.42, .012), M.pcb), front, ...pads, back]);
  const shield = (x, y, w, h) => { const g = new THREE.Group(); g.add(m(solid(rr(w, h, .1, x, y, 4), .02, .18, .04), M.steel)); for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) g.add(m(new THREE.CircleGeometry(.05, 12), M.black, x + (i - 2) * w * .16, y + (j - 1) * h * .22, .1825)); return g; };
  part('shields', 0, [0, -4.7, -.6], [behind(0, -4.7, -.5, [shield(-.02, 1.2, 3.55, 2.35), shield(-.1, -.98, 3.3, 1.55)])]);
  part('speaker', 0, [-1.05, -7.75, -.62], [m(cyl(.62, .2), M.steel, -1.05, -7.75, -.62), behind(-1.05, -7.75, -.72, [m(new THREE.RingGeometry(.4, .58, 40), M.black, 0, 0, .004), m(new THREE.SphereGeometry(.52, 32, 10, 0, 7, 0, .75).rotateX(PI / 2).translate(0, 0, -.38), M.chip, 0, 0, .01), m(new THREE.TorusGeometry(.6, .03, 8, 48), M.chrome)])]);
  const simT = pic(label(512, 320, (x, w, h) => { x.fillStyle = '#c9d6b8'; x.fillRect(0, 0, w, h); x.fillStyle = '#1b1716'; x.font = 'italic 88px "Instrument Serif"'; x.fillText('sim', 336, 100); x.fillStyle = '#d9a94f'; x.beginPath(); x.roundRect(46, 76, 210, 170, 24); x.fill(); x.strokeStyle = '#8d6a2a'; x.lineWidth = 5; x.beginPath(); for (const y of [118, 161, 204]) { x.moveTo(46, y); x.lineTo(116, y); x.moveTo(186, y); x.lineTo(256, y); } x.moveTo(116, 76); x.lineTo(116, 246); x.moveTo(186, 76); x.lineTo(186, 246); x.stroke(); }));
  part('sim', 0, [1.0, -7.3, -.62], [m(solid(rr(1.6, 1.0, .1, 1.0, -7.3), -.65, -.59, .015), M.sage), behind(1.0, -7.3, -.652, [flat(1.5, .92, simT)]), flat(1.5, .92, simT, 1.0, -7.3, -.588)]);

  // ---------- the back ----------
  const knuck = [m(barrel(.5, -2.38, -1.27), M.shell), m(barrel(.5, 1.27, 2.38), M.shell), m(barrel(.33, -2.43, -2.36, .02), M.chrome), m(barrel(.33, 2.36, 2.43, .02), M.chrome)];
  part('back', 0, [0, -4.67, -.6], [m(tub(body, -.9, -.27, .03, .13, .1), M.shell), ...knuck, m(solid(rr(1.7, 1.1, .08, 1.0, -7.3), -.8, -.74, .02), M.steel), ...[0, 1, 2].map(i => m(solid(rr(.14, .4, .04, -.4 + i * .3, -1.4, 3), -.8, -.72, .02), M.gold))]);
  const batT = pic(label(640, 900, (x, w, h) => { x.fillStyle = '#332a27'; x.fillRect(0, 0, w, h); x.fillStyle = '#ece6dd'; x.font = '150px "Instrument Serif"'; x.fillText('800', 56, 210); x.font = `500 44px ${MONO}`; x.fillText('mAh', 270, 206); x.font = `500 30px ${MONO}`; x.fillText('3.7 V  li-ion', 60, 280); x.fillStyle = '#e7a1b5'; x.fillRect(0, h - 190, w, 190); x.fillStyle = '#1b1716'; x.font = `500 32px ${MONO}`; x.fillText('lasts 4 days', 60, h - 84); }), { roughness: .45 });
  part('battery', 0, [0, -4.3, -1.03], [m(solid(rr(3.7, 5.3, .22, 0, -4.3), -1.14, -.92, .05), M.cell), flat(3.45, 4.85, batT, 0, -4.38, -.917), ...[0, 1, 2].map(i => m(solid(rr(.22, .1, .03, -.4 + i * .3, -1.8, 3), -.95, -.914, .01), M.gold))]);
  part('door', 0, [0, -4.67, -1.05], [m(tub(body, -1.24, -.91, .2, .13, .07), M.shell)]);

  // ---------- the strap ----------
  const NB = 15, SEG = .34, nodes = Array.from({ length: NB }, () => ({ p: V(), q: V() })), beads = nodes.map((_, i) => { const r = i < 2 ? 0 : i === NB - 1 ? 0 : [.13, .17, .13, .2][i % 4]; const b = m(new THREE.SphereGeometry(r || .001, 20, 14), [M.pink, M.bone, M.chrome, M.sage][i * 7 % 4]); b.castShadow = true; b.visible = !!r; root.add(b); return b; });
  const cordG = new THREE.CylinderGeometry(.03, .03, 1, 6), cords = Array.from({ length: NB - 1 }, () => { const c = m(cordG, M.cord); c.castShadow = true; root.add(c); return c; });
  const starG = (() => { const s = new THREE.Shape(), R = .62; s.moveTo(0, R); for (let i = 0; i < 4; i++) { const a = PI / 2 - (i + 1) * PI / 2, b = a + PI / 4; s.quadraticCurveTo(Math.cos(b) * .14, Math.sin(b) * .14, Math.cos(a) * R, Math.sin(a) * R); } const g = new THREE.ExtrudeGeometry(s, { depth: .06, bevelSize: .07, bevelThickness: .09, bevelSegments: 6, curveSegments: 16 }); g.translate(0, -.62, -.03); return crease(g, .5); })(), star = m(starG, M.chrome); star.castShadow = true; root.add(star);

  // ---------- putting it together ----------
  const st = { lid: 0 }, qL = new THREE.Quaternion(), qx = new THREE.Quaternion(), v = V(), A = V(), B = V(), a1 = V(), b1 = V();
  const OPEN = 158 * PI / 180;
  function layout(map) { for (const id in parts) { const o = map[id] || {}, p = parts[id]; p.lift.set(...(o.p || [0, 0, 0])); p.rx = o.rx || 0; p.ry = o.ry || 0; p.rz = o.rz || 0; } }
  function pose() {
    qL.setFromAxisAngle(XA, PI - st.lid * OPEN);
    const pieces = Object.values(parts);
    for (const p of pieces) { p.home.copy(p.c); if (p.lid) p.home.applyQuaternion(qL); }
    for (const p of pieces) {
      p.mesh.position
        .copy(p.home)
        .addScaledVector(p.lift, p.k);
    }
    for (const p of pieces) { const r = smooth(.3, 1, p.k); p.g.quaternion.setFromAxisAngle(XA, p.rx * r).multiply(qx.setFromAxisAngle(YA, p.ry * r)).multiply(qx.setFromAxisAngle(ZA, p.rz * r)); if (p.lid) p.g.quaternion.multiply(qL); }
    // the cable bends from the board, through the hinge, to its plug
    const b = parts.board, c = parts.cable, k = Math.max(b.k, c.k, parts.pad.k * .5); flex.visible = k > .04; c.g.visible = k > .04 || parts.frame.k > .04;
    if (flex.visible) {
      A.set(0, 3.4, -.03).applyQuaternion(b.g.quaternion).add(b.g.position); a1.set(0, 1, 0).applyQuaternion(b.g.quaternion); B.set(0, -.4, 0).applyQuaternion(c.g.quaternion).add(c.g.position); b1.set(0, -1, 0).applyQuaternion(c.g.quaternion);
      const l = Math.max(.5, A.distanceTo(B) * .42), P = flexG.attributes.position; a1.multiplyScalar(l).add(A); b1.multiplyScalar(l).add(B);
      for (let i = 0; i <= NF; i++) { const t = i / NF; for (const k of ['x', 'y', 'z']) v[k] = bend(t, A[k], a1[k], b1[k], B[k]); P.setXYZ(i * 2, v.x - .56, v.y, v.z); P.setXYZ(i * 2 + 1, v.x + .56, v.y, v.z); } P.needsUpdate = true; flexG.computeVertexNormals();
    }
  }
  // a small rope, solved in phone space, where +z is up. floor is the table.
  const anchor = V(); function strap(dt, floor, snap) {
    anchor.set(-2.5, 1.15 - parts.cover.c.y, -.5 - parts.cover.c.z).applyQuaternion(parts.cover.g.quaternion).add(parts.cover.g.position); if (snap) nodes.forEach((n, i) => { n.p.set(anchor.x - i * SEG * .8, anchor.y - i * SEG * .5, Math.max(floor + .15, anchor.z - i * SEG * .8)); n.q.copy(n.p); });
    const G = -60 * dt * dt; nodes.forEach((n, i) => { if (!i) { n.p.copy(anchor); n.q.copy(anchor); return; } v.copy(n.p).sub(n.q).multiplyScalar(n.p.z < floor + .2 ? .6 : .965); n.q.copy(n.p); n.p.add(v); n.p.z += G; });
    for (let k = 0; k < 24; k++) { for (let i = 1; i < NB; i++) { const a = nodes[i - 1].p, b = nodes[i].p; v.copy(b).sub(a); const d = v.length() || 1e-6, e = (d - SEG) / d; if (i === 1) b.addScaledVector(v, -e); else { a.addScaledVector(v, e * .5); b.addScaledVector(v, -e * .5); } } nodes.forEach((n, i) => { if (i) { n.p.z = Math.max(n.p.z, floor + .16); if (n.p.z < anchor.z - .1 || parts.cover.k < .02) n.p.x = Math.min(n.p.x, -2.62 + (n.p.z > floor + 3 ? 9 : 0)); } }); nodes[0].p.copy(anchor); }
    nodes.forEach((n, i) => beads[i].position.copy(n.p)); cords.forEach((c, i) => { const a = nodes[i].p, b = nodes[i + 1].p; v.copy(b).sub(a); c.scale.y = v.length(); c.position.copy(a).addScaledVector(v, .5); c.quaternion.setFromUnitVectors(YA, v.normalize()); });
    const e = nodes[NB - 1].p; v.copy(e).sub(nodes[NB - 2].p).normalize(); star.position.copy(e); const lie = clamp(1 - Math.abs(v.z)); qx.setFromUnitVectors(V(0, -1, 0), v); star.quaternion.copy(qx); if (lie > .5) { b1.set(0, 0, 1); a1.copy(v).negate(); A.crossVectors(a1, b1).normalize(); b1.crossVectors(A, a1); star.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(A, a1, b1)); }
  }
  const charm = on => { [...beads, ...cords, star].forEach((o, i) => { o.visible = on && (i >= NB || i > 1 && i < NB - 1); }); };
  screen(); layout({}); pose();
  return { root, parts, order, M, st, keys, domes, weight, screen, layout, pose, strap, charm, sm, win, nodes };
}
// The pieces from the top of the stack to the table: name, one plain fact, height in the stack, and how it turns on the way out.
export const PIECES = [
  ['cover', 'the lid cover', 'painted plastic. it took every scratch so the screen didn’t have to.', 23.6, {}],
  ['clock', 'the outside screen', 'shows who texted, so you can ignore them without opening it.', 21.3, { x: -.2 }],
  ['camera', 'the camera', '0.3 megapixels, like the first ones. a 48 megapixel phone takes in 160 times more.', 20.1, { x: -1.5, y: 1.2 }],
  ['motor', 'the buzz', 'a tiny motor spins a weight that’s heavier on one side. that wobble is the buzz.', 20.3, { x: 4.4, y: .4 }],
  ['ear', 'the earpiece', 'the small speaker you held to your ear.', 18.9, { rx: Math.PI, y: 2.2 }],
  ['screen', 'the main screen', '176 by 220 dots, about 39 thousand. a phone now has around 3 million.', 17.5, { rx: Math.PI }],
  ['cable', 'the bendy cable', 'it carries the picture across the hinge, and it bends every single time you flip.', 15.4, { y: 1.1 }],
  ['frame', 'the screen frame', 'holds the screen in place and turns with the hinge.', 15.1, {}],
  ['hinge', 'the hinge', 'a spring pushes against a bumpy metal ring. once you’re past halfway, it snaps the lid the rest of the way.', 13.8, { x: 2.1, y: .2 }],
  ['pad', 'the keypad frame', '18 holes. 17 are for buttons, and the slot at the bottom is for the microphone.', 13.1, {}],
  ['keys', 'the keys', 'they all sit on one soft sheet, so they come out together.', 11.5, {}],
  ['domes', 'the click', 'there’s a tiny metal dome under every key. it pops in when you press, and that’s the click.', 10, {}],
  ['shields', 'the metal lids', 'they keep the radio from messing with everything else.', 8.6, { ry: Math.PI }],
  ['board', 'the main board', 'the brain, the memory and the radio, all on one green board.', 7.1, { ry: Math.PI }],
  ['speaker', 'the loudspeaker', 'plays the ringtone. in class. at full volume.', 5.7, { ry: Math.PI, x: -.6 }],
  ['sim', 'the sim card', 'this tells the network who you are.', 5.4, { x: 1.0 }],
  ['back', 'the back', 'holds the board on one side and the battery on the other.', 4, {}],
  ['battery', 'the battery', 'you could swap it with one fingernail. most phones now have theirs glued in.', 1.9, { y: -2.4 }],
  ['door', 'the battery door', 'always the first piece to go missing.', 0, {}],
];
