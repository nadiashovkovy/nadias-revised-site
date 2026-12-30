// Your webcam, shrunk to the size and colors of a 2004 phone screen.
// Every frame stays in this page. Nothing is uploaded or saved.
export const W = 176, H = 220;
const video = document.createElement('video'); video.muted = true; video.playsInline = true;
let stream = null;

export async function openCamera() {
  stream = await navigator.mediaDevices
    .getUserMedia({ video: true });
  video.srcObject = stream;
  await video.play();
  return video;
}
export function closeCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; video.srcObject = null; }
export const isLive = () => !!stream?.active;

const BAYER = [0, 4, 1, 5, 6, 2, 7, 3, 1, 5, 0, 4, 7, 3, 6, 2];
// 24-bit color down to 16-bit
const crush = (p, i, n) => {
  p[i] += n;         p[i] &= 0xf8;
  p[i + 1] += n / 2; p[i + 1] &= 0xfc;
  p[i + 2] += n;     p[i + 2] &= 0xf8;
};
const frame = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return c; };
export function shrink(src, mirror, out = frame()) {
  const w = src.videoWidth || src.naturalWidth || src.width, h = src.videoHeight || src.naturalHeight || src.height; if (!w) return out;
  const ctx = out.getContext('2d', { willReadFrequently: true }), k = Math.max(W / w, H / h);
  ctx.setTransform(mirror ? -k : k, 0, 0, k, mirror ? (W + w * k) / 2 : (W - w * k) / 2, (H - h * k) / 2);
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(src, 0, 0); ctx.setTransform(1, 0, 0, 1, 0, 0);
  const img = ctx.getImageData(0, 0, W, H), p = img.data;
  for (let i = 0; i < p.length; i += 4) { const x = i / 4 % W, y = Math.floor(i / 4 / W); crush(p, i, BAYER[(y % 4) * 4 + x % 4]); }
  ctx.putImageData(img, 0, 0); return out;
}
