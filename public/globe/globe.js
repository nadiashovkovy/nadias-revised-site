// One snow globe: glass, base, name plate, and the snow, which is a small simulation of its own.
import * as THREE from 'three';
import { rnd, clamp, lerp, smooth, noise, surf, lathe, tex, fbm, mix3, softBox, glow } from './base.js';
const std = o => glow(new THREE.MeshStandardMaterial(o)), PI = Math.PI;
export const S = .41, GY = -.50, FLOOR = -1.27; // meters to globe units, ground height, bottom of the base
export const BASES = { walnut: '#84685a', bone: '#ECE6DD', pink: '#E7A1B5', sage: '#C9D6B8', espresso: '#3a2f2b' };
export const SNOWS = ['snow', 'petals', 'stars'];
const grain = tex(256, 256, (u, v) => { const k = 190 + 90 * (fbm(u * 5, v * 30, 3) - .5) + 30 * (noise(u * 3, v * 70) - .5); return [k, k * .97, k * .93]; });
export const baseM = std({ color: BASES.walnut, map: grain, roughness: .42 }), ringM = std({ color: '#c79a55', metalness: .85, roughness: .28 });
export const setBase = k => { baseM.color.set(BASES[k]); baseM.map = k === 'walnut' ? grain : null; baseM.roughness = k === 'walnut' ? .42 : .34; baseM.needsUpdate = true; };
const prof = [[0, -.54], [.80, -.54], [.865, -.575], [.875, -.64], [.85, -.69], [.865, -.74], [.905, -.95], [.965, -1.12], [1.0, -1.17], [1.0, -1.24], [.985, FLOOR], [0, FLOOR]];
const baseG = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(...p)).reverse(), 96); baseG.rotateY(PI);
const ringG = new THREE.TorusGeometry(.855, .022, 10, 72); ringG.rotateX(PI / 2); ringG.translate(0, -.555, 0);
const plateG = surf(28, 2, (u, v) => { const a = (u - .5) * 1.36, y = lerp(-1.125, -.755, v), r = lerp(.967, .868, v) + .014; return [Math.sin(a) * r, y, Math.cos(a) * r]; });
const ballG = new THREE.SphereGeometry(1, 64, 44);
export const U = { night: { value: 0 }, px: { value: 1 } };

const glassV = 'varying vec3 n; varying vec3 v; varying vec3 w; void main(){ vec4 p = modelMatrix * vec4(position,1.); w = position; n = normalize(mat3(modelMatrix) * normal); v = normalize(cameraPosition - p.xyz); gl_Position = projectionMatrix * viewMatrix * p; }';
const front = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { night: U.night }, vertexShader: glassV, fragmentShader: `varying vec3 n; varying vec3 v; varying vec3 w; uniform float night;
  float box(vec2 p, vec2 b){ vec2 d = smoothstep(b + .03, b - .03, abs(p)); return d.x * d.y; }
  void main(){ float f = 1. - max(dot(n, v), 0.); vec3 r = reflect(-v, n);
    float rim = pow(f, 4.) * .85 + pow(f, 1.6) * .07; vec3 L = normalize(vec3(-.74,.78,.22)), X = normalize(cross(vec3(0,1,0), L)), Y = cross(L, X); float z = dot(r, L); vec2 q = vec2(dot(r, X), dot(r, Y)) / max(z, .01);
    float h = z > 0. ? box(q - vec2(-.145,.17), vec2(.115,.14)) + box(q - vec2(.145,.17), vec2(.115,.14)) + box(q - vec2(-.145,-.17), vec2(.115,.14)) + box(q - vec2(.145,-.17), vec2(.115,.14)) : 0.;
    vec3 L2 = normalize(vec3(.8,-.35,.5)); float s = smoothstep(.80,.99,dot(r, L2)) * .16 * smoothstep(-.6,-.1,w.y);
    float a = rim * mix(.62,.40,night) + h * mix(.60,.16,night) + s; gl_FragColor = vec4(mix(vec3(1.,.965,.92), vec3(1.,.86,.70), night * .6), clamp(a, 0., .9)); #include <colorspace_fragment>
  }`.replace(' #include', '\n#include').replace('fragment>\n', 'fragment>\n') });
const back = () => new THREE.ShaderMaterial({ side: THREE.BackSide, transparent: true, depthWrite: false, uniforms: { sky: { value: new THREE.Color('#e9d9cf') }, lit: { value: 0 }, night: U.night }, vertexShader: glassV, fragmentShader: `varying vec3 n; varying vec3 v; varying vec3 w; uniform vec3 sky; uniform float lit; uniform float night;
  void main(){ float y = w.y * .5 + .5; vec3 c = mix(sky * 1.05, sky * .72, y) * mix(1., .16, night * (1. - lit)); vec3 g = vec3(1.,.66,.36); float d = length(w.xy - vec2(0.,-.2)); c = mix(c, c * .28 + g * 1.35 * exp(-d * d * 1.7), lit * mix(.6,.95,night)); gl_FragColor = vec4(c, mix(.50,.62,lit)); 
#include <colorspace_fragment>
  }` });

const N = 340;
const snowMat = () => new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { px: U.px, night: U.night, lit: { value: 0 }, kind: { value: 0 } }, vertexShader: `attribute vec4 a; varying vec4 q; uniform float px; void main(){ q = a; vec4 p = modelViewMatrix * vec4(position, 1.); gl_PointSize = max(1.2, a.x * px / -p.z); gl_Position = projectionMatrix * p; }`, fragmentShader: `varying vec4 q; uniform float lit; uniform float night; uniform float kind;
  void main(){ vec2 p = gl_PointCoord * 2. - 1.; float c = cos(q.y), s = sin(q.y); p = mat2(c, s, -s, c) * p; float d; vec3 k;
    if (kind < .5) { d = smoothstep(1., .62, length(p)); k = vec3(1., .985, .96); }
    else if (kind < 1.5) { p.x *= 1.7; p.y += p.x * p.x * .3; d = smoothstep(1., .82, length(p)); k = mix(vec3(.93,.66,.73), vec3(.98,.86,.88), p.y * .5 + .5 + q.z * .3); }
    else { vec2 b = abs(p); d = smoothstep(.62, .50, pow(b.x, .5) + pow(b.y, .5) - .42) + smoothstep(.35, 0., length(p)); k = mix(vec3(.80,.83,.88), vec3(1.), q.z); }
    k *= mix(1., .42, night * (1. - lit)); k = mix(k, k * vec3(1.18, .90, .58), lit * (.45 + .4 * q.z)); gl_FragColor = vec4(k, clamp(d, 0., 1.) * q.w); 
#include <colorspace_fragment>
  }` });

const plateMat = () => { const c = document.createElement('canvas'); c.width = 768; c.height = 224; const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const m = std({ map: t, roughness: .5, side: 2 }); m.userData = { c, t }; return m; };
export function lines(g, t, max, size, face) { // the largest size that fits in one or two lines
  for (let s = size; s > 20; s -= 2) { g.font = face.replace('$', s); if (g.measureText(t).width <= max) return [s, [t]]; const w = t.split(' '); if (s > size * .72) continue; let best = null; for (let i = 1; i < w.length; i++) { const a = w.slice(0, i).join(' '), b = w.slice(i).join(' '), m = Math.max(g.measureText(a).width, g.measureText(b).width); if (!best || m < best[0]) best = [m, a, b]; } if (best && best[0] <= max) return [s, best.slice(1)]; }
  return [20, [t]];
}

const haloT = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), q = x.createRadialGradient(64, 64, 0, 64, 64, 64); for (let i = 0; i <= 8; i++) q.addColorStop(i / 8, `rgba(255,166,92,${(.9 * (1 - i / 8) ** 2.2).toFixed(3)})`); x.fillStyle = q; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; })(), haloG = new THREE.PlaneGeometry(5.6, 5.6);
export function makeGlobe(i) {
  const g = new THREE.Group(), tilt = new THREE.Group(), world = new THREE.Group(), who = new THREE.Group(); g.add(tilt); world.scale.setScalar(S); world.position.y = GY; tilt.add(world); world.add(who);
  const b = new THREE.Mesh(baseG, baseM), r = new THREE.Mesh(ringG, ringM), pm = plateMat(), p = new THREE.Mesh(plateG, pm); b.castShadow = b.receiveShadow = r.castShadow = p.receiveShadow = true; const bm = back(), bk = new THREE.Mesh(ballG, bm), fr = new THREE.Mesh(ballG, front); bk.renderOrder = -1; fr.renderOrder = 5; tilt.add(b, r, p, bk, fr);
  const hm = new THREE.MeshBasicMaterial({ map: haloT, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }), ha = new THREE.Mesh(haloG, hm); ha.position.set(0, -.05, -1.5); ha.renderOrder = -3; g.add(ha);
  for (const o of [b, r, p, bk, fr]) o.userData.globe = i;
  const pos = new Float32Array(N * 3), vel = new Float32Array(N * 3), at = new Float32Array(N * 4), rest = new Float32Array(N), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); sg.setAttribute('a', new THREE.BufferAttribute(at, 4)); sg.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1.1);
  const sm = snowMat(), pts = new THREE.Points(sg, sm); pts.renderOrder = 3; tilt.add(pts);
  const air = i => i < N * .30, spawn = (k, y) => { const a = rnd() * 6.283, R = .88 * Math.sqrt(rnd()), m = Math.sqrt(Math.max(0, .86 - R * R)), h = y === undefined ? lerp(-.45, m, rnd()) : m; pos.set([Math.cos(a) * R, h, Math.sin(a) * R], k * 3); vel.fill(0, k * 3, k * 3 + 3); };
  for (let k = 0; k < N; k++) { spawn(k); if (!air(k)) { const a = rnd() * 6.283, R = Math.sqrt(rnd()) * .80; pos.set([Math.cos(a) * R, GY + .02 - .13 * smooth(.7, .86, R), Math.sin(a) * R], k * 3); rest[k] = 1e9; } at.set([lerp(.013, .032, rnd() ** 2), rnd() * 6.28, rnd(), air(k) ? 1 : 0], k * 4); }
  const o = { g, tilt, world, who, bm, sm, energy: 0, swirl: 0, lit: 0, kick: 0, spin: 0, dspin: 0, t: 0, grow: 1 };
  o.kind = k => { sm.uniforms.kind.value = SNOWS.indexOf(k); };
  o.shake = (e = 1) => { o.energy = Math.min(1.25, o.energy + e); o.swirl += (rnd() > .5 ? 1 : -1) * 2.2 * e; o.kick = Math.max(o.kick, e); };
  o.snow = dt => {
    o.energy *= Math.exp(-dt * .62); o.swirl *= Math.exp(-dt * .75); const e = o.energy, T = o.t, big = sm.uniforms.kind.value ? 1.9 : 1;
    for (let k = 0; k < N; k++) { const j = k * 3; let x = pos[j], y = pos[j + 1], z = pos[j + 2];
      if (rest[k] > 0) { rest[k] -= dt; if (e > .25 && rnd() < dt * 9 * e) { rest[k] = 0; vel[j + 1] = 1.5 * e * rnd(); } else { if (rest[k] <= 0 && air(k)) spawn(k, 1), at[k * 4 + 3] = 0; at[k * 4 + 3] = Math.max(0, at[k * 4 + 3] - dt * .7); continue; } }
      const f = at[k * 4 + 2], q = 3.1; const ux = -z * o.swirl + e * 1.5 * Math.sin(y * q + T * 2.1 + f * 3) + .035 * Math.sin(T * .8 + f * 20), uz = x * o.swirl + e * 1.5 * Math.cos(x * q - T * 1.7 + f * 5) + .035 * Math.cos(T * .7 + f * 26), uy = e * 1.9 * Math.sin(x * q + z * 2.2 + T * 1.3 + f * 6) - (.085 + .085 * f) / (sm.uniforms.kind.value === 1 ? 1.3 : 1), d = 1 - Math.exp(-dt * 3.2);
      vel[j] += (ux - vel[j]) * d; vel[j + 1] += (uy - vel[j + 1]) * d; vel[j + 2] += (uz - vel[j + 2]) * d; x += vel[j] * dt; y += vel[j + 1] * dt; z += vel[j + 2] * dt; const r = Math.hypot(x, y, z); if (r > .945) { const s = .945 / r; x *= s; y *= s; z *= s; }
      const R = Math.hypot(x, z), fl = GY + .02 - .13 * smooth(.7, .86, R); if (y < fl) { y = fl; if (e < .3) rest[k] = air(k) ? .8 + rnd() * 2.4 : 1e9; }
      pos[j] = x; pos[j + 1] = y; pos[j + 2] = z; at[k * 4 + 1] += dt * (f - .5) * (2 + e * 6); at[k * 4 + 3] = Math.min(1, at[k * 4 + 3] + dt * 1.6); }
    sg.attributes.position.needsUpdate = sg.attributes.a.needsUpdate = true; o.big = big;
  };
  o.size = s => { for (let k = 0; k < N; k++) at[k * 4] *= s / (o.sz || 1); o.sz = s; };
  o.plate = t => { const { c, t: tx } = pm.userData, x = c.getContext('2d'), w = c.width, h = c.height; x.fillStyle = '#f1eadf'; x.fillRect(0, 0, w, h); x.strokeStyle = '#c39a5c'; x.lineWidth = 7; x.strokeRect(12, 12, w - 24, h - 24); x.fillStyle = '#241a17'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; if (t) { const [s, l] = lines(x, t, w - 84, 124, 'italic $px "Instrument Serif",serif'); x.font = `italic ${s}px "Instrument Serif",serif`; x.lineWidth = 2; x.strokeStyle = '#241a17'; l.forEach((q, i) => { x.strokeText(q, w / 2, h / 2 + s * .28 + (i - (l.length - 1) / 2) * s * .92); x.fillText(q, w / 2, h / 2 + s * .28 + (i - (l.length - 1) / 2) * s * .92); }); } tx.needsUpdate = true; };
  o.step = dt => { o.t += dt; o.snow(dt); o.kick *= Math.exp(-dt * 3.4); const K = o.kick > .01 ? o.kick : 0, T = o.t; tilt.position.set(.085 * K * Math.sin(T * 34), .05 * K * Math.abs(Math.sin(T * 27)), 0); tilt.rotation.z = .085 * K * Math.sin(T * 31 + 1); o.spin += o.dspin * dt; o.dspin *= Math.exp(-dt * 2.6); tilt.rotation.y = o.spin; if (o.grow < 1) o.grow = Math.min(1, o.grow + dt / .75); const u = o.grow, c = 1.9, b = u < 1 ? 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2 : 1; world.scale.set(S * lerp(.55, 1, b), S * Math.max(.02, b), S * lerp(.55, 1, b)); hm.opacity = o.lit * (.22 + .55 * U.night.value); ha.visible = o.lit > .01; bm.uniforms.lit.value = sm.uniforms.lit.value = o.lit; };
  return o;
}
