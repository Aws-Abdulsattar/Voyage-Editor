/**
 * Colours of a picture changed: only pixels in, pixels out, so it runs in the page and in the workers that do many
 * (lookworker.js).
 */
/** Two numbers from what is in a picture, as 20 letters and digits: the same picture has the same name everywhere. */
export function printOf(data, w, h) {
  let a = 0xdeadbeef ^ w, b = 0x41c6ce57 ^ h, c = 0x9e3779b9, d = 0x7f4a7c15;
  const v = new Uint32Array(data.buffer, data.byteOffset, data.length >> 2);
  for (let i = 0; i < v.length; i++) {
    const x = v[i];
    a = Math.imul(a ^ x, 2654435761); b = Math.imul(b ^ x, 1597334677); c = Math.imul(c ^ (x + i), 2246822519); d = Math.imul(d ^ (x - i), 3266489917);
    a ^= a >>> 15; b ^= b >>> 13; c ^= c >>> 16; d ^= d >>> 14;
  }
  return [a, b, c, d].map((n) => (n >>> 0).toString(36).padStart(7, '0')).join('').slice(0, 28);
}
export const PLAIN = { hue: 0, sat: 0, light: 0, tint: '#3b82f6', amount: 0, swap: false, spare: false };
/** Colours to start from, by name. */
export const PRESETS = [
  ['Dark', { swap: true, light: -6, sat: -20 }], ['Midnight', { swap: true, tint: '#3d5a9e', amount: 60 }], ['Grey', { sat: -100 }], ['Red', { tint: '#c23b3b', amount: 70 }], ['Gold', { tint: '#c99a2e', amount: 70 }],
  ['Green', { tint: '#3f9a57', amount: 70 }], ['Purple', { tint: '#8250c4', amount: 70 }], ['Pink', { tint: '#e07aa8', amount: 65 }], ['Pastel', { sat: -35, light: 22 }], ['Vivid', { sat: 45 }],
];
export const isPlain = (f) => !f.hue && !f.sat && !f.light && !f.amount && !f.swap;
/**
 * A picture in other colours: its pixels, changed in place. `hue` turned (-180 to 180), `sat` and `light` more or less (-100 to 100),
 * light and dark changed over (`swap`), and coloured in one colour (`tint`) by `amount` percent, keeping its shading.
 * `spare` leaves white, grey and black as they are.
 */
export function recolourPixels(d, f) {
  const [tr, tg, tb] = [1, 3, 5].map((i) => parseInt(f.tint.slice(i, i + 2), 16)), tl = (0.299 * tr + 0.587 * tg + 0.114 * tb) / 255, k = f.amount / 100, seen = new Map();
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let v = seen.get(key);
    if (v === undefined) { v = one(d[i], d[i + 1], d[i + 2]); if (seen.size < 60000) seen.set(key, v); }
    d[i] = v >> 16; d[i + 1] = (v >> 8) & 255; d[i + 2] = v & 255;
  }
  function one(r, gr, b) {
    r /= 255; gr /= 255; b /= 255;
    const hi = Math.max(r, gr, b), lo = Math.min(r, gr, b), dd = hi - lo;
    let l = (hi + lo) / 2, s = dd ? dd / (1 - Math.abs(2 * l - 1)) : 0, h = dd ? (hi === r ? ((gr - b) / dd + 6) % 6 : hi === gr ? (b - r) / dd + 2 : (r - gr) / dd + 4) * 60 : 0;
    if (f.spare && dd < 0.09) return (Math.round(r * 255) << 16) | (Math.round(gr * 255) << 8) | Math.round(b * 255);
    h = (h + f.hue + 360) % 360;
    s = Math.min(1, Math.max(0, s * (1 + f.sat / 100)));
    if (f.swap) l = 1 - l;
    l = f.light >= 0 ? l + (1 - l) * (f.light / 100) : l * (1 + f.light / 100);
    const q = (1 - Math.abs(2 * l - 1)) * s, x = q * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - q / 2;
    let [R, G, B] = h < 60 ? [q, x, 0] : h < 120 ? [x, q, 0] : h < 180 ? [0, q, x] : h < 240 ? [0, x, q] : h < 300 ? [x, 0, q] : [q, 0, x];
    R = (R + m) * 255; G = (G + m) * 255; B = (B + m) * 255;
    if (k > 0) {   // the colour, as dark or as light as the pixel is
      const y = (0.299 * R + 0.587 * G + 0.114 * B) / 255, up = y > tl, t = up ? (y - tl) / (1 - tl || 1) : y / (tl || 1), mix = (z) => (up ? z + (255 - z) * t : z * t);
      R += (mix(tr) - R) * k; G += (mix(tg) - G) * k; B += (mix(tb) - B) * k;
    }
    return (Math.round(Math.min(255, Math.max(0, R))) << 16) | (Math.round(Math.min(255, Math.max(0, G))) << 8) | Math.round(Math.min(255, Math.max(0, B)));
  }
}
