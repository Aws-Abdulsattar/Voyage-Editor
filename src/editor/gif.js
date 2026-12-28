/** Reads a GIF: every frame as it shows, as a canvas, with how long it shows (ms). (Browsers only give a page the first.) */
export function readGif(bytes) {
  const b = new Uint8Array(bytes), text = String.fromCharCode(...b.slice(0, 6));
  if (text !== 'GIF87a' && text !== 'GIF89a') throw new Error('it is not a GIF');
  const u16 = (p) => b[p] | (b[p + 1] << 8), W = u16(6), H = u16(8);
  let p = 13, delay = 100, clear = -1, dispose = 0;
  const table = (flags) => { const n = 2 << (flags & 7), t = b.subarray(p, p + n * 3); p += n * 3; return t; };
  const global = b[10] & 0x80 ? table(b[10]) : null;
  const screen = Object.assign(document.createElement('canvas'), { width: W, height: H }), ctx = screen.getContext('2d', { willReadFrequently: true }), out = [];
  const blocks = () => { const parts = []; while (p < b.length && b[p]) { parts.push(b.subarray(p + 1, p + 1 + b[p])); p += b[p] + 1; } p++; const all = new Uint8Array(parts.reduce((n, x) => n + x.length, 0)); let at = 0; for (const x of parts) { all.set(x, at); at += x.length; } return all; };
  while (p < b.length && b[p] !== 0x3b && out.length < 200) {
    if (b[p] === 0x21) {
      if (b[p + 1] === 0xf9) { const f = b[p + 3]; dispose = (f >> 2) & 7; delay = u16(p + 4) * 10 || 100; clear = f & 1 ? b[p + 6] : -1; }
      p += 2; blocks(); continue;
    }
    if (b[p] !== 0x2c) break;
    const x = u16(p + 1), y = u16(p + 3), w = u16(p + 5), h = u16(p + 7), flags = b[p + 9];
    p += 10;
    const colours = flags & 0x80 ? table(flags) : global, min = b[p++], pixels = unpack(blocks(), min, w * h);
    if (!colours) throw new Error('it has no colours');
    const before = dispose === 3 ? ctx.getImageData(0, 0, W, H) : null, part = ctx.getImageData(x, y, w, h), d = part.data;
    const rows = flags & 0x40 ? [[0, 8], [4, 8], [2, 4], [1, 2]].flatMap(([from, by]) => { const r = []; for (let i = from; i < h; i += by) r.push(i); return r; }) : null;
    for (let i = 0; i < w * h; i++) {
      const c = pixels[i];
      if (c === clear || c === undefined) continue;
      const row = Math.floor(i / w), at = ((rows ? rows[row] : row) * w + (i % w)) * 4;
      d[at] = colours[c * 3]; d[at + 1] = colours[c * 3 + 1]; d[at + 2] = colours[c * 3 + 2]; d[at + 3] = 255;
    }
    ctx.putImageData(part, x, y);
    const shot = Object.assign(document.createElement('canvas'), { width: W, height: H });
    shot.getContext('2d').drawImage(screen, 0, 0);
    out.push({ canvas: shot, delay });
    if (dispose === 2) ctx.clearRect(x, y, w, h); else if (before) ctx.putImageData(before, 0, 0);
    clear = -1; delay = 100; dispose = 0;
  }
  if (!out.length) throw new Error('it has no pictures in it');
  return out;
}
/** The packed colour numbers of one frame. */
function unpack(data, min, count) {
  const out = new Uint8Array(count), prefix = new Int16Array(4096), suffix = new Uint8Array(4096), stack = new Uint8Array(4097), clear = 1 << min, end = clear + 1;
  let size = min + 1, next = end + 1, old = -1, first = 0, bits = 0, held = 0, n = 0;
  for (let i = 0; i < clear; i++) suffix[i] = i;
  for (const byte of data) {
    held |= byte << bits; bits += 8;
    while (bits >= size && n < count) {
      let code = held & ((1 << size) - 1), top = 0;
      held >>= size; bits -= size;
      if (code === end) return out;
      if (code === clear) { size = min + 1; next = end + 1; old = -1; continue; }
      if (old < 0) { out[n++] = first = suffix[code]; old = code; continue; }
      const was = code;
      if (code >= next) { stack[top++] = first; code = old; }
      while (code >= clear) { stack[top++] = suffix[code]; code = prefix[code]; }
      stack[top++] = first = suffix[code];
      while (top && n < count) out[n++] = stack[--top];
      if (next < 4096) { prefix[next] = old; suffix[next] = first; next++; if (next === 1 << size && size < 12) size++; }
      old = was;
    }
  }
  return out;
}
