// the chrome stars from the flip phone reel, as a plain script. usage: starSky(canvas, frame, set, keep)
(()=>{
// Chrome four-point stars that pop, sway and twinkle on a flat canvas behind the phone.
const TAU = Math.PI * 2, R = 100, hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const chrome = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 240; const x = c.getContext('2d'); x.translate(120, 120); x.shadowColor = '#1b171638'; x.shadowBlur = 9; x.shadowOffsetY = 5;
  const tip = i => [Math.cos(i * TAU / 4 - TAU / 4) * R, Math.sin(i * TAU / 4 - TAU / 4) * R], val = i => [Math.cos(i * TAU / 4 - TAU / 8) * R * .27, Math.sin(i * TAU / 4 - TAU / 8) * R * .27];
  const edge = () => { x.beginPath(); x.moveTo(...tip(0)); for (let i = 0; i < 4; i++) x.quadraticCurveTo(...val(i).map(v => v * .72), ...tip(i + 1)); x.closePath(); };
  edge(); x.fillStyle = '#d9dce1'; x.fill(); x.shadowColor = 'transparent'; x.save(); edge(); x.clip();
  const shade = [['#ffffff', '#c3c8d1'], ['#9aa1ad', '#e4e6ea'], ['#f7f8fa', '#aab0bb'], ['#868d9a', '#cfd3da'], ['#e9ebef', '#969daa'], ['#a7adb8', '#f2f3f5'], ['#ffffff', '#b5bbc5'], ['#8f96a3', '#dcdfe4']];
  for (let i = 0; i < 8; i++) { const k = i >> 1, a = tip(k + (i & 1)), v = val(k), g = x.createLinearGradient(0, 0, ...a); g.addColorStop(0, shade[i][1]); g.addColorStop(1, shade[i][0]); x.fillStyle = g; x.beginPath(); x.moveTo(0, 0); x.lineTo(...a); x.lineTo(v[0] * 1.6, v[1] * 1.6); x.closePath(); x.fill(); }
  x.restore(); edge(); x.strokeStyle = '#7d8490'; x.lineWidth = 1.6; x.lineJoin = 'round'; x.stroke(); return c;
})();
const pop = u => { u = Math.min(1, Math.max(0, u)); const c = 2.4; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; };
const put = (x, X, Y, r, rot) => { if (r < .6) return; x.save(); x.translate(X, Y); x.rotate(rot); x.scale(r / R, r / R); x.drawImage(chrome, -120, -120); x.restore(); };
// big ones hold a place: [x, y, radius, turn, delay], with x and y from 0 to 1
function drawStars(x, w, h, t, big, small = 16, keep) {
  x.clearRect(0, 0, w, h); const u = Math.min(w, h * .62);
  for (let i = 0; i < small; i++) { const life = 2.6 + hash(i) * 2.2, a = t / life + hash(i + 40), n = Math.floor(a), f = a - n, s = Math.sin(f * Math.PI), X = hash(n * 7 + i * 3 + 1), Y = hash(n * 5 + i * 11 + 2) - f * .03; if (keep && X > keep[0] && X < keep[2] && Y > keep[1] && Y < keep[3]) continue; put(x, X * w, Y * h, u * (.010 + hash(i + 9) * .014) * s, f * 1.1 + i); }
  big.forEach(([X, Y, r, turn, d], i) => { const q = (t - d) / .34; if (q <= 0) return; const e = 1 - (1 - Math.min(1, q)) ** 3; put(x, X * w, (Y + .004 * Math.sin(t * 1.3 + i * 2)) * h, r * u * pop(q) * (1 + .13 * Math.sin((t - d) * 4.2 + i * 1.9)), turn + (1 - e) * 2 + .10 * Math.sin(t * 2.1 + i * 2)); });
}
window.drawStars=drawStars;
window.starSky=(c,f,big,keep=[.04,.085,.96,.30],small=26)=>drawStars(c.getContext('2d'),c.width,c.height,5+f/30,big.map(s=>[...s.slice(0,4),(s[4]??-1)<0?0:5+s[4]/30]),small,keep);
})();
