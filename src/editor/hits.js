/**
 * Hit numbers of your own. A set is an item (5600000 to 5600999): whoever has used it shows its digits over what they
 * hit, in place of the game's. Its pictures are in the item's own node, in rows named as in Effect/BasicEff.img:
 *   own/numbers/NoRed1, NoRed0    a hit: its first digit, which is larger, and the rest (NoRed0/Miss: a miss)
 *   own/numbers/NoCri1, NoCri0    a critical, the same (NoCri1/effect: the splash behind it)
 *   own/numbers/gap               pixels more (or fewer) between two digits
 *   own/numbers/bigger            how large a first digit made from the others is, in percent of them (0: they are left alone)
 * What a set has no picture for is the game's. The game's own can be changed too, the damage you take (NoViolet) and
 * healing (NoBlue) with it: that is one record of a kind of its own ('hits', number 1), published as one file of the
 * customs folder (HITS_FILE) which the client lays over the game's as it loads them.
 */
export const HITS = [5600000, 5600999], HITS_FILE = 'Item/CustomHitNumbers.img', GAME_HITS = { kind: 'hits', id: 1, name: 'The game’s hit numbers' };
export const isHits = (id) => id >= HITS[0] && id <= HITS[1];
export const DIGITS = [...'0123456789'];
/** The groups of rows: what each is called, its row of first digits and the row of the others, and what else is in them. */
export const HIT_GROUPS = {
  hit: { name: 'Hits', big: 'NoRed1', small: 'NoRed0', miss: true }, crit: { name: 'Criticals', big: 'NoCri1', small: 'NoCri0', splash: true },
  hurt: { name: 'Damage you take', big: 'NoViolet1', small: 'NoViolet0', miss: true, game: true }, heal: { name: 'Healing', big: 'NoBlue1', small: 'NoBlue0', game: true },
};
/** The groups a record has: a set has the two of its wearer's hits, the game's own has all. */
export const groupsOf = (kind) => Object.keys(HIT_GROUPS).filter((g) => kind === 'hits' || !HIT_GROUPS[g].game);
/** Every place of a group: [row, key]. */
export const placesOf = (g) => { const { big, small, miss, splash } = HIT_GROUPS[g]; return [...DIGITS.map((d) => [small, d]), ...DIGITS.map((d) => [big, d]), ...(miss ? [[small, 'Miss']] : []), ...(splash ? [[big, 'effect']] : [])]; };
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o), isPic = (n) => isObj(n) && typeof n._canvas === 'string';
const whole = (v, lo, hi, or) => { const n = Math.round(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : or; };

/** How a set is kept, made safe. */
export function cleanHits(numbers, kind = 'item') {
  const out = {}, given = isObj(numbers) ? numbers : {};
  for (const g of groupsOf(kind)) for (const [row, key] of placesOf(g)) if (isPic(given[row]?.[key])) (out[row] ??= {})[key] = given[row][key];
  out.gap = whole(given.gap, -30, 60, 0);
  const paint = {};   // the colours each group was last given, to go on from
  for (const g of groupsOf(kind)) { const p = given.paint?.[g], hex = (c, or) => (/^#[0-9a-f]{6}$/i.test(c) ? c.toLowerCase() : or), fill = isObj(p) && (Array.isArray(p.fill) ? p.fill : Object.values(p.fill || {})).map((c) => hex(c, '')).filter(Boolean).slice(0, 6); if (fill?.length) paint[g] = { fill, edge: hex(p.edge, '#ffffff'), line: hex(p.line, '#000000'), glow: hex(p.glow, '#ffaa22') }; }
  if (Object.keys(paint).length) out.paint = paint;
  out.bigger = given.bigger === undefined ? BIGGER : Number(given.bigger) ? whole(given.bigger, 100, 300, BIGGER) : 0;
  return out;
}
/** How much larger the game's first digits are than the rest, in percent. */
export const BIGGER = 119;
/** How much larger its criticals are than its hits. */
export const CRIT_SMALL = 38 / 33;
export const hasPictures = (numbers) => Object.values(numbers || {}).some((row) => isObj(row) && Object.values(row).some(isPic));
/** A set (or null) over `base`: what each place shows. */
export function overHits(base, numbers) { const out = { ...base }; for (const g of Object.keys(HIT_GROUPS)) for (const row of [HIT_GROUPS[g].big, HIT_GROUPS[g].small]) if (numbers?.[row]) out[row] = { ...base[row], ...numbers[row] }; return out; }
/** As the game gets it: without what only the editor needs (what a picture was coloured from), or null when nothing is changed. */
export function publishedHits(numbers, kind = 'item') {
  const c = cleanHits(numbers, kind), out = {};
  for (const [row, pics] of Object.entries(c)) if (isObj(pics) && row !== 'paint') out[row] = Object.fromEntries(Object.entries(pics).map(([k, { from, made, ...n }]) => [k, n]));
  if (c.gap) out.gap = c.gap;
  return Object.keys(out).length ? out : null;
}

/**
 * Where a number's pictures stand, from the middle of it at (0, 0), as the client places them (its effects.js):
 * `pics(row, key)` gives { img, ox } of a place, `value` 0 is a miss. Null while a picture isn't there.
 */
export function layHit(pics, g, value, gap = 0, random = Math.random) {
  const { big, small, splash } = HIT_GROUPS[g];
  if (!value) { const m = pics(g === 'hurt' ? 'NoViolet0' : 'NoRed0', 'Miss'); return m && [{ img: m.img, x: -Math.trunc(m.img.width / 2), y: -m.img.height }]; }
  const out = [];
  let width = splash ? 30 : 0, overlap = 0;
  for (const [i, ch] of [...String(value)].entries()) {
    const p = pics(i ? small : big, ch);
    if (!p) return null;
    const x = width - overlap + (i ? gap : 0);
    out.push({ img: p.img, x, y: 57 - (i % 2 === 0 ? 4 : 1) - Math.trunc(random() * 2) - p.img.height });
    width = x + p.img.width;
    overlap = Math.trunc(((p.img.width - p.ox) * 3) / 5);
  }
  const fx = splash && pics(big, 'effect');
  if (fx) out.unshift({ img: fx.img, x: 0, y: 0, clip: Math.min(width, fx.img.width) });
  for (const p of out) { p.x -= Math.trunc(width / 2); p.y -= 47; }
  return out;
}
/** A number drawn once, in a canvas of its own as large as it is. */
export function hitCanvas(make, pics, g, value, gap = 0) {
  const list = layHit(pics, g, value, gap, () => 0);
  if (!list) return null;
  const w = (p) => p.clip || p.img.width, l = Math.min(...list.map((p) => p.x)), t = Math.min(...list.map((p) => p.y)), r = Math.max(...list.map((p) => p.x + w(p))), b = Math.max(...list.map((p) => p.y + p.img.height));
  const c = make(r - l, b - t), ctx = c.getContext('2d');
  for (const p of list) ctx.drawImage(p.img, 0, 0, w(p), p.img.height, p.x - l, p.y - t, w(p), p.img.height);
  return c;
}

// ---------------------------------------------------------------- colours
/** Ready-made colours: a name, the fill from top to bottom, the line round it and the outline, and the splash's glow. */
export const HIT_COLOURS = [
  ['Ice', ['#ffffff', '#7fd8ff', '#2a6cff'], '#ffffff', '#0a1a4a', '#58b8ff'], ['Leaf', ['#e9ff8a', '#4fd35a', '#0b7a4b'], '#ffffff', '#06281a', '#7be36a'], ['Gold', ['#fff6c2', '#ffd23c', '#b86a00'], '#ffffff', '#3a1c00', '#ffc83c'],
  ['Rose', ['#ffd9ec', '#ff6fb0', '#c2186b'], '#ffffff', '#3c0520', '#ff8cc0'], ['Night', ['#c9b6ff', '#6a3df0', '#1c0a5c'], '#e8e0ff', '#0a0420', '#8a5cff'], ['Ember', ['#ffe08a', '#ff5a1f', '#6b0a0a'], '#2a0500', '#ffb347', '#ff7a2a'],
  ['Silver', ['#ffffff', '#c3ccd8', '#6d7888'], '#ffffff', '#1b2028', '#c3ccd8'], ['Rainbow', ['#ff4d4d', '#ffb52e', '#59d64a', '#2fa8ff', '#a24dff'], '#ffffff', '#1a1030', '#ffd24d'],
].map(([name, fill, edge, line, glow]) => ({ name, fill, edge, line, glow }));
/** The game's own, to begin from. */
export const GAME_COLOURS = { hit: { fill: ['#ff3311', '#ff8811', '#ffee00'], edge: '#ffffff', line: '#000000', glow: '#ffaa22' }, crit: { fill: ['#cc0011', '#ee2266', '#ff55dd'], edge: '#ffffff', line: '#000000', glow: '#ffaa22' }, hurt: { fill: ['#7722ee', '#bb11ee', '#ff11dd'], edge: '#ffffff', line: '#000000', glow: '#ffaa22' }, heal: { fill: ['#11eeff', '#1188ff', '#1122ff'], edge: '#ffffff', line: '#000000', glow: '#ffaa22' } };
const rgb = (c) => { const n = parseInt(String(c).slice(1), 16) || 0; return [n >> 16, (n >> 8) & 255, n & 255]; };
/** The colour a part of the way down (0 to 1) a list of colours. */
export function along(fill, t) {
  const l = fill.length ? fill : ['#ffffff'], at = Math.min(1, Math.max(0, t)) * (l.length - 1), i = Math.min(l.length - 1, Math.floor(at)), a = rgb(l[i]), b = rgb(l[Math.min(l.length - 1, i + 1)]);
  return a.map((v, k) => v + (b[k] - v) * (at - i));
}
/**
 * A digit in other colours: `data` (RGBA, w wide) is changed where it is. Each pixel is a mix of the fill's colour on its
 * line (what most of it has there), white (the light line round it) and black (the outline): the same mix is made of the new three, so soft edges
 * and shading stay. A digit with no colour in it is taken as light on a dark outline. `flat`: the splash, whose glow is
 * one colour from top to bottom.
 */
export function colourDigit(data, w, { fill, edge = '#ffffff', line = '#000000', glow = null }, flat = false) {
  const h = data.length / 4 / w, to = flat ? [glow || fill[0]] : fill, E = rgb(flat ? '#ffffff' : edge), L = rgb(line), rows = [];
  const chroma = (i) => Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]);
  let most = 0, top = h, bottom = 0;
  for (let y = 0; y < h; y++) {
    let c = 0, n = 0, max = 0, sum = 0;
    for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (data[i + 3] > 40) c = Math.max(c, chroma(i)); }
    for (let x = 0; x < w && c; x++) { const i = (y * w + x) * 4; if (data[i + 3] > 40 && chroma(i) >= c * 0.8) { n++; sum += chroma(i); max += Math.max(data[i], data[i + 1], data[i + 2]); } }
    rows.push(n ? { c: sum / n, max: max / n } : { c: 0, max: 0 });
    if (c > most) most = c;
  }
  const plain = most < 40, strong = (r) => r.c >= most * (flat ? 0.99 : 0.55);
  for (let y = 0; y < h; y++) if (plain ? [...Array(w).keys()].some((x) => data[(y * w + x) * 4 + 3] > 40) : rows[y].c >= most * 0.3) { top = Math.min(top, y); bottom = y; }
  /** The fill's own colour on a line: a line with next to none takes the nearest line's. */
  const near = (y) => { for (let d = 0; d < h; d++) for (const r of [rows[y - d], rows[y + d]]) if (r && strong(r)) return r; return { c: 255, max: 255 }; };
  for (let y = 0; y < h; y++) {
    const F = near(y), G = along(to, bottom > top ? (y - top) / (bottom - top) : 0);
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (!data[i + 3]) continue;
      const max = Math.max(data[i], data[i + 1], data[i + 2]) / 255, a = plain ? max : chroma(i) > F.c * 0.88 ? 1 : chroma(i) / F.c, b = plain ? 0 : Math.min(1 - a, Math.max(0, max - (a * F.max) / 255)), k = Math.max(0, 1 - a - b);
      for (let n = 0; n < 3; n++) data[i + n] = Math.round(a * G[n] + b * E[n] + k * L[n]);
    }
  }
  return data;
}

// ---------------------------------------------------------------- one picture with all ten on it
/**
 * Where the ten digits are on a picture: [{ x, y, w, h }] in the order they stand in, all of a line equally tall so they
 * stay on one line. They are told apart by the empty columns between them; where that doesn't give ten, it is cut in
 * equal parts. `lines`: how many lines they are in (ten, or five and five).
 */
export function cutTen(data, w, h, lines = 1) {
  const out = [], each = 10 / lines, solid = (x, y) => data[(y * w + x) * 4 + 3] > 20;
  for (let l = 0; l < lines; l++) {
    const y0 = Math.floor((l * h) / lines), y1 = Math.floor(((l + 1) * h) / lines), runs = [];
    let from = -1;
    for (let x = 0; x <= w; x++) {
      let ink = false;
      if (x < w) for (let y = y0; y < y1 && !ink; y++) ink = solid(x, y);
      if (ink && from < 0) from = x; else if (!ink && from >= 0) { runs.push([from, x]); from = -1; }
    }
    const spans = runs.length === each ? runs : Array.from({ length: each }, (_, i) => [Math.floor((i * w) / each), Math.floor(((i + 1) * w) / each)]);
    let top = y1, bottom = y0;
    for (let y = y0; y < y1; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { top = Math.min(top, y); bottom = Math.max(bottom, y + 1); break; }
    if (bottom <= top) { top = y0; bottom = y1; }
    for (const [a, b] of spans) out.push({ x: a, y: top, w: Math.max(1, b - a), h: bottom - top });
  }
  return out;
}
/** Takes a plain background out: every pixel like the corner's that is joined to an edge. */
export function takeBackground(data, w, h, near = 40) {
  const at = (x, y) => (y * w + x) * 4, c = [data[0], data[1], data[2]], like = (i) => data[i + 3] > 0 && Math.abs(data[i] - c[0]) + Math.abs(data[i + 1] - c[1]) + Math.abs(data[i + 2] - c[2]) <= near, todo = [];
  if (data[3] < 250) return false;
  for (let x = 0; x < w; x++) todo.push([x, 0], [x, h - 1]);
  for (let y = 0; y < h; y++) todo.push([0, y], [w - 1, y]);
  while (todo.length) { const [x, y] = todo.pop(); if (x < 0 || y < 0 || x >= w || y >= h || !like(at(x, y))) continue; data[at(x, y) + 3] = 0; todo.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]); }
  return true;
}
