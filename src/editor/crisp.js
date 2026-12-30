/**
 * Small pictures moved the way pixel art is: every pixel stays whole and keeps its colour, nothing is smoothed. It is made
 * small once, with colours of its own; growing and shrinking adds or takes out whole rows and columns, and a tilt slides
 * whole rows along. A picture here is { w, h, d }, `d` its pixels as they are in an ImageData.
 */
const pixels = (n) => new Uint8ClampedArray(n * 4);
const copy = (from, i, to, j) => { to[j] = from[i]; to[j + 1] = from[i + 1]; to[j + 2] = from[i + 2]; to[j + 3] = from[i + 3]; };

/** A canvas as a picture of `size` times its size. What is soft only at its edges gets hard ones; what is see-through all over stays so. */
export function crisp(canvas, size = 1) {
  const W = canvas.width, H = canvas.height, s = canvas.getContext('2d').getImageData(0, 0, W, H).data, w = Math.max(1, Math.round(W * size)), h = Math.max(1, Math.round(H * size)), d = pixels(w * h);
  let seen = 0, solid = 0;
  for (let i = 3; i < s.length; i += 4) if (s[i] > 8) { seen++; if (s[i] > 229) solid++; }
  const hard = solid * 2 > seen, rx = W / w, ry = H / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const at = (y * w + x) * 4;
    if (rx <= 1 && ry <= 1) copy(s, (Math.min(H - 1, Math.floor((y + 0.5) * ry)) * W + Math.min(W - 1, Math.floor((x + 0.5) * rx))) * 4, d, at);
    else {
      // of the pixels that come together in this one, the one most like all of them: a colour of the picture, never a mix
      const x0 = Math.floor(x * rx), x1 = Math.max(x0 + 1, Math.min(W, Math.round((x + 1) * rx))), y0 = Math.floor(y * ry), y1 = Math.max(y0 + 1, Math.min(H, Math.round((y + 1) * ry)));
      let r = 0, g = 0, b = 0, a = 0, best = -1, least = Infinity;
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = (j * W + i) * 4, o = s[k + 3]; r += s[k] * o; g += s[k + 1] * o; b += s[k + 2] * o; a += o; }
      if (!a) continue;
      const mean = a / ((x1 - x0) * (y1 - y0)); r /= a; g /= a; b /= a;
      // (what is thin would go under among what lies beside it, a dark line round a body as the light in a dark eye: with a
      // quarter of the place, it is the thin one's; which one that is shows a little further round)
      const mid = r + g + b, dark = (k) => s[k] + s[k + 1] + s[k + 2] < mid - 60, there = (k) => s[k + 3] > 127;
      let all = 0, black = 0;
      for (let j = Math.max(0, Math.floor(y0 - ry)); j < Math.min(H, y1 + ry); j++) for (let i = Math.max(0, Math.floor(x0 - rx)); i < Math.min(W, x1 + rx); i++) { const k = (j * W + i) * 4; all++; if (there(k) && dark(k)) black++; }
      const thin = (k) => there(k) && (black * 2 < all ? dark(k) : !dark(k)), q = [0, 0, 0, 0];
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) { const k = (j * W + i) * 4, o = s[k + 3]; if (thin(k)) { q[0] += s[k] * o; q[1] += s[k + 1] * o; q[2] += s[k + 2] * o; q[3] += o; } }
      const wins = q[3] >= a * 0.25; if (wins) [r, g, b] = q.map((v) => v / q[3]);
      for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
        const k = (j * W + i) * 4; if (s[k + 3] <= 8 || (wins && !thin(k))) continue;
        const far = Math.abs(s[k] - r) + Math.abs(s[k + 1] - g) + Math.abs(s[k + 2] - b) + (hard ? 255 - s[k + 3] : Math.abs(s[k + 3] - mean));
        if (far < least) { least = far; best = k; }
      }
      if (best < 0) continue;
      copy(s, best, d, at); if (hard) d[at + 3] = mean;
    }
    if (hard) d[at + 3] = d[at + 3] > 127 ? 255 : 0;
    if (!d[at + 3]) d[at] = d[at + 1] = d[at + 2] = 0;
  }
  return { w, h, d };
}

/** The rows (or columns) of a picture in the order they are doubled or left out: those most like the next first, kept apart from each other. */
function order(p, down) {
  const n = down ? p.h : p.w, m = down ? p.w : p.h, edge = Math.max(1, Math.floor(n * 0.08)), cost = [];
  for (let i = edge; i < n - edge - 1; i++) {
    let c = 0;
    for (let j = 0; j < m; j++) { const a = (down ? i * p.w + j : j * p.w + i) * 4, b = a + (down ? p.w : 1) * 4; c += Math.abs(p.d[a + 3] - p.d[b + 3]) * 3; if (p.d[a + 3] && p.d[b + 3]) c += Math.abs(p.d[a] - p.d[b]) + Math.abs(p.d[a + 1] - p.d[b + 1]) + Math.abs(p.d[a + 2] - p.d[b + 2]); }
    cost.push([c, i]);
  }
  cost.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const out = [];
  for (let gap = Math.max(1, Math.floor(n / 6)); ; gap = Math.floor(gap / 2)) {
    for (const [, i] of cost) if (!out.includes(i) && out.every((x) => Math.abs(x - i) >= gap)) out.push(i);
    if (gap <= 1) return out;
  }
}
/** Where each row (or column) of the new size comes from. */
function lines(p, down, to) {
  const n = down ? p.h : p.w, by = to - n, all = Array.from({ length: n }, (_, i) => i);
  if (!by) return all;
  const which = ((p.order ??= {})[down] ??= order(p, down)).slice(0, Math.abs(by));
  if (which.length < Math.abs(by)) return Array.from({ length: to }, (_, i) => Math.min(n - 1, Math.floor(((i + 0.5) * n) / to)));   // (more than there are)
  return by > 0 ? all.flatMap((i) => (which.includes(i) ? [i, i] : [i])) : all.filter((i) => !which.includes(i));
}
/** The picture as wide and as tall as this. */
export function stretched(p, w, h) {
  const xs = lines(p, false, w), ys = lines(p, true, h), d = pixels(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) copy(p.d, (ys[y] * p.w + xs[x]) * 4, d, (y * w + x) * 4);
  return { w, h, d };
}
/** Puts a picture on a canvas, its bottom middle at x, y, leaning over by `a` from there. */
export function stand(canvas, p, x, y, a = 0, middle = p.w >> 1) {
  const ctx = canvas.getContext('2d'), o = ctx.getImageData(0, 0, canvas.width, canvas.height), lean = -Math.sin(a);
  for (let j = 0; j < p.h; j++) for (let i = 0; i < p.w; i++) {
    const k = (j * p.w + i) * 4; if (!p.d[k + 3]) continue;
    // (only rows slide: columns that do too would break a mouth in two, and lift a foot off the ground)
    const v = y + j - p.h, u = x + i - middle + Math.round(lean * (j - p.h + 0.5));
    if (u >= 0 && v >= 0 && u < canvas.width && v < canvas.height) copy(p.d, k, o.data, (v * canvas.width + u) * 4);
  }
  ctx.putImageData(o, 0, 0);
}
