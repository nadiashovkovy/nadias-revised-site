// Textures, food and tableware. Everything here is geometry and noise, no image files.
import * as THREE from 'three';

let seed = 7;
export const srand = s => { seed = s; };
export const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
export const rr = (a, b) => a + (b - a) * rnd();
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------- noise ----------
const H = new Float32Array(65536);
srand(11); for (let i = 0; i < 65536; i++) H[i] = rnd();
export const h2 = (x, y) => H[((x & 255) + ((y & 255) << 8)) & 65535];
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v);
}
export const fbm = (x, y, o = 4) => { let s = 0, a = .5, n = 0; for (let k = 0; k < o; k++) { s += a * noise(x, y); n += a; x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5; } return s / n; };

export const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export function tex(w, h, fn, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), d = x.createImageData(w, h);
  for (let j = 0, k = 0; j < h; j++) for (let i = 0; i < w; i++, k += 4) {
    const p = fn(i / w, j / h); d.data[k] = p[0]; d.data[k + 1] = p[1]; d.data[k + 2] = p[2]; d.data[k + 3] = 255;
  }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- geometry helpers ----------
export const col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
export function surf(nu, nv, fn) {
  const p = [], c = [], uv = [], ix = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const r = fn(i / nu, j / nv); p.push(r[0], r[1], r[2]); const k = r[3] || [1, 1, 1]; c.push(k[0], k[1], k[2]); uv.push(i / nu, j / nv);
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + 1, d = a + nu + 1, e = d + 1; ix.push(a, d, b, b, d, e); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix); g.computeVertexNormals(); return g;
}
// box with soft edges: push each vertex out from an inner box
export function softBox(w, h, d, r, n = 5, wob = 0) {
  const g = new THREE.BoxGeometry(w, h, d, n, n, n), p = g.attributes.position, nn = g.attributes.normal, v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // crowd the grid toward the edges so the bevel gets the vertices
    const e = (a, s) => Math.sign(a) * s / 2 * Math.pow(Math.abs(a) / (s / 2), .45);
    v.set(e(v.x, w), e(v.y, h), e(v.z, d));
    q.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(q); if (v.lengthSq() < 1e-9) v.fromBufferAttribute(nn, i); v.normalize(); nn.setXYZ(i, v.x, v.y, v.z);
    v.multiplyScalar(r).add(q);
    if (wob) { const m = 1 + wob * (noise(v.x * 9 + 40, v.y * 9 + v.z * 7 + 40) - .5); v.multiplyScalar(m); }
    p.setXYZ(i, v.x, v.y, v.z);
  }
  return g;
}
function disc(r, t, wave = 0) {
  const prof = [[0, t / 2], [.5, t / 2], [.8, t / 2], [.93, t / 2], [1, t * .3], [1, -t * .3], [.93, -t / 2], [.5, -t / 2], [0, -t / 2]], n = 30;
  const g = surf(n, prof.length - 1, (u, v) => {
    const [a, y] = prof[Math.round(v * (prof.length - 1))], th = -u * Math.PI * 2, x = Math.cos(th) * a * r, z = Math.sin(th) * a * r;
    return [x, y + wave * (x * x - z * z) / (r * r), z];
  });
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2.02 * r) + .5, p.getZ(i) / (2.02 * r) + .5);
  return g;
}
export function lathe(pts, seg = 72, shade) {
  const cv = new THREE.SplineCurve(pts.map(p => new THREE.Vector2(p[0], p[1]))).getPoints(pts.length * 8);
  const g = new THREE.LatheGeometry(cv, seg);
  if (shade) { const p = g.attributes.position, c = []; for (let i = 0; i < p.count; i++) { const s = shade(Math.hypot(p.getX(i), p.getZ(i)), p.getY(i)); c.push(s, s, s * .985); } g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); }
  return g;
}

// ---------- room ----------
export function envMap(renderer) {
  const s = new THREE.Scene(); s.background = new THREE.Color('#6e645b');
  const pane = (x, y, z, w, h, c, i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(i), side: 2 })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m); };
  for (const a of [0, 1]) for (const b of [0, 1]) pane(-5.2 + a * 2.1, 3.4 + b * 2.3, 4.6 + a * 1.2, 1.9, 2.1, '#fff1dd', 11);
  pane(0, 9, 0, 9, 9, '#ffe9d2', 1.5); pane(8, 3, 2, 3, 6, '#ffdcbc', 2); pane(0, -6, 0, 14, 14, '#4a3a30', .7); pane(0, 3, 9, 10, 4, '#cdbba8', .8);
  const p = new THREE.PMREMGenerator(renderer), e = p.fromScene(s, .015).texture; p.dispose(); return e;
}

