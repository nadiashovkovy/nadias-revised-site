// The desk, the letter, the envelope and the wax. All geometry, no model files.
import * as THREE from 'three';
import { envMap, clamp, lerp, smooth, noise, fbm, tex, lathe } from './base.js';
const PI = Math.PI, std = o => new THREE.MeshStandardMaterial(o), G = (...o) => { const g = new THREE.Group(); if (o.length) g.add(...o); return g; };
const M = (g, m, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = o.receiveShadow = true; return o; };
const canvas = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); f?.(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return { c, x, t }; };
export const C = { esp: '#1B1716', bone: '#ECE6DD', mush: '#A89C90', rose: '#E7A1B5', sage: '#C9D6B8' };

const walnut = tex(1024, 512, (u, v) => { const g = fbm(u * 3 + .6 * fbm(u * 2, v * 6, 3), v * 22, 5), k = noise(u * 5, v * 190), c = clamp(g * .95 + k * .18 - .12); return [lerp(58, 108, c), lerp(42, 82, c), lerp(35, 66, c)]; }); walnut.repeat.set(4, 4);
const fibre = tex(512, 512, (u, v) => { const k = 128 + 60 * (fbm(u * 60, v * 60, 3) - .5) + 40 * (noise(u * 22, v * 200) - .5); return [k, k, k]; }, false);

// ---------- the letter: it can be words, ciphertext, or halfway between ----------
const PW = 2, PH = 2.8, CW = 1400, CH = 1960;
function wrap(x, text, w) { const out = []; for (const p of text.split('\n')) { let l = ''; for (const k of p.split(' ')) { if (l && x.measureText(l + ' ' + k).width > w) { out.push(l); l = k; } else l = l ? l + ' ' + k : k; } out.push(l); } return out; }
function makePaper() {
  const p = canvas(CW, CH), g = G(), H = PH / 3, front = std({ map: p.t, roughness: .92, bumpMap: fibre, bumpScale: .5 }), back = std({ color: '#d6d1cc', roughness: .95, side: THREE.BackSide });
  const panel = i => { const q = new THREE.PlaneGeometry(PW, H, 1, 1), uv = q.attributes.uv; for (let k = 0; k < 4; k++) uv.setY(k, (2 - i + uv.getY(k)) / 3); q.rotateX(-PI / 2); return q; };
  const add = (i, off) => { const o = G(), q = panel(i); q.translate(0, 0, off); o.add(M(q, front), M(q, back)); return o; };
  const top = add(0, -H / 2), mid = add(1, 0), bot = add(2, H / 2); top.position.z = -H / 2; bot.position.z = H / 2; g.add(top, mid, bot);
  const o = { g, c: p.c };
  o.fold = (a, b) => { bot.rotation.x = -a * (PI - .02); bot.position.y = .004 * a; top.rotation.x = b * (PI - .02); top.position.y = .010 * b; };
  let plain = [], secret = []; const x = p.x;
  o.write = (text, sealed) => {
    let s = 92, L; do { x.font = `italic ${s}px "Instrument Serif"`; L = wrap(x, text, CW - 250); s -= 4; } while (L.length * (s + 4) * 1.28 > CH - 240 && s > 16); s += 4; plain = [];
    L.forEach((l, j) => { let X = 125; for (const ch of l) { plain.push([ch, X, 190 + j * s * 1.28]); X += x.measureText(ch).width; } }); o.font = `italic ${s}px "Instrument Serif"`;
    const T = sealed.replace(/-----[^-]+-----/g, '').replace(/\s/g, ''), n = Math.max(30, Math.ceil(Math.sqrt(T.length * 1.02))), w = (CW - 200) / n, lh = Math.min(w * 1.85, (CH - 300) / Math.ceil(T.length / n)); o.mono = `400 ${w / .6}px "JetBrains Mono"`;
    secret = [...T].map((ch, i) => [ch, 100 + (i % n) * w, 170 + Math.floor(i / n) * lh]); o.lock(0);
  };
  // u runs 0 to 1. Each spot on the page flips when the front passes it.
  o.lock = (u, f = 0) => {
    x.fillStyle = '#ece8e4'; x.fillRect(0, 0, CW, CH); const at = (X, Y) => (Y / CH) * .74 + noise(X * .012, Y * .012) * .2, q = u * 1.12 - .04;
    x.font = o.font; x.fillStyle = '#2a2220'; for (const [c, X, Y] of plain) if (at(X, Y) > q) x.fillText(c, X, Y);
    x.font = o.mono; for (let i = 0; i < secret.length; i++) { const [c, X, Y] = secret[i], d = q - at(X, Y); if (d <= 0) continue; const hot = d < .10; x.fillStyle = hot ? '#d1607f' : '#3a302d'; x.fillText(hot ? secret[(i * 7 + f * 13) % secret.length][0] : c, X, Y); }
    p.t.needsUpdate = true;
  }; o.fold(0, 0); return o;
}

// ---------- the envelope ----------
const EW = 2.24, EH = 1.24, FL = .80;
function makeEnvelope() {
  const g = G(), pap = (c, x = {}) => std({ color: c, roughness: .9, bumpMap: fibre, bumpScale: .6, ...x }), out = pap('#e2dcd6'), inn = pap('#b7c4ae');
  const thin = (s, d = .006) => { const q = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 12 }); q.rotateX(-PI / 2); return q; };
  const poly = (...p) => { const s = new THREE.Shape(); s.moveTo(...p[0]); for (const k of p.slice(1)) k.length === 4 ? s.quadraticCurveTo(...k) : s.lineTo(...k); return s; };
  const w = EW / 2, h = EH / 2;
  g.add(M(thin(poly([-w, -h], [w, -h], [w, h], [-w, h])), out)); g.add(M(thin(poly([-w + .05, -h + .05], [w - .05, -h + .05], [w - .05, h - .03], [-w + .05, h - .03]), .003), inn, 0, .006));
  // two side flaps, then the bottom one over them
  const side = thin(poly([-w, h], [-w, -h], [-.02, -.10], [.10, -.02, -.02, .06])); g.add(M(side, out, 0, .034)); const s2 = side.clone(); s2.scale(-1, 1, 1); { const ix = s2.index; const p = s2.attributes.position; if (!ix) for (let i = 0; i < p.count; i += 3) { for (const a of Object.values(s2.attributes)) { const n = a.itemSize; for (let k = 0; k < n; k++) { const t = a.array[(i + 1) * n + k]; a.array[(i + 1) * n + k] = a.array[(i + 2) * n + k]; a.array[(i + 2) * n + k] = t; } } } } s2.computeVertexNormals(); g.add(M(s2, out, 0, .034));
  g.add(M(thin(poly([-w, -h], [w, -h], [.10, -.03], [0, .05, -.10, -.03])), out, 0, .042));
  const flap = G(), fs = thin(poly([-w, 0], [w, 0], [.12, -FL + .07], [0, -FL - .02, -.12, -FL + .07]), .005); flap.add(M(fs, out, 0, .002)); const li = thin(poly([-w + .09, -.01], [w - .09, -.01], [.10, -FL + .15], [0, -FL + .07, -.10, -FL + .15]), .002); flap.add(M(li, inn, 0, -.0015)); flap.position.set(0, .034, -h); g.add(flap);
  const o = { g, flap }; o.shut = u => { flap.rotation.x = -(1 - u) * (PI - .03) ; flap.position.y = lerp(.012, .050, u); }; o.shut(0); return o;
}

// ---------- the wax: one dome that spreads, then gets a stamp pressed into it ----------
const R0 = .29, RI = .205;
function makeWax(word) {
  const NA = 160, NR = 60, geo = new THREE.BufferGeometry(), pos = new Float32Array((NA + 1) * (NR + 1) * 3), uv = new Float32Array((NA + 1) * (NR + 1) * 2), ix = [];
  for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = j * (NA + 1) + i, b = a + 1, c = a + NA + 1, d = c + 1; ix.push(a, b, c, b, d, c); }
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(ix);
  const S = 1024, bump = canvas(S, S), tint = canvas(S, S); bump.t.colorSpace = THREE.NoColorSpace;
  const mat = new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: tint.t, bumpMap: bump.t, bumpScale: 0, roughness: .36, clearcoat: .55, clearcoatRoughness: .28 }), m = M(geo, mat), edge = a => 1 + .13 * (noise(Math.cos(a) * 1.5 + 20, Math.sin(a) * 1.5 + 20) - .5) * 2 + .05 * Math.sin(a * 5 + 1);
  const o = { m };
  const face = (x, up, dn) => { x.textAlign = 'center'; x.textBaseline = 'middle'; const s = S / (2 * RI * 1.02) * 1; x.strokeStyle = up; x.lineWidth = 12; x.beginPath(); x.arc(S / 2, S / 2, RI * .86 * s, 0, 7); x.stroke(); x.fillStyle = up; let f = 480; do x.font = `400 ${f -= 6}px "Instrument Serif"`; while (x.measureText(o.word).width > S * .70); x.fillText(o.word, S / 2, S / 2 + 4); for (const y of [-1, 1]) { const Y = S / 2 + y * 285, q = 52; x.beginPath(); x.moveTo(S / 2, Y - q); x.quadraticCurveTo(S / 2 + 6, Y - 6, S / 2 + q, Y); x.quadraticCurveTo(S / 2 + 6, Y + 6, S / 2, Y + q); x.quadraticCurveTo(S / 2 - 6, Y + 6, S / 2 - q, Y); x.quadraticCurveTo(S / 2 - 6, Y - 6, S / 2, Y - q); x.fill(); } };
  o.mark = w => { o.word = w; const b = bump.x; b.filter = 'none'; b.fillStyle = '#000'; b.fillRect(0, 0, S, S); b.filter = 'blur(4px)'; face(b, '#fff'); b.filter = 'none'; bump.t.needsUpdate = true; o.tint(o.p || 0); };
  o.tint = p => { const x = tint.x; x.globalAlpha = 1; x.fillStyle = '#d67f9b'; x.fillRect(0, 0, S, S); if (p > 0) { x.globalAlpha = .55; x.fillStyle = '#a94f6e'; x.beginPath(); x.arc(S / 2, S / 2, S * .485, 0, 7); x.fill(); x.globalAlpha = p; face(x, '#f3c3d1'); x.globalAlpha = 1; } tint.t.needsUpdate = true; };
  o.set = (grow, press) => {
    m.visible = grow > .01; const R = R0 * Math.sqrt(clamp(grow)) * (1 + .13 * press), H = .085 * (.55 + .45 * grow); let k = 0;
    for (let j = 0; j <= NR; j++) for (let i = 0; i <= NA; i++, k++) { const a = i / NA * PI * 2, t = j / NR, r = R * t * lerp(1, edge(a), t * t), dome = H * Math.pow(Math.max(0, 1 - t ** 3.2), .55); const flat = r < RI ? .034 : lerp(.034, 1, 0) + .040 * smooth(RI, RI + .022, r); const cap = r < RI + .02 ? flat : Math.min(.074, H * 1.05) * Math.pow(Math.max(0, 1 - ((r - RI - .02) / Math.max(.001, R * edge(a) - RI - .02)) ** 2.2), .5); const y = lerp(dome, cap, press); pos[k * 3] = Math.cos(a) * r; pos[k * 3 + 1] = y; pos[k * 3 + 2] = Math.sin(a) * r; uv[k * 2] = .5 + Math.cos(a) * r / (2 * RI * 1.02); uv[k * 2 + 1] = .5 - Math.sin(a) * r / (2 * RI * 1.02); }
    geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = true; geo.computeVertexNormals(); geo.computeBoundingSphere(); mat.bumpScale = 16 * press; const q = press > .5 ? 1 : 0; if (q !== o.p) { o.p = q; o.tint(q); }
  }; o.mark(word); o.set(0, 0); return o;
}
function makeStamp() {
  const brass = std({ color: '#c79a55', metalness: .9, roughness: .26 }), wood = std({ color: '#5a3527', roughness: .35, map: walnut });
  return G(M(lathe([[0, 0], [.19, 0], [.20, .012], [.20, .07], [.19, .085], [.10, .10], [.075, .13], [.075, .20], [.09, .215], [.09, .24], [0, .24]], 64), brass), M(lathe([[.0, .235], [.08, .235], [.075, .30], [.10, .42], [.145, .62], [.15, .74], [.11, .86], [0, .90]], 64), wood));
}

// ---------- the rounds: one ticket every 3 seconds ----------
const TW = .92, TH = 1.34;
function makeTickets(list) {
  const g = G(), key = (x, X, Y, s, c, dash) => { x.save(); x.translate(X, Y); x.scale(s, s); x.strokeStyle = c; x.lineWidth = 15; if (dash) { x.lineWidth = 7; x.setLineDash([17, 13]); } x.beginPath(); x.arc(-70, 0, 44, 0, 7); x.stroke(); x.beginPath(); x.moveTo(-26, 0); x.lineTo(112, 0); x.moveTo(106, 0); x.lineTo(106, 40); x.moveTo(66, 0); x.lineTo(66, 30); x.stroke(); x.restore(); };
  list.forEach((t, i) => {
    const no = t.empty, p = canvas(644, 938, (x, w, h) => { x.fillStyle = no ? '#e29ab4' : '#ebe6e1'; x.fillRect(0, 0, w, h); x.fillStyle = C.esp; x.textAlign = 'center'; x.font = '400 40px "JetBrains Mono"'; x.fillText('round', w / 2, 120); let f = 150; do x.font = `400 ${f -= 4}px "Instrument Serif"`; while (x.measureText(t.n).width > w - 90); x.fillText(t.n, w / 2, 250); x.font = '500 46px Inter'; x.fillText(t.d, w / 2, 350); x.fillText(t.t, w / 2, 412); x.setLineDash([12, 14]); x.lineWidth = 4; x.strokeStyle = '#1b171655'; x.beginPath(); x.moveTo(50, 490); x.lineTo(w - 50, 490); x.stroke(); x.setLineDash([]); key(x, w / 2 - 20, 625, 1.5, no ? '#1b1716aa' : C.esp, no); x.font = '500 50px Inter'; x.fillText(no ? 'no key yet' : 'key is out', w / 2, 810); });
    const s = new THREE.Shape(), a = TW / 2, b = TH / 2, r = .055; s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, -r); s.absarc(a, 0, r, -PI / 2, PI / 2, true); s.lineTo(a, b); s.lineTo(-a, b); s.lineTo(-a, r); s.absarc(-a, 0, r, PI / 2, -PI / 2, true); s.lineTo(-a, -b);
    const q = new THREE.ExtrudeGeometry(s, { depth: .014, bevelEnabled: false, curveSegments: 16 }), u = q.attributes.uv, v = q.attributes.position; for (let k = 0; k < u.count; k++) u.setXY(k, v.getX(k) / TW + .5, v.getY(k) / TH + .5); q.rotateX(-PI / 2); const m = M(q, std({ map: p.t, roughness: .85 }), t.x, .004, t.z || 0, t.r || 0); g.add(m);
  }); return g;
}

// ---------- the stage ----------
export function makeStage(cv) {
  const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true }); R.toneMapping = THREE.NeutralToneMapping; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
  const s = new THREE.Scene(); s.background = new THREE.Color(C.esp); s.fog = new THREE.Fog(C.esp, 13, 24); s.environment = envMap(R); s.environmentIntensity = .8;
  const desk = M(new THREE.PlaneGeometry(40, 28), std({ map: walnut, roughness: .5 }), 0, 0, 0, 0, -PI / 2); desk.castShadow = false; s.add(desk); walnut.repeat.set(6, 6);
  const sun = new THREE.DirectionalLight('#fff4ea', 2.3); sun.position.set(-4, 6, -2.5); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: .5, far: 24 }); sun.shadow.bias = -.0004; sun.shadow.normalBias = .006; sun.shadow.radius = 6; s.add(sun, sun.target);
  const cam = new THREE.PerspectiveCamera(26, 1, .1, 60), paper = makePaper(), env = makeEnvelope(), wax = makeWax('2028'), stamp = makeStamp();
  const pour = M(new THREE.CylinderGeometry(.016, .026, 3, 14), new THREE.MeshPhysicalMaterial({ color: '#d9809c', roughness: .25, clearcoat: .6 })); const all = G(paper.g, env.g, stamp, pour); env.g.add(wax.m); s.add(all);
  const EZ = .9, FZ = -1.5, TIP = -EH / 2 + FL - .16; env.g.position.z = EZ; wax.m.position.set(0, .056, TIP);
  const o = { R, s, cam, paper, env, wax, stamp, pour, all, sun, EZ, TIP: EZ + TIP };
  // the whole sealing move on one clock, 0 to 1, shared by the page and the reel
  const seg = (t, a, b) => smooth(a, b, t);
  o.seal = t => {
    const f1 = seg(t, .02, .13), f2 = seg(t, .13, .25), sl = seg(t, .27, .42), fl = seg(t, .44, .55), gr = clamp((t - .58) / .16), dn = seg(t, .76, .82), up = seg(t, .89, .96), out = seg(t, .955, 1);
    paper.g.visible = sl < 1 || fl < 1; paper.fold(f1, f2); paper.g.position.set(0, .012, lerp(FZ, EZ + .05, sl)); env.shut(fl); wax.set(gr ** .8, seg(t, .80, .835));
    pour.visible = t > .555 && t < .752; const py = t < .58 ? lerp(3, 0, (t - .555) / .025) : 0, off = t > .735 ? (t - .735) / .017 : 0; pour.scale.y = Math.max(.001, 1 - off * .98); pour.position.set(0, .07 + 1.5 * pour.scale.y + py, EZ + TIP);
    stamp.visible = t > .74 && t < .999; const y = lerp(2.6, .092, dn) + up * 1.0 + out * 3; stamp.position.set(out * 1.6, y, EZ + TIP); stamp.rotation.set(0, 0, -.12 * (1 - dn) - out * .3);
  };
  o.rest = (x, z, a) => { stamp.visible = true; stamp.position.set(x, .205, z); stamp.rotation.set(0, a, PI / 2, 'YXZ'); };
  o.tickets = l => { const g = makeTickets(l); s.add(g); g.visible = false; return g; };
  o.look = (p, a, fov = 26, sy = 0) => { cam.fov = fov; cam.position.set(...p); cam.lookAt(...a); const w = o.w, h = o.h; cam.aspect = w / h; if (sy) cam.setViewOffset(w, h, 0, -sy, w, h); else cam.clearViewOffset(); cam.updateProjectionMatrix(); sun.position.set(a[0] - 4, 6, a[2] - 2.5); sun.target.position.set(a[0], 0, a[2]); };
  o.size = (w, h, dpr) => { o.w = w; o.h = h; R.setPixelRatio(dpr); R.setSize(w, h, false); }; o.draw = () => R.render(s, cam); return o;
}
