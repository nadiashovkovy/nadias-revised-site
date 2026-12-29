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
const h2 = (x, y) => H[((x & 255) + ((y & 255) << 8)) & 65535];
export function noise(x, y) {
  const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g);
  return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v);
}
export const fbm = (x, y, o = 4) => { let s = 0, a = .5, n = 0; for (let k = 0; k < o; k++) { s += a * noise(x, y); n += a; x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5; } return s / n; };

const hex = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, n >> 8 & 255, n & 255]; };
const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
function tex(w, h, fn, srgb = true) {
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
const col = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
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
export function room() {
  const g = new THREE.Group();
  const A = hex('#6a4a39'), B = hex('#33221a'), D = hex('#8d6a52');
  const wood = tex(1536, 1024, (u, v) => {
    const k = Math.floor(v * 5), f = v * 5 - k, off = k * 37.7;
    const w = fbm(u * 2.2 + off, v * 9 + off, 3), ring = .5 + .5 * Math.sin((v * 26 + w * 5.5 + off) * 6.283 * .55);
    const fine = noise(u * 26 + off, v * 460) * .55 + noise(u * 60, v * 900 + off) * .45;
    let c = mix3(B, A, .28 + .5 * ring * .8 + .3 * (fbm(u * 1.3 + off, v * 3, 2) - .4)); c = mix3(c, D, .32 * fine * ring);
    const pore = noise(u * 34 + off, v * 700) > .8 ? .8 : 1, seam = smooth(0, .012, f) * smooth(0, .012, 1 - f) * .75 + .25;
    return c.map(x => x * pore * seam * (.92 + .16 * h2(k, 9)));
  });
  wood.wrapS = THREE.MirroredRepeatWrapping; wood.repeat.set(3, 1);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(24, 6.4), new THREE.MeshPhysicalMaterial({ map: wood, roughness: .42, clearcoat: .35, clearcoatRoughness: .38, envMapIntensity: .55 }));
  top.rotation.x = -Math.PI / 2; top.position.z = 1.0; top.receiveShadow = true; g.add(top);

  // wall: plaster plus the window light, painted straight into the texture
  const W = hex('#b9a896'), L = hex('#fbeedb');
  const leaf = (x, y, cx, cy, a, l, w) => { const dx = x - cx, dy = y - cy, p = dx * Math.cos(a) + dy * Math.sin(a), q = -dx * Math.sin(a) + dy * Math.cos(a), t = p / l; if (t < 0 || t > 1) return 0; const e = w * Math.sin(Math.PI * Math.pow(t, .8)); return smooth(e + .03, e - .04, Math.abs(q)); };
  const leaves = []; srand(5); for (let i = 0; i < 17; i++) { const t = i / 16; leaves.push([4.1 - 1.5 * t, 6.5 - 2.0 * t, (i % 2 ? 2.3 : 4.2) + rr(-.3, .3), rr(.42, .66), rr(.06, .1)]); }
  const wall = tex(1024, 1024, (u, v) => { // 5 x 7 units, mirrored along the wall
    const x = u * 5, y = v * 7, sx = x + (y - 5.4) * .3; let l = 0;
    for (const c of [1.45, 2.12, 2.79]) for (const q of [4.35, 5.28]) l = Math.max(l, smooth(c - .02, c + .03, sx) * smooth(c + .6, c + .55, sx) * smooth(q - .03, q + .04, y) * smooth(q + .86, q + .78, y));
    let s = 0; for (const f of leaves) s = Math.max(s, leaf(x, y, ...f));
    l *= 1 - .75 * s; const n = fbm(u * 14, v * 20, 4), m = fbm(u * 2.4, v * 3.4, 3);
    const c = mix3(W, L, l * .9), k = .88 + .1 * n + .12 * (m - .5); return c.map(q => q * k);
  });
  wall.wrapS = THREE.MirroredRepeatWrapping; wall.repeat.set(4.8, 1);
  const wm = new THREE.Mesh(new THREE.PlaneGeometry(24, 7), new THREE.MeshStandardMaterial({ map: wall, roughness: .95, envMapIntensity: .55 }));
  wm.position.set(0, 3.45, -2.2); wm.receiveShadow = true; g.add(wm);
  const lip = new THREE.Mesh(new THREE.BoxGeometry(24, .09, .05), new THREE.MeshStandardMaterial({ color: '#b9a690', roughness: .7 })); lip.position.set(0, .045, -2.17); lip.receiveShadow = true; g.add(lip);
  return g;
}
export function contact(r, o = .55) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), q = x.createRadialGradient(64, 64, 10, 64, 64, 64);
  q.addColorStop(0, `rgba(12,5,2,${o})`); q.addColorStop(.45, `rgba(12,5,2,${o * .8})`); q.addColorStop(1, 'rgba(12,5,2,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.y = .004; return m;
}

// ---------- tableware ----------
const PO = [[.40, 0], [.43, .05], [.62, .13], [.82, .32], [.945, .58], [1, .84]];
export function rIn(y) { let k = 1; while (k < PO.length - 1 && PO[k][1] < y) k++; const a = PO[k - 1], b = PO[k]; return lerp(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1]))) - .052; }
const speck = () => tex(512, 256, (u, v) => { const n = noise(u * 190, v * 95), m = noise(u * 70 + 9, v * 35 + 4); const s = n > .945 ? .72 : m > .965 ? .8 : 1; const b = .985 + .03 * (fbm(u * 6, v * 5) - .5); return [246 * s * b, 239 * s * b, 228 * s * b]; });
export function bowl() {
  const g = new THREE.Group(), map = speck(); map.repeat.set(3, 2);
  const glaze = new THREE.MeshPhysicalMaterial({ map, vertexColors: true, roughness: .3, clearcoat: .9, clearcoatRoughness: .06 });
  const inn = []; for (const y of [.80, .58, .34, .2, .13]) inn.push([rIn(y), y]);
  const pts = [[.001, .035], [.36, .035], [.37, 0], ...PO, [.985, .875], [.96, .86], ...inn, [.3, .1], [.001, .095]];
  const m = new THREE.Mesh(lathe(pts, 96, (r, y) => r < rIn(y) + .035 && y > .08 ? lerp(.5, 1, smooth(.05, .8, y)) : lerp(.72, 1, smooth(0, .22, y))), glaze);
  m.castShadow = m.receiveShadow = true; g.add(m);
  const pink = new THREE.MeshPhysicalMaterial({ color: '#dd8fa6', roughness: .32, clearcoat: .9, clearcoatRoughness: .06, side: 2 });
  // sit the bands on the curved body, measured from the real spline
  const cv = new THREE.SplineCurve(pts.map(p => new THREE.Vector2(...p))).getPoints(pts.length * 40).filter(p => p.y > .1 && p.x > rIn(p.y) + .03);
  const rOut = y => { let b = cv[0]; for (const p of cv) if (Math.abs(p.y - y) < Math.abs(b.y - y)) b = p; return b.x; };
  const ring = (a, b) => { const p = []; for (let i = 0; i <= 10; i++) { const y = lerp(a, b, i / 10); p.push(new THREE.Vector2(rOut(y) + .004, y)); } const s = new THREE.Mesh(new THREE.LatheGeometry(p, 96), pink); s.receiveShadow = true; g.add(s); };
  ring(.6, .7); ring(.735, .75);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.972, .0215, 10, 120), pink); rim.rotation.x = Math.PI / 2; rim.position.y = .864; g.add(rim);
  g.add(contact(1.05, .8)); return g;
}
export function mixBowl() { // spherical inside, so the cubes roll properly
  const g = new THREE.Group(), R = .95, cy = 1.0, pts = [[.001, .02], [.38, .02], [.42, .0]];
  for (let a = 28; a <= 84; a += 8) pts.push([Math.sin(a * Math.PI / 180) * (R + .045), cy - Math.cos(a * Math.PI / 180) * (R + .045)]);
  pts.push([.968, .925]); for (let a = 84; a >= 0; a -= 7) pts.push([Math.max(.001, Math.sin(a * Math.PI / 180) * R), cy - Math.cos(a * Math.PI / 180) * R]);
  const m = new THREE.Mesh(lathe(pts, 96, (r, y) => r < Math.sqrt(Math.max(0, R * R - (y - cy) * (y - cy))) + .02 ? lerp(.55, 1, smooth(.05, .8, y)) : lerp(.6, 1, smooth(0, .25, y))), new THREE.MeshPhysicalMaterial({ color: '#b9c9a4', vertexColors: true, roughness: .35, clearcoat: .8, clearcoatRoughness: .1 }));
  m.castShadow = m.receiveShadow = true; g.add(m, contact(1.0, .8)); g.userData = { R, cy }; return g;
}
const woodSmall = (a, b) => tex(256, 256, (u, v) => { const n = fbm(u * 3, v * 14, 3), f = noise(u * 8, v * 180); return mix3(hex(a), hex(b), clamp(.5 + .5 * Math.sin(n * 22) * .6 + .35 * (f - .5))); });
export function chopsticks() {
  const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ color: '#3a211a', roughness: .3, clearcoat: .7 }), p = new THREE.MeshPhysicalMaterial({ color: '#d9809b', roughness: .35, clearcoat: .7 });
  for (const s of [-1, 1]) { const a = new THREE.Mesh(new THREE.CylinderGeometry(.032, .014, 2.1, 12), m), b = new THREE.Mesh(new THREE.CylinderGeometry(.0335, .031, .26, 12), p); b.position.y = .85; const q = new THREE.Group(); q.add(a, b); q.rotation.set(Math.PI / 2, 0, s * .022); q.position.set(s * .06, .04, 0); q.traverse(o => o.castShadow = true); g.add(q); }
  return g;
}
export function board() {
  const g = new THREE.Group(), map = woodSmall('#c99b6b', '#e2bd8e'); map.wrapS = map.wrapT = THREE.MirroredRepeatWrapping;
  const s = new THREE.Shape(), w = 1.45, d = .92, r = .16; s.moveTo(-w + r, -d); s.lineTo(w - r, -d); s.quadraticCurveTo(w, -d, w, -d + r); s.lineTo(w, d - r); s.quadraticCurveTo(w, d, w - r, d); s.lineTo(-w + r, d); s.quadraticCurveTo(-w, d, -w, d - r); s.lineTo(-w, -d + r); s.quadraticCurveTo(-w, -d, -w + r, -d);
  const h = new THREE.Path(); h.absarc(w - .2, 0, .075, 0, 7, false); s.holes.push(h);
  const e = new THREE.ExtrudeGeometry(s, { depth: .1, bevelEnabled: true, bevelSize: .02, bevelThickness: .02, bevelSegments: 3, curveSegments: 20 });
  const uv = e.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * .33, uv.getY(i) * .33);
  const m = new THREE.Mesh(e, new THREE.MeshStandardMaterial({ map, roughness: .62 })); m.rotation.x = -Math.PI / 2; m.position.y = .02; m.castShadow = m.receiveShadow = true; g.add(m);
  const c = contact(1.9, .6); c.scale.set(1, .68, 1); g.add(c); g.userData.top = .14; return g;
}
export function knife() {
  const g = new THREE.Group(), s = new THREE.Shape(); s.moveTo(0, .2); s.lineTo(1.25, .2); s.quadraticCurveTo(1.5, .16, 1.58, .02); s.quadraticCurveTo(1.0, -.02, 0, 0); s.closePath();
  const b = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: true, bevelThickness: .004, bevelSize: .004, bevelSegments: 1 }), new THREE.MeshStandardMaterial({ color: '#dfe2e6', metalness: 1, roughness: .22 })); b.position.z = -.006;
  const h = new THREE.Mesh(softBox(.78, .13, .085, .035, 6), new THREE.MeshPhysicalMaterial({ map: woodSmall('#2b1610', '#5a3222'), roughness: .4, clearcoat: .5 })); h.position.set(-.4, .13, 0);
  const c = new THREE.Mesh(softBox(.07, .14, .09, .02, 4), new THREE.MeshStandardMaterial({ color: '#d6a878', metalness: .9, roughness: .3 })); c.position.set(-.02, .13, 0);
  g.add(b, h, c); g.traverse(o => o.castShadow = true); return g;
}
export function spoon() {
  const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ map: woodSmall('#a8713f', '#d3a06a'), roughness: .5, side: 2 });
  const b = new THREE.Mesh(surf(24, 10, (u, v) => { const a = u * 6.283, r = v; return [Math.cos(a) * r * .15, .07 * r * r - .035 + .0 * v, Math.sin(a) * r * .19]; }), m);
  const h = new THREE.Mesh(new THREE.CapsuleGeometry(.028, 1.5, 4, 10), m); h.position.set(0, .72, -.42); h.rotation.x = -.5; g.add(b, h); g.traverse(o => o.castShadow = true); return g;
}
// things you pour from. lip = the point the stream leaves, in local space
export function pot(grain) {
  const g = new THREE.Group(), R = .43, h = .46;
  const p = [[.001, 0], [.34, 0], [.41, .05], [R, .2], [R, h], [R + .02, h + .012], [R - .02, h + .01], [R - .03, .2], [.36, .06], [.001, .04]];
  const m = new THREE.Mesh(lathe(p, 64, (r, y) => r < R - .012 && y > .03 ? lerp(.55, 1, y / h) : 1), new THREE.MeshPhysicalMaterial({ color: '#c3d1b0', vertexColors: true, roughness: .3, clearcoat: .8 }));
  const k = new THREE.Mesh(new THREE.CapsuleGeometry(.042, .55, 6, 14), new THREE.MeshStandardMaterial({ map: woodSmall('#8a5a35', '#bd8551'), roughness: .5 })); k.rotation.z = Math.PI / 2 - .12; k.position.set(R + .3, h - .06, 0);
  const fill = new THREE.Mesh(new THREE.SphereGeometry(R - .035, 28, 10, 0, 6.3, 0, 1.57), new THREE.MeshStandardMaterial({ color: '#e9e0d0', roughness: .8 })); fill.scale.y = .2; fill.position.y = h - .1;
  const n = 620, im = new THREE.InstancedMesh(grain.geo, grain.mat, n), o = new THREE.Object3D(); srand(31);
  for (let i = 0; i < n; i++) { const a = rr(0, 6.28), r = Math.sqrt(rnd()) * (R - .06); o.position.set(Math.cos(a) * r, h - .1 + .078 * Math.sqrt(1 - (r / R) ** 2) + rr(0, .012), Math.sin(a) * r); o.rotation.set(rr(-.5, .5), rr(0, 6), 1.57 + rr(-.5, .5)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); }
  g.add(m, k, fill, im); g.traverse(q => q.castShadow = true); g.userData.lip = new THREE.Vector3(-R, h, 0); return g;
}
export function bottle(liquid, label, tall = 1, squeeze = false) {
  const g = new THREE.Group(), H1 = .62 * tall;
  if (squeeze) {
    const m = new THREE.Mesh(lathe([[.001, 0], [.17, 0], [.2, .04], [.2, .5], [.17, .6], [.09, .64], [.085, .66]], 40), new THREE.MeshPhysicalMaterial({ color: liquid, roughness: .35, clearcoat: .5 }));
    const t = new THREE.Mesh(lathe([[.1, .64], [.1, .7], [.06, .74], [.028, .95], [.018, .97], [.001, .97]], 30), new THREE.MeshPhysicalMaterial({ color: '#ECE6DD', roughness: .4 }));
    g.add(m, t); g.userData.lip = new THREE.Vector3(0, .97, 0);
  } else {
    const prof = [[.001, 0], [.16, 0], [.2, .04], [.205, H1 * .62], [.17, H1 * .8], [.07, H1 * .98], [.06, H1 * 1.25], [.075, H1 * 1.27], [.075, H1 * 1.33]];
    const gl = new THREE.Mesh(lathe(prof, 40), new THREE.MeshPhysicalMaterial({ color: '#fff4e6', transparent: true, opacity: .26, roughness: .04, clearcoat: 1, side: 2, depthWrite: false, envMapIntensity: 1.6 }));
    const lq = new THREE.Mesh(lathe([[.001, .02], [.15, .02], [.185, .05], [.188, H1 * .62], [.155, H1 * .79], [.055, H1 * .97], [.045, H1 * 1.2], [.001, H1 * 1.2]], 40), new THREE.MeshPhysicalMaterial({ color: liquid, roughness: .12, clearcoat: 1 }));
    g.add(lq, gl); g.userData.lip = new THREE.Vector3(-.05, H1 * 1.33, 0);
  }
  const lb = new THREE.Mesh(new THREE.CylinderGeometry(.2085, .2085, .22, 40, 1, true), new THREE.MeshStandardMaterial({ map: labelTex(label), roughness: .8 })); lb.position.y = squeeze ? .28 : H1 * .36; lb.rotation.y = 0; g.add(lb);
  g.traverse(o => o.castShadow = !o.material?.transparent); return g;
}
function labelTex(t) {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 180; const x = c.getContext('2d'); x.fillStyle = '#ECE6DD'; x.fillRect(0, 0, 1024, 180); x.fillStyle = '#d9809b'; x.fillRect(0, 10, 1024, 7); x.fillRect(0, 163, 1024, 7);
  x.fillStyle = '#1B1716'; x.font = 'italic 92px "Instrument Serif", serif'; x.textAlign = 'center'; for (const q of [170, 512, 853]) x.fillText(t, q, 118); const k = new THREE.CanvasTexture(c); k.colorSpace = THREE.SRGBColorSpace; return k;
}

// ---------- food ----------
const O = hex('#f58a62'), OL = hex('#ffdcc8'), OD = hex('#ee7049');
const T = hex('#a51f2e'), TL = hex('#c9505a'), TD = hex('#7d1220');
const stripes = (d, w, soft) => { const f = d - Math.floor(d); return smooth(w + soft, w, Math.abs(f - .5) * 2 < 1 ? Math.abs(f - .5) : 1); };
const cubeTex = {
  salmon: () => tex(256, 256, (u, v) => { const w = fbm(u * 3, v * 3, 3), d = v * 3.1 + .55 * Math.sin(u * 2.4 + .4) + w * .5; return mix3(mix3(O, OD, fbm(u * 5 + 3, v * 5)), OL, .85 * stripes(d, .05 + .05 * noise(u * 4, v * 9), .09)); }),
  tuna: () => tex(256, 256, (u, v) => { const d = v * 4 + .4 * Math.sin(u * 2) + fbm(u * 3, v * 3) * .6; return mix3(mix3(T, TD, fbm(u * 5, v * 5)), TL, .4 * stripes(d, .02, .12)); }),
  tofu: () => tex(256, 256, (u, v) => { const e = Math.min(u, 1 - u, v, 1 - v), n = fbm(u * 9, v * 9); return mix3(hex('#f7ecd4'), hex('#d79a4c'), clamp(smooth(.2, 0, e + (n - .5) * .16) * .85 + (n - .55) * .5)); })
};
const blockTex = {
  salmon: () => tex(1024, 512, (u, v) => { const c = Math.abs(v - .5 + .03 * Math.sin(u * 5)), w = fbm(u * 5, v * 4, 3), d = u * 10.5 + c * 4.6 + w * .7; let p = mix3(mix3(O, OD, fbm(u * 7 + 3, v * 4)), OL, .85 * stripes(d, .035 + .05 * noise(u * 9, v * 5), .08)); return mix3(p, OL, .55 * smooth(.014, .002, c)); }),
  tuna: () => tex(1024, 512, (u, v) => { const d = u * 9 + v * 3 + fbm(u * 5, v * 4) * .8; return mix3(mix3(T, TD, fbm(u * 8, v * 5)), TL, .4 * stripes(d, .02, .1)); }),
  tofu: () => tex(512, 256, (u, v) => { const n = fbm(u * 30, v * 16), m = noise(u * 120, v * 60); return mix3(hex('#f9f0dc'), hex('#e9dbbd'), n * .7 + (m > .86 ? .5 : 0)); })
};
const wet = { roughness: .3, clearcoat: .75, clearcoatRoughness: .16 };
const lazy = (o, cache = {}) => k => cache[k] || (cache[k] = o[k]());
const cubeT = lazy(cubeTex), blockT = lazy(blockTex);
export const fishMat = k => new THREE.MeshPhysicalMaterial({ map: cubeT(k), ...wet, ...(k === 'tofu' ? { roughness: .7, clearcoat: .1 } : {}) });
export const CUBE = .185;
export const cubeGeo = () => softBox(CUBE, CUBE * .92, CUBE, .034, 5, .1);

// uncut block, 6 x 3 cells that meet flush until the knife separates them
export function block(kind) {
  const nx = 6, nz = 3, s = .31, h = kind === 'salmon' ? .3 : .3, X = nx * s, Z = nz * s, cells = [], g = new THREE.Group();
  const mat = new THREE.MeshPhysicalMaterial({ map: blockT(kind), ...wet, ...(kind === 'tofu' ? { roughness: .75, clearcoat: .05 } : {}) });
  const fx = (x, z, y) => {
    const a = x / (X / 2), b = z / (Z / 2); let zz = z, xx = x, yy = y;
    if (kind === 'salmon') { zz *= 1 - .2 * smooth(-.1, 1, a) ** 1.4; xx += .06 * (1 - b * b) * a; yy *= (1 - .42 * Math.abs(b) ** 3.2) * (1 - .3 * smooth(.3, 1, a)) * (1 - .35 * smooth(.88, 1, -a)); }
    else { const e = .05; yy *= 1 - .1 * smooth(1 - e, 1, Math.abs(a)) - .1 * smooth(1 - e * 2, 1, Math.abs(b)); }
    return [xx, yy, zz];
  };
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const b = new THREE.BoxGeometry(s, h, s, 8, 3, 8), p = b.attributes.position, uv = b.attributes.uv, cx = (i + .5) * s - X / 2, cz = (j + .5) * s - Z / 2;
    const nn = b.attributes.normal;
    for (let k = 0; k < p.count; k++) {
      const x = p.getX(k) + cx, y = p.getY(k) + h / 2, z = p.getZ(k) + cz, q = fx(x, z, y); p.setXYZ(k, q[0] - cx, q[1], q[2] - cz);
      if (Math.abs(nn.getY(k)) > .5) uv.setXY(k, x / X + .5, z / Z + .5); else uv.setXY(k, (Math.abs(nn.getX(k)) > .5 ? z * .9 + .2 * i : x) / X + .5 + y * .16, y / Z + .1 + j * .2);
    }
    b.computeVertexNormals();
    const m = new THREE.Mesh(b, mat); m.position.set(cx, 0, cz); m.castShadow = m.receiveShadow = true; m.userData = { i, j, cx, cz }; g.add(m); cells.push(m);
  }
  g.userData = { cells, nx, nz, s, X, Z, h }; return g;
}

const M = (o, phys) => phys ? new THREE.MeshPhysicalMaterial(o) : new THREE.MeshStandardMaterial(o);
export const grain = () => ({ geo: new THREE.CapsuleGeometry(.0175, .05, 2, 6), mat: M({ color: '#fffdf8', roughness: .4, emissive: '#8a8276', emissiveIntensity: .3 }) });

function avocado() {
  const skin = col('#3f5a22'), a = col('#a9c65a'), b = col('#efe9a6'), n = 26;
  return surf(n, 14, (u, v) => {
    const th = lerp(-1.75, 1.75, u), end = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(u * 2 - 1), 5)));
    const R = .19 * (1 + .22 * Math.max(0, Math.sin(th))), T = (.095 + .025 * Math.cos(th)) * end + .002;
    const f = v * 2 * Math.PI, sq = q => Math.sign(q) * Math.pow(Math.abs(q), .45), w = .5 + .5 * sq(Math.cos(f)), y = sq(Math.sin(f)) * .017 * (end * .8 + .2), r = R - T * (1 - w);
    const c = w > .97 ? skin : w > .8 ? a.map((q, i) => lerp(q, [.23, .4, .06][i], (w - .8) * 2.6)) : a.map((q, i) => lerp(b[i], q, w / .8 * w));
    return [Math.cos(th) * r - .11, y, Math.sin(th) * r * 1.18, c];
  });
}
function strand(k) {
  srand(90 + k * 7); const p = []; let a = rr(0, 6), x = 0, z = 0; for (let i = 0; i < 8; i++) { p.push(new THREE.Vector3(x, .03 * Math.sin(i * 1.7 + k), z)); a += rr(-1.5, 1.7); x += Math.cos(a) * .055; z += Math.sin(a) * .055; }
  const c = new THREE.Box3().setFromPoints(p).getCenter(new THREE.Vector3()); p.forEach(q => q.sub(c));
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), 28, .0085 + .003 * (k % 2), 5);
}
const petal = k => surf(44, 6, (u, v) => { const a = u * 8.4 + k, r = .025 + .1 * u, w = (v - .15) * .085 * (1 - .3 * u), rip = .02 * Math.sin(a * 5.3 + k) * v; return [Math.cos(a) * (r + rip + .045 * v * u), w + .02 * Math.sin(a * 3) * v, Math.sin(a) * (r + rip + .045 * v * u), [lerp(1, .93, v), lerp(.62, .5, v), lerp(.62, .55, v)]]; });
const cucT = () => tex(256, 256, (u, v) => {
  const x = u * 2 - 1, y = v * 2 - 1, r = Math.hypot(x, y) * 1.01, a = Math.atan2(y, x), n = fbm(u * 12, v * 12);
  let c = mix3(hex('#d9e8ae'), hex('#b4d07c'), smooth(.35, .9, r) + (n - .5) * .3);
  const seg = a / 6.283 * 3, fs = Math.abs(((seg % 1) + 1) % 1 - .5) * 2, sa = a / 6.283 * 15, sd = Math.abs(((sa % 1) + 1) % 1 - .5);
  c = mix3(c, hex('#eef4cf'), .6 * smooth(.88, 1, fs) * smooth(.6, .4, r)); const s = Math.hypot(sd * 2.4 * .42, (r - .42 - .05 * Math.sin(sa * 3)) * 1.1); c = mix3(c, hex('#f5f2d2'), .9 * smooth(.13, .08, s)); c = mix3(c, hex('#9dbb62'), .6 * smooth(.02, 0, Math.abs(s - .125)));
  const st = noise(a * 9 + 40, 3); return mix3(c, mix3(hex('#2f5a26'), hex('#6f9a48'), st), smooth(.9, .94, r));
});
const radT = () => tex(256, 256, (u, v) => { const x = u * 2 - 1, y = v * 2 - 1, r = Math.hypot(x, y), a = Math.atan2(y, x); let c = mix3(hex('#fdf8f3'), hex('#f3e3e2'), fbm(u * 10, v * 10) * .8); c = mix3(c, hex('#ecc9d0'), .5 * smooth(.6, 1, noise(a * 11 + 30, r * 2)) * r); return mix3(c, hex('#cf3f6b'), smooth(.88, .94, r)); });
const mangoT = () => tex(128, 128, (u, v) => mix3(hex('#ffbe32'), hex('#f79a1c'), fbm(u * 5, v * 12)));
const bean = () => { const g = new THREE.SphereGeometry(.062, 18, 12), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); p.setXYZ(i, x * 1.25, y * .72, z * .82 + x * x * 2.2 - .006 * Math.exp(-(y * y) * 9000)); } g.computeVertexNormals(); return g; };
const nori = k => surf(10, 1, (u, v) => [(u - .5) * .34, .05 * Math.cos((u - .5) * (1.6 + k)) - .04, (v - .5) * .03]);

// kind: pile = heap of pieces, fan = overlapping slices, line = drizzle, dust = sprinkle
export const FOOD = {
  salmon: { name: 'Salmon', kind: 'pile', n: 9, s: .2, r: .085, v: [[cubeGeo, () => fishMat('salmon')]] },
  tuna: { name: 'Tuna', kind: 'pile', n: 9, s: .2, r: .085, v: [[cubeGeo, () => fishMat('tuna')]] },
  tofu: { name: 'Tofu', kind: 'pile', n: 9, s: .2, r: .085, v: [[cubeGeo, () => fishMat('tofu')]] },
  avocado: { name: 'Avocado', kind: 'fan', n: 8, step: .068, r: .15, lean: .62, v: [[avocado, () => M({ vertexColors: true, roughness: .42, clearcoat: .3, clearcoatRoughness: .3, side: 2 }, 1)]] },
  cucumber: { name: 'Cucumber', kind: 'fan', n: 8, step: .072, r: .15, lean: .75, v: [[() => disc(.165, .024, .008), () => M({ map: cucT(), roughness: .36, clearcoat: .4 }, 1)]] },
  edamame: { name: 'Edamame', kind: 'pile', n: 26, s: .19, r: .048, tint: .16, v: [[bean, () => M({ color: '#93bf4e', roughness: .38, clearcoat: .4, clearcoatRoughness: .3 }, 1)]] },
  mango: { name: 'Mango', kind: 'pile', n: 13, s: .19, r: .066, tint: .08, v: [[() => softBox(.145, .125, .14, .04, 5, .16), () => M({ map: mangoT(), roughness: .32, clearcoat: .6, clearcoatRoughness: .2 }, 1)]] },
  radish: { name: 'Radish', kind: 'fan', n: 8, step: .066, r: .14, lean: .8, v: [[() => disc(.15, .014, .014), () => M({ map: radT(), roughness: .35, clearcoat: .5 }, 1)]] },
  seaweed: { name: 'Seaweed', kind: 'pile', n: 54, s: .16, r: .022, tint: .3, sink: .4, v: [0, 1, 2].map(k => [() => strand(k), () => M({ color: ['#4f8a34', '#6ea33c', '#2f6a35'][k], roughness: .22, clearcoat: .8 }, 1)]) },
  ginger: { name: 'Ginger', kind: 'pile', n: 5, s: .12, r: .06, flat: 1, v: [0, 2].map(k => [() => petal(k), () => M({ vertexColors: true, roughness: .4, side: 2, emissive: '#e07a86', emissiveIntensity: .34 })]) },
  masago: { name: 'Masago', kind: 'pile', n: 420, s: .14, r: .0135, tint: .12, sink: .2, v: [[() => new THREE.IcosahedronGeometry(.0165, 2), () => M({ color: '#ff6a1f', roughness: .18, emissive: '#a52a00', emissiveIntensity: .35 })]] },
  nori: { name: 'Nori', kind: 'pile', n: 26, s: .075, r: .017, hay: 1, v: [0, .8].map(k => [() => nori(k), () => M({ color: '#1d2a1c', roughness: .5, side: 2 })]) },
  mayo: { name: 'Spicy mayo', kind: 'line' },
  scallion: { name: 'Scallion', kind: 'dust', v: [[() => new THREE.LatheGeometry([[.022, -.012], [.03, -.012], [.03, .012], [.022, .012], [.022, -.012]].map(p => new THREE.Vector2(...p)), 14), () => M({ color: '#7fb24a', roughness: .4, side: 2 })]] },
  sesame: { name: 'Sesame', kind: 'dust', v: [['#f4e3bd', 1], ['#1f1a17', 2]].map(([c]) => [() => { const g = new THREE.SphereGeometry(.0145, 8, 6); g.scale(.62, .42, 1); return g; }, () => M({ color: c, roughness: .45 })]) }
};
const built = {};
export const food = k => built[k] || (built[k] = FOOD[k].v.map(([g, m]) => ({ geo: g(), mat: m() })));
