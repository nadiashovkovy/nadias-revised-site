// A small stable-fluids solver. One copy is the whisked tea seen from above, one is the drink seen from the side.
export class Fluid {
  constructor(w, h, dyes, solid) {
    this.w = w; this.h = h; this.top = h; const n = w * h, f = () => new Float32Array(n);
    this.u = f(); this.v = f(); this.p = f(); this.d = f(); this.a = f(); this.b = f(); this.t = f(); this.lo = f(); this.hi = f();
    this.dye = Array.from({ length: dyes }, f); this.solid = solid || new Uint8Array(n); this.speed = 0;
  }
  clear() { for (const k of [this.u, this.v, this.p, ...this.dye]) k.fill(0); this.speed = 0; }
  at(f, x, y) {
    const w = this.w; x = x < 0 ? 0 : x > w - 1.001 ? w - 1.001 : x; y = y < 0 ? 0 : y > this.top - 1.001 ? Math.max(0, this.top - 1.001) : y;
    const i = x | 0, j = y | 0, s = x - i, t = y - j, k = j * w + i; return (f[k] * (1 - s) + f[k + 1] * s) * (1 - t) + (f[k + w] * (1 - s) + f[k + w + 1] * s) * t;
  }
  // follow the flow backwards to see what arrives in each cell
  carry(f, out, dt) { const { w, top, u, v, solid } = this; for (let j = 0, k = 0; j < top; j++) for (let i = 0; i < w; i++, k++) out[k] = solid[k] ? 0 : this.at(f, i - u[k] * dt, j - v[k] * dt); }
  // the same, run there and back again so thin swirls stay sharp
  sharp(f, dt) {
    const { w, top, u, v, t, a, solid } = this; this.carry(f, t, dt);
    for (let j = 0, k = 0; j < top; j++) for (let i = 0; i < w; i++, k++) {
      if (solid[k]) { a[k] = f[k]; continue; } const back = this.at(t, i + u[k] * dt, j + v[k] * dt); let q = t[k] + .5 * (f[k] - back);
      const x = Math.min(w - 2, Math.max(0, i - u[k] * dt | 0)), y = Math.min(top - 2, Math.max(0, j - v[k] * dt | 0)), m = y * w + x, e = f[m], g = f[m + 1], h = f[m + w], l = f[m + w + 1];
      a[k] = Math.min(Math.max(e, g, h, l), Math.max(Math.min(e, g, h, l), q));
    }
    f.set(a.subarray(0, w * top));
  }
  step(dt, weight) {
    const { w, top, u, v, p, d, a, b, dye, solid } = this; if (top < 4) return;
    this.carry(u, a, dt); this.carry(v, b, dt); const n = w * top; u.set(a.subarray(0, n)); v.set(b.subarray(0, n));
    // heavier liquid sinks, lighter liquid rises
    if (weight) for (let k = 0; k < n; k++) for (let c = 0; c < dye.length; c++) v[k] -= weight[c] * dye[c][k] * dt;
    // push the flow until nothing piles up
    const edge = () => { for (let j = 0; j < top; j++) { u[j * w] = u[j * w + w - 1] = 0; } for (let i = 0; i < w; i++) { v[i] = 0; v[(top - 1) * w + i] = 0; } for (let k = 0; k < n; k++) if (solid[k]) u[k] = v[k] = 0; }; edge();
    for (let j = 1; j < top - 1; j++) for (let i = 1, k = j * w + 1; i < w - 1; i++, k++) d[k] = -.5 * (u[k + 1] - u[k - 1] + v[k + w] - v[k - w]);
    for (let it = 0; it < 22; it++) {
      for (let j = 1; j < top - 1; j++) for (let i = 1, k = j * w + 1; i < w - 1; i++, k++) if (!solid[k]) { const c = p[k], l = solid[k - 1] ? c : p[k - 1], r = solid[k + 1] ? c : p[k + 1], o = solid[k - w] ? c : p[k - w], s = solid[k + w] ? c : p[k + w]; p[k] = c + 1.6 * ((d[k] + l + r + o + s) * .25 - c); }
      for (let j = 0; j < top; j++) { p[j * w] = p[j * w + 1]; p[j * w + w - 1] = p[j * w + w - 2]; } for (let i = 0; i < w; i++) { p[i] = p[w + i]; p[(top - 1) * w + i] = p[(top - 2) * w + i]; }
    }
    let m = 0; for (let j = 1; j < top - 1; j++) for (let i = 1, k = j * w + 1; i < w - 1; i++, k++) { u[k] -= .5 * (p[k + 1] - p[k - 1]); v[k] -= .5 * (p[k + w] - p[k - w]); m = Math.max(m, Math.abs(u[k]) + Math.abs(v[k])); }
    edge(); this.speed = m; for (const f of dye) this.sharp(f, dt);
  }
  slow(k) { const { u, v } = this; for (let i = 0; i < u.length; i++) { u[i] *= k; v[i] *= k; } }
}
