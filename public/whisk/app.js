import * as THREE from 'three';
import * as K from './kit.js';
import { Fluid } from './fluid.js';
import { play, loop, wake, mute, log } from './sound.js';
const { rr, rnd, clamp, lerp, smooth, srand, GH, glassR, bowlR } = K;
const $ = s => document.querySelector(s), app = $('#app');
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

// ---------- orders ----------
const ORDERS = [
  { name: 'Strawberry Matcha', note: 'strawberry, whole milk', fruit: 'strawberry', milk: 'whole', top: ['berry'] },
  { name: 'Iced Matcha', note: 'oat milk, cold foam', milk: 'oat', top: ['foam', 'dust'] },
  { name: 'Mango Matcha', note: 'mango, coconut milk', fruit: 'mango', milk: 'coconut', top: ['cubes'] },
  { name: 'Blueberry Cloud', note: 'blueberry, oat milk, cold foam', fruit: 'blueberry', milk: 'oat', top: ['foam', 'berries'] },
  { name: 'The Whole Café', note: 'strawberry, foam, every finish', fruit: 'strawberry', milk: 'whole', top: ['foam', 'berry', 'dust'] },
  { name: 'My Matcha', note: 'no ticket, use anything', top: [], free: true }
];
const FRUIT = { strawberry: ['Strawberry', '#c4243d', '#f09aa3'], mango: ['Mango', '#f39a1b', '#fbd28b'], blueberry: ['Blueberry', '#54407f', '#b7a4cf'] };
const MILK = { whole: ['Whole milk', '#fbf5ea'], oat: ['Oat milk', '#f1e4cf'], coconut: ['Coconut milk', '#fdfbf6'] };
const TOP = { foam: 'Cold foam', berry: 'Strawberry', cubes: 'Mango', berries: 'Blueberries', dust: 'Matcha dust' };
const POWDER = 4, WATER = 60, PUREE = 40, POUR = 140, TEA = 60, CUBES = 4;
let best = {}; try { best = JSON.parse(localStorage.getItem('little-matcha') || '{}'); } catch {}

// ---------- scene ----------
const cv = $('#gl');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
const env = K.envMap(R); scene.environment = env; scene.environmentIntensity = .62;
const key = new THREE.DirectionalLight('#fff2e4', 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.9, bottom: -2.6, near: 1, far: 14 }); key.shadow.bias = -.0006; key.shadow.normalBias = .012; key.shadow.radius = 5;
scene.add(key, key.target, new THREE.HemisphereLight('#fff6ec', '#5b4436', .6)); scene.add(K.room());
const ST = { tea: 0, glass: 6 }, O3 = new THREE.Object3D();
const load = u => new Promise(r => new THREE.TextureLoader().load(u, t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; r(t); }, undefined, () => r(new THREE.Texture())));
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; }, mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const ramp = (stops) => { const o = []; for (let i = 0; i < 256; i++) { const t = i / 255; let k = 1; while (k < stops.length - 1 && stops[k][0] < t) k++; const a = stops[k - 1], b = stops[k]; o.push(mix(a[1], b[1], clamp((t - a[0]) / (b[0] - a[0])))); } return o; };

// ---------- the tea bowl: powder, water, whisking ----------
const TN = 104, tmask = new Uint8Array(TN * TN); for (let j = 0; j < TN; j++) for (let i = 0; i < TN; i++) tmask[j * TN + i] = Math.hypot(i - TN / 2 + .5, j - TN / 2 + .5) > TN / 2 - 2 ? 1 : 0;
class Tea {
  constructor(powder) {
    this.g = new THREE.Group(); scene.add(this.g); this.bowl = K.teaBowl(); this.g.add(this.bowl, K.contact(1.0, .8));
    this.fl = new Fluid(TN, TN, 1, tmask); this.px = new Uint8Array(TN * TN * 4).fill(255); this.tex = new THREE.DataTexture(this.px, TN, TN); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    const disc = () => K.planar(K.surf(72, 12, (u, v) => [Math.cos(-u * 6.2832) * v, .012 * smooth(.93, 1, v), Math.sin(-u * 6.2832) * v]), .5);
    this.liq = new THREE.Mesh(disc(), new THREE.MeshPhysicalMaterial({ map: this.tex, roughness: .22, clearcoat: .7, clearcoatRoughness: .12 })); this.liq.receiveShadow = true; this.g.add(this.liq);
    this.bub = [K.dots(5, 420, 3, 21), K.dots(9, 5200, 1.6, 6)].map((map, i) => { const m = new THREE.Mesh(disc(), new THREE.MeshPhysicalMaterial({ map, transparent: true, opacity: 0, roughness: .2, clearcoat: .6, depthWrite: false })); m.renderOrder = 2 + i; this.g.add(m); return m; });
    // the heap is one surface that grows as powder lands on it
    this.hs = [44, 20]; this.heap = new THREE.Mesh(K.surf(...this.hs, () => [0, 0, 0]), powder); this.heap.receiveShadow = this.heap.castShadow = true; this.g.add(this.heap);
    this.nz = []; for (let j = 0; j <= 20; j++) for (let i = 0; i <= 44; i++) { const a = -i / 44 * 6.2832, r = j / 20; this.nz.push(K.fbm(Math.cos(a) * r * 5 + 30, Math.sin(a) * r * 5 + 30, 4)); }
    this.air = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.0085, 0), new THREE.MeshStandardMaterial({ color: '#8fa545', roughness: 1 }), 1600); this.air.frustumCulled = false; this.air.castShadow = true; this.g.add(this.air);
    this.spill = new THREE.InstancedMesh(this.air.geometry, this.air.material, 1200); this.spill.frustumCulled = false; this.g.add(this.spill);
    this.dark = ramp([[0, rgb('#4f6a1c')], [.35, rgb('#6f8f2c')], [.7, rgb('#93b548')], [1, rgb('#aeca68')]]); this.reset();
  }
  reset() { this.fall = []; this.grams = this.ml = this.foam = this.lost = 0; this.cx = this.cz = 0; this.fl.clear(); this.air.count = this.spill.count = 0; this.sw = 0; this.shape(); this.paint(); }
  get y() { return .13 + .30 * Math.min(1.25, this.ml / WATER); }
  shape() {
    const p = this.heap.geometry.attributes.position, uv = this.heap.geometry.attributes.uv, wet = clamp(this.ml / 26), k = Math.cbrt(clamp(this.grams / POWDER)) * (1 - .55 * wet), R = .1 + .5 * k, H = .30 * k; this.heap.visible = this.grams > .02 && wet < 1; if (!this.heap.visible) return;
    for (let i = 0; i < p.count; i++) { const a = -(i % 45) / 44 * 6.2832, r = Math.floor(i / 45) / 20, n = this.nz[i], w = 1 + .16 * Math.sin(a * 3 + 1) * r, x = Math.cos(a) * r * R * w + this.cx, z = Math.sin(a) * r * R * w + this.cz; p.setXYZ(i, x, .115 + H * Math.pow(1 - r * r, 1.3) * (.72 + .56 * n) + .035 * (n - .5) * k, z); uv.setXY(i, x * .62 + .5, z * .62 + .5); }
    p.needsUpdate = uv.needsUpdate = true; this.heap.geometry.computeVertexNormals();
  }
  dust(x, z, n) { const room = Math.max(0, 1590 - this.fall.length); if (n > room) { this.grams += (n - room) * POWDER / 5200; n = room; } for (let i = 0; i < n; i++) { const a = rr(0, 6.283), r = Math.sqrt(rnd()) * .34; this.fall.push({ x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, y: 1.3, v: rr(-.5, 0), vx: rr(-.12, .12), vz: rr(-.12, .12), g: POWDER / 5200 }); } }
  paint() {
    const c = this.fl.dye[0], p = this.px; for (let k = 0, q = 0; k < c.length; k++, q += 4) { const i = clamp(c[k] * .55 + this.foam * .5) * 255 | 0, e = this.dark[i]; p[q] = e[0]; p[q + 1] = e[1]; p[q + 2] = e[2]; } this.tex.needsUpdate = true;
    const y = this.y, r = bowlR(y) + .012; this.liq.visible = this.ml > 2; this.liq.position.y = y; this.liq.scale.set(r, 1, r);
    this.bub.forEach((b, i) => { b.visible = this.ml > 2; b.position.y = y + .003 + i * .002; b.scale.set(r * .985, 1, r * .985); b.rotation.y = -this.sw * (.5 + i * .2); b.material.opacity = i ? .85 * smooth(.35, .95, this.foam) : smooth(.04, .3, this.foam) * (1 - .8 * smooth(.5, 1, this.foam)); });
  }
  stir(x, z, vx, vz, dt) { // push the liquid where the whisk is
    const f = this.fl, r = bowlR(this.y), cx = (x / r * .5 + .5) * TN, cy = (-z / r * .5 + .5) * TN, s = TN / (2 * r), R = 12, sp = Math.hypot(vx, vz);
    for (let j = Math.max(1, cy - R | 0); j < Math.min(TN - 1, cy + R); j++) for (let i = Math.max(1, cx - R | 0); i < Math.min(TN - 1, cx + R); i++) { const d = Math.hypot(i - cx, j - cy) / R; if (d > 1) continue; const k = j * TN + i, w = (1 - d * d) * .55; f.u[k] += (vx * s * .55 - f.u[k]) * w; f.v[k] += (-vz * s * .55 - f.v[k]) * w; f.dye[0][k] = Math.min(1, f.dye[0][k] + w * sp * dt * (.5 + rnd())); }
  }
  tick(dt) {
    let n = 0, grew = 0; this.fall = this.fall.filter(q => {
      q.v -= 7 * dt; q.y += q.v * dt; q.x += q.vx * dt; q.z += q.vz * dt; const r = Math.hypot(q.x, q.z);
      if (r < .87) { const e = this.ml > 2 ? this.y : .13 + .2 * clamp(this.grams / POWDER) * Math.max(0, 1 - r * 1.7); if (q.y < e) { this.cx = lerp(this.cx, clamp(q.x, -.3, .3), .0006); this.cz = lerp(this.cz, clamp(q.z, -.3, .3), .0006); this.grams += q.g; grew = 1; return false; } }
      else if (q.y < .008) { this.lost += q.g; const i = this.spill.count % 1200; O3.position.set(q.x, .008, q.z); O3.updateMatrix(); this.spill.setMatrixAt(i, O3.matrix); this.spill.count = Math.min(1199, this.spill.count + 1); this.spill.instanceMatrix.needsUpdate = true; return false; }
      O3.position.set(q.x, q.y, q.z); O3.updateMatrix(); this.air.setMatrixAt(n++, O3.matrix); return true;
    }); this.air.count = n; this.air.instanceMatrix.needsUpdate = true; if (grew) this.shape();
    if (this.fl.speed > .4 || this.hot) { this.fl.step(Math.min(dt, .033)); this.fl.slow(Math.exp(-dt * .9)); this.paint(); } this.hot = false;
  }
}

// ---------- the glass: a slice of fluid wrapped around a cylinder ----------
const GW = 88, GT = 136, TALL = 1.5, PER = .00455; // liquid height per ml
class Glass {
  constructor(x) {
    this.g = new THREE.Group(); this.g.position.set(x, .1, 0); scene.add(this.g); this.spin = new THREE.Group(); this.g.add(this.spin); this.spin.add(K.glass());
    this.fl = new Fluid(GW, GT, 2); this.px = new Uint8Array(GW * GT * 4).fill(255); this.tex = new THREE.DataTexture(this.px, GW, GT); this.tex.colorSpace = THREE.SRGBColorSpace; this.tex.magFilter = this.tex.minFilter = THREE.LinearFilter;
    const mat = new THREE.MeshPhysicalMaterial({ map: this.tex, emissiveMap: this.tex, emissive: '#fff', emissiveIntensity: .22, roughness: .3, clearcoat: .5, clearcoatRoughness: .1 });
    this.side = new THREE.Mesh(K.surf(96, 30, () => [0, 0, 0]), mat); this.top = new THREE.Mesh(K.surf(64, 8, () => [0, 0, 0]), mat); this.side.castShadow = this.top.receiveShadow = true; this.spin.add(this.side, this.top);
    this.ice = []; this.ig = K.iceGeo(); this.im = K.iceMat();
    const fm = new THREE.MeshPhysicalMaterial({ color: '#fdf8ee', roughness: .5, clearcoat: .25, clearcoatRoughness: .4, emissive: '#fff3dd', emissiveIntensity: .12 }); this.foamM = new THREE.Mesh(K.surf(64, 22, () => [0, 0, 0]), fm); this.foamM.castShadow = this.foamM.receiveShadow = true; this.spin.add(this.foamM);
    this.dustM = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(.0085, 0), new THREE.MeshStandardMaterial({ color: '#8fab35', roughness: 1 }), 1400); this.dustM.frustumCulled = false; this.spin.add(this.dustM);
    this.straw = K.straw(); this.spin.add(this.straw); this.bits = new THREE.Group(); this.spin.add(this.bits); this.reset();
  }
  reset() { this.queue = null; this.ml = { fruit: 0, milk: 0, tea: 0 }; this.ice.forEach(i => this.spin.remove(i.m)); this.ice = []; this.fl.clear(); this.lvl = 0; this.foam = this.foamT = 0; this.dust = []; this.dustM.count = 0; this.bits.clear(); this.things = []; this.falls = []; this.acts = []; this.straw.visible = false; this.jet = null; this.hot = true; this.setFruit('strawberry'); this.milkC = this.milkT = rgb(MILK.whole[1]); this.spin.rotation.y = 0; this.mesh(); }
  get vol() { return this.ml.fruit + this.ml.milk + this.ml.tea; }
  setFruit(k) { this.fruit = k; const w = [255, 255, 255]; this.rf = ramp([[0, w], [.12, mix(w, rgb(FRUIT[k][2]), .45)], [.42, rgb(FRUIT[k][2])], [.85, rgb(FRUIT[k][1])], [1, rgb(FRUIT[k][1])]]); this.rt ??= ramp([[0, w], [.12, rgb('#eaf0cf')], [.4, rgb('#c3d48c')], [.75, rgb('#8fae48')], [1, rgb('#718f30')]]); }
  pour(k, ml, dt, kind) { // k: fruit, milk or tea
    if (k === 'fruit') this.setFruit(kind); if (k === 'milk') this.milkT = rgb(MILK[kind][1]); this.ml[k] += ml; this.jet = { k, t: .05 }; this.hot = true;
  }
  flow(dt) {
    const f = this.fl, goal = Math.min(TALL, this.vol * PER + this.ice.reduce((s, i) => s + i.disp, 0) * 12 * PER); this.lvl = lerp(this.lvl, goal, 1 - Math.exp(-dt * 9)); if (goal - this.lvl < .0005) this.lvl = goal;
    const top = Math.min(GT, Math.max(4, Math.round(this.lvl / TALL * GT))), was = f.top, W = GW, j = this.jet, mine = c => j ? (j.k === 'fruit' ? c === 0 : j.k === 'tea' ? c === 1 : 0) ? 1 : 0 : null;
    if (top !== was) { const avg = f.dye.map(d => { let s = 0; const a = Math.max(0, was - 3) * W; for (let x = 8; x < W - 8; x++) s += d[a + x]; return s / (W - 16); }); if (this.ml.tea > 1) { avg[0] = 0; avg[1] = Math.max(.92, avg[1]); } f.top = top; for (let c = 0; c < 2; c++) for (let y = Math.max(1, was - 1); y < top; y++) for (let x = 0; x < W; x++) { const k = y * W + x; f.dye[c][k] = j ? mine(c) : avg[c]; f.u[k] = f.v[k] = f.p[k] = 0; } }
    if (j && top > 8) { // the stream: a narrow column that carries its own colour and momentum down
      const cx = W / 2 + Math.sin(S.t * 2.3) * 15 + Math.sin(S.t * 9) * 4, deep = Math.min(top - 3, j.k === 'tea' ? 20 : 16), sp = j.k === 'tea' ? 95 : j.k === 'milk' ? 36 : 24; 
      for (let y = top - deep; y < top - 1; y++) for (let x = Math.max(1, cx - 7 | 0); x < Math.min(W - 1, cx + 7); x++) { const d = Math.abs(x - cx) / 7; if (d > 1) continue; const k = y * W + x, w = (1 - d * d) * .6; f.v[k] += (-sp - f.v[k]) * w; f.u[k] += (rnd() - .5) * 26 * w; for (let c = 0; c < 2; c++) f.dye[c][k] += (mine(c) - f.dye[c][k]) * w * .8; }
      if ((j.t -= dt) < 0) this.jet = null;
    }
    if (j || f.speed > .5 || this.hot) { const n = Math.max(1, Math.round(dt * 60)); for (let i = 0; i < n; i++) { f.step(1 / 60, [90, -26]); f.slow(j ? .992 : .95); this.keep(); } }
  }
  // advection slowly eats or grows a colour, so nudge the soft edges until each one covers the area it was poured
  keep() { const f = this.fl, n = GW * f.top, v = this.vol; if (!v) return; [this.ml.fruit, this.ml.tea].forEach((ml, i) => { const c = f.dye[i]; let s = 0, e = 0; for (let k = 0; k < n; k++) { s += c[k]; e += c[k] * (1 - c[k]); } const q = clamp((ml / v * n - s) / (e + 1), -.12, .12); if (ml) for (let k = 0; k < n; k++) c[k] = clamp(c[k] + q * c[k] * (1 - c[k])); }); }
  paint() {
    this.milkC = mix(this.milkC, this.milkT, .08); const [p, t] = this.fl.dye, top = this.fl.top, m = this.milkC, { px, rf, rt } = this, n = GW * top;
    for (let k = 0, q = 0; k < n; k++, q += 4) { const a = rf[clamp(p[k]) * 255 | 0], b = rt[clamp(t[k]) * 255 | 0]; px[q] = m[0] * a[0] * b[0] / 65025; px[q + 1] = m[1] * a[1] * b[1] / 65025; px[q + 2] = m[2] * a[2] * b[2] / 65025; }
    for (let j = top; j < GT; j++) px.copyWithin(j * GW * 4, (top - 2) * GW * 4, (top - 1) * GW * 4); this.tex.needsUpdate = true;
  }
  mesh() {
    const L = this.lvl, on = this.side.visible = this.top.visible = L > .012, r = y => glassR(y) - .012 - .035 * (1 - smooth(0, .07, y)); if (on) {
      let p = this.side.geometry.attributes.position, n = this.side.geometry.attributes.normal, uv = this.side.geometry.attributes.uv; const wrap = s => .5 + .485 * s;
      for (let j = 0, k = 0; j <= 30; j++) { const y = L * (j / 30) ** 1.25 + .006; for (let i = 0; i <= 96; i++, k++) { const a = i / 96 * 6.2832, c = Math.cos(a), s = Math.sin(a), q = r(y); p.setXYZ(k, c * q, y, s * q); n.setXYZ(k, c, j < 2 ? -.3 : -.06, s); uv.setXY(k, wrap(c * q / .51), y / TALL); } } p.needsUpdate = n.needsUpdate = uv.needsUpdate = true;
      p = this.top.geometry.attributes.position; n = this.top.geometry.attributes.normal; uv = this.top.geometry.attributes.uv;
      for (let j = 0, k = 0; j <= 8; j++) for (let i = 0; i <= 64; i++, k++) { const a = -i / 64 * 6.2832, e = j / 8, q = r(L) * e; p.setXYZ(k, Math.cos(a) * q, L + .006 + .012 * smooth(.86, 1, e), Math.sin(a) * q); n.setXYZ(k, 0, 1, 0); uv.setXY(k, wrap(Math.cos(a) * q / .51), (L - .02) / TALL); } p.needsUpdate = n.needsUpdate = uv.needsUpdate = true;
    }
    this.foamM.visible = this.foam > .01; if (this.foamM.visible) {
      const p = this.foamM.geometry.attributes.position; for (let j = 0, k = 0; j <= 22; j++) for (let i = 0; i <= 64; i++, k++) { const a = -i / 64 * 6.2832, e = j / 22, q = e < .8 ? e / .8 : 1, rad = (glassR(L) - .006) * q, x = Math.cos(a) * rad, z = Math.sin(a) * rad; p.setXYZ(k, x, e < .8 ? this.foamY(x, z) : lerp(this.foamY(x, z), L, (e - .8) / .2), z); } p.needsUpdate = true; this.foamM.geometry.computeVertexNormals();
    }
  }
  foamY(x, z) { const r = Math.hypot(x, z) / glassR(this.lvl), a = Math.atan2(z, x), k = smooth(0, 1, this.foam); return this.lvl + .008 + k * (.13 + .07 * (1 - r * r) + .022 * Math.sin(r * 15 - a * 2) * (1 - r) + .016 * (K.fbm(x * 6 + 20, z * 6 + 20, 2) - .5)) * (1 - .25 * r ** 8); }
  floorY(x, z) { let y = this.foam > .02 ? this.foamY(x, z) : this.lvl + .01; if (this.foam < .3) for (const i of this.ice) if (Math.hypot(i.p.x - x, i.p.z - z) < .13) y = Math.max(y, i.p.y + .11); return y; }
  addIce() { srand(50 + this.ice.length * 13); const m = new THREE.Mesh(this.ig, this.im); m.renderOrder = 4; m.castShadow = true; m.quaternion.setFromEuler(new THREE.Euler(rr(-.5, .5), rr(0, 6), rr(-.5, .5))); this.spin.add(m); this.ice.push({ m, p: V(rr(-.2, .2), 2.3, rr(-.14, .2)), v: V(0, -1, 0), wet: 0, disp: 0, w: V(rr(-2, 2), rr(-2, 2), rr(-2, 2)) }); }
  ticIce(dt) {
    let hit = 0; const r = .142, h = dt / 2, d = V(), q = new THREE.Quaternion(); if (!this.ice.length) return 0;
    for (let s = 0; s < 2; s++) {
      for (const c of this.ice) { c.wet = clamp((this.lvl - (c.p.y - r)) / (2 * r)); c.disp = Math.max(c.disp, c.wet); c.v.y += (-9 + 13.5 * c.wet) * h; c.v.multiplyScalar(1 - (.4 + 6 * c.wet) * h); c.p.addScaledVector(c.v, h); if (this.foam > .05 && c.p.y > this.lvl - .03) c.p.y = lerp(c.p.y, this.lvl - .03, .2); }
      for (let k = 0; k < 4; k++) {
        for (let i = 0; i < this.ice.length; i++) for (let j = i + 1; j < this.ice.length; j++) { const a = this.ice[i], b = this.ice[j]; d.subVectors(b.p, a.p); const l = d.length(); if (l < 2 * r && l > 1e-5) { d.multiplyScalar(1 / l); const e = (2 * r - l) / 2; a.p.addScaledVector(d, -e); b.p.addScaledVector(d, e); const u = V().subVectors(b.v, a.v).dot(d); if (u < 0) { if (u < -1) hit++; a.v.addScaledVector(d, u * .6); b.v.addScaledVector(d, -u * .6); } } }
        for (const c of this.ice) { const m = glassR(clamp(c.p.y, 0, GH)) - r - .012, l = Math.hypot(c.p.x, c.p.z); if (l > m) { c.p.x *= m / l; c.p.z *= m / l; d.set(c.p.x / m, 0, c.p.z / m); const n = c.v.dot(d); if (n > 0) { if (n > 1) hit++; c.v.addScaledVector(d, -1.2 * n); } } if (c.p.y < r) { c.p.y = r; if (c.v.y < 0) { if (c.v.y < -1) hit++; c.v.y *= -.25; } } }
      }
    }
    for (const c of this.ice) { const sp = Math.min(1, c.v.length()); c.w.multiplyScalar(1 - dt * (2 + 4 * c.wet)); q.setFromEuler(new THREE.Euler((c.w.x + c.v.z * 2) * dt * sp, c.w.y * dt * sp, (c.w.z - c.v.x * 2) * dt * sp)); c.m.quaternion.premultiply(q); c.m.position.copy(c.p); }
    return hit;
  }
  sprinkle(x, z, h = .5) { const r = Math.hypot(x, z); if (r > glassR(this.lvl) - .02 || this.dust.length > 1390) return; this.dust.push({ x, z, y: this.floorY(x, z) - this.lvl + .004, h, v: 0 }); }
  put(k, x, z) { // fruit lands with a small bounce
    if (k === 'berry') { const m = K.berrySlice(T.berry); m.userData = { k, to: V(.36, GH + .07, .2), ro: [.0, -.3, -.62], h: .8 }; this.add(m); return; }
    const n = k === 'cubes' ? 5 : 6, m0 = .27, r = Math.hypot(x, z); if (r > .2) { x *= .2 / r; z *= .2 / r; } const pos = k === 'cubes' ? [[-.1, -.04], [.1, -.06], [0, .11], [0, 0, 1], [-.17, .13]] : [[-.1, -.02], [.09, -.07], [.03, .11], [-.13, .15], [.17, .07], [0, .02, 1]];
    pos.slice(0, n).forEach(([a, b, up], i) => { const m = k === 'cubes' ? K.mangoBit() : K.blueberry(); let X = x + a, Z = z + b; const l = Math.hypot(X, Z); if (l > m0 + .06) { X *= (m0 + .06) / l; Z *= (m0 + .06) / l; } const s = k === 'cubes' ? .055 : .065; m.castShadow = true; m.userData = { k, to: V(X, this.floorY(X, Z) + s + (up ? .11 : 0), Z), ro: [rr(-.3, .3), rr(0, 6), rr(-.3, .3)], h: .6 + i * .16 }; this.add(m); });
  }
  add(m) { m.userData.v = 0; m.rotation.set(...m.userData.ro); this.bits.add(m); this.falls.push(m); m.userData.off = m.userData.k === 'berry' ? null : m.userData.to.y - this.lvl; this.seat(m); }
  seat(m) { const u = m.userData; if (u.off !== null) u.to.y = this.lvl + u.off; m.position.copy(u.to); m.position.y += u.h; }
  save() { return { f: this.foamT, d: this.dust.length, b: this.bits.children.length }; }
  back(s) { this.foam = this.foamT = s.f; this.dust.length = s.d; while (this.bits.children.length > s.b) { const m = this.bits.children.at(-1); this.bits.remove(m); this.falls = this.falls.filter(x => x !== m); } this.hot = true; }
  tick(dt) {
    if (this.queue) { for (let i = 0; i < 9 && this.queue.length; i++) this.queue.shift()(); this.hot = true; if (!this.queue.length) this.queue = null; }
    let hit = this.ticIce(dt); this.flow(dt); if (this.foam !== this.foamT) { this.foam = Math.abs(this.foamT - this.foam) < .002 ? this.foamT : lerp(this.foam, this.foamT, 1 - Math.exp(-dt * 8)); this.hot = true; }
    if (this.hot || this.fl.speed > .5 || this.ice.some(i => i.v.length() > .05)) { this.paint(); this.mesh(); } this.hot = false;
    this.falls = this.falls.filter(m => { const u = m.userData; u.v -= 8 * dt; u.h += u.v * dt; if (u.h < 0) { u.h = 0; if (u.v < -1) { u.v *= -.28; hit++; } else return false; } return true; }); for (const m of this.bits.children) this.seat(m);
    let i = 0; for (const q of this.dust) { if (q.h > 0) { q.v -= 6 * dt; q.h = Math.max(0, q.h + q.v * dt); } O3.position.set(q.x, this.lvl + q.y + q.h, q.z); O3.rotation.set(q.x * 50, q.z * 50, 0); O3.updateMatrix(); this.dustM.setMatrixAt(i++, O3.matrix); } O3.rotation.set(0, 0, 0); this.dustM.count = i; this.dustM.instanceMatrix.needsUpdate = true; return hit;
  }
  putStraw() { this.straw.visible = true; this.straw.position.set(-.13, 1.13, -.14); this.straw.rotation.set(-.1, 0, .19); }
  // the menu drink really gets poured, in fast forward, through the same solver
  preview(o, now) {
    this.reset(); const h = 1 / 60, fr = o.fruit || (o.free ? 'mango' : null), mk = o.milk || 'coconut', t = o.free ? ['berries'] : o.top, q = this.queue = []; this.milkC = this.milkT = rgb(MILK[mk][1]);
    const run = (k, ml, kind, n) => { for (let i = 0; i < n; i++) q.push(() => { S.t += h; this.pour(k, ml / n, h, kind); this.ticIce(h); this.flow(h); }); };
    if (fr) run('fruit', PUREE, fr, 24); for (let i = 0; i < CUBES; i++) { q.push(() => { this.addIce(); this.ice.at(-1).p.y = 1.5; }); for (let k = 0; k < 8; k++) q.push(() => { this.ticIce(h); this.flow(h); }); }
    run('milk', POUR, mk, 84); run('tea', TEA, 0, 84); for (let i = 0; i < 30; i++) q.push(() => { this.ticIce(h); this.flow(h); });
    q.push(() => { if (t.includes('foam')) this.foam = this.foamT = 1; for (const k of t) if (k !== 'foam' && k !== 'dust') this.put(k, 0, .04); if (t.includes('dust')) for (let i = 0; i < 520; i++) { const a = rr(0, 6.28), r = Math.sqrt(rnd()) * .42; this.sprinkle(Math.cos(a) * r, Math.sin(a) * r, .4); } this.putStraw(); this.hot = true; });
    if (now) { for (const f of q) f(); this.queue = null; for (const m of this.falls) m.userData.h = 0; this.falls = []; for (const d of this.dust) d.h = 0; this.paint(); this.mesh(); }
  }
}

// ---------- props and tools ----------
const T = {}, tools = {}, icons = {}; let tea, gl, whisk, sieve, board;
const stream = new THREE.Mesh(new THREE.CylinderGeometry(1, .72, 1, 14, 10), new THREE.MeshPhysicalMaterial({ roughness: .12, clearcoat: 1, transparent: true, opacity: .95 })); stream.visible = false; stream.castShadow = true; stream.renderOrder = 5; scene.add(stream);

function snap(obj, size, dir = V(.25, 1, .95), zoom = 1) {
  const s = new THREE.Scene(); s.environment = env; s.environmentIntensity = .8; s.add(obj); const l = new THREE.DirectionalLight('#ffe6c8', 3); l.position.set(-3, 5, 3); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1 }); l.shadow.normalBias = .01; s.add(l);
  obj.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(obj, true), c = b.getCenter(V()), r = b.getSize(V()).length() / 2 / zoom, k = new THREE.OrthographicCamera(-r, r, r, -r, .01, 30); k.position.copy(c).addScaledVector(dir.normalize(), 8); k.lookAt(c);
  R.setPixelRatio(1); R.setSize(size, size, false); R.setClearColor(0, 0); R.render(s, k); const q = document.createElement('canvas'); q.width = q.height = size; q.getContext('2d').drawImage(cv, 0, 0); l.shadow.map?.dispose(); return q;
}
export function sticker(k, size) {
  if (tools[k]) { const t = tools[k], o = t.parent; t.visible = true; const p = t.position.clone(), r = t.rotation.clone(); t.position.set(0, 0, 0); t.rotation.set(0, 0, k === 'kettle' ? 0 : -.25); const c = snap(t, size, V(-.1, .55, 1), 1.16); t.position.copy(p); t.rotation.copy(r); t.visible = false; o ? o.add(t) : t.removeFromParent(); return c; }
  const g = new THREE.Group(); srand(8); const at = (m, x, y, z, r = 0) => { m.position.set(x, y, z); m.rotation.y = r; g.add(m); };
  if (k === 'ice') for (const q of [[-.13, .12, 0, .4], [.15, .12, .03, 1], [.0, .35, .02, .2]]) { const m = K.iceMat(); m.opacity = .78; at(new THREE.Mesh(K.iceGeo(), m), ...q); }
  if (k === 'cubes') for (const q of [[-.09, .06, 0, .3], [.09, .06, .02, 1], [0, .06, .14, 2], [0, .18, .04, .6]]) at(K.mangoBit(), ...q);
  if (k === 'berries') for (const q of [[-.09, .07, 0, .3], [.09, .07, .02, 1], [0, .07, .14, 2], [0, .19, .05, .6]]) at(K.blueberry(), ...q);
  if (k === 'foam') { const m = new THREE.Mesh(K.surf(40, 24, (u, v) => { const a = -u * 6.2832, r = v; return [Math.cos(a) * r * .3, .3 * (1 - r ** 2.4) + .03 * Math.sin(r * 16 - a * 2) * (1 - r), Math.sin(a) * r * .3]; }), new THREE.MeshPhysicalMaterial({ color: '#fdf8ee', roughness: .5, clearcoat: .3 })); g.add(m); }
  return snap(g, size, V(.2, .8, .9), 1.2);
}

// ---------- state ----------
const S = { stage: 'load', order: 0, sel: null, down: false, ptr: V(0, 0, 0), hold: null, ready: false, t: 0, good: 0, tot: 0 };
const cur = () => ORDERS[S.order], SEQ = ['sift', 'water', 'whisk', 'pour', 'top'];
const stars = n => `<span class="st">${[0, 1, 2, 3, 4].map(i => `<svg viewBox="0 0 24 24" style="--i:${i}"><path d="M12 2.6l2.8 6 6.5.8-4.8 4.5 1.3 6.5L12 17.2 6.2 20.4l1.3-6.5L2.7 9.4l6.5-.8z" fill="${i < Math.round(n) ? '#d9809b' : 'none'}" stroke="${i < Math.round(n) ? '#b8587a' : '#1b171640'}" stroke-width="1.2" stroke-linejoin="round"/></svg>`).join('')}</span>`;

function menu(now) {
  stage('menu'); $('#orders').innerHTML = ORDERS.map((o, i) => `<li><button data-o="${i}" aria-pressed="${i === S.order}"><b>${o.name}</b><small>${o.note}</small>${best[i] ? stars(best[i]) : ''}</button></li>`).join(''); gl.preview(cur(), now);
}
$('#orders').addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (!b) return; S.order = +b.dataset.o; for (const q of document.querySelectorAll('[data-o]')) q.setAttribute('aria-pressed', q === b); play('clink'); gl.preview(cur()); S.pop = 1; });
$('#play').addEventListener('click', () => { play('tap'); begin(); });
function begin() { Object.assign(S, { sel: null, sifted: 0, good: 0, tot: 0, last: null, sx: 0, sz: 0, sv: 0 }); tea.reset(); gl.reset(); if (cur().milk) gl.milkC = gl.milkT = rgb(MILK[cur().milk][1]); stage('sift'); }
function stage(s) {
  S.stage = s; S.down = false; S.hold = null; S.sel = null; S.ready = false; app.dataset.stage = s; endHold(); sieve.visible = s === 'sift'; whisk.visible = s === 'whisk' || s === 'sift' || s === 'water'; S.siv = 1; if (s === 'whisk') { S.wx = .5; S.wz = .1; S.ptr.set(.3, 0, .05); S.mixV = 0; }
  $('#next').textContent = { sift: 'Add water', water: 'Whisk', whisk: 'Pour', pour: 'Finish', top: 'Serve' }[s] || 'Next';
  tray(); ticket(); panel(); hint({ sift: 'Shake the sieve side to side', water: 'Hold the kettle to pour', whisk: 'Whisk fast, in a zigzag', pour: 'Hold to pour, tap for ice', top: 'Tap a finish' }[s]);
}
let hintT; function hint(t) { const h = $('#hint'); clearTimeout(hintT); if (!t) { h.classList.remove('show'); return; } hintT = setTimeout(() => { h.textContent = t; h.classList.add('show'); }, 500); }

const has = k => k === 'foam' ? gl.foamT > .6 : k === 'dust' ? gl.dust.length > 60 : gl.bits.children.some(b => b.userData.k === k);
function ticket() {
  const o = cur(), i = SEQ.indexOf(S.stage), li = (a, b, ok) => `<li class="${ok ? 'ok' : ''}"><span>${a}</span><span>${b}</span></li>`; if (i < 0) return;
  const html = `<div class="top"><span>Order ${S.order + 1}</span><span>${o.free ? 'my choice' : 'iced'}</span></div><h2>${o.name}</h2>
  <h3>Matcha</h3><ol>${li('Sifted matcha', POWDER + ' g', i > 0 || tea.grams > POWDER * .9)}${li('Water, 80°C', WATER + ' ml', i > 1 || tea.ml > WATER * .9)}${li('Whisked', 'till foamy', i > 2 || tea.foam >= 1)}</ol>
  <h3>In the glass</h3><ol>${o.free ? li('Whatever I want', '', gl.vol > 120) : (o.fruit ? li(FRUIT[o.fruit][0] + ' purée', PUREE + ' ml', gl.ml.fruit > PUREE * .88) : '') + li('Ice', CUBES + ' cubes', gl.ice.length >= CUBES) + li(MILK[o.milk][0], POUR + ' ml', gl.ml.milk > POUR * .88) + li('Matcha', 'all of it', gl.ml.tea > TEA * .88)}</ol>
  ${o.free ? '' : `<h3>On top</h3><ol>${o.top.map(k => li(TOP[k], { foam: 'a thick layer', berry: 'on the rim', cubes: 'five cubes', berries: 'a handful', dust: 'a pinch' }[k], has(k))).join('')}</ol>`}`;
  if (html !== S.tk) { const was = new Set([...document.querySelectorAll('#tk li.ok')].map(l => l.firstChild.textContent)); $('#tk').innerHTML = S.tk = html; for (const l of document.querySelectorAll('#tk li.ok')) if (was.has(l.firstChild.textContent)) l.classList.add('old'); }
}
function meterBar(name, v, target, unit, max, dp = 0) { const a = target * .9 / max, b = Math.min(1, target * 1.1 / max), q = v / target; return `<div class="row"><span>${name}</span><span>${v.toFixed(dp)} / ${target} ${unit}</span></div><div class="bar ${q > 1.1 ? 'over' : q >= .9 ? 'good' : ''}"><i class="z" style="left:${a * 100}%;width:${(b - a) * 100}%"></i><i class="f" style="width:${clamp(v / max) * 100}%"></i></div>`; }
const dots = (name, n, of) => `<div class="row"><span>${name}</span><span>${n} / ${of}</span></div><div class="dots">${Array.from({ length: of }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</div>`;
function panel() {
  const i = SEQ.indexOf(S.stage); if (i < 0) return; const p = [0, 1, 1, 2, 3][i], o = cur();
  const s = ['Sift', 'Whisk', 'Pour', 'Top'].map((n, k) => `<li class="${k === p ? 'on' : k < p ? 'was' : ''}">${n}</li>`).join(''); if (S.sh !== s) $('#steps').innerHTML = S.sh = s; let h = '', ok = false;
  if (S.stage === 'sift') { const g = Math.min(POWDER, tea.grams); h = meterBar(S.sifted < POWDER * .98 ? 'Sifted matcha' : 'Sieve’s empty', g, POWDER, 'g', POWDER, 1); ok = S.sifted > POWDER * .97 && !tea.fall.length; }
  if (S.stage === 'water') { h = meterBar('Water, 80°C', tea.ml, WATER, 'ml', 84); ok = tea.ml > WATER * .7; }
  if (S.stage === 'whisk') { const m = tea.foam, v = S.mixV; h = `<div class="row"><span>${m >= 1 ? 'Foam all over' : v > 7.5 ? 'Easy, it’s splashing' : v > 2 ? 'That’s the speed' : 'Faster, all wrist'}</span><span>${Math.round(m * 100)}%</span></div><div class="bar ${m >= 1 ? 'good' : v > 7.5 ? 'over' : ''}"><i class="f" style="width:${m * 100}%"></i></div>`; ok = m >= 1; }
  if (S.stage === 'pour') { const l = S.last || (o.fruit ? 'fruit' : 'ice'), q = gl.ml; h = l === 'ice' ? dots('Ice', gl.ice.length, Math.max(CUBES, gl.ice.length)) : l === 'fruit' ? meterBar(FRUIT[gl.ml.fruit || !o.fruit ? gl.fruit : o.fruit][0] + ' purée', q.fruit, PUREE, 'ml', 54) : l === 'milk' ? meterBar(MILK[S.milk || o.milk || 'whole'][0], q.milk, POUR, 'ml', 165) : meterBar('Matcha', q.tea, TEA, 'ml', TEA); ok = (o.free || ((!o.fruit || q.fruit > PUREE * .6) && gl.ice.length >= CUBES && q.milk > POUR * .6)) && q.tea > TEA * .95; }
  if (S.stage === 'top') { const n = o.top.filter(has).length; h = o.free ? `<div class="row"><span>My Matcha</span><span>${Object.keys(TOP).filter(has).length} on top</span></div>` : dots(n === o.top.length ? 'Everything’s on' : 'Finishes', n, o.top.length); ok = o.free || n === o.top.length; }
  if (S.mh !== h) $('#meter').innerHTML = S.mh = h; if (ok !== S.ready) { S.ready = ok; if (ok) play('good'); } $('#next').classList.toggle('go', ok); $('#undo').disabled = S.stage === 'top' ? !gl.acts.length : S.stage === 'whisk' || !(S.stage === 'sift' ? S.sifted : S.stage === 'water' ? tea.ml : gl.vol + gl.ice.length);
}
const ring = `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" pathLength="100" stroke-dasharray="0 200"/></svg>`;
function tray() {
  const o = cur(), it = (k, n, want) => `<button class="it ${want && !o.free ? 'want' : ''}" data-k="${k}"><b><img class="${/berry$|^tea$/.test(k) && !FRUIT[k] ? 'ph' : ''}" src="${icons[k]}" alt="" draggable="false">${ring}</b>${n}</button>`; let h = '';
  if (S.stage === 'sift') h = '<p class="tl">Keep it over the bowl, every gram counts</p>'; if (S.stage === 'water') h = it('kettle', 'Hot water', 1); if (S.stage === 'whisk') h = '<p class="tl">Zigzag until there’s foam edge to edge</p>';
  if (S.stage === 'pour') h = Object.keys(FRUIT).map(k => it(k, FRUIT[k][0], k === o.fruit)).join('') + it('ice', 'Ice', 1) + Object.keys(MILK).map(k => it(k, MILK[k][0], k === o.milk)).join('') + it('tea', 'Matcha', 1);
  if (S.stage === 'top') h = Object.keys(TOP).map(k => it(k, TOP[k], o.top.includes(k))).join(''); if (h) $('#tray').innerHTML = `<div>${h}</div>`; marks();
}
function marks() { for (const b of document.querySelectorAll('.it')) { const k = b.dataset.k, p = k === 'kettle' ? tea.ml / WATER : FRUIT[k] ? (gl.fruit === k ? gl.ml.fruit / PUREE : 0) : MILK[k] ? (S.milk === k ? gl.ml.milk / POUR : 0) : k === 'ice' ? gl.ice.length / CUBES : k === 'tea' ? gl.ml.tea / TEA : k === 'foam' ? gl.foamT : has(k) ? 1 : 0; b.classList.toggle('ok', p >= .9); b.classList.toggle('on', S.hold === k || S.sel === k); const c = b.querySelector('circle'); c.style.opacity = p > .01 || S.sel === k ? 1 : 0; c.setAttribute('stroke-dasharray', `${(S.sel === k ? 1 : clamp(p)) * 100} 200`); } }

// ---------- input ----------
const ray = new THREE.Raycaster(), P = new THREE.Plane(UP, 0), tmp = V();
function world(e, y) { const b = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam); P.constant = -y; return ray.ray.intersectPlane(P, tmp) ? tmp.clone() : V(0, y, 0); }
$('#tray').addEventListener('pointerdown', e => {
  const b = e.target.closest('.it'); if (!b) return; wake(); const k = b.dataset.k; b.releasePointerCapture?.(e.pointerId); hint();
  if (S.stage === 'top' && k !== 'foam') { if (k === 'dust') { S.sel = S.sel === k ? null : k; play('tap'); if (S.sel) hint('Now sprinkle over the glass'); } else if (!has(k)) { gl.acts.push(gl.save()); gl.put(k, 0, .04); play('tick'); } marks(); ticket(); panel(); return; }
  if (k === 'ice') { S.last = 'ice'; if (gl.ice.length < 6) gl.addIce(); play('tick'); marks(); ticket(); panel(); return; }
  if (k === 'foam') gl.acts.push(gl.save()); S.hold = k; S.pid = e.pointerId; S.last = FRUIT[k] ? 'fruit' : MILK[k] ? 'milk' : k; if (MILK[k]) S.milk = k; marks(); panel();
});
$('#tray').addEventListener('contextmenu', e => e.preventDefault());
addEventListener('pointermove', e => { if (S.down && e.pointerId === S.pid) for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) move(q); });
function up(e) { if (e && S.pid !== undefined && e.pointerId !== S.pid) return; if (S.hold) endHold(); if (S.down) { S.down = false; if (S.stage === 'top') { marks(); ticket(); panel(); } } S.pid = undefined; }
addEventListener('pointerup', up); addEventListener('pointercancel', up);
function endHold() { S.hold = null; for (const k of ['grain', 'liquid', 'squeeze', 'stir']) loop(k, false); if (S.stage !== 'load') { marks(); ticket(); panel(); } }
cv.addEventListener('pointerdown', e => { wake(); if (S.down || S.hold) return; S.down = true; S.pid = e.pointerId; S.lx = e.clientX; if (S.stage === 'top' && S.sel) { gl.acts.push(gl.save()); hint(); } move(e); });
function move(e) {
  if (S.stage === 'done' || S.stage === 'menu') { S.vy = (e.clientX - S.lx) * .008; gl.spin.rotation.y += S.vy; S.lx = e.clientX; return; }
  if (S.stage === 'sift') { const w = world(e, 1.5); S.ptr.set(clamp(w.x, -1.5, 1.5), 0, clamp(w.z, -.8, .8)); hint(); }
  if (S.stage === 'whisk') { const w = world(e, .5), r = Math.hypot(w.x, w.z), m = .55; if (r > m) { w.x *= m / r; w.z *= m / r; } S.ptr.set(w.x, 0, w.z); hint(); }
  if (S.stage === 'top' && S.sel) { const w = world(e, GH + .1); S.ptr.set(w.x - ST.glass, 0, w.z); dustAt(S.ptr); }
}
function dustAt(w) { for (let i = 0; i < 7; i++) { const a = rr(0, 6.28), r = Math.sqrt(rnd()) * .13; gl.sprinkle(w.x + Math.cos(a) * r, w.z + Math.sin(a) * r); } if (rnd() < .5) play('sprinkle'); }

// buttons
$('#next').addEventListener('click', () => {
  if (!S.ready) { const o = cur(); hint({ sift: 'Shake out the rest first', water: 'A bit more water', whisk: 'Keep whisking', pour: o.fruit && gl.ml.fruit < PUREE * .6 ? 'Fruit goes in first' : gl.ice.length < CUBES && !o.free ? 'It needs four ice cubes' : gl.ml.milk < POUR * .6 && !o.free ? 'Milk before matcha' : 'Pour all the matcha', top: 'Check the ticket, something’s missing' }[S.stage]); play('tick'); return; }
  play('tap'); const i = SEQ.indexOf(S.stage); if (S.stage === 'top') return serve(); stage(SEQ[i + 1]);
});
$('#undo').addEventListener('click', () => { play('tap'); const o = cur(); if (S.stage === 'sift') { tea.reset(); S.sifted = 0; } if (S.stage === 'water') { tea.ml = 0; tea.shape(); tea.paint(); } if (S.stage === 'pour') { gl.reset(); if (o.milk) gl.milkC = gl.milkT = rgb(MILK[o.milk][1]); S.last = null; } if (S.stage === 'top') { const a = gl.acts.pop(); if (a) gl.back(a); } marks(); ticket(); panel(); });
$('#quit').addEventListener('click', () => { play('tap'); menu(); });
$('#mute').addEventListener('click', e => { wake(); e.currentTarget.classList.toggle('off', mute()); });
$('#full').addEventListener('click', () => { const d = document, r = d.documentElement; try { if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else Promise.resolve((r.requestFullscreen || r.webkitRequestFullscreen)?.call(r)).catch(() => {}); } catch {} });
if (!document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen) $('#full').hidden = true;

// how layered the drink still is, read straight from the fluid: matcha in the top third minus matcha in the bottom third
function layers() { const f = gl.fl, n = f.top, c = f.dye[1], m = (a, b) => { let s = 0, k = 0; for (let i = a * GW; i < b * GW; i++) { s += c[i]; k++; } return s / k; }, t = n / 3 | 0; return clamp((m(n - t, n - 1) - m(1, t)) * 1.9 + .2); }
function serve() {
  const o = cur(), near = (v, t) => clamp(1 - Math.max(0, Math.abs(v - t) / t - .08) * 2.2), q = gl.ml;
  const all = [['Sifting', clamp(1 - Math.max(0, tea.lost / POWDER - .02) * 3)], ['Whisking', clamp(.45 + .6 * S.good / (S.tot || 1))], ['Pouring', o.free ? 1 : (near(tea.ml, WATER) + near(q.milk, POUR) + (o.fruit ? near(q.fruit, PUREE) : 1)) / 3 * (!o.fruit || gl.fruit === o.fruit ? 1 : .6) * (!o.milk || S.milk === o.milk ? 1 : .7)], ['Layers', layers()]];
  const avg = all.reduce((a, b) => a + b[1], 0) / 4, n = Math.max(1, Math.min(5, Math.round(avg * 5 + .2))), low = all.reduce((a, b) => b[1] < a[1] ? b : a);
  const line = low[1] > .78 ? 'Smooth foam, clean layers, zero clumps.' : { Sifting: 'Some of that matcha is on the counter.', Whisking: 'Whisk faster for a finer foam.', Pouring: 'Watch the green zone when you pour.', Layers: 'Pour the matcha last, and slowly.' }[low[0]];
  best[S.order] = Math.max(best[S.order] || 0, n); try { localStorage.setItem('little-matcha', JSON.stringify(best)); } catch {}
  $('#rv').innerHTML = `<h2>${['', 'Drinkable', 'Getting there', 'Good matcha', 'Great matcha', 'Perfect matcha'][n]}</h2>${stars(n)}<p>${line}</p><dl>${all.map(([a, b]) => `<dt>${a}</dt><dd><i style="width:${Math.round(b * 100)}%"></i></dd>`).join('')}</dl><div class="btn"><button class="pill" id="again">New order</button><button class="pill alt" id="same">Same again</button></div>`;
  $('#again').onclick = () => { play('tap'); if (S.order < 5) S.order++; menu(); }; $('#same').onclick = () => { play('tap'); begin(); };
  gl.putStraw(); stage('done'); play('clink'); for (let i = 0; i < n; i++) setTimeout(() => play('star', i), 560 + i * 140);
}

// ---------- camera ----------
const CAM = { load: [ST.glass, 14, 6.2, .86], menu: [ST.glass, 13, 6.2, .9], sift: [0, 33, 6.9, .72], water: [0, 31, 6.9, .82], whisk: [0, 47, 6.1, .62], pour: [ST.glass, 13, 7.6, 1.16], top: [ST.glass, 30, 6.3, 1.12], done: [ST.glass, 13, 6.2, .9] };
const el = (deg, d, ty, tx) => { const a = deg * Math.PI / 180; return [V(tx, ty, 0), V(0, Math.sin(a) * d, Math.cos(a) * d)]; };
const C = { t: V(ST.glass, .8, 0), o: V(0, 2, 6), s: 0, y: 0 }; let W = 1, Hh = 1;
function size() { W = innerWidth; Hh = innerHeight; R.setPixelRatio(window.__dpr || Math.min(2, devicePixelRatio || 1)); R.setSize(W, Hh, false); cam.aspect = W / Hh; }
addEventListener('resize', size);
function camera(dt, snapTo) {
  const [x, deg, d, ty] = CAM[S.stage], [t, o] = el(deg, d, ty, x), wide = W / Hh > 1, k = snapTo ? 1 : 1 - Math.exp(-dt * 3.6), still = S.stage === 'menu' || S.stage === 'done';
  o.multiplyScalar(wide ? Math.max(1, 1.28 / (W / Hh)) : clamp(1 / (W / Hh), 1, 2) * .92); if (still) o.x += Math.sin(S.t * .25) * .22;
  C.t.lerp(t, k); C.o.lerp(o, k); const side = still ? .19 : W > 760 ? .165 : 0; C.s = lerp(C.s, wide ? side : 0, k); C.y = lerp(C.y, still ? (wide ? 0 : .2) : !wide && W > 760 ? -.09 : .065, k);
  cam.position.copy(C.t).add(C.o); cam.lookAt(C.t); cam.setViewOffset(W, Hh, -C.s * W, C.y * Hh, W, Hh); key.position.set(C.t.x - 3.4, 6.2, 3.9); key.target.position.set(C.t.x, .2, 0);
}

// ---------- pouring ----------
const pose = {}, SPEC = { kettle: { ml: 84, t: 3.3, c: '#dfe9e6', r: .016, a: .62 }, tea: { c: '#86a83c', r: .026, a: 1.12 }, foamjug: {} };
function pour(dt) {
  for (const k in tools) {
    const g = tools[k], id = k === 'foamjug' ? 'foam' : k, want = S.hold === id && !(k === 'tea' && gl.ml.tea >= TEA && pose[k] < .5); pose[k] = clamp((pose[k] || 0) + (want ? dt / .42 : -dt / .34)); const u = pose[k], e = u * u * (3 - 2 * u); g.visible = u > 0; if (!u) continue;
    const inBowl = k === 'kettle', x = inBowl ? ST.tea : ST.glass, sp = SPEC[k] || {}, left = k === 'tea' ? 1 - gl.ml.tea / TEA : 1, ang = lerp(.06, k === 'tea' ? lerp(1.5, .78, left) : sp.a || 1.95, smooth(.35, 1, u)) + (u === 1 ? Math.sin(S.t * 13) * .01 : 0), l = g.userData.lip.clone().applyAxisAngle(V(0, 0, 1), ang).multiplyScalar(g.scale.x), L = inBowl ? V(.16, 1.42, 0) : V(.1, k === 'tea' ? 2.02 : 1.98, 0);
    g.rotation.set(0, 0, ang); g.position.set(x + L.x - l.x + (1 - e) * 2.1, L.y - l.y + (1 - e) * 1.1, 0);
    if (k === 'tea') { const q = g.userData.liq; q.rotation.z = -ang; q.visible = left > .03; q.position.set(-.34 * Math.sin(ang) * left - .3 * Math.sin(ang), lerp(.25, .42, left) + .2 * Math.sin(ang), 0); const s = lerp(.3, .7, left); q.scale.set(s * lerp(.8, 1, left), 1, s); }
    if (u === 1 && want) {
      if (inBowl) { if (tea.ml < 84) { tea.ml = Math.min(84, tea.ml + dt * 25); tea.stir(.16, 0, .9 * Math.sin(S.t * 9), .9 * Math.cos(S.t * 7), dt * .05); tea.hot = true; tea.shape(); flow(x + L.x, L.y, tea.y, sp.c, sp.r, dt); } loop('liquid', tea.ml < 84); }
      else if (k === 'foamjug') { const on = gl.foamT < 1; gl.foamT = Math.min(1, gl.foamT + dt / 1.5); if (on) flow(x + L.x, L.y, .1 + gl.lvl + .12, '#fdf6e8', .05, dt); loop('squeeze', on); }
      else {
        const q = FRUIT[k] ? 'fruit' : k === 'tea' ? 'tea' : 'milk', max = { fruit: 54, milk: 165, tea: TEA }[q], rate = { fruit: 24, milk: 58, tea: 25 }[q], on = gl.ml[q] < max - .01;
        if (on) { gl.pour(q, Math.min(max - gl.ml[q], dt * rate), dt, k); flow(x + L.x, L.y, .1 + gl.lvl, FRUIT[k] ? FRUIT[k][1] : k === 'tea' ? sp.c : MILK[k][1], q === 'milk' ? .03 : q === 'fruit' ? .034 : .026, dt); } loop('liquid', on, q === 'milk' ? 1 : .7);
      }
      marks(); panel(); ticket();
    }
  }
  if (S.flow > 0) S.flow -= dt; else stream.visible = false;
}
function flow(x, y0, y1, c, r, dt) { stream.visible = true; S.flow = dt * 1.5; stream.material.color.set(c); stream.material.opacity = c === SPEC.kettle.c ? .5 : .96; const h = y0 - y1; stream.position.set(x - .02, y1 + h / 2, 0); stream.scale.set(r * (1 + .1 * Math.sin(S.t * 31)), h, r * (1 + .1 * Math.cos(S.t * 27))); }

// ---------- frame ----------
function tick(dt) {
  S.t += dt; tea.tick(dt); const hit = gl.tick(dt); if (hit && S.t - (S.lh || 0) > .07) { S.lh = S.t; play(S.stage === 'pour' ? 'clink' : 'plop'); } pour(dt);
  if (S.stage === 'menu' || S.stage === 'done') { if (!S.down) { S.vy = lerp(S.vy || 0, 0, 1 - Math.exp(-dt * 3)); gl.spin.rotation.y += S.vy; } } else gl.spin.rotation.y = 0;
  if (S.pop) { S.pop = Math.max(0, S.pop - dt * 2.6); const u = 1 - S.pop; gl.g.scale.setScalar(1 + .04 * Math.sin(u * 9) * S.pop); }
  if (S.stage === 'sift') {
    S.siv = Math.max(0, S.siv - dt * 1.6); const k = 1 - Math.exp(-dt * 22), ox = S.sx, oz = S.sz; S.sx = lerp(S.sx, S.down ? S.ptr.x : S.sx, k); S.sz = lerp(S.sz, S.down ? S.ptr.z : S.sz, k); const v = Math.hypot(S.sx - ox, S.sz - oz) / dt; S.sv = lerp(S.sv, v, 1 - Math.exp(-dt * 10));
    const e = S.siv ** 2; sieve.position.set(S.sx + e * 2.2, 1.5 + e, S.sz); sieve.rotation.z = clamp(-(S.sx - ox) / dt * .012, -.06, .06);
    if (S.sv > .5 && S.sifted < POWDER) { const g = Math.min(POWDER - S.sifted, Math.min(S.sv, 5) * .5 * dt); S.sifted += g; S.owe = (S.owe || 0) + g / (POWDER / 5200); const n = Math.floor(S.owe); S.owe -= n; tea.dust(S.sx, S.sz, n); } loop('grain', S.down && S.sv > .6 && S.sifted < POWDER); sieve.userData.fill(1 - S.sifted / POWDER); panel(); if (tea.grams > POWDER * .9) ticket();
  }
  { // the whisk waits beside the bowl, then follows the finger
    const on = S.stage === 'whisk', k = 1 - Math.exp(-dt * (on ? 18 : 6)); if (on) {
      const ox = S.wx, oz = S.wz; S.wx = lerp(S.wx, S.ptr.x, k); S.wz = lerp(S.wz, S.ptr.z, k); const vx = (S.wx - ox) / dt, vz = (S.wz - oz) / dt, v = Math.hypot(vx, vz); S.mixV = lerp(S.mixV, v, 1 - Math.exp(-dt * 6)); if (v > .05) { tea.stir(S.wx, S.wz, vx, vz, dt); tea.hot = true; tea.sw += v * dt * .1; }
      const q = S.mixV, rate = q > 2 ? q > 7.5 ? .1 : .27 : q > .6 ? .07 : 0; if (S.down && tea.foam < 1) { S.tot += dt; if (q > 2 && q < 7.5) S.good += dt; } tea.foam = clamp(tea.foam + rate * dt); loop('stir', S.down && q > .6, clamp(q / 4)); whisk.position.lerp(tmp.set(S.wx, tea.y - .1, S.wz), .6); whisk.rotation.set(lerp(whisk.rotation.x, .16 + clamp(vz * .03, -.2, .2), .3), 0, lerp(whisk.rotation.z, -.12 + clamp(-vx * .03, -.2, .2), .3)); panel(); if (tea.foam >= 1) ticket();
    } else if (S.stage !== 'menu' && S.stage !== 'done') { whisk.position.set(1.62, 0, .1); whisk.rotation.set(0, .4, 0); }
  }
  if (S.stage === 'top' && S.down && S.sel === 'dust' && rnd() < dt * 24) dustAt(S.ptr); camera(dt);
}
const draw = () => { R.setClearColor('#1B1716', 1); R.render(scene, cam); };
let last = 0, slow = 0, frames = 0; function frame(t) {
  if (window.__film) return; const dt = Math.min(.04, (t - last) / 1000 || .016); last = t; tick(dt); draw();
  if (++frames > 40 && frames < 400) { slow = Math.max(0, slow + (dt > .03 ? 1 : -.4)); if (slow > 45 && R.getPixelRatio() > 1.25) { window.__dpr = Math.max(1.25, R.getPixelRatio() * .75); size(); slow = 0; } } requestAnimationFrame(frame);
}

const wait = () => new Promise(r => setTimeout(r, 0));
async function boot() {
  const ph = n => 'photos/' + n; [T.powder, T.berry] = await Promise.all([load(ph('powder-tex.jpg')), load(ph('berry-half.webp'))]); T.powder.wrapS = T.powder.wrapT = THREE.MirroredRepeatWrapping;
  await Promise.race([Promise.all(['16px "Instrument Serif"', 'italic 16px "Instrument Serif"', '500 16px Inter', '600 16px Inter'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
  const powder = new THREE.MeshStandardMaterial({ map: T.powder, roughness: 1, color: '#c3cf9f' }); tea = new Tea(powder); gl = new Glass(ST.glass); whisk = K.whisk(); scene.add(whisk); sieve = K.sieve(powder); scene.add(sieve); await wait();
  tools.kettle = K.kettle(); for (const k in FRUIT) tools[k] = K.bottle(FRUIT[k][1], k, .8); for (const k in MILK) tools[k] = K.bottle(MILK[k][1], k, 1.08); tools.foamjug = K.bottle('#fdf6e8', 'foam', .8);
  { const b = tools.tea = K.teaBowl(), q = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshPhysicalMaterial({ color: '#9dbb52', roughness: .3, clearcoat: .5 })); q.position.y = .42; q.scale.setScalar(.7); b.add(q); b.userData.liq = q; b.scale.setScalar(.66); }
  for (const k in tools) tools[k].visible = false; $('#lp').textContent = 'Heating the water';
  for (const k of [...Object.keys(tools), 'ice', 'cubes', 'berries', 'foam']) { if (k !== 'foamjug' && k !== 'tea') icons[k] = sticker(k, 224).toDataURL('image/png'); await wait(); } icons.tea = ph('teabowl.webp'); icons.berry = ph('berry-half.webp'); icons.dust = ph('powder.webp');
  for (const k in tools) scene.add(tools[k]); size(); menu(true); camera(0, true); C.o.multiplyScalar(1.2); draw(); last = performance.now(); requestAnimationFrame(frame);
}
window.littleMatcha = { S, get tea() { return tea; }, get gl() { return gl; }, tick, draw, camera, stage, begin, sticker, size, cam, C, CAM, log, scene, THREE, world, SEQ, layers };
boot();
