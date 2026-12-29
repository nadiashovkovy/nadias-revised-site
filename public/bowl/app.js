import * as THREE from 'three';
import * as K from './kit.js';
import { play, loop, wake, mute, log } from './sound.js';
const { rr, rnd, clamp, lerp, smooth, FOOD, food, rIn, srand } = K;
const $ = s => document.querySelector(s), app = $('#app');
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

// ---------- orders ----------
const ORDERS = [
  { name: 'House Salmon', note: 'avocado, cucumber, masago', fish: 'salmon', top: ['avocado', 'cucumber', 'edamame', 'masago'], fin: ['mayo', 'sesame'] },
  { name: 'Spicy Tuna', note: 'seaweed, radish, nori', fish: 'tuna', top: ['seaweed', 'radish', 'cucumber', 'nori'], fin: ['mayo', 'scallion'] },
  { name: 'Mango Salmon', note: 'mango, avocado, radish', fish: 'salmon', top: ['mango', 'avocado', 'radish', 'edamame'], fin: ['sesame', 'scallion'] },
  { name: 'Garden Tofu', note: 'edamame, seaweed, ginger', fish: 'tofu', top: ['edamame', 'seaweed', 'avocado', 'ginger'], fin: ['sesame'] },
  { name: 'The Whole Counter', note: 'six toppings, two finishes', fish: 'tuna', top: ['avocado', 'mango', 'cucumber', 'seaweed', 'masago', 'ginger'], fin: ['mayo', 'sesame'] },
  { name: 'My Bowl', note: 'no ticket, use anything', fish: 'salmon', top: [], fin: [], free: true }
];
const RICE = 180, SOY = 30, OIL = 10, TOPS = ['avocado', 'cucumber', 'edamame', 'mango', 'radish', 'seaweed', 'ginger', 'masago', 'nori', 'mayo', 'scallion', 'sesame'];
let best = {}; try { best = JSON.parse(localStorage.getItem('little-bowl') || '{}'); } catch {}

// ---------- scene ----------
const cv = $('#gl');
const R = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, powerPreference: 'high-performance' });
R.toneMapping = THREE.NeutralToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 1, .1, 60);
const env = K.envMap(R); scene.environment = env; scene.environmentIntensity = .62;
const key = new THREE.DirectionalLight('#fff2e4', 3); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 14 }); key.shadow.bias = -.0006; key.shadow.normalBias = .012; key.shadow.radius = 5;
scene.add(key, key.target, new THREE.HemisphereLight('#fff6ec', '#5b4436', .6));
const ST = { rice: 0, cut: -5, mix: 5 };

const heightfield = () => {
  const N = 112, h = new Float32Array(N * N), at = (x, z) => { const i = clamp(Math.round((x + 1) / 2 * (N - 1)), 0, N - 1), j = clamp(Math.round((z + 1) / 2 * (N - 1)), 0, N - 1); return j * N + i; };
  const each = (x, z, r, f) => { const a = 2 / (N - 1), i0 = Math.max(0, Math.floor((x - r + 1) / a)), i1 = Math.min(N - 1, Math.ceil((x + r + 1) / a)), j0 = Math.max(0, Math.floor((z - r + 1) / a)), j1 = Math.min(N - 1, Math.ceil((z + r + 1) / a)); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(i * a - 1 - x, j * a - 1 - z); if (d <= r) f(j * N + i, d); } };
  return { h, N, get: (x, z) => h[at(x, z)], max(x, z, r) { let m = -9, s = 0, n = 0; each(x, z, r, k => { m = Math.max(m, h[k]); s += h[k]; n++; }); return n ? [m, s / n] : [this.get(x, z), this.get(x, z)]; }, stamp(x, z, r, top) { each(x, z, r, (k, d) => { h[k] = Math.max(h[k], top - r * (1 - Math.sqrt(Math.max(0, 1 - d * d / (r * r)))) * .8); }); }, fill(f) { for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = f(i / (N - 1) * 2 - 1, j / (N - 1) * 2 - 1); } };
};

// ---------- instanced food with falling pieces ----------
const O3 = new THREE.Object3D(), Q1 = new THREE.Quaternion(), M4 = new THREE.Matrix4(), ONE = V(1, 1, 1);
class Pool {
  constructor(parent, cap = 900) { this.g = new THREE.Group(); parent.add(this.g); this.m = {}; this.cap = cap; this.fall = []; }
  mesh(k, v) {
    const id = k + v; if (this.m[id]) return this.m[id];
    const f = food(k)[v], m = new THREE.InstancedMesh(f.geo, f.mat, FOOD[k].kind === 'dust' ? 1400 : this.cap); m.count = 0; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(m.instanceMatrix.count * 3).fill(1), 3); this.g.add(m); return this.m[id] = m;
  }
  add(k, p, from, delay = 0) { // p: {v,p,q,c}
    const m = this.mesh(k, p.v), i = m.count++; const c = p.c || [1, 1, 1]; m.instanceColor.setXYZ(i, c[0], c[1], c[2]); m.instanceColor.needsUpdate = true;
    if (from) { this.fall.push({ m, i, a: from.p, qa: from.q, b: p.p, qb: p.q, t: -delay, d: .16 + .34 * Math.sqrt(Math.max(.02, from.p.y - p.p.y)), k }); M4.compose(from.p, from.q, ONE); } else M4.compose(p.p, p.q, ONE);
    m.setMatrixAt(i, M4); m.instanceMatrix.needsUpdate = true;
  }
  tick(dt) {
    let hit = 0;
    this.fall = this.fall.filter(f => {
      f.t += dt; if (f.t < 0) return true; const u = f.t / f.d; let y, s, e = Math.min(1, u);
      if (u < 1) { y = lerp(f.a.y, f.b.y, u * u); s = u; } else { const w = (u - 1) * f.d / .16; y = f.b.y + (w < 1 ? .022 * Math.sin(w * Math.PI) : 0); s = 1; if (!f.hit) { f.hit = 1; hit++; } }
      O3.position.set(lerp(f.a.x, f.b.x, s), y, lerp(f.a.z, f.b.z, s)); Q1.slerpQuaternions(f.qa, f.qb, e * e); M4.compose(O3.position, Q1, ONE); f.m.setMatrixAt(f.i, M4); f.m.instanceMatrix.needsUpdate = true;
      return u < 1 + .17 / f.d;
    }); return hit;
  }
  counts() { const c = {}; for (const k in this.m) c[k] = this.m[k].count; return c; }
  restore(c) { this.fall = []; for (const k in this.m) this.m[k].count = c[k] || 0; }
}
const qFrom = (n, yaw, tx = 0, tz = 0) => new THREE.Quaternion().setFromUnitVectors(UP, n.normalize()).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tx, yaw, tz)));
// work out where each piece of a scoop comes to rest on a height field
function settle(k, cx, cz, hf, inside) {
  const F = FOOD[k], out = [], keep = (x, z, m) => { if (!inside) return [x, z]; const r = Math.hypot(x, z), q = inside - m; return r > q ? [x * q / r, z * q / r] : [x, z]; };
  if (F.kind === 'fan') {
    const len = Math.hypot(cx, cz), tx = len > .12 ? -cz / len : 1, tz = len > .12 ? cx / len : 0, yaw = Math.atan2(-tz, tx), sg = tx < 0 ? -1 : 1;
    const base = []; for (let i = 0; i < F.n; i++) { const o = (i - (F.n - 1) / 2) * F.step, bend = len > .2 ? o * o / (2 * len) : 0; let x = cx + tx * o - (len > .12 ? cx / len : 0) * bend, z = cz + tz * o - (len > .12 ? cz / len : 0) * bend;[x, z] = keep(x, z, .13); base.push([x, z, hf.max(x, z, F.r * .55)]); }
    base.forEach(([x, z, h], i) => {
      const y = lerp(h[1], h[0], .6) + F.r * Math.sin(F.lean) * .62 + .008, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-.05, .05), yaw + rr(-.07, .07), F.lean + rr(-.05, .05), 'YXZ'));
      out.push({ v: i % F.v.length, p: V(x, y, z), q });
    });
    base.forEach(([x, z], i) => hf.stamp(x, z, F.r * .8, out[i].p.y + F.r * .42)); return out;
  }
  const hay = rr(0, 3);
  for (let i = 0; i < F.n; i++) {
    let b = null; const tries = F.n > 100 ? 4 : 9;
    for (let t = 0; t < tries; t++) { const a = rr(0, 6.283), d = Math.sqrt(rnd()) * F.s; let [x, z] = keep(cx + Math.cos(a) * d, cz + Math.sin(a) * d, F.r); const h = hf.max(x, z, F.r * .8), s = h[0] + h[1] + d * .55; if (!b || s < b.s) b = { x, z, h, s, d }; }
    const e = F.r, n = V(hf.get(b.x - e, b.z) - hf.get(b.x + e, b.z), 2.6 * e, hf.get(b.x, b.z - e) - hf.get(b.x, b.z + e));
    const y = lerp(b.h[1], b.h[0], .72) + F.r * (1 - (F.sink || 0)), t = F.tint ? 1 + rr(-F.tint, F.tint) : 1, sh = lerp(.7, 1, smooth(0, F.n * .45, i));
    const q = F.hay ? qFrom(V(n.x * .3, n.y, n.z * .3), hay + rr(-.35, .35), rr(-.2, .2), rr(-.25, .25)) : F.flat ? qFrom(n, rr(0, 6), rr(-.35, .35), rr(-.35, .35)) : qFrom(n, rr(0, 6), rr(-.3, .3), rr(-.3, .3));
    out.push({ v: i % F.v.length, p: V(b.x, y, b.z), q, c: [t * sh, sh * (F.tint ? 1 + rr(-F.tint, F.tint) * .5 : 1), t * sh] }); hf.stamp(b.x, b.z, F.r, y + F.r * .8);
  }
  return out;
}

// ---------- drizzle ----------
const mayoMat = new THREE.MeshPhysicalMaterial({ color: '#ffb48e', roughness: .25, clearcoat: .8, clearcoatRoughness: .15, emissive: '#8a4a30', emissiveIntensity: .25 });
class Line {
  constructor(parent) { this.p = []; this.m = new THREE.Mesh(new THREE.BufferGeometry(), mayoMat); this.m.castShadow = this.m.receiveShadow = true; this.m.frustumCulled = false; parent.add(this.m); }
  add(x, z, hf) { const l = this.p.at(-1); if (l && Math.hypot(l.x - x, l.z - z) < .022) return false; this.p.push(V(x, hf.max(x, z, .035)[0] + .014, z)); this.build(); return true; }
  build() {
    const n = this.p.length; if (n < 3) return; const q = this.p.map((p, i) => { let y = 0, w = 0; for (let k = -3; k <= 3; k++) { const o = this.p[clamp(i + k, 0, n - 1)], g = 4 - Math.abs(k); y += o.y * g; w += g; } return V(p.x, Math.max(y / w, p.y - .012), p.z); });
    const S = 7, pos = [], ix = [], t = V(), s = V(), b = V();
    q.forEach((p, i) => { t.subVectors(q[Math.min(n - 1, i + 1)], q[Math.max(0, i - 1)]).normalize(); s.crossVectors(t, UP).normalize(); b.crossVectors(s, t); const e = Math.min(i, n - 1 - i), r = (.017 + .005 * Math.sin(i * .55)) * Math.min(1, .15 + e * .45); for (let k = 0; k <= S; k++) { const a = k / S * 6.2832, c = Math.cos(a) * r, d = Math.sin(a) * r; pos.push(p.x + s.x * c + b.x * d, p.y + s.y * c + b.y * d, p.z + s.z * c + b.z * d); } });
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < S; k++) { const a = i * (S + 1) + k, c = a + S + 1; ix.push(a, c, a + 1, a + 1, c, c + 1); }
    this.m.geometry.dispose(); const g = this.m.geometry = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals();
  }
  drop() { this.m.geometry.dispose(); this.m.removeFromParent(); }
}

// ---------- the serving bowl ----------
const RTOP = .64, GN = 3900, AIR = 420;
const riceY = f => lerp(.13, RTOP, Math.pow(f, .75)), dome = (r, f) => (.085 * smooth(0, .5, f)) * (1 - (r / .86) ** 2);
class Bowl {
  constructor(x) {
    this.g = new THREE.Group(); this.g.position.x = x; scene.add(this.g); this.spin = new THREE.Group(); this.g.add(this.spin); this.spin.add(K.bowl());
    // the rice you see is one dense surface layer that rides up as the bowl fills, plus loose grains in the air
    const gr = K.grain(); this.gr = new THREE.InstancedMesh(gr.geo, gr.mat, GN); this.ag = new THREE.InstancedMesh(gr.geo, gr.mat, AIR); for (const m of [this.gr, this.ag]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; this.spin.add(m); }
    this.gr.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(GN * 3), 3); srand(77); this.t = [];
    for (let i = 0; i < GN; i++) { const y = rr(-.03, .02), s = lerp(.8, 1.02, smooth(-.03, .012, y)); this.t.push({ r: Math.sqrt(rnd()), a: rr(0, 6.283), y, q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-.4, .4), rr(0, 6.28), 1.5708 + rr(-.4, .4))) }); this.gr.instanceColor.setXYZ(i, s, s * .985, s * .955); }
    this.under = new THREE.Mesh(K.surf(40, 10, (u, v) => [Math.cos(-u * 6.2832) * v, 1 - v * v, Math.sin(-u * 6.2832) * v]), new THREE.MeshStandardMaterial({ color: '#cfc5b6', roughness: .9 })); this.under.receiveShadow = true; this.spin.add(this.under);
    this.hf = heightfield(); this.pool = new Pool(this.spin); this.lines = []; this.reset();
  }
  reset() { this.air = []; this.ag.count = 0; this.pool.restore({}); this.lines.forEach(l => l.drop()); this.lines = []; this.acts = []; this.spin.rotation.y = 0; this.surface(0); }
  setRice(f, from) { if (from) { this.aim = f; for (let k = 0; k < 16 && this.air.length < AIR; k++) { const a = rr(0, 6.283), r = Math.sqrt(rnd()) * (rIn(riceY(f)) - .08); this.air.push({ t: -rr(0, .05), d: rr(.3, .4), a: V(from.x + rr(-.05, .05), from.y + rr(-.03, .03), from.z + rr(-.11, .11)), b: V(Math.cos(a) * r, riceY(f), Math.sin(a) * r), q: this.t[Math.floor(rnd() * GN)].q }); } } else this.surface(f); }
  surface(f) {
    this.rice = this.aim = f; const n = this.gr.count = Math.round(GN * clamp(f * 2.6)), y = riceY(clamp(f)), R = rIn(y) - .025;
    for (let i = 0; i < n; i++) { const t = this.t[i], r = t.r * R; M4.compose(O3.position.set(Math.cos(t.a) * r, y + dome(r, f) + t.y, Math.sin(t.a) * r), t.q, ONE); this.gr.setMatrixAt(i, M4); }
    this.gr.instanceMatrix.needsUpdate = this.gr.instanceColor.needsUpdate = true; const v = this.under.visible = f > .05; if (v) { this.under.position.y = y - .034; this.under.scale.set(R, .001 + .085 * smooth(0, .5, f), R); }
  }
  level() { this.hf.fill((x, z) => { const r = Math.hypot(x, z); return riceY(clamp(this.rice)) + dome(Math.min(r, .9), this.rice) + .012; }); }
  save() { return { c: this.pool.counts(), h: this.hf.h.slice(), l: this.lines.length }; }
  load(s) { this.pool.restore(s.c); this.hf.h.set(s.h); while (this.lines.length > s.l) this.lines.pop().drop(); }
  put(k, x, z, from) { // from: transforms of the pieces in the hand
    const s = this.save(), r = Math.hypot(x, z), m = .68; if (r > m) { x *= m / r; z *= m / r; } const ps = settle(k, x, z, this.hf, rIn(.7) - .015), n = ps.length;
    ps.forEach((p, i) => this.pool.add(k, p, from && from[i], n > 60 ? i / n * .3 : i * .022)); this.acts.push({ k, x, z, s }); return n;
  }
  dust(k, x, z, h = .5) { if (Math.hypot(x, z) > .84) return; const v = Math.floor(rnd() * FOOD[k].v.length), y = this.hf.get(x, z) + (k === 'sesame' ? .006 : .012), q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(-.5, .5), rr(0, 6), rr(-.5, .5))), a = new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(0, 6), rr(0, 6), rr(0, 6))), m = this.pool.mesh(k, v); if (m.count >= 1390) return; this.pool.add(k, { v, p: V(x, y, z), q }, h ? { p: V(x + rr(-.03, .03), y + h, z), q: a } : null); }
  tick(dt) {
    if (this.aim - this.rice > 1e-4) this.surface(lerp(this.rice, this.aim, 1 - Math.exp(-dt * 7)) + 1e-5);
    if (this.air.length || this.ag.count) { this.air = this.air.filter(a => (a.t += dt) < a.d); this.air.forEach((a, i) => { const u = clamp(a.t / a.d); M4.compose(O3.position.set(lerp(a.a.x, a.b.x, u), lerp(a.a.y, a.b.y, u * u), lerp(a.a.z, a.b.z, u)), a.q, ONE); this.ag.setMatrixAt(i, M4); }); this.ag.count = this.air.length; this.ag.instanceMatrix.needsUpdate = true; }
    return this.pool.tick(dt);
  }
  // a finished bowl for the menu, laid out like the ticket
  preview(o) {
    this.reset(); this.setRice(1); this.level(); srand(o.name.length * 131 + 5);
    const l = [o.fish, ...(o.free ? ['mango', 'edamame', 'radish'] : o.top)], n = l.length; l.forEach((k, i) => { const a = 2.2 + i / n * 6.283; this.put(k, Math.cos(a) * .5, Math.sin(a) * .5); });
    for (const k of o.free ? ['sesame'] : o.fin) if (k === 'mayo') { const L = new Line(this.spin); this.lines.push(L); for (let i = 0; i < 230; i++) { const u = i / 229, x = lerp(-.62, .62, u) + .05 * Math.sin(i), z = .52 * Math.sin(u * 40) * Math.sqrt(1 - (x / .8) ** 2); L.add(x * .9 + z * .3, z, this.hf); } } else for (let i = 0; i < (k === 'sesame' ? 170 : 60); i++) { const a = rr(0, 6.28), r = Math.sqrt(rnd()) * .7; this.dust(k, Math.cos(a) * r, Math.sin(a) * r, 0); }
  }
}

// ---------- marinating bowl: small physics sim ----------
class Mix {
  constructor() {
    this.g = new THREE.Group(); this.g.position.x = ST.mix; scene.add(this.g); this.b = K.mixBowl(); this.g.add(this.b); this.R = this.b.userData.R; this.cy = this.b.userData.cy;
    this.liq = new THREE.Mesh(new THREE.CircleGeometry(1, 56), new THREE.MeshPhysicalMaterial({ color: '#3a1508', transparent: true, opacity: .9, roughness: .06, clearcoat: 1 })); this.liq.rotation.x = -Math.PI / 2; this.g.add(this.liq);
    this.oil = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 20), new THREE.MeshPhysicalMaterial({ color: '#e0a03a', transparent: true, opacity: .55, roughness: .05, clearcoat: 1, depthWrite: false }), 26); this.oil.rotation.x = -Math.PI / 2; this.liq.add(this.oil); this.oil.rotation.x = 0; this.oil.position.z = .003;
    this.spoon = K.spoon(); this.g.add(this.spoon); this.spoon.visible = false; this.sp = V(.3, .4, .2); this.cubes = [];
  }
  start(kind) {
    this.cubes.forEach(c => this.g.remove(c.m)); srand(41); const geo = K.cubeGeo(); this.mat = K.fishMat(kind); this.kind = kind;
    this.cubes = Array.from({ length: 18 }, (_, i) => { const m = new THREE.Mesh(geo, this.mat); m.castShadow = m.receiveShadow = true; m.scale.setScalar(1.12); this.g.add(m); m.quaternion.setFromEuler(new THREE.Euler(rr(0, 6), rr(0, 6), rr(0, 6))); return { m, p: V(rr(-.35, .35), 1.7 + i * .16, rr(-.3, .3)), v: V(0, 0, 0) }; });
    this.soy = this.oilA = this.mixed = this.speed = 0; this.spoon.visible = false; this.coat(0); this.level();
  }
  level() { const y = .055 + .16 * (this.soy / SOY) * .8 + .03 * this.oilA / OIL, d = this.cy - y, r = Math.sqrt(Math.max(0, this.R ** 2 - d * d)); this.liq.visible = this.soy + this.oilA > .4; this.liq.position.y = y; this.liq.scale.set(r, r, 1); this.ly = y; const n = Math.round(26 * clamp(this.oilA / OIL)); this.oil.count = n; srand(3); for (let i = 0; i < 26; i++) { const a = rr(0, 6.28) + (this.sw || 0), q = Math.sqrt(rnd()) * .85, s = rr(.02, .07) * (1 - .6 * (this.mixed || 0)); O3.position.set(Math.cos(a) * q, Math.sin(a) * q, 0); O3.quaternion.identity(); O3.scale.setScalar(s); O3.updateMatrix(); this.oil.setMatrixAt(i, O3.matrix); } O3.scale.setScalar(1); this.oil.instanceMatrix.needsUpdate = true; }
  coat(t) { const a = new THREE.Color('#fff'), b = new THREE.Color(this.kind === 'tofu' ? '#c98f55' : '#c98268'); this.mat.color.copy(a.lerp(b, t)); this.mat.roughness = lerp(this.kind === 'tofu' ? .7 : .32, .14, t); this.mat.clearcoat = lerp(this.mat.clearcoat, 1, t); }
  tick(dt, target) {
    if (!this.cubes.length) return 0; let hit = 0; const r = .108, C = V(0, this.cy, 0), H = 2, h = dt / H, sv = V(), d = V();
    if (target) { const o = this.sp.clone(); this.sp.lerp(target, 1 - Math.exp(-dt * 16)); sv.subVectors(this.sp, o).divideScalar(Math.max(dt, .001)); } this.sv = Math.hypot(sv.x, sv.z);
    for (let s = 0; s < H; s++) {
      for (const c of this.cubes) {
        c.v.y -= 9 * h; const wet = c.p.y < this.ly + .12 ? 3.2 : .7; c.v.multiplyScalar(1 - wet * h); c.p.addScaledVector(c.v, h);
        if (target) { d.set(c.p.x - this.sp.x, 0, c.p.z - this.sp.z); const l = Math.hypot(d.x, d.z); if (l < .27) { d.multiplyScalar(1 / (l + .001)); c.p.addScaledVector(d, (.27 - l) * .35); c.v.lerp(V(sv.x * .8 + d.x * .4, Math.min(1.1, this.sv * .16), sv.z * .8 + d.z * .4), .3); } const sw = (this.sp.x * sv.z - this.sp.z * sv.x); c.v.x += -c.p.z * sw * 1.6 * h; c.v.z += c.p.x * sw * 1.6 * h; }
      }
      for (let k = 0; k < 3; k++) {
        for (let i = 0; i < 18; i++) for (let j = i + 1; j < 18; j++) { const a = this.cubes[i], b = this.cubes[j]; d.subVectors(b.p, a.p); const l = d.length(); if (l < 2 * r && l > 1e-5) { d.multiplyScalar(1 / l); const e = (2 * r - l) / 2; a.p.addScaledVector(d, -e); b.p.addScaledVector(d, e); const q = V().subVectors(b.v, a.v).dot(d); if (q < 0) { if (q < -1.1) hit++; a.v.addScaledVector(d, q * .55); b.v.addScaledVector(d, -q * .55); } } }
        for (const c of this.cubes) { if (c.p.y > this.cy) { const l = Math.hypot(c.p.x, c.p.z), q = this.R - r; if (l > q) { c.p.x *= q / l; c.p.z *= q / l; } continue; } d.subVectors(c.p, C); const l = d.length(), q = this.R - r; if (l > q) { d.multiplyScalar(1 / l); c.p.copy(C).addScaledVector(d, q); const n = c.v.dot(d); if (n > 0) { if (n > 1.4) hit++; c.v.addScaledVector(d, -n * 1.12); c.v.multiplyScalar(.985); } } }
      }
    }
    for (const c of this.cubes) { d.set(c.v.z, 0, -c.v.x); const w = d.length(); if (w > .03) { Q1.setFromAxisAngle(d.multiplyScalar(1 / w), w * dt / r * .7); c.m.quaternion.premultiply(Q1); } c.m.position.copy(c.p); }
    if (target) { this.spoon.position.copy(this.sp); this.spoon.rotation.set(clamp(sv.z * .05, -.2, .2), Math.atan2(this.sp.x, this.sp.z + 1.4) * .5, clamp(-sv.x * .05, -.2, .2)); this.sw = (this.sw || 0) + this.sv * dt * .8; this.level(); }
    return hit;
  }
}

// ---------- props ----------
scene.add(K.room());
const bowl = new Bowl(0), mixb = new Mix();
const sticks = K.chopsticks(); sticks.position.set(1.5, 0, .25); sticks.rotation.y = -.16; const sc = K.contact(.5, .45); sc.scale.set(.5, 2.3, 1); sc.rotation.z = -.16; sc.position.set(1.52, .003, .25); scene.add(sticks, sc);
const brd = K.board(); brd.position.x = ST.cut; scene.add(brd); const knife = K.knife(); knife.visible = false; scene.add(knife);
let fillet = null; const guides = new THREE.Group(); guides.position.x = ST.cut; scene.add(guides);
const tools = { rice: K.pot(K.grain()), soy: null, oil: null, mayo: null };
const stream = new THREE.Mesh(new THREE.CylinderGeometry(1, .72, 1, 14, 10), new THREE.MeshPhysicalMaterial({ roughness: .08, clearcoat: 1, transparent: true, opacity: .93 })); stream.visible = false; stream.castShadow = true; scene.add(stream);
const spot = new THREE.Mesh(new THREE.RingGeometry(.262, .275, 56), new THREE.MeshBasicMaterial({ color: '#fff', transparent: true, opacity: .75, depthTest: false })); spot.rotation.x = -Math.PI / 2; spot.visible = false; spot.renderOrder = 9; bowl.g.add(spot);
const hand = new THREE.Group(); hand.visible = false; bowl.g.add(hand); const handPool = new Pool(hand, 400);
const flat = heightfield();

// ---------- icons, rendered from the same models ----------
const icons = {};
function snap(obj, size, dir = V(.25, 1, .95), zoom = 1) {
  const s = new THREE.Scene(); s.environment = env; s.environmentIntensity = .8; s.add(obj); const l = new THREE.DirectionalLight('#ffe6c8', 3); l.position.set(-3, 5, 3); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); Object.assign(l.shadow.camera, { left: -1, right: 1, top: 1, bottom: -1 }); l.shadow.normalBias = .01; s.add(l);
  obj.updateMatrixWorld(true); const b = new THREE.Box3(), t = new THREE.Box3(); obj.traverse(o => { if (!o.isMesh) return; if (o.isInstancedMesh) { o.computeBoundingBox(); t.copy(o.boundingBox).applyMatrix4(o.matrixWorld); } else t.setFromObject(o, true); if (!t.isEmpty()) b.union(t); });
  const c = b.getCenter(V()), r = b.getSize(V()).length() / 2 / zoom, k = new THREE.OrthographicCamera(-r, r, r, -r, .01, 30); k.position.copy(c).addScaledVector(dir.normalize(), 8); k.lookAt(c);
  R.setPixelRatio(1); R.setSize(size, size, false); R.setClearColor(0, 0); R.render(s, k); const q = document.createElement('canvas'); q.width = q.height = size; q.getContext('2d').drawImage(cv, 0, 0); l.shadow.map?.dispose(); return q;
}
export function sticker(k, size) {
  if (tools[k]) { const t = tools[k], o = t.parent; t.visible = true; const p = t.position.clone(), r = t.rotation.clone(); t.position.set(0, 0, 0); t.rotation.set(0, 0, k === 'rice' ? 0 : -.3); const c = snap(t, size, V(-.1, .55, 1), 1.12); t.position.copy(p); t.rotation.copy(r); t.visible = false; o ? o.add(t) : t.removeFromParent(); return c; }
  const g = new THREE.Group(), p = new Pool(g, 420); flat.fill(() => 0); srand(8);
  if (FOOD[k].kind === 'dust') for (let i = 0; i < (k === 'sesame' ? 90 : 26); i++) { const a = rr(0, 6.28), r = Math.sqrt(rnd()) * (k === 'sesame' ? .13 : .11), v = i % FOOD[k].v.length; p.add(k, { v, p: V(Math.cos(a) * r, .02 + rr(0, .05) * (1 - r * 5), Math.sin(a) * r), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(rr(0, 1), rr(0, 6), rr(0, 1))) }); }
  else settle(k, 0, 0, flat, 0).forEach(q => p.add(k, q));
  return snap(g, size, V(.2, 1, .8), 1.18);
}
const slab = k => { const b = K.block(k); return b; };

// ---------- state ----------
const S = { stage: 'load', order: 0, sel: null, down: false, ptr: V(0, 0, 0), px: 0, py: 0, hold: null, ready: false, t: 0 };
const cur = () => ORDERS[S.order], SEQ = ['rice', 'cut', 'sauce', 'mix', 'build'];
const stars = (n, big) => `<span class="st">${[0, 1, 2, 3, 4].map(i => `<svg viewBox="0 0 24 24" style="--i:${i}"><path d="M12 2.6l2.8 6 6.5.8-4.8 4.5 1.3 6.5L12 17.2 6.2 20.4l1.3-6.5L2.7 9.4l6.5-.8z" fill="${i < Math.round(n) ? '#d9809b' : 'none'}" stroke="${i < Math.round(n) ? '#b8587a' : '#1b171640'}" stroke-width="1.2" stroke-linejoin="round"/></svg>`).join('')}</span>`;

function menu() {
  stage('menu'); $('#orders').innerHTML = ORDERS.map((o, i) => `<li><button data-o="${i}" aria-pressed="${i === S.order}"><b>${o.name}</b><small>${o.note}</small>${best[i] ? stars(best[i]) : ''}</button></li>`).join('');
  bowl.preview(cur());
}
$('#orders').addEventListener('click', e => { const b = e.target.closest('[data-o]'); if (!b) return; S.order = +b.dataset.o; for (const q of document.querySelectorAll('[data-o]')) q.setAttribute('aria-pressed', q === b); play('clink'); bowl.preview(cur()); S.pop = 1; });
$('#play').addEventListener('click', () => { play('tap'); begin(); });

function begin() { bowl.pool.fall = []; Object.assign(S, { soyA: 0, cuts: [], acc: [], score: {}, sel: null, rice: 0 }); bowl.reset(); stage('rice'); }
function stage(s) {
  S.stage = s; S.down = false; S.hold = null; S.sel = null; S.ready = false; app.dataset.stage = s; endHold(); hand.visible = spot.visible = knife.visible = false; mixb.spoon.visible = s === 'mix';
  if (s === 'cut') { if (fillet) scene.remove(fillet); fillet = slab(cur().fish); fillet.position.set(ST.cut, brd.userData.top, 0); scene.add(fillet); fillet.userData.off = 1.4; S.cuts = []; S.acc = []; S.stroke = null; drawGuides(); }
  if (s === 'sauce') { mixb.start(cur().fish); }
  if (s === 'mix') { mixb.sp.set(.3, .32, .15); S.mixV = 0; }
  if (s === 'build') { bowl.surface(bowl.aim); bowl.level(); bowl.acts = []; }
  $('#next').textContent = { rice: 'Slice', cut: 'Marinate', sauce: 'Mix', mix: 'Build', build: 'Serve' }[s] || 'Next';
  tray(); ticket(); panel(); hint({ rice: 'Hold the rice to pour', cut: 'Swipe along the lines', sauce: 'Hold the soy to pour', mix: 'Stir in circles', build: 'Drag a topping into the bowl' }[s]);
}
let hintT; function hint(t) { const h = $('#hint'); clearTimeout(hintT); if (!t) { h.classList.remove('show'); return; } hintT = setTimeout(() => { h.textContent = t; h.classList.add('show'); }, 500); }

function ticket() {
  const o = cur(), i = SEQ.indexOf(S.stage), li = (a, b, ok) => `<li class="${ok ? 'ok' : ''}"><span>${a}</span><span>${b}</span></li>`; if (i < 0) return;
  const has = k => bowl.acts.some(a => a.k === k), fish = FOOD[o.fish].name;
  const html = `<div class="top"><span>Order ${S.order + 1}</span><span>${o.free ? 'chef’s choice' : 'for here'}</span></div><h2>${o.name}</h2>
  <h3>Base</h3><ol>${li('Sushi rice', RICE + ' g', i > 0)}${li(fish, '18 cubes', i > 1)}${li('Soy sauce', SOY + ' ml', S.stage === 'sauce' ? mixb.soy > SOY * .85 : i > 2)}${li('Sesame oil', OIL + ' ml', S.stage === 'sauce' ? mixb.oilA > OIL * .85 : i > 2)}</ol>
  <h3>On top</h3><ol>${o.free ? li('Whatever I want', '', bowl.acts.length > 3) : [o.fish, ...o.top].map(k => li(k === o.fish ? 'Marinated ' + fish.toLowerCase() : FOOD[k].name, 'one scoop', has(k))).join('') + o.fin.map(k => li(FOOD[k].name, k === 'mayo' ? 'zigzag' : 'a pinch', has(k))).join('')}</ol>`;
  if (html !== S.tk) { // only re-strike what changed
    const was = new Set([...document.querySelectorAll('#tk li.ok')].map(l => l.firstChild.textContent)); $('#tk').innerHTML = S.tk = html; for (const l of document.querySelectorAll('#tk li.ok')) if (was.has(l.firstChild.textContent)) l.firstChild.style.setProperty('--d', 0), l.classList.add('old');
  }
}
function meterBar(name, v, target, unit, max) { const a = target * .9 / max, b = target * 1.1 / max, q = v / target; return `<div class="row"><span>${name}</span><span>${Math.round(v)} / ${target} ${unit}</span></div><div class="bar ${q > 1.1 ? 'over' : q >= .9 ? 'good' : ''}"><i class="z" style="left:${a * 100}%;width:${(b - a) * 100}%"></i><i class="f" style="width:${clamp(v / max) * 100}%"></i></div>`; }
function panel() {
  const i = SEQ.indexOf(S.stage); if (i < 0) return; const p = [0, 1, 2, 2, 3][i];
  const s = ['Rice', 'Slice', 'Marinate', 'Build'].map((n, k) => `<li class="${k === p ? 'on' : k < p ? 'was' : ''}">${n}</li>`).join(''); if (S.sh !== s) $('#steps').innerHTML = S.sh = s;
  let h = '', ok = false; const o = cur();
  if (S.stage === 'rice') { h = meterBar('Sushi rice', S.rice, RICE, 'g', 240); ok = S.rice > RICE * .7; }
  if (S.stage === 'cut') { h = `<div class="row"><span>${FOOD[o.fish].name}</span><span>${S.cuts.length} / 7 cuts</span></div><div class="dots">${Array.from({ length: 7 }, (_, k) => `<i class="${k < S.cuts.length ? 'on' : ''}"></i>`).join('')}</div>`; ok = S.cuts.length === 7; }
  if (S.stage === 'sauce') { h = S.lastSauce === 'oil' ? meterBar('Sesame oil', mixb.oilA, OIL, 'ml', 14) : meterBar('Soy sauce', mixb.soy, SOY, 'ml', 42); ok = mixb.soy > SOY * .6 && mixb.oilA > OIL * .6; }
  if (S.stage === 'mix') { const m = mixb.mixed; h = `<div class="row"><span>${m >= 1 ? 'Glossy all over' : S.mixV > 3.4 ? 'Slow down, it’s splashing' : S.mixV > .5 ? 'That’s the speed' : 'Stir in circles'}</span><span>${Math.round(m * 100)}%</span></div><div class="bar ${m >= 1 ? 'good' : S.mixV > 3.4 ? 'over' : ''}"><i class="f" style="width:${m * 100}%"></i></div>`; ok = m >= 1; }
  if (S.stage === 'build') { const l = o.free ? [] : [o.fish, ...o.top, ...o.fin], n = l.filter(k => bowl.acts.some(a => a.k === k)).length; h = o.free ? `<div class="row"><span>My Bowl</span><span>${bowl.acts.length} on top</span></div>` : `<div class="row"><span>${n === l.length ? 'Everything’s in' : 'Toppings'}</span><span>${n} / ${l.length}</span></div><div class="dots">${l.map((_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('')}</div>`; ok = o.free ? bowl.acts.length > 2 : n === l.length; }
  if (S.mh !== h) $('#meter').innerHTML = S.mh = h;
  if (ok !== S.ready) { S.ready = ok; if (ok) play('good'); } $('#next').classList.toggle('go', ok);
  $('#undo').disabled = !({ rice: S.rice > 0, cut: S.cuts?.length, sauce: mixb.soy + mixb.oilA > 0, build: bowl.acts.length }[S.stage]);
}
const ring = p => `<svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="47" pathLength="100" stroke-dasharray="${clamp(p) * 100} 200"/></svg>`;
function tray() {
  const o = cur(), T = $('#tray'), it = (k, n, c = '') => `<button class="it ${c}" data-k="${k}"><b>${icons[k] ? `<img src="${icons[k]}" alt="" draggable="false">` : ''}${ring(0)}</b>${n}</button>`; let h = '';
  if (S.stage === 'rice') h = it('rice', 'Sushi rice', 'want'); if (S.stage === 'sauce') h = it('soy', 'Soy sauce', 'want') + it('oil', 'Sesame oil', 'want');
  if (S.stage === 'cut') h = '<p class="tl">Five cuts across, two along</p>'; if (S.stage === 'mix') h = '<p class="tl">Keep it moving until every cube shines</p>';
  if (S.stage === 'build') { const l = [o.fish, ...TOPS]; h = l.map(k => it(k, FOOD[k].name, !o.free && [o.fish, ...o.top, ...o.fin].includes(k) ? 'want' : '')).join(''); }
  if (h) T.innerHTML = `<div>${h}</div>`; marks();
}
function marks() { for (const b of document.querySelectorAll('.it')) { const k = b.dataset.k, p = k === 'rice' ? S.rice / RICE : k === 'soy' ? mixb.soy / SOY : k === 'oil' ? mixb.oilA / OIL : bowl.acts.some(a => a.k === k) ? 1 : 0; b.classList.toggle('ok', p >= .9); b.classList.toggle('on', S.hold === k || S.sel === k); b.querySelector('circle').style.opacity = p > .01 || S.sel === k ? 1 : 0; b.querySelector('circle').setAttribute('stroke-dasharray', `${(S.sel === k ? 1 : clamp(p)) * 100} 200`); } }

// ---------- input ----------
const ray = new THREE.Raycaster(), P = new THREE.Plane(UP, 0), tmp = V();
function world(e, y) { const b = cv.getBoundingClientRect(); ray.setFromCamera(new THREE.Vector2((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2), cam); P.constant = -y; return ray.ray.intersectPlane(P, tmp) ? tmp.clone() : V(0, y, 0); }
const DRAG = k => FOOD[k] && (FOOD[k].kind === 'pile' || FOOD[k].kind === 'fan');
$('#tray').addEventListener('pointerdown', e => {
  const b = e.target.closest('.it'); if (!b) return; wake(); const k = b.dataset.k; b.releasePointerCapture?.(e.pointerId);
  if (tools[k] && S.stage !== 'build') { S.hold = k; S.pid = e.pointerId; if (S.stage === 'sauce') S.lastSauce = k; hint(); marks(); return; }
  if (S.stage !== 'build') return;
  if (DRAG(k)) { S.sel = null; S.drag = k; S.pid = e.pointerId; S.moved = 0; S.x0 = e.clientX; S.y0 = e.clientY; pick(k); follow(e); } else { S.sel = S.sel === k ? null : k; play('tap'); hint(S.sel ? k === 'mayo' ? 'Now draw across the bowl' : 'Now sprinkle over the bowl' : 'Drag a topping into the bowl'); }
  marks();
});
$('#tray').addEventListener('contextmenu', e => e.preventDefault());
function pick(k) { handPool.restore({}); flat.fill(() => 0); S.hp = settle(k, 0, 0, flat, 0); S.hp.forEach(p => handPool.add(k, p)); hand.visible = true; S.hx = null; play('tick'); }
function follow(e) { const w = world(e, .75); S.target = V(w.x, 0, w.z); S.over = Math.hypot(w.x, w.z) < 1.02; }
addEventListener('pointermove', e => {
  if (S.drag && e.pointerId === S.pid) { S.moved = Math.max(S.moved, Math.hypot(e.clientX - S.x0, e.clientY - S.y0)); follow(e); return; }
  if (S.down && e.pointerId === S.pid) for (const q of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) move(q);
});
function up(e) {
  if (e && S.pid !== undefined && e.pointerId !== S.pid) return;
  if (S.drag) { const k = S.drag; S.drag = null; if (e?.type !== 'pointercancel') { if (S.over) drop(k, hand.position.x, hand.position.z); else if (S.moved < 14) { const [x, z] = free(k); hand.position.set(x, .95, z); drop(k, x, z); } } hand.visible = spot.visible = false; }
  if (S.hold) { endHold(); } if (S.down) { S.down = false; if (S.stage === 'cut') lift(); if (S.stage === 'build' && S.sel) { loop('squeeze', false); marks(); ticket(); panel(); } } S.pid = undefined;
}
addEventListener('pointerup', up); addEventListener('pointercancel', up);
function endHold() { S.hold = null; loop('grain', false); loop('liquid', false); loop('squeeze', false); loop('stir', false); marks(); if (S.stage !== 'load') { ticket(); panel(); } }
cv.addEventListener('pointerdown', e => {
  wake(); if (S.down) return; S.down = true; S.pid = e.pointerId; S.lx = e.clientX;
  if (S.stage === 'cut') S.stroke = null; if (S.stage === 'build' && S.sel) { bowl.acts.push({ k: S.sel, s: bowl.save(), x: 0, z: 0, n: 0 }); if (S.sel === 'mayo') { S.line = new Line(bowl.spin); bowl.lines.push(S.line); } hint(); }
  move(e);
});
function move(e) {
  if (S.stage === 'done' || S.stage === 'menu') { S.vy = (e.clientX - S.lx) * .008; bowl.spin.rotation.y += S.vy; S.lx = e.clientX; return; }
  if (S.stage === 'mix') { const w = world(e, .35); w.x -= ST.mix; const r = Math.hypot(w.x, w.z), m = .56; if (r > m) { w.x *= m / r; w.z *= m / r; } S.ptr.set(w.x, .3 + .22 * Math.min(1, r / m) ** 2, w.z); hint(); }
  if (S.stage === 'cut') { const w = world(e, brd.userData.top + .3); w.x -= ST.cut; cutMove(w); }
  if (S.stage === 'build' && S.sel) { const w = world(e, RTOP + .15), r = Math.hypot(w.x, w.z); S.ptr.copy(w); if (r > .82) return; if (S.sel === 'mayo') { const l = S.line.p.at(-1); if (l) { const d = Math.hypot(l.x - w.x, l.z - w.z), n = Math.ceil(d / .026), a = l.clone(); for (let i = 1; i <= n; i++) S.line.add(lerp(a.x, w.x, i / n), lerp(a.z, w.z, i / n), bowl.hf); } else S.line.add(w.x, w.z, bowl.hf); S.sq = .12; } else sprinkle(w); }
}
function sprinkle(w) { for (let i = 0; i < (S.sel === 'sesame' ? 5 : 2); i++) { const a = rr(0, 6.28), r = Math.sqrt(rnd()) * .16; bowl.dust(S.sel, w.x + Math.cos(a) * r, w.z + Math.sin(a) * r); } if (rnd() < .5) play('sprinkle'); }
function free(k) { let b = [0, 0, -9]; for (let i = 0; i < 12; i++) { const a = 2.2 + i / 12 * 6.283, x = Math.cos(a) * .5, z = Math.sin(a) * .5; let d = 9; for (const q of bowl.acts) if (DRAG(q.k)) d = Math.min(d, Math.hypot(q.x - x, q.z - z)); if (d > b[2] + .02) b = [x, z, d]; } return b; }
function drop(k, x, z) { const o = hand.position, from = S.hp.map(p => ({ p: p.p.clone().applyQuaternion(hand.quaternion).add(o), q: p.q.clone() })); const n = bowl.put(k, x, z, from); S.land = n; play('tap'); hint(); marks(); ticket(); panel(); }

// slicing
const mk = (len, x, z, along) => { const g = new THREE.Group(), n = Math.round(len / .075), m = new THREE.MeshBasicMaterial({ color: '#fffaf2', transparent: true, opacity: .92, depthTest: false }); for (let i = 0; i < n; i++) { const d = new THREE.Mesh(new THREE.PlaneGeometry(along ? .042 : .013, along ? .013 : .042), m); d.rotation.x = -Math.PI / 2; const t = (i + .5) / n * len - len / 2; d.position.set(along ? t : 0, 0, along ? 0 : t); d.renderOrder = 5; g.add(d); } g.position.set(x, brd.userData.top + .325, z); return g; };
function drawGuides() { guides.clear(); const u = fillet.userData; for (let i = 1; i < u.nx; i++) { const g = mk(u.Z + .22, i * u.s - u.X / 2, 0, false); g.userData = { ax: 'x', i }; guides.add(g); } for (let j = 1; j < u.nz; j++) { const g = mk(u.X + .22, 0, j * u.s - u.Z / 2, true); g.userData = { ax: 'z', i: j }; guides.add(g); } }
function gx(ax, i) { const u = fillet.userData, n = ax === 'x' ? u.nx : u.nz, c = S.cuts.filter(q => q.ax === ax), l = c.filter(q => q.i < i).length, r = c.filter(q => q.i > i).length; return i * u.s - n * u.s / 2 + (l - r) * .02; }
function cutMove(w) {
  if (!S.stroke) S.stroke = { a: w.clone(), done: false }; const s = S.stroke; s.b = w.clone(); const dx = w.x - s.a.x, dz = w.z - s.a.z, u = fillet.userData; knife.visible = true; S.kn = w.clone();
  if (Math.hypot(dx, dz) > .1) s.ax = Math.abs(dz) > Math.abs(dx) ? 'x' : 'z'; if (!s.ax || s.done) return;
  const c = s.ax === 'x' ? (w.x + s.a.x) / 2 : (w.z + s.a.z) / 2, len = Math.abs(s.ax === 'x' ? dz : dx); s.p = clamp(len / ((s.ax === 'x' ? u.Z : u.X) * .72)); if (s.p < 1) return;
  let b = null; for (let i = 1; i < (s.ax === 'x' ? u.nx : u.nz); i++) { if (S.cuts.some(q => q.ax === s.ax && q.i === i)) continue; const d = Math.abs(gx(s.ax, i) - c); if (!b || d < b.d) b = { i, d }; }
  if (!b || b.d > u.s * .75) return; s.done = true; S.cuts.push({ ax: s.ax, i: b.i }); S.acc.push(1 - clamp(b.d / (u.s * .6)) ** 1.5); play('slice'); S.kick = 1; hint(); panel();
}
function lift() { S.stroke = null; }

// buttons
$('#next').addEventListener('click', () => {
  if (!S.ready) { hint({ rice: 'A bit more rice first', cut: `${7 - S.cuts.length} cuts to go`, sauce: 'It needs soy and sesame oil', mix: 'Keep stirring', build: cur().free ? 'Add three things first' : 'Check the ticket, something’s missing' }[S.stage]); play('tick'); return; }
  play('tap'); const i = SEQ.indexOf(S.stage); if (S.stage === 'build') return serve(); stage(SEQ[i + 1]);
});
$('#undo').addEventListener('click', () => { play('tap'); if (S.stage === 'rice') { S.rice = 0; bowl.reset(); } if (S.stage === 'cut') { S.cuts.pop(); S.acc.pop(); } if (S.stage === 'sauce') { mixb.soy = mixb.oilA = 0; mixb.level(); } if (S.stage === 'build') { const a = bowl.acts.pop(); if (a) bowl.load(a.s); } marks(); ticket(); panel(); });
$('#quit').addEventListener('click', () => { play('tap'); menu(); });
$('#mute').addEventListener('click', e => { wake(); e.currentTarget.classList.toggle('off', mute()); });
$('#full').addEventListener('click', () => { const d = document, r = d.documentElement; try { if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d); else Promise.resolve((r.requestFullscreen || r.webkitRequestFullscreen)?.call(r)).catch(() => {}); } catch {} });
if (!document.documentElement.requestFullscreen && !document.documentElement.webkitRequestFullscreen) $('#full').hidden = true;

function serve() {
  const o = cur(), near = (v, t) => clamp(1 - Math.max(0, Math.abs(v - t) / t - .06) * 2.2), piles = bowl.acts.filter(a => DRAG(a.k));
  const rice = near(S.rice, RICE), knifeS = S.acc.reduce((a, b) => a + b, 0) / 7, mar = (near(mixb.soy, SOY) + near(mixb.oilA, OIL)) / 2;
  // plating: scoops spread around the bowl, not stacked on each other
  let close = 0; piles.forEach((a, i) => piles.slice(i + 1).forEach(b => { close += clamp(1 - Math.hypot(a.x - b.x, a.z - b.z) / .3); })); const cx = piles.reduce((s, a) => s + a.x, 0) / (piles.length || 1), cz = piles.reduce((s, a) => s + a.z, 0) / (piles.length || 1);
  const extra = o.free ? 0 : bowl.acts.filter(a => ![o.fish, ...o.top, ...o.fin].includes(a.k)).length, plate = clamp(1 - close * .22 - Math.max(0, Math.hypot(cx, cz) - .12) * 1.1 - extra * .12);
  const all = [['Rice', rice], ['Knife work', knifeS], ['Marinade', mar], ['Plating', plate]], avg = all.reduce((a, b) => a + b[1], 0) / 4, n = Math.max(1, Math.min(5, Math.round(avg * 5 + .15))); const low = all.reduce((a, b) => b[1] < a[1] ? b : a);
  const line = low[1] > .85 ? 'Every cube glossy, every topping in its place.' : { Rice: S.rice > RICE ? 'A very generous scoop of rice.' : 'Room for more rice next time.', 'Knife work': 'Slow down on the knife for even cubes.', Marinade: 'Watch the green zone on the sauces.', Plating: extra ? 'Tasty extras, but they weren’t on the ticket.' : 'Give each topping its own corner.' }[low[0]];
  best[S.order] = Math.max(best[S.order] || 0, n); try { localStorage.setItem('little-bowl', JSON.stringify(best)); } catch {}
  $('#rv').innerHTML = `<h2>${['', 'Edible', 'Getting there', 'Good bowl', 'Great bowl', 'Perfect bowl'][n]}</h2>${stars(n)}<p>${line}</p><dl>${all.map(([a, b]) => `<dt>${a}</dt><dd><i style="width:${Math.round(b * 100)}%"></i></dd>`).join('')}</dl><div class="btn"><button class="pill" id="again">New order</button><button class="pill alt" id="same">Same again</button></div>`;
  $('#again').onclick = () => { play('tap'); if (S.order < 5) S.order++; menu(); }; $('#same').onclick = () => { play('tap'); begin(); };
  stage('done'); play('clink'); for (let i = 0; i < n; i++) setTimeout(() => play('star', i), 560 + i * 140);
}

// ---------- camera ----------
const el = (deg, d, ty = .45, tx = 0) => { const a = deg * Math.PI / 180; return [V(tx, ty, 0), V(0, Math.sin(a) * d, Math.cos(a) * d)]; };
const CAM = { load: [0, 34, 5.2, .42], menu: [0, 27, 5.1, .52], rice: [0, 24, 6.7, .92], cut: [ST.cut, 60, 5.5, .22], sauce: [ST.mix, 34, 6.7, .84], mix: [ST.mix, 48, 6.1, .66], build: [0, 58, 5.9, .66], done: [0, 27, 5.2, .52] };
const C = { t: V(0, .4, 0), o: V(0, 3, 4), s: 0, y: 0 }; let W = 1, Hh = 1;
function size() { W = innerWidth; Hh = innerHeight; const dpr = window.__dpr || Math.min(2, devicePixelRatio || 1); R.setPixelRatio(dpr); R.setSize(W, Hh, false); cam.aspect = W / Hh; }
addEventListener('resize', size);
function camera(dt, snapTo) {
  const [x, deg, d, ty] = CAM[S.stage], [t, o] = el(deg, d, ty, x), wide = W / Hh > 1, k = snapTo ? 1 : 1 - Math.exp(-dt * 3.6), tall = !wide;
  const fit = wide ? Math.max(1, 1.28 / (W / Hh)) : clamp(1 / (W / Hh), 1, 2) * .92; o.multiplyScalar(fit);
  if (S.stage === 'menu' || S.stage === 'done') { o.x += Math.sin(S.t * .25) * .22; }
  C.t.lerp(t, k); C.o.lerp(o, k); const panelW = S.stage === 'menu' || S.stage === 'done' ? .19 : W > 760 ? .165 : 0; C.s = lerp(C.s, wide ? panelW : 0, k); C.y = lerp(C.y, S.stage === 'menu' || S.stage === 'done' ? (tall ? .2 : 0) : tall && W > 760 ? -.09 : .065, k);
  cam.position.copy(C.t).add(C.o); if (S.kick) { cam.position.y -= .012 * S.kick; S.kick = Math.max(0, S.kick - dt * 7); } cam.lookAt(C.t); cam.setViewOffset(W, Hh, -C.s * W, C.y * Hh, W, Hh);
  key.position.set(C.t.x - 3.4, 6.2, 3.9); key.target.position.set(C.t.x, .2, 0);
}

// ---------- pouring ----------
const pose = { rice: 0, soy: 0, oil: 0 }, LIPS = { rice: V(.12, 1.2, 0), soy: V(.2, 1.22, 0), oil: V(.2, 1.22, 0) };
function pour(dt) {
  for (const k of ['rice', 'soy', 'oil']) {
    const g = tools[k], st = k === 'rice' ? 'rice' : 'sauce', want = S.hold === k && S.stage === st ? 1 : 0; pose[k] = clamp(pose[k] + (want ? dt / .42 : -dt / .34)); const u = pose[k], e = u * u * (3 - 2 * u); g.visible = u > 0; if (!u) continue;
    const x = k === 'rice' ? 0 : ST.mix, ang = lerp(.1, k === 'rice' ? 1.32 : 1.95, smooth(.35, 1, u)) + (u === 1 ? Math.sin(S.t * 13) * .014 : 0), l = g.userData.lip.clone().applyAxisAngle(V(0, 0, 1), ang), L = LIPS[k];
    g.rotation.set(0, 0, ang); g.position.set(x + L.x - l.x + (1 - e) * 2.1, L.y - l.y + (1 - e) * 1.1, 0);
    if (u === 1 && want) {
      if (k === 'rice') { S.rice = Math.min(240, S.rice + dt * 68); bowl.setRice(clamp(S.rice / RICE * .93), V(L.x - .02, L.y - .03, 0)); loop('grain', S.rice < 240); }
      else { const q = k === 'soy' ? 'soy' : 'oilA', m = k === 'soy' ? 42 : 14; mixb[q] = Math.min(m, mixb[q] + dt * m / 3.1); mixb.level(); loop('liquid', mixb[q] < m, k === 'soy' ? 1 : .6); flow(ST.mix + L.x - .01, L.y, mixb.ly, k === 'soy' ? '#3a1508' : '#dd9a35', k === 'soy' ? .025 : .017, dt); }
      marks(); panel(); if (k !== 'rice' || S.rice > RICE * .9) ticket();
    }
  }
  if (S.flow > 0) S.flow -= dt; else stream.visible = false;
}
function flow(x, y0, y1, c, r, dt) { stream.visible = true; S.flow = dt * 1.5; stream.material.color.set(c); const h = y0 - y1; stream.position.set(x - .02, y1 + h / 2, 0); stream.scale.set(r * (1 + .1 * Math.sin(S.t * 31)), h, r * (1 + .1 * Math.cos(S.t * 27))); }

// ---------- frame ----------
function tick(dt) {
  S.t += dt; const hits = bowl.tick(dt); if (hits) play(hits > 12 ? 'thud' : 'plop'); pour(dt);
  if (S.stage === 'menu' || S.stage === 'done') { if (!S.down) { S.vy = lerp(S.vy || 0, 0, 1 - Math.exp(-dt * 3)); bowl.spin.rotation.y += S.vy + dt * .16; } } else bowl.spin.rotation.y = 0;
  if (S.pop) { S.pop = Math.max(0, S.pop - dt * 2.6); const u = 1 - S.pop; bowl.g.scale.setScalar(1 + .05 * Math.sin(u * 9) * S.pop); } 
  // rest the chopsticks nearer once the bowl is served
  const sx = 1.42; sticks.position.x += (sx - sticks.position.x) * dt * 3; sc.position.x = sticks.position.x + .02;
  if (S.stage === 'cut' && fillet) {
    const u = fillet.userData; u.off *= Math.exp(-dt * 7); fillet.position.y = brd.userData.top + u.off;
    if (u.off < .02 && !u.th) { u.th = 1; play('thud'); }
    for (const m of u.cells) { const { i, j, cx, cz } = m.userData, a = S.cuts.filter(q => q.ax === 'x'), b = S.cuts.filter(q => q.ax === 'z'), g = .04; const tx = cx + (a.filter(q => q.i <= i).length - a.filter(q => q.i > i).length) * g / 2, tz = cz + (b.filter(q => q.i <= j).length - b.filter(q => q.i > j).length) * g / 2, k = 1 - Math.exp(-dt * 14); m.position.x += (tx - m.position.x) * k; m.position.z += (tz - m.position.z) * k; }
    guides.visible = u.off < .05; for (const g of guides.children) { const c = S.cuts.some(q => q.ax === g.userData.ax && q.i === g.userData.i), t = gx(g.userData.ax, g.userData.i); g.visible = !c; g.position[g.userData.ax] += (t - g.position[g.userData.ax]) * (1 - Math.exp(-dt * 14)); }
    if (S.kn && (S.down || knife.visible)) { const ax = S.stroke?.ax || S.kax || 'x', p = S.stroke?.p || 0; S.kax = ax; const y = brd.userData.top + (S.down ? (S.stroke?.done ? .02 : lerp(.34, .1, p)) : .75), k = 1 - Math.exp(-dt * 22); S.ky = lerp(S.ky ?? .8, y, k); S.kr = lerp(S.kr ?? 0, ax === 'x' ? Math.PI / 2 : 0, k); knife.rotation.set(0, S.kr, lerp(-.12, 0, p)); const f = V(-.75, 0, 0).applyAxisAngle(UP, S.kr); knife.position.set(ST.cut + S.kn.x + f.x, S.ky, S.kn.z + f.z); if (!S.down && S.ky > .85) knife.visible = false; }
  }
  if (S.stage === 'sauce' || S.stage === 'mix') {
    const on = S.stage === 'mix'; if (on && !S.down) S.ptr.set(mixb.sp.x, mixb.sp.y, mixb.sp.z); const h = mixb.tick(Math.min(dt, .033), on ? S.ptr : null); if (h && S.t - (S.lh || 0) > .07) { S.lh = S.t; play('plop'); }
    if (on) { S.mixV = lerp(S.mixV || 0, mixb.sv, 1 - Math.exp(-dt * 7)); const g = S.mixV > .5 ? S.mixV > 3.4 ? .1 : .3 : 0; mixb.mixed = clamp(mixb.mixed + g * dt); mixb.coat(mixb.mixed); loop('stir', S.down && S.mixV > .4, clamp(S.mixV / 2)); panel(); }
  }
  if (S.drag && S.target) { const y = S.over ? .95 : 1.05; if (!S.hx) { S.hx = 1; hand.position.set(S.target.x, y, S.target.z); } const o = hand.position.clone(), k = 1 - Math.exp(-dt * 20); hand.position.lerp(tmp.set(S.target.x, y, S.target.z), k); const vx = (hand.position.x - o.x) / dt, vz = (hand.position.z - o.z) / dt; S.tz = lerp(S.tz || 0, clamp(-vx * .09, -.35, .35), .2); S.tx = lerp(S.tx || 0, clamp(vz * .09, -.35, .35), .2); hand.rotation.set(S.tx, 0, S.tz); const r = Math.hypot(hand.position.x, hand.position.z), q = r > .66 ? .66 / r : 1; spot.visible = S.over; spot.position.set(hand.position.x * q, bowl.hf.get(hand.position.x * q, hand.position.z * q) + .04, hand.position.z * q); spot.material.opacity = .55 + .25 * Math.sin(S.t * 7); }
  { const m = tools.mayo, on = S.stage === 'build' && S.sel === 'mayo' && S.down; m.visible = on; if (on) { const l = m.userData.lip.clone().applyAxisAngle(V(0, 0, 1), 2.55); m.rotation.set(-.35, 0, 2.55); const h = bowl.hf.get(S.ptr.x, S.ptr.z); l.set(0, m.userData.lip.y, 0).applyEuler(m.rotation); m.position.set(S.ptr.x - l.x, h + .17 - l.y, S.ptr.z - l.z); if (S.sq > 0) S.sq -= dt; loop('squeeze', S.sq > 0); } }
  if (S.stage === 'build' && S.down && (S.sel === 'sesame' || S.sel === 'scallion') && Math.hypot(S.ptr.x, S.ptr.z) < .82 && rnd() < dt * 20) sprinkle(S.ptr);
  camera(dt);
}
const draw = () => { R.setClearColor('#1B1716', 1); R.render(scene, cam); };
let last = 0, slow = 0, frames = 0; function frame(t) {
  if (window.__film) return; const dt = Math.min(.05, (t - last) / 1000 || .016); last = t; tick(dt); draw();
  // step the resolution down once if the device can't keep up
  if (++frames > 40 && frames < 400) { slow += dt > .03 ? 1 : -.4; slow = Math.max(0, slow); if (slow > 45 && R.getPixelRatio() > 1.25) { window.__dpr = Math.max(1.25, R.getPixelRatio() * .75); size(); slow = 0; } } requestAnimationFrame(frame);
}

const wait = () => new Promise(r => setTimeout(r, 0));
async function boot() {
  await Promise.race([Promise.all(['16px "Instrument Serif"', 'italic 16px "Instrument Serif"', '500 16px Inter', '600 16px Inter'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 2500))]).catch(() => {});
  tools.soy = K.bottle('#2a0f06', 'shoyu'); tools.oil = K.bottle('#c8811e', 'goma', .82); tools.mayo = K.bottle('#fbab84', 'spicy mayo', 1, true); for (const k in tools) { tools[k].visible = false; }
  const say = ['Washing the rice', 'Slicing cucumber', 'Pitting the avocado', 'Shelling edamame', 'Opening the nori']; let i = 0;
  for (const k of ['rice', 'soy', 'oil', 'mayo', 'salmon', 'tuna', 'tofu', ...TOPS.filter(k => k !== 'mayo')]) { $('#lp').textContent = say[Math.floor(i++ / 4) % 5]; icons[k] = sticker(k, 224).toDataURL('image/png'); await wait(); }
  for (const k in tools) scene.add(tools[k]);
  size(); menu(); camera(0, true); C.o.multiplyScalar(1.25); draw(); last = performance.now(); requestAnimationFrame(frame);
}
window.littleBowl = { S, bowl, mixb, tick, draw, camera, stage, begin, sticker, size, cam, C, CAM, log, scene, THREE, world, SEQ };
boot();
