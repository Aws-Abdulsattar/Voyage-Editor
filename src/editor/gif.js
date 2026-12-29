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

/** 255 colours at most for these ([r, g, b, how many]): the same ones when they are few, else near ones. Fills `to` (their key -> its number). */
function palette(seen, to) {
  const out = new Uint8Array(768), all = [...seen.entries()];
  if (all.length <= 255) { all.forEach(([k, c], i) => { to.set(k, i); out.set(c.slice(0, 3), i * 3); }); return out; }
  // cut where the colours are farthest apart, the most used first, until there are enough groups
  const group = (list) => { let far = 0, by = 0, n = 0; for (const e of list) n += e[1][3]; for (let c = 0; c < 3; c++) { let lo = 255, hi = 0; for (const e of list) { const v = e[1][c]; if (v < lo) lo = v; if (v > hi) hi = v; } if (hi - lo > far) { far = hi - lo; by = c; } } return { list, by, n, worth: list.length > 1 ? far * Math.sqrt(n) : -1 }; };
  const groups = [group(all)];
  while (groups.length < 255) {
    let i = 0;
    for (let j = 1; j < groups.length; j++) if (groups[j].worth > groups[i].worth) i = j;
    const g = groups[i];
    if (g.worth <= 0) break;
    g.list.sort((p, q) => p[1][g.by] - q[1][g.by]);
    let at = 0, n = 0;
    while (at < g.list.length - 1 && n < g.n / 2) n += g.list[at++][1][3];
    groups.splice(i, 1, group(g.list.slice(0, at)), group(g.list.slice(at)));
  }
  groups.forEach((g, i) => { for (let c = 0; c < 3; c++) out[i * 3 + c] = Math.round(g.list.reduce((s, e) => s + e[1][c] * e[1][3], 0) / g.n); for (const [k] of g.list) to.set(k, i); });
  return out;
}
/** Colour numbers packed as a GIF has them (8 bits a colour). */
function pack(pixels) {
  const out = [], table = new Int16Array(4096 * 256), CLEAR = 256, END = 257;
  let size = 9, next = 258, held = 0, bits = 0, block = [], old = pixels[0];
  const byte = (v) => { block.push(v); if (block.length === 255) { out.push(255, ...block); block = []; } };
  const put = (code) => { held |= code << bits; bits += size; while (bits >= 8) { byte(held & 255); held >>>= 8; bits -= 8; } };
  put(CLEAR);
  for (let i = 1; i < pixels.length; i++) {
    const c = pixels[i], k = (old << 8) | c, has = table[k];
    if (has) { old = has; continue; }
    put(old);
    if (next === 4096) { put(CLEAR); table.fill(0); size = 9; next = 258; } else { if (next >= 1 << size) size++; table[k] = next++; }
    old = c;
  }
  put(old); put(END);
  if (bits > 0) byte(held & 255);
  if (block.length) out.push(block.length, ...block);
  out.push(0);
  return out;
}
/**
 * Makes a GIF that goes round and round: add(its pixels as getImageData gives them, with nothing see-through; how long it
 * shows, ms) for each frame, then done() for the file. Each pixel comes out `scale` pixels large. A frame keeps only what
 * is not as before, and has colours of its own.
 */
export function gifWriter(w, h, scale = 1) {
  const u16 = (v) => [v & 255, (v >> 8) & 255], parts = [new Uint8Array([...new TextEncoder().encode('GIF89a'), ...u16(w * scale), ...u16(h * scale), 0x70, 0, 0, 0x21, 0xff, 11, ...new TextEncoder().encode('NETSCAPE2.0'), 3, 1, 0, 0, 0])];
  let before = null, waits = null, owed = 0;
  // (a GIF counts in hundredths of a second: what is left over goes to the next frame)
  const flush = () => { if (!waits) return; const cs = Math.max(2, Math.round((waits.ms + owed) / 10)); owed += waits.ms - cs * 10; waits.head[4] = cs & 255; waits.head[5] = cs >> 8; parts.push(waits.head, waits.body); waits = null; };
  return {
    add(rgba, ms) {
      const now = new Uint32Array(rgba.buffer.slice(rgba.byteOffset, rgba.byteOffset + w * h * 4));
      let l = 0, t = 0, r = w - 1, b = h - 1;
      if (before) {
        l = w; t = h; r = -1; b = -1;
        for (let i = 0; i < now.length; i++) if (now[i] !== before[i]) { const x = i % w, y = (i - x) / w; if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
        if (r < 0) { waits.ms += ms; return; }
      }
      const seen = new Map(), to = new Map(), exact = new Set();
      for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) { const v = now[y * w + x]; if (!before || v !== before[y * w + x]) exact.add(v); }
      const few = exact.size <= 255, key = (v) => (few ? v & 0xffffff : ((v & 255) >> 2) | (((v >> 8) & 255) >> 2 << 6) | (((v >> 16) & 255) >> 2 << 12));
      for (let y = t; y <= b; y++) for (let x = l; x <= r; x++) {
        const v = now[y * w + x];
        if (before && v === before[y * w + x]) continue;
        const k = key(v), c = seen.get(k);
        if (c) c[3]++; else seen.set(k, [v & 255, (v >> 8) & 255, (v >> 16) & 255, 1]);
      }
      const colours = palette(seen, to), W = (r - l + 1) * scale, H = (b - t + 1) * scale, px = new Uint8Array(W * H);
      for (let y = t, o = 0; y <= b; y++) {
        const row = o;
        for (let x = l; x <= r; x++) { const v = now[y * w + x], c = before && v === before[y * w + x] ? 255 : to.get(key(v)); for (let s = 0; s < scale; s++) px[o++] = c; }
        for (let s = 1; s < scale; s++) { px.copyWithin(o, row, row + W); o += W; }
      }
      flush();
      const body = pack(px), head = new Uint8Array([0x21, 0xf9, 4, before ? 5 : 4, 0, 0, 255, 0, 0x2c, ...u16(l * scale), ...u16(t * scale), ...u16(W), ...u16(H), 0x87, ...colours, 8]);
      waits = { head, body: Uint8Array.from(body), ms };
      before = now;
    },
    done() { flush(); parts.push(new Uint8Array([0x3b])); return new Blob(parts, { type: 'image/gif' }); },
  };
}
