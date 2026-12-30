import * as THREE from 'three';
import { softBox, lathe, envMap, fbm, clamp, lerp, smooth, srand, rr, rnd } from './base.js';
import { engine, ROWS } from './sound.js';
const $ = s => document.querySelector(s), FILM = location.hash === '#still';
const SETS = ['rain', 'vinyl', 'piano'], C = { esp: '#1B1716', bone: '#ECE6DD', rose: '#E7A1B5', sage: '#C9D6B8' };

// ---------- stage ----------
const R = new THREE.WebGLRenderer({ canvas: $('#gl'), antialias: true, alpha: true, preserveDrawingBuffer: FILM });
R.toneMapping = THREE.ACESFilmicToneMapping; R.toneMappingExposure = 1.02; R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFSoftShadowMap;
const S = new THREE.Scene(); S.environment = envMap(R); S.environmentIntensity = .85;
const cam = new THREE.PerspectiveCamera(24, 1, 5, 140);
const lamp = new THREE.SpotLight('#fff0dc', 2500, 0, .50, .8, 2); lamp.position.set(-13, 21, 7); lamp.target.position.set(0, 0, -2); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.radius = 5; lamp.shadow.bias = -.0006; lamp.shadow.normalBias = .03; lamp.shadow.camera.near = 8; lamp.shadow.camera.far = 50; S.add(lamp, lamp.target);
const fill = new THREE.DirectionalLight('#ffe9ea', .8); fill.position.set(12, 9, -6); S.add(fill, new THREE.HemisphereLight('#ffffff', '#e8d9c8', .7));

const std = o => new THREE.MeshStandardMaterial(o), phy = o => new THREE.MeshPhysicalMaterial(o);
const mPink = phy({ color: '#e29bb0', roughness: .38, clearcoat: .5, clearcoatRoughness: .3 }), mSage = phy({ color: '#bfcfa9', roughness: .42, clearcoat: .4, clearcoatRoughness: .3 }), mGrand = phy({ color: '#1f1816', roughness: .22, clearcoat: 1, clearcoatRoughness: .08 }), mBrass = std({ color: '#e3c48c', metalness: .8, roughness: .38 }), mEsp = std({ color: '#241d1b', roughness: .55 }), mBone = std({ color: '#e9e1d5', roughness: .55 }), mRose = std({ color: C.rose, roughness: .85 });
const mesh = (g, m, p, x = 0, y = 0, z = 0, cast = true) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; p?.add(o); return o; };
const desk = mesh(new THREE.PlaneGeometry(130, 110), new THREE.ShadowMaterial({ color: '#5a3d2e', opacity: .20 }), S, 0, 0, -10, false); desk.rotation.x = -Math.PI / 2;

// ---------- the keyboard ----------
const KB = new THREE.Group(); KB.position.y = .1; S.add(KB);
const box = (w, h, d, r, n = 8) => softBox(w, h, d, r, n);
mesh(box(11.1, .95, 5.05, .28, 12), mPink, KB, 0, .48, 0); mesh(box(10.42, .2, 4.38, .09), mEsp, KB, 0, .93, 0); mesh(box(10.56, .12, 4.52, .05), mBrass, KB, 0, .92, 0);
for (const x of [-4.4, 4.4]) for (const z of [-1.9, 1.9]) mesh(new THREE.CylinderGeometry(.32, .3, .14, 20), mEsp, KB, x, -.02, z);
const capG = w => { const g = box(w - .09, .62, .91, .13, 9), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = (p.getY(i) + .31) / .62, k = 1 - .13 * t, hw = (w - .09) / 2; p.setX(i, Math.sign(p.getX(i)) * (Math.abs(p.getX(i)) - .06 * t * Math.abs(p.getX(i)) / hw)); p.setZ(i, p.getZ(i) * k - .02 * t); } g.computeVertexNormals(); return g; };
const GEO = { 1: capG(1), 2: capG(2), 2.5: capG(2.5), 5.5: capG(5.5) };
const cnv = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const NAME = { back: 'delete', enter: 'enter', space: '' };
const face = (id, col) => cnv(id.length > 1 ? 256 : 128, 128, (x, w) => { x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `500 ${id.length > 1 ? 46 : 76}px Inter, sans-serif`; x.fillText(NAME[id] ?? id, w / 2, 66); });
const disc = (id, col) => cnv(256, 256, x => { x.fillStyle = '#17120f'; x.fillRect(0, 0, 256, 256); x.translate(128, 128); x.rotate(-Math.PI / 2); for (let r = 86; r < 124; r += 4.2) { x.strokeStyle = r % 17 < 4 ? '#6b5d54' : '#453a34'; x.lineWidth = 1.3; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); } x.fillStyle = col; x.beginPath(); x.arc(0, 0, 82, 0, 7); x.fill(); x.fillStyle = C.esp; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = `500 ${id.length > 1 ? 42 : 100}px Inter, sans-serif`; x.fillText(NAME[id] ?? id, 0, 4); });
const M = {
  resin: phy({ color: '#b9d0d2', roughness: .05, transparent: true, opacity: .50, clearcoat: 1, clearcoatRoughness: .04, envMapIntensity: 1.6, depthWrite: false }), core: std({ color: '#93abb0', roughness: .35 }),
  water: phy({ color: '#a9c6d2', roughness: .02, transparent: true, opacity: .62, clearcoat: 1, envMapIntensity: 2.4 }), rim: new THREE.MeshBasicMaterial({ color: '#f1f8fa', transparent: true, depthWrite: false }),
  shell: std({ color: '#2b2320', roughness: .42 }), edge: std({ color: '#17120f', roughness: .3 }), ivory: phy({ color: '#f0e8da', roughness: .22, clearcoat: .7, clearcoatRoughness: .1 }), ebony: phy({ color: '#1b1614', roughness: .2, clearcoat: 1, clearcoatRoughness: .08 }),
};
const keys = {}, list = [], ringG = new THREE.RingGeometry(.90, 1, 40), dropG = new THREE.SphereGeometry(1, 14, 10); srand(41);
await Promise.all([document.fonts.load('500 40px Inter'), document.fonts.load('40px "Instrument Serif"'), document.fonts.load('italic 40px "Instrument Serif"')]).catch(() => { });
ROWS.forEach((row, r) => {
  let x = -5; row.forEach((id, c) => {
    const w = r < 3 ? 1 : [2, 5.5, 2.5][c], g = new THREE.Group(), v = {}; g.position.set(x + w / 2, 1.42, r - 1.5); x += w; KB.add(g);
    const flat = (t, p, ww = id.length > 1 ? 1.3 : .65) => { const o = mesh(new THREE.PlaneGeometry(ww, .65), std({ map: t, transparent: true, roughness: .5, polygonOffset: true, polygonOffsetFactor: -2 }), p, 0, .314, -.02, false); o.rotation.x = -Math.PI / 2; o.renderOrder = 3; return o; };
    for (const s of SETS) { v[s] = new THREE.Group(); g.add(v[s]); }
    const G = GEO[w]; { const q = v.rain; mesh(G, M.core, q, 0, -.12, 0).scale.set(1 - .14 / w, .62, .86); const o = mesh(G, M.resin, q); o.renderOrder = 2; flat(face(id, '#1d2b30'), q);
      for (let i = 0; i < 4 * Math.ceil(w); i++) { const a = rr(.035, .085), b = mesh(dropG, M.water, q, rr(-.5, .5) * (w - .3), .305, rr(-.36, .32), false); b.scale.set(a, a * .55, a); b.renderOrder = 4; } }
    { const q = v.vinyl; mesh(G, M.shell, q); q.disc = new THREE.Group(); q.disc.position.y = .325; q.add(q.disc); const t = std({ map: disc(id, [C.rose, C.sage, C.bone][(c + r) % 3]), roughness: .34 }); mesh(new THREE.CylinderGeometry(.385, .385, .045, 44), [M.edge, t, M.edge], q.disc); }
    { const q = v.piano, bl = r < 3 && [1, 3, 6, 8].includes(c); mesh(G, bl ? M.ebony : M.ivory, q); flat(face(id, bl ? C.bone : C.esp), q); }
    const rg = mesh(ringG, M.rim.clone(), g, 0, .33, -.02, false); rg.rotation.x = -Math.PI / 2; rg.visible = false; rg.renderOrder = 5;
    const k = { id, r, c, w, g, v, rg, set: 'rain', d: 0, p: 0, spin: 0, age: 9, flip: 9, to: 'rain', o: (r < 3 ? (2 - r) * 10 + c : [2, 12, 25][c]) }; keys[id] = k; list.push(k); g.traverse(o => { o.userData.k = k; });
  });
});
const mixOf = k => SETS[k.r === 3 ? [2, 0, 1][k.c] : (k.c + k.r * 2) % 3], show = (k, s) => { k.set = s; for (const n of SETS) k.v[n].visible = n === s; };

// ---------- rain: a cloud over the keys ----------
const cloud = new THREE.Group(); S.add(cloud); { const m = phy({ color: '#c3ced4', roughness: .95, sheen: .6, sheenColor: '#ffffff' }); srand(9); const puffs = [[0, 0, 0, 1.75], [-1.75, -.25, .2, 1.3], [1.8, -.2, .1, 1.38], [-3, -.6, 0, .85], [3.1, -.55, 0, .92], [-.9, .75, -.3, 1.2], [.95, .85, -.2, 1.3], [.1, -.35, .8, 1.25], [-2.2, -.6, .7, .8], [2.3, -.6, .7, .85], [-1.5, .55, .5, .8], [1.75, .6, .45, .82], [0, 1.25, 0, .95], [-.75, -.2, 1.15, .8], [.95, -.25, 1.15, .85], [-3.65, -.8, .1, .5], [3.8, -.78, .1, .52]];
  for (const [x, y, z, r] of puffs) { const g = new THREE.SphereGeometry(r, 48, 32), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const X = p.getX(i), Y = p.getY(i), Z = p.getZ(i), n = 1 + .30 * (fbm((X + x) * 1.9 + 40, (Y + Z * .7 + y) * 1.9 + 40, 4) - .5); p.setXYZ(i, X * n, Math.max(-.95 - y, Y * n), Z * n); } g.computeVertexNormals(); mesh(g, m, cloud, x, y, z, false); } }
const NR = 150, streaks = new THREE.InstancedMesh(new THREE.CylinderGeometry(.013, .02, 1, 5), new THREE.MeshBasicMaterial({ color: '#7f9aa6', transparent: true, opacity: .55, depthWrite: false }), NR), sR = []; S.add(streaks); streaks.frustumCulled = false; for (let i = 0; i < NR; i++) sR.push([rr(-3.7, 3.7), rnd(), rr(-1.3, 1.6), rr(.8, 1.25), rr(.35, .7)]);
const ND = 90, bits = new THREE.InstancedMesh(dropG, M.water, ND), bP = Array.from({ length: ND }, () => ({ l: 0 })); S.add(bits); bits.frustumCulled = false; let bi = 0;
const drops = [], tearG = lathe([[0, .30], [.03, .2], [.075, .06], [.115, -.06], [.09, -.15], [0, -.18]], 20);

// ---------- vinyl: a record player ----------
const deck = new THREE.Group(); S.add(deck); mesh(box(9.6, 1.1, 7.4, .3, 12), mSage, deck, 0, .55, 0); mesh(box(9.1, .1, 6.9, .04), mEsp, deck, 0, 1.12, 0); mesh(new THREE.CylinderGeometry(3.12, 3.12, .22, 90), mBrass, deck, -.95, 1.26, 0);
const LP = new THREE.Group(); LP.position.set(-.95, 1.42, 0); deck.add(LP); const lpT = cnv(1024, 1024, x => { x.fillStyle = '#14100e'; x.fillRect(0, 0, 1024, 1024); x.translate(512, 512); srand(5); for (let r = 190; r < 500; r += 3) { const v = 34 + 30 * Math.abs(rnd() - .5) + (r % 78 < 4 ? -14 : 0); x.strokeStyle = `rgb(${v + 6},${v},${v - 3})`; x.lineWidth = 1.7; x.beginPath(); x.arc(0, 0, r, 0, 7); x.stroke(); } x.fillStyle = C.rose; x.beginPath(); x.arc(0, 0, 176, 0, 7); x.fill(); x.strokeStyle = '#1b171655'; x.lineWidth = 2; x.beginPath(); x.arc(0, 0, 162, 0, 7); x.stroke(); x.fillStyle = C.esp; x.textAlign = 'center'; x.font = 'italic 74px "Instrument Serif"'; x.fillText('side a', 0, -52); x.font = '500 27px Inter'; x.fillText('one sentence', 0, 78); x.fillText('33 keys', 0, 114); x.fillStyle = '#14100e'; x.beginPath(); x.arc(0, 0, 9, 0, 7); x.fill(); });
mesh(new THREE.CylinderGeometry(3, 3, .08, 110), [M.edge, phy({ map: lpT, roughness: .34, clearcoat: .5, clearcoatRoughness: .25, anisotropy: .6 }), M.edge], LP); mesh(new THREE.CylinderGeometry(.06, .07, .3, 14), mBrass, LP, 0, .12, 0);
const arm = new THREE.Group(); arm.position.set(3.55, 1.2, -2.35); deck.add(arm); mesh(new THREE.CylinderGeometry(.52, .6, .4, 36), mBrass, arm, 0, .12, 0); mesh(new THREE.CylinderGeometry(.17, .17, .6, 20), mEsp, arm, 0, .45, 0);
{ const cv = new THREE.CatmullRomCurve3([[0, .6, -.9], [0, .6, 0], [-.02, .6, 1.6], [-.1, .58, 3.0], [-.52, .5, 3.7]].map(a => new THREE.Vector3(...a))); mesh(new THREE.TubeGeometry(cv, 50, .065, 12), mBone, arm); mesh(new THREE.CylinderGeometry(.24, .24, .55, 24), mEsp, arm, 0, .6, -.95).rotation.x = Math.PI / 2; const h = mesh(box(.34, .17, .62, .05), mRose, arm, -.68, .43, 3.94); h.rotation.y = -.55; }
for (const [i, z] of [1.9, 2.75].entries()) mesh(new THREE.CylinderGeometry(.27, .3, .24, 28), i ? mRose : mBrass, deck, 3.75, 1.28, z);

// ---------- piano: strings with felt hammers ----------
const harp = new THREE.Group(); S.add(harp); const str = [], N = 30, sx = i => -4.35 + i * .3, sl = i => 5.5 - 2.9 * Math.pow(i / 29, .72);
{ const sh = new THREE.Shape(); sh.moveTo(-5, -.75); sh.lineTo(5, -.75); sh.lineTo(5, 3); for (let i = 29; i >= 0; i--) sh.lineTo(sx(i), sl(i) + .62); sh.lineTo(-5, 6.15); sh.closePath(); const g = new THREE.ExtrudeGeometry(sh, { depth: .42, bevelEnabled: true, bevelSize: .1, bevelThickness: .1, bevelSegments: 4 }); mesh(g, mGrand, harp, 0, 0, -.6);
  const s2 = new THREE.Shape(); s2.moveTo(-4.72, -.45); s2.lineTo(4.72, -.45); s2.lineTo(4.72, 2.75); for (let i = 29; i >= 0; i--) s2.lineTo(sx(i), sl(i) + .34); s2.lineTo(-4.72, 5.86); s2.closePath(); mesh(new THREE.ShapeGeometry(s2), std({ color: '#b98f55', metalness: .75, roughness: .42 }), harp, 0, 0, -.06, false);
  const mS = std({ color: '#f0dcae', metalness: 1, roughness: .22 }), pinG = new THREE.CylinderGeometry(.05, .05, .24, 10), hamG = lathe([[0, .2], [.12, .17], [.16, .02], [.11, -.16], [0, -.18]], 16), blurG = new THREE.CircleGeometry(.5, 32);
  mesh(box(9.3, .16, .18, .05), mEsp, harp, 0, .42, .02);
  for (let i = 0; i < N; i++) { const L = sl(i), o = mesh(new THREE.CylinderGeometry(.034 - i * .0007, .034 - i * .0007, L, 6), mS, harp, sx(i), L / 2 + .0, .16); for (const y of [0, L]) mesh(pinG, mEsp, harp, sx(i), y, .1, false).rotation.x = Math.PI / 2; const b = mesh(blurG, new THREE.MeshBasicMaterial({ color: '#ffe9bd', transparent: true, opacity: 0, depthWrite: false }), harp, sx(i), L / 2 + .2, .19, false); b.receiveShadow = false; const h = new THREE.Group(); h.position.set(sx(i), -.15, .72); harp.add(h); mesh(hamG, mRose, h, 0, .75, 0).rotation.x = Math.PI / 2; mesh(new THREE.CylinderGeometry(.03, .03, .75, 6), mBone, h, 0, .37, 0); str.push({ b, h, L, a: 0, t: 9 }); }
  mesh(box(9.6, .34, .5, .1), mGrand, harp, 0, -.2, .72); harp.rotation.x = -.62; }
const props = { rain: cloud, vinyl: deck, piano: harp }, pose = { rain: 1, vinyl: 0, piano: 0 }, goal = { ...pose };
const HOME = { rain: [0, 7.3, -1.2, 1], vinyl: [0, 0, -7.2, 1], piano: [0, 1.0, -4.5, 1] }, MIX = { rain: [0, 8.4, -2.6, .78], vinyl: [-2.95, 0, -6.6, .60], piano: [2.95, .7, -5.0, .56] };

// ---------- state ----------
const st = { set: 'rain', text: [], rec: 0 }, opt = { hold: null }; let T = 0, mixT = 0, queue = [], onHit = null, live = null;
const setMode = (m, instant) => { st.set = m; for (const k of list) { const to = m === 'mix' ? mixOf(k) : m; if (instant) { show(k, to); k.flip = 9; k.to = to; } else if (k.to !== to) { k.to = to; k.flip = -(k.g.position.x + 5) * .032 - k.r * .03; } } for (const s of SETS) { goal[s] = m === 'mix' || m === s ? 1 : 0; if (instant) pose[s] = goal[s]; } if (instant) mixT = m === 'mix' ? 1 : 0; };
const splash = (x, y, z, n = 7, v = 1) => { for (let i = 0; i < n; i++) { const a = rnd() * 6.3, p = bP[bi++ % ND]; Object.assign(p, { l: 1, x, y, z, vx: Math.cos(a) * rr(.8, 2.4) * v, vy: rr(2.6, 5.2) * v, vz: Math.sin(a) * rr(.8, 2.4) * v, s: rr(.03, .075) }); } };
const topOf = k => [k.g.position.x + (k.hx || 0), 1.9, k.g.position.z];
const hit = (k, vel = 1) => { const s = k.flip < .16 ? k.to : k.set; k.p = 1; k.age = 0; k.on = s; if (s === 'rain') splash(...topOf(k), k.r === 3 ? 16 : 8, k.r === 3 ? 1.15 : 1); if (s === 'vinyl') { k.spin += Math.PI * 2; } if (s === 'piano') { const l = k.id === 'enter' ? [0, 8, 14, 19, 24, 28] : k.id === 'space' ? [6] : k.id === 'back' ? [28, 26, 24, 22] : k.r === 1 ? [k.o, Math.min(29, k.o + 5)] : [k.o]; l.forEach((i, j) => { str[i].t = -j * .04; }); } onHit?.(s, k.id, vel); };
const fall = (k, d) => { const o = mesh(tearG, M.water, S, 0, 20, 0, false); k.hx = k.r === 3 ? rr(-.3, .3) * k.w : 0; const [x, y, z] = topOf(k); Object.assign(o.userData, { t: 0, d, x, y, z }); o.scale.setScalar(k.r === 3 ? 1.5 : 1.15); drops.push(o); };
// events: [{t,id}] in seconds from now
const perform = ev => { queue = queue.concat(ev.map(e => ({ ...e, t: e.t + T }))).sort((a, b) => a.t - b.t); };
const FALL = .30, m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), back = u => { u = clamp(u); return 1 + 2.4 * (u - 1) ** 3 + 1.4 * (u - 1) ** 2; };
function step(dt) {
  T += dt;
  for (const e of queue) if (!e.f && e.t - FALL <= T && (keys[e.id].to === 'rain')) { e.f = 1; fall(keys[e.id], Math.max(.02, e.t - T)); }
  while (queue.length && queue[0].t <= T + 1e-6) { const e = queue.shift(); hit(keys[e.id], e.v || 1); e.cb?.(); }
  for (const k of list) {
    k.age += dt; k.p = k.held ? 1 : k.age > .075 ? k.p * Math.exp(-dt * 17) : 1; k.d += (k.p - k.d) * Math.min(1, dt * 48);
    k.flip += dt; let y = 0, rx = 0; const u = k.flip / .42; if (u >= .5 && k.set !== k.to) show(k, k.to); if (u > 0 && u < 1) { const e = smooth(0, 1, u); y = Math.sin(Math.PI * u) * 1.25; rx = -e * Math.PI * 2; }
    k.g.position.y = 1.42 - .27 * k.d + y; k.g.rotation.x = rx;
    const q = k.v.vinyl.disc; k.sp = (k.sp || 0) + (k.spin - (k.sp || 0)) * Math.min(1, dt * 4.2); q.rotation.y = -k.sp; q.position.y = .325 + .10 * Math.exp(-(((k.age - .1) / .08) ** 2)) * (k.on === 'vinyl' ? 1 : 0);
    const a = k.age / .5; k.rg.visible = k.on === 'rain' && a < 1 && k.set === 'rain'; if (k.rg.visible) { const s = .06 + .36 * (1 - (1 - a) ** 2); k.rg.scale.set(s, s, 1); k.rg.position.x = k.hx || 0; k.rg.material.opacity = .85 * (1 - a); }
  }
  const mx = st.set === 'mix' ? 1 : 0; mixT += (mx - mixT) * Math.min(1, dt * 7);
  for (const s of SETS) { pose[s] = clamp(pose[s] + Math.sign(goal[s] - pose[s]) * dt / .5); const p = props[s], e = goal[s] ? back(pose[s]) : smooth(0, 1, pose[s]), h = HOME[s], m = MIX[s]; p.visible = pose[s] > .01; const z = lerp(h[3], m[3], mixT); p.position.set(lerp(h[0], m[0], mixT), lerp(h[1], m[1], mixT) + (s === 'rain' ? (1 - e) * 5 + .12 * Math.sin(T * 1.3) : (1 - e) * -6), lerp(h[2], m[2], mixT) - (1 - e) * (s === 'rain' ? 0 : 3)); p.scale.setScalar(z * (.6 + .4 * e)); }
  LP.rotation.y -= dt * 3.49; arm.rotation.y = -.30 - .02 * Math.sin(T * 1.7);
  for (const s of str) { s.t += dt; const e = s.t < 0 ? 0 : Math.exp(-s.t * 2.6); s.b.material.opacity = .62 * e; s.b.scale.set(.30 * e * (.8 + .2 * Math.sin(T * 90)) + .001, s.L * .92, 1); s.h.rotation.x = s.t < 0 ? 0 : -.95 * Math.exp(-(((s.t - .02) / .07) ** 2)); }
  const op = clamp(pose.rain * 1.4 - .4); streaks.visible = op > 0; for (let i = 0; i < NR; i++) { const r = sR[i]; r[1] += dt * r[3] * 1.55; if (r[1] > 1) r[1] -= 1; const top = cloud.position.y - 1, y = top - (top - .1) * r[1] ** 1.25, k = cloud.scale.x; const X = cloud.position.x + r[0] * k, Z = cloud.position.z + r[2] * k; const len = r[4] * (.3 + r[1]); m4.compose(v3.set(X, y, Z), qt.identity(), sc.set(1, len, 1).multiplyScalar(op || .001)); streaks.setMatrixAt(i, m4); } streaks.instanceMatrix.needsUpdate = true;
  for (let i = drops.length; i--;) { const o = drops[i], d = o.userData; d.t += dt; const u = d.t / d.d; if (u >= 1) { S.remove(o); drops.splice(i, 1); continue; } o.position.set(d.x, lerp(cloud.position.y - 1, d.y, u ** 1.5), d.z); }
  for (let i = 0; i < ND; i++) { const p = bP[i]; if (p.l > 0) { p.vy -= 17 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.y < 1.5 && p.vy < 0) p.l = 0; } const s = p.l > 0 ? p.s : 0; m4.compose(v3.set(p.x || 0, p.y || 0, p.z || 0), qt.identity(), sc.set(s, s * 1.15, s)); bits.setMatrixAt(i, m4); } bits.instanceMatrix.needsUpdate = true;
}
// ---------- camera ----------
let W = 0, H = 0; function size() { const w = innerWidth, h = innerHeight; if (w === W && h === H) return; W = w; H = h; R.setPixelRatio(Math.min(devicePixelRatio, 2)); R.setSize(w, h, false); { const q = R.getPixelRatio(), c = $('#fx'); c.width = w * q; c.height = h * q; } cam.aspect = w / h; cam.updateProjectionMatrix(); }
const view = { x: 0, y: 1.2, z: -2.6, w: 12.2, el: .86, az: 0, cy: .5 };
function frame() { size(); const v = opt.hold || view, th = Math.tan(cam.fov * Math.PI / 360), D = Math.max(v.w / (2 * th * cam.aspect), opt.hold ? 0 : 18 / (2 * th)); cam.position.set(v.x + D * Math.cos(v.el) * Math.sin(v.az), v.y + D * Math.sin(v.el), v.z + D * Math.cos(v.el) * Math.cos(v.az)); cam.lookAt(v.x, v.y, v.z); cam.setViewOffset(W, H, 0, (.5 - v.cy) * H, W, H); }
const draw = () => R.render(S, cam);
// ---------- chrome four-point stars, popping on and off behind everything ----------
const fx = $('#fx'), fg = fx.getContext('2d'), hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };
const star = (g, x, y, r, rot = .15) => { if (r < 2) return; const k = r * .1; g.save(); g.translate(x, y); g.rotate(rot); g.beginPath(); g.moveTo(0, -r); g.quadraticCurveTo(k, -k, r * .8, 0); g.quadraticCurveTo(k, k, 0, r); g.quadraticCurveTo(-k, k, -r * .8, 0); g.quadraticCurveTo(-k, -k, 0, -r); const l = g.createLinearGradient(-r * .5, -r * .7, r * .5, r * .7); for (const [a, c] of [[0, '#8f959e'], [.28, '#ffffff'], [.47, '#b9bec6'], [.55, '#ffffff'], [.75, '#a4aab4'], [1, '#6d737d']]) l.addColorStop(a, c); g.fillStyle = l; g.fill(); g.strokeStyle = 'rgba(84,88,98,.8)'; g.lineWidth = Math.max(1.2, r * .035); g.stroke(); g.restore(); };
const twinkle = (t, n = 13, y0 = .30, y1 = .95) => { const w = fx.width, h = fx.height, u = Math.min(w, h * .5625) / 1080; fg.clearRect(0, 0, w, h); for (let i = 0; i < n; i++) { const p = 1.1 + hash(i, 1) * .9, a = t + hash(i, 2) * p, v = (a % p) / p, q = Math.floor(a / p); star(fg, (.05 + .90 * hash(i * 3 + q, 3)) * w, (y0 + (y1 - y0) * hash(i * 5 + q, 4)) * h, (20 + hash(i, 5) * 34) * u * Math.sin(v * Math.PI) ** 1.5, .15 + v * .5); } };

setMode('rain', true); step(.001); frame();
if (FILM) { window.app = { star, twinkle, step, frame, draw, setMode, perform, keys, list, opt, st, engine, mixOf, hook: f => { onHit = f; }, SETS }; }
else {
  // ---------- on the page ----------
  let ac, eng, last = [], rec = [], t0 = 0, playing = 0, touched = false; const bn = { rain: .42, vinyl: .8 };
  const START = 'one more bug then i sleep', demo = [0, 1, 2, 3, 4, 5, 6, 7, 8, 10, 11, 12, 13, 14, 15, 16, 17, 18, 20, 22, 24, 25, 26, 27, 28, 32]; rec = [...START].map((c, i) => ({ id: c === ' ' ? 'space' : c, t: demo[i] * .15 })); rec.push({ id: 'enter', t: 32 * .15 }); let ghost = true;
  try { const s = JSON.parse(localStorage.getItem('keys-v1')); if (Array.isArray(s?.rec) && s.rec.length && s.rec.every(e => keys[e.id] && isFinite(e.t))) { rec = s.rec; ghost = false; } if (['rain', 'vinyl', 'piano', 'mix'].includes(s?.set)) setMode(s.set, true); } catch { }
  const save = () => { try { localStorage.setItem('keys-v1', JSON.stringify({ rec: ghost ? [] : rec, set: st.set })); } catch { } };
  const ch = e => e.id === 'space' ? ' ' : e.id === 'enter' ? '' : e.id, words = r => r.map(ch).join('');
  const paint = n => { const s = $('#say'); s.textContent = ''; if (n != null) { const i = document.createElement('i'); s.append(words(rec.slice(0, n)), i); i.textContent = words(rec.slice(n)); } else if (ghost) { const i = document.createElement('i'); i.textContent = words(rec); s.append(i); } else { s.append(words(rec), document.createElement('b')); } };
  const beds = () => { if (eng) for (const s of ['rain', 'vinyl']) eng.bed(s, st.set === s ? bn[s] : st.set === 'mix' ? bn[s] * .5 : 0); };
  const wake = () => { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; try { ac = new A(); eng = engine(ac); } catch { return; } beds(); let i = 0; const all = [st.set === 'mix' ? 'rain' : st.set, ...SETS].flatMap(s => list.map(k => [s, k.id])), warm = () => { eng.get(...all[i++]); if (i < all.length) setTimeout(warm, 12); }; setTimeout(warm, 50); } if (ac.state !== 'running') ac.resume().catch(() => { }); };
  onHit = (s, id, v) => eng?.play(s, id, ac.currentTime, v);
  const stop = () => { queue = []; playing = 0; $('#play').textContent = 'play it back'; };
  const type = id => { wake(); if (playing) { stop(); paint(); } hit(keys[id]); const n = performance.now() / 1000;
    if (id === 'back') { if (ghost) return; rec.pop(); if (!rec.length) { t0 = 0; } paint(); save(); return; }
    if (ghost) { ghost = false; rec = []; } const prev = rec.at(-1); if (words(rec).length >= 80) return; rec.push({ id, t: prev ? prev.t + clamp(n - t0, .03, .7) : 0 }); t0 = n; paint(); save(); };
  const replay = () => { wake(); if (playing) { stop(); paint(); return; } if (!rec.length) return; const me = ++playing, a = rec[0].t; $('#play').textContent = 'stop'; paint(0); perform(rec.map((e, i) => ({ id: e.id, t: e.t - a + .38, cb: () => { paint(i + 1); if (i === rec.length - 1) setTimeout(() => { if (playing === me && !queue.length) { stop(); paint(); } }, 900); } }))); };
  const press = () => document.querySelectorAll('#sets button').forEach(b => b.setAttribute('aria-pressed', b.dataset.s === st.set));
  $('#sets').onclick = e => { const s = e.target.dataset.s; if (!s) return; wake(); setMode(s); press(); beds(); save(); }; $('#play').onclick = replay; $('#clear').onclick = () => { stop(); rec = []; ghost = false; paint(); save(); };
  addEventListener('keydown', e => { if (e.metaKey || e.ctrlKey || e.altKey) return; const onBtn = e.target.closest?.('button'); let id = { ' ': 'space', Enter: 'enter', Backspace: 'back', '!': '?', '/': '?', '’': "'" }[e.key] || e.key.toLowerCase(); if (!keys[id] || (onBtn && e.key.length > 1) || (onBtn && e.key === ' ' && onBtn.matches(':focus-visible') && !words(rec).length)) return; e.preventDefault(); if (e.repeat) return; onBtn?.blur(); type(id); });
  const ray = new THREE.Raycaster(), pt = new THREE.Vector2(), hp = new THREE.Vector3(), top = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.8); $('#gl').addEventListener('pointerdown', e => { pt.set(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); ray.setFromCamera(pt, cam); const h = ray.ray.intersectPlane(top, hp), z = h && h.z + 1.5; if (!h || Math.abs(h.x) > 5.3 || z < -.75 || z > 3.75) return; const row = clamp(Math.round(z), 0, 3); type(list.filter(k => k.r === row).reduce((a, k) => Math.abs(k.g.position.x - h.x) - k.w / 2 < Math.abs(a.g.position.x - h.x) - a.w / 2 ? k : a).id); });
  addEventListener('blur', () => { if (ac && !playing) ac.suspend?.(); }); addEventListener('focus', () => ac?.resume?.().catch(() => { }));
  press(); paint(); let p = performance.now(); const calm = matchMedia('(prefers-reduced-motion:reduce)').matches; const loop = n => { const dt = Math.min(.05, (n - p) / 1000); p = n; step(dt); view.az = calm ? 0 : .05 * Math.sin(T * .22); const port = innerWidth < innerHeight; view.cy = port ? .46 : .51; frame(); draw(); twinkle(calm ? .6 : T, 13, .16, .97); if (!touched) { touched = true; $('#load').style.opacity = 0; } requestAnimationFrame(loop); }; requestAnimationFrame(loop);
}
