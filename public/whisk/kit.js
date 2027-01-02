// Textures, tools and tableware, all geometry and noise. Only the matcha powder and the strawberry are photos.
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
  // a creamy white counter: almost flat, with a little paper grain so the light has something to catch
  const cream = tex(512, 512, (u, v) => { const k = .985 + .03 * (fbm(u * 6, v * 6, 4) - .5) + .012 * (noise(u * 300, v * 300) - .5); return [228 * k, 229 * k, 228 * k]; });
  cream.repeat.set(6, 4);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(24, 13), new THREE.MeshStandardMaterial({ map: cream, roughness: .8, envMapIntensity: .55 }));
  top.rotation.x = -Math.PI / 2; top.position.z = 4.3; top.receiveShadow = true; g.add(top);

  // wall: plaster plus the window light, painted straight into the texture
  const W = hex('#e9e6e2'), L = hex('#ffffff');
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
  const lip = new THREE.Mesh(new THREE.BoxGeometry(24, .09, .05), new THREE.MeshStandardMaterial({ color: '#e4e2de', roughness: .7 })); lip.position.set(0, .045, -2.17); lip.receiveShadow = true; g.add(lip);
  return g;
}
export function contact(r, o = .55) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), q = x.createRadialGradient(64, 64, 10, 64, 64, 64);
  q.addColorStop(0, `rgba(12,5,2,${o})`); q.addColorStop(.45, `rgba(12,5,2,${o * .8})`); q.addColorStop(1, 'rgba(12,5,2,0)'); x.fillStyle = q; x.fillRect(0, 0, 128, 128);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2 * r, 2 * r), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  m.rotation.x = -Math.PI / 2; m.position.y = .004; return m;
}

const woodSmall = (a, b) => tex(256, 256, (u, v) => { const n = fbm(u * 3, v * 14, 3), f = noise(u * 8, v * 180); return mix3(hex(a), hex(b), clamp(.5 + .5 * Math.sin(n * 22) * .6 + .35 * (f - .5))); });
// things you pour from. lip = the point the stream leaves, in local space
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


// ---------- the tea bowl ----------
const specks = (r, g, b) => tex(512, 256, (u, v) => { const n = noise(u * 190, v * 95), m = noise(u * 70 + 9, v * 35 + 4), s = (n > .945 ? .7 : m > .965 ? .8 : 1) * (.985 + .05 * (fbm(u * 6, v * 5) - .5)); return [r * s, g * s, b * s]; });
const TB = [[.44, .07], [.66, .11], [.84, .27], [.91, .5], [.93, .74], [.945, .9]];
export const bowlR = y => { let k = 1; while (k < TB.length - 1 && TB[k][1] < y) k++; const a = TB[k - 1], b = TB[k]; return lerp(a[0], b[0], clamp((y - a[1]) / (b[1] - a[1]))) - .065; };
export function teaBowl() {
  const g = new THREE.Group(), map = specks(240, 236, 224); map.repeat.set(3, 2);
  const inn = []; for (const y of [.86, .7, .5, .32, .2]) inn.push([bowlR(y), y]);
  const pts = [[.001, .05], [.36, .05], [.38, 0], [.43, .01], ...TB, [.925, .925], [.9, .915], ...inn, [.34, .13], [.001, .12]];
  const geo = lathe(pts, 120), p = geo.attributes.position, c = [], clay = hex('#a9795a'), gl = [255, 255, 255], pool = hex('#c9d6b8'), lin = x => Math.pow(x / 255, 2.2);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), r = Math.hypot(x, z), a = Math.atan2(z, x), inside = r < bowlR(y) + .03 && y > .1;
    // the glaze stops in a wavy line above the foot and leaves bare clay
    const line = .24 + .05 * Math.sin(a * 3 + 1) + .035 * Math.sin(a * 7), t = inside ? 1 : smooth(line - .012, line + .012, y);
    let q = mix3(clay, mix3(pool, gl, inside ? smooth(.1, .5, y) : smooth(line, line + .3, y)), t); const s = inside ? lerp(.6, 1, smooth(.1, .85, y)) : lerp(.75, 1, smooth(0, .2, y));
    c.push(lin(q[0]) * s, lin(q[1]) * s, lin(q[2]) * s);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  const m = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ map, vertexColors: true, roughness: .34, clearcoat: .8, clearcoatRoughness: .1 })); m.castShadow = m.receiveShadow = true; g.add(m);
  g.userData.lip = new THREE.Vector3(-.93, .91, 0); return g;
}

// ---------- bamboo whisk ----------
const bamboo = () => woodSmall('#c2a15e', '#e6cf95');
export function whisk() {
  const g = new THREE.Group(), map = bamboo(), mat = new THREE.MeshPhysicalMaterial({ map, roughness: .5, clearcoat: .25 }), tine = new THREE.MeshStandardMaterial({ color: '#e2c988', roughness: .55 });
  const C = a => new THREE.CatmullRomCurve3(a.map(q => new THREE.Vector3(q[0], q[1], 0)));
  const ring = (pts, n, r) => { const im = new THREE.InstancedMesh(new THREE.TubeGeometry(C(pts), 22, r, 5), tine, n), o = new THREE.Object3D(); for (let i = 0; i < n; i++) { o.rotation.y = i / n * 6.2832; o.scale.set(1 + .03 * Math.sin(i * 7.3), 1, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); } im.castShadow = true; im.frustumCulled = false; g.add(im); };
  ring([[.105, .56], [.15, .46], [.235, .28], [.262, .1], [.235, .012], [.2, .016], [.196, .045]], 58, .0062);
  ring([[.07, .56], [.075, .4], [.09, .2], [.06, .05], [.03, .03]], 26, .006);
  const h = new THREE.Mesh(lathe([[.001, .54], [.108, .54], [.12, .6], [.112, .68], [.125, .71], [.113, .74], [.112, 1.16], [.104, 1.18], [.001, 1.18]], 40), mat); h.castShadow = true; g.add(h);
  const th = new THREE.MeshStandardMaterial({ color: '#2b211d', roughness: .8 }); for (const y of [.52, .545, .57]) { const t = new THREE.Mesh(new THREE.TorusGeometry(.122 - (y - .52) * .1, .012, 8, 40), th); t.rotation.x = Math.PI / 2; t.position.y = y; g.add(t); }
  return g;
}

// ---------- sieve ----------
export function sieve(powder) {
  const g = new THREE.Group(), steel = new THREE.MeshStandardMaterial({ color: '#dfe2e6', metalness: 1, roughness: .24 }), R = .58;
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 64, 11); x.fillRect(0, 0, 11, 64); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(66, 20); t.anisotropy = 8; t.colorSpace = THREE.SRGBColorSpace;
  const net = new THREE.Mesh(new THREE.SphereGeometry(R, 48, 20, 0, 6.2832, Math.PI * .5, Math.PI * .5), new THREE.MeshStandardMaterial({ color: '#cfd3d8', map: t, alphaMap: t, transparent: true, metalness: .8, roughness: .35, side: 2, depthWrite: false })); net.scale.y = .62; g.add(net);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R, .03, 12, 80), steel); rim.rotation.x = Math.PI / 2; rim.castShadow = true; g.add(rim);
  const hd = new THREE.Mesh(new THREE.CapsuleGeometry(.05, .95, 6, 14), new THREE.MeshPhysicalMaterial({ map: woodSmall('#8a5a35', '#bd8551'), roughness: .5, clearcoat: .3 })); hd.rotation.z = Math.PI / 2; hd.position.set(R + .68, .02, 0); hd.castShadow = true; g.add(hd);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.016, .016, .3, 8), steel); w.rotation.z = Math.PI / 2; w.position.set(R + .12, .02, s * .03); g.add(w); }
  const geo = surf(56, 18, (u, v) => { const a = -u * 6.2832, r = v, n = fbm(Math.cos(a) * r * 3 + 20, Math.sin(a) * r * 3 + 20, 4); return [Math.cos(a) * r, (1 - r * r) * (.5 + .9 * n), Math.sin(a) * r]; });
  planar(geo, .6); const heap = new THREE.Mesh(geo, powder); heap.castShadow = true; g.add(heap); g.userData = { heap, R };
  // how full it is, 1 to 0
  g.userData.fill = f => { const k = Math.sqrt(clamp(f)), r = .1 + .4 * k; heap.visible = f > .01; heap.scale.set(r, .24 * k + .02, r); heap.position.y = -Math.sqrt(Math.max(0, 1 - (r / R) ** 2)) * R * .62 + .01; };
  return g;
}
// lay a texture flat from above
export function planar(geo, k = 1) { const p = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) * k + .5, p.getZ(i) * k + .5); return geo; }

// ---------- kettle ----------
export function kettle() {
  const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ color: '#2a2422', roughness: .42, clearcoat: .5, clearcoatRoughness: .3 }), w = new THREE.MeshPhysicalMaterial({ map: woodSmall('#8a5a35', '#bd8551'), roughness: .5, clearcoat: .3 });
  const V = (x, y) => new THREE.Vector3(x, y, 0), add = (geo, mat) => { const q = new THREE.Mesh(geo, mat); q.castShadow = true; g.add(q); return q; };
  add(lathe([[.001, 0], [.4, 0], [.44, .04], [.42, .25], [.31, .5], [.27, .54], [.26, .56], [.14, .6], [.001, .61]], 64), m); const k = add(new THREE.SphereGeometry(.055, 20, 14), w); k.position.y = .66;
  const sp = new THREE.CatmullRomCurve3([V(-.36, .1), V(-.55, .14), V(-.62, .36), V(-.66, .58), V(-.8, .66), V(-.88, .63)]), geo = new THREE.TubeGeometry(sp, 48, .036, 12), p = geo.attributes.position; // thinner toward the tip
  for (let i = 0; i <= 48; i++) { const c = sp.getPointAt(i / 48), s = lerp(1.35, .8, i / 48); for (let j = 0; j <= 12; j++) { const q = i * 13 + j; p.setXYZ(q, c.x + (p.getX(q) - c.x) * s, c.y + (p.getY(q) - c.y) * s, p.getZ(q) * s); } } geo.computeVertexNormals(); add(geo, m);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(.3, .47), V(.52, .56), V(.68, .5), V(.7, .22)]), 40, .042, 12), w); g.userData.lip = V(-.885, .625); return g;
}

// ---------- glass, ice, fruit ----------
export const GH = 1.62, glassR = y => lerp(.415, .52, clamp(y / GH)); // inside radius of the glass
export function glass() {
  const g = new THREE.Group(), pr = []; pr.push([.001, -.1], [.37, -.1], [.43, -.07]); for (let i = 0; i <= 6; i++) pr.push([glassR(i / 6 * GH) + .03, i / 6 * GH]); pr.push([glassR(GH) + .018, GH + .016], [glassR(GH) + .004, GH]);
  for (let i = 5; i >= 1; i--) pr.push([glassR(i / 6 * GH), i / 6 * GH]); pr.push([glassR(0) - .03, .01], [.001, .0]);
  const geo = lathe(pr, 96), mk = (side, o, ord) => { const q = new THREE.Mesh(geo, new THREE.MeshPhysicalMaterial({ color: '#f4f8f6', transparent: true, opacity: o, roughness: .03, clearcoat: 1, clearcoatRoughness: .02, side, depthWrite: false, envMapIntensity: 1.5 })); q.renderOrder = ord; g.add(q); };
  mk(THREE.BackSide, .14, 1); mk(THREE.FrontSide, .13, 8);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(glassR(GH) + .016, .013, 10, 96), new THREE.MeshPhysicalMaterial({ color: '#fff', transparent: true, opacity: .55, roughness: .02, clearcoat: 1, envMapIntensity: 1.8 })); rim.rotation.x = Math.PI / 2; rim.position.y = GH + .008; rim.renderOrder = 9; g.add(rim);
  const c = contact(.72, .6); c.position.y = -.096; g.add(c); return g;
}
export const ICE = .25;
export const iceGeo = () => softBox(ICE, ICE * .94, ICE, .045, 6, .1);
export const iceMat = () => new THREE.MeshPhysicalMaterial({ color: '#eef6f6', transparent: true, opacity: .5, roughness: .08, clearcoat: 1, clearcoatRoughness: .05, envMapIntensity: 1.5, emissive: '#dfeeee', emissiveIntensity: .12 });
export const mangoBit = () => new THREE.Mesh(softBox(.15, .13, .14, .035, 5, .16), new THREE.MeshPhysicalMaterial({ map: tex(128, 128, (u, v) => mix3(hex('#ffbe32'), hex('#f79a1c'), fbm(u * 5, v * 12))), roughness: .32, clearcoat: .6, clearcoatRoughness: .2 }));
export function blueberry() {
  const g = new THREE.Group(), m = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: .55, clearcoat: .15 });
  const s = new THREE.Mesh(surf(28, 20, (u, v) => { const a = -u * 6.2832, t = v * Math.PI, d = 1 - .16 * smooth(.42, .0, t) + .05 * Math.exp(-((t - .46) ** 2) * 160) * (1 + .7 * Math.sin(a * 5)), n = fbm(u * 9, v * 7), c = mix3(hex('#3a4672'), hex('#8c9bc4'), clamp(n * 1.3 - .25) * smooth(.3, .8, t)), k = t < .4 ? .45 : 1; return [Math.cos(a) * Math.sin(t) * .088 * d, Math.cos(t) * .08 * d, Math.sin(a) * Math.sin(t) * .088 * d, c.map(q => Math.pow(q / 255, 2.2) * k)]; }), m); s.castShadow = s.receiveShadow = true; g.add(s); return g;
}
export function berrySlice(map) { // a real strawberry photo, on a slice thin enough to sit on the rim
  const g = new THREE.Group(); for (const s of [-1, 1]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(.62, .62 * 606 / 900), new THREE.MeshPhysicalMaterial({ map, alphaTest: .5, roughness: .32, clearcoat: .5, side: 2, emissiveMap: map, emissive: '#fff', emissiveIntensity: .18 })); m.position.z = s * .012; m.castShadow = true; g.add(m); } return g;
}
export function straw() { const m = new THREE.Mesh(new THREE.CylinderGeometry(.036, .036, 2.25, 20, 1, true), new THREE.MeshPhysicalMaterial({ color: '#E7A1B5', transparent: true, opacity: .62, roughness: .05, clearcoat: 1, side: 2, envMapIntensity: 1.4 })); m.castShadow = true; m.renderOrder = 3; return m; }
export function dots(seedN, n, a, b) { // bubbles for the top of the whisked tea
  const c = document.createElement('canvas'); c.width = c.height = 768; const x = c.getContext('2d'); srand(seedN);
  for (let i = 0; i < n; i++) { const r = lerp(a, b, rnd() ** 3), px = rr(0, 768), py = rr(0, 768); x.lineWidth = Math.max(.7, r * .16); x.fillStyle = 'rgba(222,236,170,.22)'; x.strokeStyle = 'rgba(244,250,214,.62)'; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); x.stroke(); x.fillStyle = 'rgba(255,255,255,.85)'; x.beginPath(); x.arc(px - r * .35, py - r * .35, Math.max(.5, r * .17), 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
