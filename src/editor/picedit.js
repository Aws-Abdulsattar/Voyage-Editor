/**
 * Pictures changed in the editor, live: painted on pixel by pixel (drawboard.js), made bigger or smaller, turned, flipped and moved.
 *
 * A picture being changed is an edit: the picture as it was (its pixels, its point, the points it is joined to the
 * character by, and a monster's body box and head) and what has been done to it (sized, turned so many degrees,
 * flipped, moved so many pixels). What it looks
 * like now is made from those, so turning it again starts from the picture as it was rather than from a turned copy
 * that has lost its corners. It is sized and turned about the point it is joined by (a weapon about the hand, a cap
 * about the brow), or about its own point when it has none (an NPC or a monster about its feet), so that point stays
 * where it is: a monster made bigger grows up from the ground. Made bigger or turned, pixels are moved whole (no
 * smoothing), as the game's pictures are drawn. Made smaller, a picture is averaged down: every pixel of it counts
 * towards the one it becomes, so a big drawing shrinks to a small one without going blocky or grainy, and turning it
 * after keeps it smooth.
 *
 * Nothing here is sent anywhere: the page shows an edit as it goes, and Save turns it into a picture of yours.
 */
/** A picture (its address) in a canvas of its own, to paint on. */
export async function loadCanvas(url) {
  const img = new Image();
  img.src = url;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  c.getContext('2d', { willReadFrequently: true }).drawImage(img, 0, 0);
  return c;
}

/**
 * Starts an edit of a picture (a canvas node: _canvas, origin, map...) found at `url`. `saved` is what Save kept of an
 * earlier edit of it ({ from, url, origin, map, e }): it starts from that picture as it was, with what was done to it.
 */
export async function startEdit(node, url, saved = null) {
  const pixels = await loadCanvas(saved ? saved.url : url);
  const vec = (v) => (Array.isArray(v) && v.length >= 2 ? [Number(v[0]) || 0, Number(v[1]) || 0] : null);
  const box = saved ? saved.box ?? null : vec(node.lt) && vec(node.rb) ? { lt: vec(node.lt), rb: vec(node.rb) } : null;
  const START = { scale: 1, angle: 0, flipX: false, flipY: false, dx: 0, dy: 0 };
  return {
    node, pixels, painted: false, live: null, v: 0,
    base: { canvas: saved ? saved.from : node._canvas, origin: [...(saved?.origin || node.origin || [0, 0])], map: structuredClone(saved ? saved.map ?? null : node.map ?? null),
      box: structuredClone(box), head: saved ? saved.head ?? null : vec(node.head) },
    e: { ...START, ...(saved?.e || {}) },
    e0: { ...START, ...(saved?.e || {}) },
  };
}
/** Whether an edit has changed its picture since it was started (painted, or sized, turned, flipped or moved more). */
export const touched = (ed) => !!ed && (ed.painted || ['scale', 'angle', 'flipX', 'flipY', 'dx', 'dy'].some((k) => (ed.e[k] ?? (k === 'scale' ? 1 : 0)) !== (ed.e0[k] ?? (k === 'scale' ? 1 : 0))));
/** Whether an edit sizes, turns or flips its picture (so its pixels are not the picture's as they were). */
export const turns = (e) => ((e.angle % 360) + 360) % 360 !== 0 || e.flipX || e.flipY || (e.scale ?? 1) !== 1;
/** Works out what an edit looks like now (edit.live), after anything about it changes. */
export function remake(edit) { edit.live = made(edit.pixels, edit.base, edit.e); edit.v++; return edit.live; }

/**
 * What pixels (a canvas) with a point, join points and a body box (base) look like sized, turned, flipped and moved
 * (e): { canvas, w, h, origin, map, box, head }. The box and the head move with the picture.
 */
export function made(pixels, base, e) {
  const w = pixels.width, h = pixels.height, o = base.origin || [0, 0], map = base.map && Object.keys(base.map).length ? base.map : null;
  const join = map ? Object.keys(map)[0] : null, pv = join ? [o[0] + map[join][0], o[1] + map[join][1]] : base.mid ? [w / 2, h / 2] : [o[0], o[1]];   // (mid: about its own middle)
  const dx = e.dx || 0, dy = e.dy || 0, moved = (v) => v && [v[0] + dx, v[1] + dy];
  if (!turns(e)) return { canvas: pixels, w, h, origin: [Math.round(o[0]) - dx, Math.round(o[1]) - dy], map: map && structuredClone(map), box: base.box && { lt: moved(base.box.lt), rb: moved(base.box.rb) }, head: moved(base.head) };
  let k = Math.min(8, Math.max(0.01, Number(e.scale) || 1));
  // made smaller, a picture is averaged down first, then turned (smoothly); made bigger, its pixels grow as blocks, as
  // the game's own pictures do
  if (k < 1) {
    const tw = Math.max(1, Math.round(w * k)), th = Math.max(1, Math.round(h * k)), sx = tw / w, sy = th / h;
    const small = shrink(pixels, tw, th);
    const at2 = (v) => v && [v[0] * sx, v[1] * sy];
    const smallBase = { origin: [o[0] * sx, o[1] * sy], map: map && Object.fromEntries(Object.entries(map).map(([key, v]) => [key, at2(v)])),
      box: base.box && { lt: at2(base.box.lt), rb: at2(base.box.rb) }, head: at2(base.head), mid: base.mid };
    const r = made(small, smallBase, { ...e, scale: 1, dx: 0, dy: 0, _shrunk: true });
    const round2 = (v) => v && v.map((n) => Math.round(n));
    return { ...r, origin: [Math.round(r.origin[0]) - dx, Math.round(r.origin[1]) - dy], map: r.map && Object.fromEntries(Object.entries(r.map).map(([key, v]) => [key, round2(v)])),
      box: r.box && { lt: [Math.round(r.box.lt[0]) + dx, Math.round(r.box.lt[1]) + dy], rb: [Math.round(r.box.rb[0]) + dx, Math.round(r.box.rb[1]) + dy] }, head: r.head && [Math.round(r.head[0]) + dx, Math.round(r.head[1]) + dy] };
  }
  const a = (e.angle * Math.PI) / 180, cos = Math.cos(a), sin = Math.sin(a), fx = e.flipX ? -1 : 1, fy = e.flipY ? -1 : 1;
  // a point of the picture as it was -> where it is now (sized and turned about the pivot), and back
  const fwd = (x, y) => { const X = (x - pv[0]) * fx * k, Y = (y - pv[1]) * fy * k; return [pv[0] + X * cos - Y * sin, pv[1] + X * sin + Y * cos]; };
  const back = (x, y) => { const X = x - pv[0], Y = y - pv[1]; return [pv[0] + ((X * cos + Y * sin) / k) * fx, pv[1] + ((-X * sin + Y * cos) / k) * fy]; };
  const cs = [fwd(0, 0), fwd(w, 0), fwd(0, h), fwd(w, h)], xs = cs.map((c) => c[0]), ys = cs.map((c) => c[1]);
  const x0 = Math.floor(Math.min(...xs) + 1e-6), y0 = Math.floor(Math.min(...ys) + 1e-6);
  const W = Math.max(1, Math.ceil(Math.max(...xs) - 1e-6) - x0), H = Math.max(1, Math.ceil(Math.max(...ys) - 1e-6) - y0);
  const src = pixels.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, out = new ImageData(W, H), d = out.data;
  const smooth = !!e._shrunk;   // (a picture averaged down is turned smoothly too: whole pixels would make its edges jagged)
  for (let j = 0; j < H; j++) {
    for (let i = 0; i < W; i++) {
      const [sx, sy] = back(x0 + i + 0.5, y0 + j + 0.5), t = (j * W + i) * 4;
      if (smooth) {
        // the four pixels nearest, each by how near it is (and how solid, so see-through ones don't darken the edge)
        const gx = sx - 0.5, gy = sy - 0.5, ax = Math.floor(gx), ay = Math.floor(gy), tx = gx - ax, ty = gy - ay;
        let r = 0, g = 0, b = 0, a = 0;
        for (let n = 0; n < 4; n++) {
          const px = ax + (n & 1), py = ay + (n >> 1);
          if (px < 0 || py < 0 || px >= w || py >= h) continue;
          const s = (py * w + px) * 4, A = src[s + 3] * ((n & 1) ? tx : 1 - tx) * ((n >> 1) ? ty : 1 - ty);
          r += src[s] * A; g += src[s + 1] * A; b += src[s + 2] * A; a += A;
        }
        if (a > 0) { d[t] = r / a; d[t + 1] = g / a; d[t + 2] = b / a; d[t + 3] = a; }
        continue;
      }
      const ix = Math.floor(sx), iy = Math.floor(sy);
      if (ix < 0 || iy < 0 || ix >= w || iy >= h) continue;
      const s = (iy * w + ix) * 4;
      d[t] = src[s]; d[t + 1] = src[s + 1]; d[t + 2] = src[s + 2]; d[t + 3] = src[s + 3];
    }
  }
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  canvas.getContext('2d').putImageData(out, 0, 0);
  const at = (x, y) => { const q = fwd(x, y); return [Math.round(q[0] - x0), Math.round(q[1] - y0)]; };
  const O = at(o[0], o[1]);
  let m2 = null;
  if (map) { m2 = {}; for (const [key, v] of Object.entries(map)) { const P = at(o[0] + v[0], o[1] + v[1]); m2[key] = [P[0] - O[0], P[1] - O[1]]; } }
  // a monster's body box (lt to rb, about its point) and head, where they are on the picture now
  let box = null, head = null;
  if (base.box) {
    const { lt, rb } = base.box, cs2 = [[lt[0], lt[1]], [rb[0], lt[1]], [rb[0], rb[1]], [lt[0], rb[1]]].map(([x, y]) => at(o[0] + x, o[1] + y));
    const bx = cs2.map((c) => c[0] - O[0] + dx), by = cs2.map((c) => c[1] - O[1] + dy);
    box = { lt: [Math.min(...bx), Math.min(...by)], rb: [Math.max(...bx), Math.max(...by)] };
  }
  if (base.head) { const P = at(o[0] + base.head[0], o[1] + base.head[1]); head = [P[0] - O[0] + dx, P[1] - O[1] + dy]; }
  return { canvas, w: W, h: H, origin: [O[0] - dx, O[1] - dy], map: m2, box, head };
}
/**
 * A picture (a canvas) made smaller, tw by th, by averaging: each pixel it becomes is the mix of every pixel that falls
 * on it, by how much of each does and how solid each is (so see-through pixels don't darken the edges). The browser's
 * own drawing looks at only a few of them, which leaves a big picture made much smaller blocky and grainy.
 */
export function shrink(pixels, tw, th) {
  const w = pixels.width, h = pixels.height, rx = w / tw, ry = h / th;
  const src = pixels.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  // for each column (row) of the smaller picture, the columns (rows) of the picture that fall on it: [at, how much, ...]
  const spans = (n, r, max) => Array.from({ length: n }, (_, i) => {
    const from = i * r, to = Math.min(max, from + r), out = [];
    for (let x = Math.floor(from); x < to; x++) { const c = Math.min(x + 1, to) - Math.max(x, from); if (c > 1e-9) out.push(x, c); }
    return out;
  });
  const cols = spans(tw, rx, w), rows = spans(th, ry, h);
  // across first (tw by h), each colour already weighted by how solid it is; then down
  const mid = new Float32Array(tw * h * 4);
  for (let y = 0; y < h; y++) {
    for (let i = 0; i < tw; i++) {
      const sp = cols[i];
      let r = 0, g = 0, b = 0, a = 0;
      for (let n = 0; n < sp.length; n += 2) {
        const s = (y * w + sp[n]) * 4, A = src[s + 3] * sp[n + 1];
        r += src[s] * A; g += src[s + 1] * A; b += src[s + 2] * A; a += A;
      }
      const t = (y * tw + i) * 4;
      mid[t] = r; mid[t + 1] = g; mid[t + 2] = b; mid[t + 3] = a;
    }
  }
  const out = new ImageData(tw, th), d = out.data, area = rx * ry;
  for (let j = 0; j < th; j++) {
    const sp = rows[j];
    for (let i = 0; i < tw; i++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let n = 0; n < sp.length; n += 2) {
        const s = (sp[n] * tw + i) * 4, c = sp[n + 1];
        r += mid[s] * c; g += mid[s + 1] * c; b += mid[s + 2] * c; a += mid[s + 3] * c;
      }
      if (a <= 0) continue;
      const t = (j * tw + i) * 4;
      d[t] = r / a; d[t + 1] = g / a; d[t + 2] = b / a; d[t + 3] = a / area;
    }
  }
  const c = document.createElement('canvas');
  c.width = tw; c.height = th;
  c.getContext('2d').putImageData(out, 0, 0);
  return c;
}

/**
 * A picture in another size, its pixels kept as sharp as they can be: larger, each becomes a plain square first, so only
 * where two of them share a pixel of the new one are they mixed. (The browser's own way smears them.)
 */
export function sized(c, w, h) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  const k = w > c.width || h > c.height ? Math.max(2, Math.ceil(Math.max(w / c.width, h / c.height)) * 2) : 1, o = document.createElement('canvas');
  o.width = c.width * k; o.height = c.height * k;
  const g = o.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false; g.drawImage(c, 0, 0, o.width, o.height);
  return w === o.width && h === o.height ? o : shrink(o, w, h);
}

/** A canvas as a PNG. */
export const pngOf = (canvas) => new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('The picture could not be made.'))), 'image/png'));
