// The mini me: modeled and posed in code. Arms and legs are soft tubes bent by two-bone IK.
import * as THREE from 'three';
import { clamp, lerp, smooth, noise, fbm, surf, tex, hex, mix3, softBox, glow } from './base.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const std = o => glow(new THREE.MeshStandardMaterial(o)), phy = o => glow(new THREE.MeshPhysicalMaterial(o));

// ---------- a tube with changing radii along any list of points ----------
const cat = (P, t) => { const n = P.length - 1, f = clamp(t) * n, i = Math.min(n - 1, Math.floor(f)), u = f - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)], u2 = u * u, u3 = u2 * u, q = k => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u2 + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u3); return V(q('x'), q('y'), q('z')); };
class Tube {
  constructor(nl, nr) { this.nl = nl; this.nr = nr; const n = (nl + 1) * (nr + 1), ix = [], uv = []; for (let j = 0; j <= nl; j++) for (let i = 0; i <= nr; i++) { uv.push(i / nr, j / nl); if (j < nl && i < nr) { const a = j * (nr + 1) + i, b = a + nr + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); } } const g = this.g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); }
  // rad(t) -> [width, thickness]; ref = direction the thin side faces, may depend on the point
  set(P, rad, ref) {
    const { nl, nr, g } = this, p = g.attributes.position, nn = g.attributes.normal, c = []; for (let j = 0; j <= nl; j++) c.push(cat(P, j / nl));
    for (let j = 0; j <= nl; j++) {
      const t = c[Math.min(nl, j + 1)].clone().sub(c[Math.max(0, j - 1)]).normalize(), r = (typeof ref === 'function' ? ref(c[j], j / nl) : ref).clone(), s = V().crossVectors(t, r).normalize(), o = V().crossVectors(s, t).normalize(), [w, h] = rad(j / nl);
      for (let i = 0; i <= nr; i++) { const a = i / nr * Math.PI * 2, x = Math.cos(a), y = Math.sin(a), k = j * (nr + 1) + i; p.setXYZ(k, c[j].x + s.x * x * w + o.x * y * h, c[j].y + s.y * x * w + o.y * y * h, c[j].z + s.z * x * w + o.z * y * h); const nx = s.x * x * h + o.x * y * w, ny = s.y * x * h + o.y * y * w, nz = s.z * x * h + o.z * y * w, l = Math.hypot(nx, ny, nz) || 1; nn.setXYZ(k, nx / l, ny / l, nz / l); }
    }
    p.needsUpdate = nn.needsUpdate = true; g.computeBoundingSphere(); return this;
  }
}
const mesh = (g, m, p) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; if (p) o.position.copy(p); return o; };
const merge = gs => { const p = [], n = [], u = [], ix = []; let b = 0; for (const g of gs) { p.push(...g.attributes.position.array); n.push(...g.attributes.normal.array); u.push(...g.attributes.uv.array); for (const i of g.index.array) ix.push(i + b); b += g.attributes.position.count; } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); g.setIndex(ix); return g; };

// ---------- head ----------
const HX = .148, HY = .186, HZ = .156;
const headPt = (th, ph, k = 1) => { // th around (0 = front), ph from top
  let x = Math.sin(th) * Math.sin(ph), y = Math.cos(ph), z = Math.cos(th) * Math.sin(ph);
  const d = smooth(.02, -1, y), j = 1 - .37 * Math.pow(d, 1.25) * (z > -.2 ? 1 : .6);
  let X = x * HX * j, Y = y * HY * (y < 0 ? .955 : 1), Z = z * HZ * (z > 0 ? 1 - .10 * d : 1 - .22 * d);
  if (z > 0) {
    const g = (cx, cy, sx, sy) => Math.exp(-(((X - cx) / sx) ** 2) - ((Y - cy) / sy) ** 2);
    Z += .021 * g(0, -.046, .0135, .013) + .011 * g(0, -.012, .011, .034) - .007 * (g(.052, -.002, .026, .02) + g(-.052, -.002, .026, .02)) + .006 * (g(.07, -.055, .035, .03) + g(-.07, -.055, .035, .03)) + .006 * g(0, -.092, .028, .012) + .008 * g(0, -.155, .035, .025);
  }
  return [X * k, Y * k, Z * k];
};
const FW = .30, FH = .38; // face texture covers this much of the head, seen from the front
const paintFace = (o, ex) => {
  const S = 1024, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), X = x => (x / FW + .5) * S, Y = y => (.5 - y / FH) * S, U = S / FW;
  const blush = (x, y, r, col) => { const q = g.createRadialGradient(X(x), Y(y), 0, X(x), Y(y), r * U); q.addColorStop(0, col); q.addColorStop(1, col.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(0, 0, S, S); };
  const sk = hex(o.skin), dk = sk.map((v, i) => v * [.62, .42, .38][i]), rgb = (a, k = 1) => `rgba(${a.map(v => v | 0).join()},${k})`;
  for (const s of [-1, 1]) blush(s * .078, -.052, .045, 'rgba(222,104,104,.30)'); blush(0, -.05, .03, 'rgba(222,110,100,.16)');
  for (const s of [-1, 1]) blush(s * .052, .012, .04, rgb(dk, .16));
  g.lineCap = g.lineJoin = 'round';
  const lash = '#2a1a14', hair = hex(o.hair).map(v => v * .8 + 14);
  for (const s of [-1, 1]) {
    const x = s * .0535, y = -.006; g.save(); g.translate(X(x), Y(y)); g.scale(s * 1.14, 1.14); const u = U;
    if (ex === 'closed' || ex === 'happy') { const k = ex === 'happy' ? -1 : 1; g.strokeStyle = lash; g.lineWidth = .0066 * u; g.beginPath(); g.moveTo(-.023 * u, k * -.001 * u); g.quadraticCurveTo(0, k * .015 * u, .025 * u, k * -.003 * u); g.stroke(); if (k > 0) { g.lineWidth = .003 * u; for (const [a, b, d] of [[.012, .012, .006], [.02, .008, .01]]) { g.beginPath(); g.moveTo(a * u, (b - .003) * u); g.lineTo((a + d) * u, (b + .005) * u); g.stroke(); } } }
    else {
      const dn = ex === 'down' ? .5 : 1, top = .0205 * dn;
      const almond = () => { g.beginPath(); g.moveTo(-.024 * u, .004 * u); g.bezierCurveTo(-.016 * u, -top * u, .012 * u, -(top + .003) * u, .027 * u, -.002 * u); g.bezierCurveTo(.016 * u, .0145 * u, -.012 * u, .0155 * u, -.024 * u, .004 * u); };
      g.save(); almond(); g.fillStyle = '#fbf6f0'; g.fill(); g.clip(); const iy = ex === 'down' ? .004 : -.001, r = .0148 * u, q = g.createRadialGradient(0, (iy + .004) * u, r * .1, 0, iy * u, r), e = hex(o.eyes);
      q.addColorStop(0, rgb(e.map(v => Math.min(255, v * 1.5 + 20)))); q.addColorStop(.6, rgb(e)); q.addColorStop(1, rgb(e.map(v => v * .42))); g.fillStyle = q; g.beginPath(); g.arc(.001 * u, iy * u, r, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,255,255,.22)'; g.lineWidth = 1.6; for (let i = 0; i < 26; i++) { const a = i / 26 * 6.28; g.beginPath(); g.moveTo(.001 * u + Math.cos(a) * r * .5, iy * u + Math.sin(a) * r * .5); g.lineTo(.001 * u + Math.cos(a) * r * .85, iy * u + Math.sin(a) * r * .85); g.stroke(); }
      g.fillStyle = '#120c0a'; g.beginPath(); g.arc(.001 * u, iy * u, r * .45, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc((.001 + s * -.005) * u * 1, (iy - .006) * u, r * .26, 0, 7); g.fill(); g.globalAlpha = .5; g.beginPath(); g.arc((.001 + s * .005) * u, (iy + .006) * u, r * .14, 0, 7); g.fill(); g.globalAlpha = 1;
      const sh = g.createLinearGradient(0, -top * u, 0, .004 * u); sh.addColorStop(0, 'rgba(60,30,25,.5)'); sh.addColorStop(1, 'rgba(60,30,25,0)'); g.fillStyle = sh; g.fillRect(-.04 * u, -.04 * u, .08 * u, .05 * u); g.restore();
      g.strokeStyle = lash; g.lineWidth = .0056 * u; g.beginPath(); g.moveTo(-.0245 * u, .004 * u); g.bezierCurveTo(-.016 * u, -top * u, .012 * u, -(top + .003) * u, .031 * u, -.006 * u); g.stroke();
      g.lineWidth = .0026 * u; for (const [a, b, d, f] of [[.014, -.0165 * dn, .006, -.007], [.021, -.011 * dn, .009, -.006]]) { g.beginPath(); g.moveTo(a * u, b * u); g.lineTo((a + d) * u, (b + f) * u); g.stroke(); }
      g.strokeStyle = rgb(dk, .3); g.lineWidth = .002 * u; g.beginPath(); g.moveTo(-.017 * u, .0135 * u); g.quadraticCurveTo(0, .019 * u, .02 * u, .01 * u); g.stroke(); g.beginPath(); g.moveTo(-.02 * u, -.012 * u * dn); g.quadraticCurveTo(0, -(top + .013) * u, .029 * u, -.014 * u); g.stroke();
    }
    g.fillStyle = rgb(hair, .82); const by = ex === 'happy' ? -.044 : -.038; g.beginPath(); g.moveTo(-.024 * u, (by - .001) * u); g.quadraticCurveTo(.004 * u, (by - .012) * u, .036 * u, (by + .004) * u); g.quadraticCurveTo(.006 * u, (by - .0045) * u, -.023 * u, (by + .0055) * u); g.closePath(); g.fill(); g.restore();
  }
  // nose and mouth
  g.fillStyle = rgb(dk, .34); for (const s of [-1, 1]) { g.beginPath(); g.ellipse(X(s * .0068), Y(-.0585), .0034 * U, .002 * U, s * .3, 0, 7); g.fill(); }
  const my = -.098, lip = mix3(sk, [186, 74, 84], .72);
  if (ex === 'happy') { g.save(); g.translate(X(0), Y(my)); g.scale(.86, .8); g.translate(-X(0), -Y(my)); g.fillStyle = '#7c2b36'; g.beginPath(); g.moveTo(X(-.025), Y(my + .007)); g.quadraticCurveTo(X(0), Y(my + .003), X(.025), Y(my + .007)); g.bezierCurveTo(X(.018), Y(my - .022), X(-.018), Y(my - .022), X(-.025), Y(my + .007)); g.fill(); g.save(); g.clip(); g.fillStyle = '#fffaf4'; g.fillRect(X(-.022), Y(my + .008), .044 * U, .0095 * U); g.fillStyle = '#d98089'; g.beginPath(); g.arc(X(0), Y(my - .024), .012 * U, 0, 7); g.fill(); g.restore(); g.restore(); }
  else if (ex === 'sip') { g.fillStyle = rgb(lip); g.beginPath(); g.ellipse(X(0), Y(my), .010 * U, .0085 * U, 0, 0, 7); g.fill(); }
  else {
    const L = (a, b) => [X(a), Y(my + b)]; g.fillStyle = rgb(lip, .95); g.beginPath(); g.moveTo(...L(-.0255, .003)); g.quadraticCurveTo(...L(-.012, .0085), ...L(-.005, .0095)); g.quadraticCurveTo(...L(0, .0065), ...L(.005, .0095)); g.quadraticCurveTo(...L(.012, .0085), ...L(.0255, .003)); g.quadraticCurveTo(...L(0, -.004), ...L(-.0255, .003)); g.fill();
    g.fillStyle = rgb(mix3(lip, [255, 215, 205], .22), .95); g.beginPath(); g.moveTo(...L(-.022, .001)); g.quadraticCurveTo(...L(0, -.006), ...L(.022, .001)); g.quadraticCurveTo(...L(.010, -.0135), ...L(0, -.0135)); g.quadraticCurveTo(...L(-.010, -.0135), ...L(-.022, .001)); g.fill();
    g.strokeStyle = rgb(mix3(lip, [70, 20, 24], .6)); g.lineWidth = .0024 * U; g.beginPath(); g.moveTo(...L(-.029, .0055)); g.quadraticCurveTo(...L(-.016, .0002), ...L(0, -.0008)); g.quadraticCurveTo(...L(.016, .0002), ...L(.029, .0055)); g.stroke();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
};

// ---------- hair ----------
const hairTex = h => { const c0 = hex(h), gr = c0[0] * .35 + c0[1] * .5 + c0[2] * .15, c = c0.map(v => lerp(v, gr, .14)), l = mix3(c, [205, 150, 110], .34), d = c.map(v => v * .55); const t = tex(256, 256, (u, v) => { const a = noise(u * 34, v * 1.6), b = noise(u * 90 + 7, v * 2.2), m = fbm(u * 5, v * 2, 2); return mix3(mix3(d, c, smooth(.2, .6, a * .7 + m * .4)), l, clamp(.75 * smooth(.62, .95, b * .6 + m * .5))); }); return t; };
const capGeo = (k = 1.075) => surf(40, 26, (u, v) => { const th = u * Math.PI * 2, back = smooth(1.05, 1.75, Math.PI - Math.abs(th - Math.PI)), ph = .001 + v * Math.PI * lerp(.285 + .10 * smooth(.0, 1.1, Math.PI - Math.abs(th - Math.PI)), .80, back), p = headPt(th, ph); return [p[0] * k, p[1] * k + .006, p[2] * k - .012]; });
const outward = c => V(c.x, clamp(c.y * .8, 0, .2), c.z + .01).normalize();
function lock(a, o) { // a: 0 = front, pi = back. runs from the part, over the head, then down
  const { len, amp = 0, freq = 1.6, w = .046, th = .02, ph = 0, lift = .012, end = 1, fwd = 0 } = o, s = Math.sin(a), c = Math.cos(a), P = [], sg = Math.sign(s) || 1;
  const z0 = lerp(.082, -.10, smooth(.6, 2.9, Math.abs(a))), k0 = Math.sqrt(1 - (z0 / HZ) ** 2);
  for (let i = 0; i <= 5; i++) { const t = i / 5, e = Math.pow(t, .9) * Math.PI * .5, x = Math.sin(e), y = Math.cos(e); P.push(V((s * HX * 1.05 + sg * lift) * x + sg * .004, HY * k0 * y + lift * y + .006 - .02 * t, lerp(z0, c * HZ * 1.06 - .014, x) + c * lift * x)); }
  const n = 9, base = P[5].clone();
  for (let i = 1; i <= n; i++) { const t = i / n, y = base.y - t * len, wv = amp * smooth(0, .3, t), q = t * freq * Math.PI * 2 + ph, r = 1 + (end - 1) * t; P.push(V((base.x * r) + (Math.cos(q) * wv) * c + Math.sin(q) * wv * .45 * s, y, base.z * r + fwd * smooth(.25, .8, t) - s * sg * Math.cos(q) * wv * 1 + Math.sin(q) * wv * .45 * c)); }
  return new Tube(46, 9).set(P, t => { const f = smooth(0, .16, t) * .75 + .25, tip = Math.pow(1 - smooth(.70, 1.01, t), .42); return [Math.max(.0015, w * f * tip * (1 + .25 * smooth(.3, .8, t))), Math.max(.002, th * f * tip)]; }, outward).g;
}
function hairGeo(cut) {
  const g = [capGeo()], A = (n, a0, a1, f) => { for (let i = 0; i < n; i++) for (const s of [-1, 1]) g.push(lock(s * lerp(a0, a1, n > 1 ? i / (n - 1) : 0), f(i, s))); };
  const j = (i, s, k = 1) => noise(i * 3.7 + s * 5 + 20, k * 9.1);
  if (cut === 'waves' || cut === 'long') { const w = cut === 'waves', len = .47, amp = w ? .024 : .003;
    A(6, .92, 1.6, (i, s) => ({ len: len + .06 * j(i, s) - i * .01, amp, freq: 1.75, ph: i * .55 + s * .5, w: .029, th: .022, lift: .016 + .007 * (i % 2), end: 1.06, fwd: .062 - i * .010 }));
    A(8, 1.68, 3.08, (i, s) => ({ len: len + .07 * j(i, s, 2), amp: amp * .95, freq: 1.7, ph: i * .7 + s, w: .038, th: .025, lift: .013 + .009 * (i % 2), end: 1.0, fwd: -.035 }));
    A(7, 1.1, 2.9, (i, s) => ({ len: len * .80 + .10 * j(i, s, 3), amp: amp * 1.1, freq: 1.85, ph: 2 + i * .9 - s, w: .024, th: .017, lift: .028, end: 1.12, fwd: i < 1 ? .05 : -.02 }));
  }
  if (cut === 'bob') { A(5, .9, 1.6, (i, s) => ({ len: .15 + .01 * j(i, s), amp: .004, w: .044, th: .026, lift: .018, end: .86, fwd: .02 })); A(6, 1.7, 3.08, (i, s) => ({ len: .14 + .01 * j(i, s), amp: .004, w: .054, th: .028, lift: .018, end: .9 })); }
  if (cut === 'curly') { for (const L of [0, 1]) A(9, .86, 3.05, (i, s) => ({ len: .26 + .07 * j(i, s, L) - L * .06, amp: .036, freq: 3.1, ph: i * 1.7 + s + L * 2, w: .040, th: .028, lift: .022 + L * .03, end: 1.32 })); }
  if (cut === 'bun') { const P0 = V(0, .15, -.135); for (let i = 0; i < 13; i++) for (const s of [-1, 1]) { const a = lerp(.35, 2.9, i / 12), p = headPt(s * a, lerp(.95, 1.75, smooth(.35, 1.6, a)), 1.09), q = headPt(s * lerp(a, 3.1, .5), lerp(.6, 1.2, i / 12), 1.13); g.push(new Tube(20, 8).set([V(p[0], p[1], p[2] - .012), V(q[0], q[1], q[2]), P0], t => [.036 * (1 - .5 * t) * (.15 + .85 * smooth(0, .3, t)), .013 * (.3 + .7 * smooth(0, .2, t))], outward).g); }
    const sp = []; for (let i = 0; i <= 40; i++) { const t = i / 40, a = t * 6.283 * 2.6, r = .052 * Math.sin(Math.PI * (.12 + .8 * t)); sp.push(V(Math.cos(a) * r, .185 + t * .085, -.150 + Math.sin(a) * r)); } g.push(new Tube(120, 9).set(sp, t => [.034 * Math.sin(Math.PI * clamp(.15 + t * .75)), .034 * Math.sin(Math.PI * clamp(.15 + t * .75))], V(.1, 1, .05).normalize()).g); const e = new THREE.SphereGeometry(.052, 20, 14); e.translate(0, .225, -.15); g.push(e);
    A(1, .98, .98, () => ({ len: .16, amp: .014, freq: 1, w: .011, th: .008, lift: .008, end: 1 })); }
  return merge(g);
}

const knit = () => { const t = tex(256, 256, (u, v) => { const x = u * 32, y = v * 32, f = x - Math.floor(x), k = Math.abs(f - .5) * 2, s = Math.abs(((y + k * .8) % 1) - .5) * 2, h = (1 - k * k) * .6 + .4 * s; return [h * 255, h * 255, h * 255]; }, false); return t; };
const denim = () => tex(256, 256, (u, v) => { const t = ((u * 128 + v * 128) % 1), n = noise(u * 90, v * 90), f = fbm(u * 4, v * 6, 3); const c = mix3([84, 101, 128], [138, 152, 175], clamp(.25 + .6 * f + .2 * (n - .5))); return c.map(x => x * (.93 + .1 * t)); });
const hand = m => { // palm down the -y axis, fingers relaxed
  const g = new THREE.Group(), p = mesh(new THREE.SphereGeometry(1, 16, 12), m); p.scale.set(.021, .032, .013); p.position.y = -.026; g.add(p); const wr = mesh(new THREE.CapsuleGeometry(.0145, .05, 4, 12), m); wr.position.y = .01; g.add(wr);
  for (let i = 0; i < 4; i++) { const f = new Tube(8, 7).set([V(lerp(-.0145, .0145, i / 3), -.045, .001), V(lerp(-.0165, .0165, i / 3), -.066, .005), V(lerp(-.015, .015, i / 3), -.080 + Math.abs(i - 1.4) * .004, .015)], t => { const r = .0066 * (1 - .3 * t) * (t > .95 ? .5 : 1); return [r, r]; }, V(0, 0, 1)); g.add(mesh(f.g, m)); }
  const th = new Tube(8, 7).set([V(.014, -.012, .004), V(.028, -.03, .012), V(.027, -.048, .018)], t => { const r = .0078 * (1 - .3 * t) * (t > .95 ? .5 : 1); return [r, r]; }, V(0, 0, 1)); g.add(mesh(th.g, m)); return g; };
const shoe = () => { const g = new THREE.Group(), blk = std({ color: '#2a2422', roughness: .85 }), wh = std({ color: '#f3ece1', roughness: .6 });
  const s = mesh(surf(40, 14, (a, b) => { const q = a * 6.283, e = b * Math.PI - Math.PI / 2, r = Math.pow(Math.cos(e), .35); return [Math.cos(q) * .043 * r * (1 + .08 * Math.sin(q)), .015 + Math.sin(e) * .015, .045 + Math.sin(q) * .106 * r]; }), wh); g.add(s); const t = mesh(new THREE.SphereGeometry(1, 20, 14), wh); t.scale.set(.040, .032, .045); t.position.set(0, .030, .106); g.add(t);
  const u = mesh(surf(20, 12, (a, b) => { const q = a * 6.283, e = b * Math.PI / 2, w = Math.cos(e); return [Math.cos(q) * .0405 * w, .028 + Math.sin(e) * lerp(.082, .040, smooth(-.4, .8, Math.sin(q) * w)), .034 + Math.sin(q) * .086 * w - .012 * Math.sin(e)]; }), blk); g.add(u);
  for (let i = 0; i < 4; i++) { const l = mesh(new THREE.CapsuleGeometry(.0034, .030, 3, 6), wh); l.rotation.z = Math.PI / 2; l.rotation.y = (i % 2 ? 1 : -1) * .18; l.position.set(0, .100 - i * .0095, .034 + i * .017); g.add(l); } return g; };
const heartShape = () => { const s = new THREE.Shape(); s.moveTo(0, -.9); s.bezierCurveTo(-1.5, .2, -.8, 1.15, 0, .45); s.bezierCurveTo(.8, 1.15, 1.5, .2, 0, -.9); return s; };
export const heartGeo = (r, d) => { const g = new THREE.ExtrudeGeometry(heartShape(), { depth: d / r, bevelEnabled: true, bevelSize: .12, bevelThickness: .16, bevelSegments: 4, curveSegments: 14 }); g.scale(r, r, r); return g; };

// ---------- two-bone IK ----------
const ik = (S, T, a, b, pole) => { const d = T.clone().sub(S); let l = d.length(); const m = (a + b) * .998; if (l > m) { d.multiplyScalar(m / l); l = m; } const n = d.clone().normalize(), x = (a * a - b * b + l * l) / (2 * l), h = Math.sqrt(Math.max(0, a * a - x * x)), p = pole.clone().addScaledVector(n, -pole.dot(n)).normalize(); return [S.clone().addScaledVector(n, x).addScaledVector(p, h), S.clone().add(d)]; };

export const REST = { py: .80, pz: 0, lx: 0, lz: 0, tw: 0, hx: 0, hy: 0, hz: 0, Lx: -.205, Ly: .752, Lz: .045, Rx: .205, Ry: .752, Rz: .045, fLx: -.085, fLy: 0, fLz: 0, fRx: .085, fRy: 0, fRz: 0, fLp: 0, fRp: 0, ex: 0, ez: 0, br: 1 };
export function makeDoll(look) {
  const root = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(); root.add(body);
  const skin = phy({ color: look.skin, roughness: .55, sheen: .4, sheenRoughness: .6, sheenColor: new THREE.Color('#ffb59a') }), kt = knit(), kt2 = kt.clone(); kt.repeat.set(4, 2.6); kt2.repeat.set(1.9, 3);
  const wool = phy({ color: look.top, roughness: .95, bumpMap: kt, bumpScale: 1.6, sheen: .6, sheenRoughness: .8 }), sleeve = phy({ color: look.top, roughness: .95, bumpMap: kt2, bumpScale: 1.6, sheen: .6, sheenRoughness: .8 }), jean = std({ map: denim(), roughness: .9 }), gold = phy({ color: '#e0ae52', metalness: .85, roughness: .28, emissive: '#6b4410', emissiveIntensity: .5 });
  // torso
  const prof = [[0, .160, .122], [.05, .152, .114], [.062, .168, .126], [.13, .166, .122], [.24, .158, .114], [.34, .168, .106], [.405, .160, .092], [.445, .118, .076], [.472, .074, .064], [.488, .068, .062]];
  const pr = y => { let k = 1; while (k < prof.length - 1 && prof[k][0] < y) k++; const a = prof[k - 1], b = prof[k], t = clamp((y - a[0]) / (b[0] - a[0])), e = t * t * (3 - 2 * t); return [lerp(a[1], b[1], e), lerp(a[2], b[2], e)]; };
  const tor = mesh(surf(44, 40, (u, v) => { const y = v * .488, [a, b] = pr(y), q = u * 6.283, x = Math.cos(q), z = Math.sin(q), bust = .022 * Math.exp(-(((y - .27) / .07) ** 2)) * Math.max(0, z) * (1 - .5 * x * x), rib = y < .05 ? 1 + .012 * Math.sin(u * 6.283 * 40) : 1, wr = 1 + .02 * (noise(u * 9 + 3, v * 7) - .5); return [x * a * rib * wr, y - .035 + .012 * (y > .4 ? -Math.max(0, z) * 2 : 0), z * b * rib * wr + bust]; }), wool); body.add(tor);
  const col = mesh(new THREE.TorusGeometry(.066, .012, 10, 40), wool); col.rotation.x = Math.PI / 2 + .16; col.position.set(0, .447, .004); col.scale.set(1, .93, 1); body.add(col);
  const neck = mesh(new Tube(10, 18).set([V(0, .38, -.005), V(0, .46, .0), V(0, .56, .012)], t => [.046 - .004 * t, .044 - .004 * t], V(0, 0, 1)).g, skin); body.add(neck);
  const neckl = new THREE.Group(), cp = []; for (let i = 0; i <= 24; i++) { const a = lerp(-.95, .95, i / 24) * Math.PI, f = Math.cos(a) * .5 + .5; cp.push(V(Math.sin(a) * lerp(.056, .071, f), lerp(.485, .392, Math.pow(f, 1.6)), Math.cos(a) * lerp(.052, .108, f))); }
  neckl.add(mesh(new Tube(90, 6).set(cp, () => [.0021, .0021], V(0, 1, .2)).g, gold)); const ht = mesh(heartGeo(.0145, .006), gold); ht.position.set(0, .372, .112); ht.rotation.x = -.22; neckl.add(ht); body.add(neckl);
  const hip = mesh(new THREE.SphereGeometry(1, 28, 18), jean); hip.scale.set(.147, .095, .108); hip.position.y = -.05; body.add(hip);
  // head
  head.position.set(0, .652, .016); const nod = new THREE.Group(); nod.position.set(0, .50, .008); nod.add(head); head.position.set(0, .165, .012); body.add(nod);
  const hg = surf(56, 44, (u, v) => headPt(u * Math.PI * 2, .001 + v * (Math.PI - .002))); head.add(mesh(hg, skin));
  const fg = surf(60, 60, (u, v) => { const p = headPt(lerp(-1.25, 1.25, u), lerp(.75, 2.75, v), 1.004); return p; }), fp = fg.attributes.position, fu = fg.attributes.uv; for (let i = 0; i < fp.count; i++) fu.setXY(i, fp.getX(i) / FW + .5, fp.getY(i) / FH + .5);
  const faceM = phy({ transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2, side: 2 }), face = new THREE.Mesh(fg, faceM); face.receiveShadow = true; head.add(face);
  for (const s of [-1, 1]) { const e = mesh(new THREE.SphereGeometry(1, 14, 10), skin); e.scale.set(.014, .032, .022); e.position.set(s * .143, -.012, -.004); e.rotation.y = s * -.4; head.add(e); }
  const hairM = phy({ roughness: .58, sheen: .35, sheenRoughness: .4, sheenColor: new THREE.Color('#b07a55'), side: 2 }), hair = mesh(new THREE.BufferGeometry(), hairM); head.add(hair);
  const specs = new THREE.Group(), fm = phy({ color: '#2b201c', roughness: .3, clearcoat: .8 }); for (const s of [-1, 1]) { const r = mesh(new THREE.TorusGeometry(.036, .0036, 8, 40), fm); r.position.set(s * .052, -.006, .161); r.rotation.y = s * .22; const a = mesh(new Tube(10, 6).set([V(s * .088, .002, .150), V(s * .135, .004, .09), V(s * .148, .0, -.01)], () => [.003, .003], V(0, 1, 0)).g, fm); specs.add(r, a); } const br = mesh(new Tube(8, 6).set([V(-.018, .002, .168), V(0, .007, .174), V(.018, .002, .168)], () => [.003, .003], V(0, 1, 0)).g, fm); specs.add(br); head.add(specs);
  // limbs
  const arms = [-1, 1].map(s => { const t = new Tube(26, 16), c = new Tube(5, 16), m = mesh(t.g, sleeve), q = mesh(c.g, wool), h = hand(skin); m.frustumCulled = q.frustumCulled = false; if (s < 0) h.scale.x = -1; root.add(m, q, h); return { s, t, c, h }; });
  const legs = [-1, 1].map(s => { const t = new Tube(30, 18), m = mesh(t.g, jean), h = shoe(); m.frustumCulled = false; root.add(m, h); return { s, t, h }; });
  const FX = ['open', 'closed', 'happy', 'down', 'sip']; let maps = {}, P = { ...REST }, cur = '';
  const dress = l => { look = l; skin.color.set(l.skin); wool.color.set(l.top); sleeve.color.set(l.top); for (const k in maps) maps[k].dispose(); maps = {}; for (const k of FX) maps[k] = paintFace(l, k); faceM.map = maps[cur || 'open']; faceM.needsUpdate = true; hairM.map?.dispose(); hairM.map = hairTex(l.hair); hairM.map.repeat.set(1, 1); hairM.sheenColor.set(l.hair).lerp(new THREE.Color('#ffffff'), .25); hairM.needsUpdate = true; hair.geometry.dispose(); hair.geometry = hairGeo(l.cut); specs.visible = l.glasses === 'yes'; neckl.visible = l.necklace === 'yes'; };
  dress(look);
  const A = V(), B = V(), Y = V(0, -1, 0);
  const pose = (p, ex = 'open') => {
    P = p; if (ex !== cur) { cur = ex; faceM.map = maps[ex]; }
    body.position.set(0, p.py, p.pz); body.rotation.set(p.lx, p.tw, p.lz); body.scale.set(p.br, 1, p.br); nod.rotation.set(p.hx, p.hy, p.hz); body.updateMatrix(); nod.updateMatrix();
    for (const a of arms) { const L = a.s < 0, S = V(a.s * .148, .368, -.004).applyMatrix4(body.matrix), T = L ? V(p.Lx, p.Ly, p.Lz) : V(p.Rx, p.Ry, p.Rz), [E, W] = ik(S, T, .232, .215, V(a.s * (.32 + p.ex), -.45, -.8 + p.ez)), n = V(0, 0, 1), I = V(a.s * .10, .372, -.004).applyMatrix4(body.matrix);
      const f = W.clone().sub(E).normalize(), M = W.clone().addScaledVector(f, -.012); a.t.set([I, S, S.clone().lerp(E, .55), E, E.clone().lerp(W, .5), M], t => { const r = lerp(.056, .040, smooth(.1, .75, t)) * (1 + .12 * smooth(.6, .85, t)) * (1 - .30 * smooth(.92, 1, t)); return [r, r]; }, V(a.s * .2, .15, 1).normalize());
      a.c.set([M.clone().addScaledVector(f, -.014), M.clone().addScaledVector(f, .026)], () => [.0325, .0325], V(a.s * .2, .15, 1).normalize());
      a.h.position.copy(W).addScaledVector(f, .012); a.h.quaternion.setFromUnitVectors(Y, f); a.tip = W.clone().addScaledVector(f, .055); a.dir = f; }
    for (const a of legs) { const L = a.s < 0, S = V(a.s * .073, -.055, 0).applyMatrix4(body.matrix), T = L ? V(p.fLx, p.fLy + .085, p.fLz) : V(p.fRx, p.fRy + .085, p.fRz), [E, W] = ik(S, T, .355, .345, V(a.s * .12, 0, 1)); a.t.set([S.clone().add(V(0, .03, 0)), S.clone().lerp(E, .5), E, E.clone().lerp(W, .55), W.clone().addScaledVector(W.clone().sub(E).normalize(), .012)], t => { const r = lerp(.077, .057, smooth(.1, .55, t)) * (1 + .20 * smooth(.6, 1, t)) * lerp(.62, 1, smooth(0, .12, t)); return [r, r * .98]; }, V(0, .12, 1).normalize()); a.h.position.set(T.x, T.y - .085, T.z); a.h.rotation.set(L ? p.fLp : p.fRp, a.s * .14, 0); }
  };
  pose(REST); return { root, body, head, nod, arms, legs, pose, dress, get p() { return P; } };
}
