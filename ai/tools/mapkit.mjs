/** What the map tools work with: the sets and their pieces, the view, where backgrounds show, copying between maps, what floats. */
import { MapDoc, nextKey } from '../../src/editor/mapdoc.js';
import { isObj, wrong } from '../kit.mjs';

// ---------------------------------------------------------------- the sets
const DIR = { tile_set: 'Tile', object_set: 'Obj', background_set: 'Back' };
const trees = new Map();
/** A set's tree (the game's are kept; the person's own pictures are read each time). */
export async function setTree(dir, set) {
  const key = `${dir}/${set}`;
  if (set !== 'custom' && trees.has(key)) return trees.get(key);
  const r = await fetch(`/assets/Map/${dir}/${encodeURIComponent(set)}.img.json`), t = r.ok ? await r.json() : null;
  if (t && set !== 'custom') { trees.set(key, t); if (trees.size > 400) trees.delete(trees.keys().next().value); }
  return t;
}
const numbers = (o) => Object.keys(o || {}).filter((k) => /^\d+$/.test(k)).sort((p, q) => p - q);
/** The frames of a piece: its pictures in order. */
export const framesOf = (n) => (typeof n?._canvas === 'string' ? [n] : numbers(n).map((k) => n[k]).filter((f) => typeof f?._canvas === 'string'));
/** The points people sit at on an object's picture, as the game has them, from the object's own point. */
export const seatsOf = (n) => Object.values(isObj(n?.seat) ? n.seat : {}).filter((s) => Array.isArray(s) && s.length === 2 && s.every(Number.isFinite));
/** Every piece of a set: [{ name, group, kind, node, frames }]. */
export function piecesOf(kind, t) {
  const out = [], add = (name, group, sub, node) => { const f = framesOf(node); if (f.length) out.push({ name, group, kind: sub, node, frames: f }); };
  if (kind === 'tile_set') { for (const [u, l] of Object.entries(t)) if (u !== 'info' && isObj(l)) for (const no of Object.keys(l)) if (isObj(l[no])) add(`${u}/${no}`, u, '', l[no]); }
  else if (kind === 'background_set') { for (const no of numbers(t.back)) add(no, 'still', '', t.back[no]); for (const no of numbers(t.ani)) add(`ani ${no}`, 'animated', '', t.ani[no]); }
  else for (const [l0, g] of Object.entries(t)) if (isObj(g)) for (const [l1, s] of Object.entries(g)) if (isObj(s)) for (const [l2, n] of Object.entries(s)) if (isObj(n)) add(`${l0}/${l1}/${l2}`, l0, l1, n);
  return out;
}
export const piecesIn = async (kind, set) => { const t = await setTree(DIR[kind], set); return t ? piecesOf(kind, t) : null; };
let index = null;
/** The groups in every object set, to look for by name: [{ set, group, kinds: { nature: 12 } }]. */
export async function objectGroups(sets) {
  if (index) return index;
  const out = [];
  for (let i = 0; i < sets.length; i += 24) {
    await Promise.all(sets.slice(i, i + 24).filter((s) => s !== 'custom').map(async (set) => {
      const by = new Map();
      for (const p of await piecesIn('object_set', set) || []) { const k = by.get(p.group) || by.set(p.group, {}).get(p.group); k[p.kind] = (k[p.kind] || 0) + 1; }
      for (const [group, kinds] of by) out.push({ set, group, kinds });
    }));
  }
  return (index = out.sort((p, q) => p.set.localeCompare(q.set) || p.group.localeCompare(q.group)));
}
/** A piece in words: its size, its point, how it is ordered, what else it has. */
export function pieceLine(p, kind) {
  const f = p.frames[0], [ox, oy] = f.origin || [0, 0], seats = seatsOf(p.node), out = [`${p.name}  ${f._w}x${f._h}`];
  if (kind === 'tile_set') { out.push(`covers x ${-ox} to ${f._w - ox}, y ${-oy} to ${f._h - oy} from its point`, `z ${p.node.z ?? 0}`); const fh = Object.values(isObj(p.node.foothold) || Array.isArray(p.node.foothold) ? p.node.foothold : {}).filter(Array.isArray); if (fh.length) out.push(`ground through ${fh.map((q) => `(${q.join(', ')})`).join(' ')}`); }
  else out.push(`point (${ox}, ${oy})`);
  if (p.frames.length > 1) out.push(`${p.frames.length} frames`);
  if (seats.length) out.push(`${seats.length} seat${seats.length > 1 ? 's' : ''}`);
  return out.join('; ');
}

// ---------------------------------------------------------------- the view
export const SCREEN = [800, 600], LIFT = 50;   // (the view's middle is this much over the player's feet)
/** The edges of what the view may show, as the game takes them. */
export function edges(doc) {
  const i = doc.tree.info || {}, f = doc.footholds();
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const { n } of f) { l = Math.min(l, n.x1, n.x2); r = Math.max(r, n.x1, n.x2); t = Math.min(t, n.y1, n.y2); b = Math.max(b, n.y1, n.y2); }
  if (!f.length) { l = -400; r = 400; t = -300; b = 300; }
  return { l: i.VRLeft ?? l + 10, r: i.VRRight ?? r - 10, t: i.VRTop ?? t - 135, b: i.VRBottom ?? b + 110 };
}
/** What a player at (x, y) sees: { l, t, r, b } on the map. */
export function viewAt(doc, [x, y], [w, h] = SCREEN) {
  const e = edges(doc), hold = (v, lo, hi, size) => (hi - lo < size ? (lo + hi - size) / 2 : Math.max(lo, Math.min(hi - size, v))), l = Math.round(hold(x - w / 2, e.l, e.r, w)), t = Math.round(hold(y - LIFT - h / 2, e.t, e.b, h));
  return { l, t, r: l + w, b: t + h };
}
/** Where players arrive. */
export function start(doc) { const p = Object.values(doc.tree.portal || {}).find((q) => q?.pt === 0); return p ? [p.x, p.y + 10] : [0, 0]; }
const DRIFTS = { x: new Set([4, 6]), y: new Set([5, 7]) };
/**
 * Where a background's own point is on the map while the view's middle is at `mid`: its x + mid x * (100 + rx) / 100, and
 * so with y. (On a screen of 800 by 600; one that drifts by itself has no place along that way: null.)
 */
export const shownAt = (b, [mx, my]) => [DRIFTS.x.has(b.type) ? null : Math.round(b.x + (mx * (100 + b.rx)) / 100), DRIFTS.y.has(b.type) ? null : Math.round(b.y + (my * (100 + b.ry)) / 100)];
/** The x and y to store for a background's own point to be at `at` then. */
export const storedFor = ({ type, rx, ry }, at, [mx, my]) => [DRIFTS.x.has(type) ? at[0] : Math.round(at[0] - (mx * (100 + rx)) / 100), DRIFTS.y.has(type) ? at[1] : Math.round(at[1] - (my * (100 + ry)) / 100)];
export const middle = (v) => [(v.l + v.r) / 2, (v.t + v.b) / 2];
/** A background's first picture. */
export async function backPicture(b) { const t = await setTree('Back', b.bS); return framesOf(t?.[b.ani === 1 ? 'ani' : 'back']?.[b.no])[0] || null; }
/** From its own point to the middle of its bottom edge. */
export const footOf = (pic, flip) => { const [ox, oy] = pic?.origin || [0, 0], w = pic?._w || 0, h = pic?._h || 0; return [Math.round(flip ? ox - w / 2 : w / 2 - ox), h - oy]; };
/** Where each background's picture is seen from a place: [{ path, n, box }] (box null along a way it drifts or repeats). */
export async function backsSeen(doc, player) {
  const mid = middle(viewAt(doc, player)), out = [];
  for (const it of doc.items().filter((y) => y.kind === 'back')) {
    const pic = await backPicture(it.n), [x, y] = shownAt(it.n, mid), [fx, fy] = footOf(pic, it.n.f), w = pic?._w || 0, h = pic?._h || 0;
    out.push({ it, w, h, l: x === null ? null : Math.round(x + fx - w / 2), t: y === null ? null : y + fy - h });
  }
  return out;
}

// ---------------------------------------------------------------- pictures on the map
/** The box of an object's or a tile's picture on the map: { l, t, r, b }; null when its set hasn't it. */
export async function boxOf(doc, it) {
  const n = it.n, node = it.kind === 'tile' ? (await setTree('Tile', doc.tree[it.layer]?.info?.tS))?.[n.u]?.[n.no] : (await setTree('Obj', n.oS))?.[n.l0]?.[n.l1]?.[n.l2], pic = framesOf(node)[0];
  if (!pic) return null;
  const [ox, oy] = pic.origin || [0, 0], w = pic._w || 0, h = pic._h || 0, l = n.f && it.kind === 'obj' ? it.x + ox - w : it.x - ox;
  return { l, t: it.y - oy, r: l + w, b: it.y - oy + h, node };
}
const REACH = 14;
/**
 * Objects that hang in the air: joined to no ground, tile, rope or edge of the view, neither themselves nor by the
 * objects they touch. A piece on another piece is held by it, so a sail on a mast on a deck is fine.
 */
export async function floating(doc) {
  const items = doc.items(), objs = [], tiles = [], e = edges(doc), hit = (p, q, by = 0) => p.l < q.r + by && p.r > q.l - by && p.t < q.b + by && p.b > q.t - by;
  for (const it of items) if (it.kind === 'obj' || it.kind === 'tile') { const b = await boxOf(doc, it); if (b) (it.kind === 'obj' ? objs : tiles).push({ it, ...b }); }
  const ground = doc.footholds().map((f) => ({ l: Math.min(f.n.x1, f.n.x2), r: Math.max(f.n.x1, f.n.x2), n: f.n })), ropes = items.filter((y) => y.kind === 'rope').map((y) => ({ l: y.x - 6, r: y.x + 6, t: y.n.y1, b: y.n.y2 }));
  const over = (o, f) => {   // (the ground passes through it, or just under it)
    if (f.r < o.l || f.l > o.r) return false;
    if (f.l === f.r) return Math.min(f.n.y1, f.n.y2) < o.b && Math.max(f.n.y1, f.n.y2) > o.t;
    const at = (x) => f.n.y1 + ((f.n.y2 - f.n.y1) * (x - f.n.x1)) / (f.n.x2 - f.n.x1), a = at(Math.max(o.l, f.l)), b = at(Math.min(o.r, f.r));
    return Math.min(a, b) <= o.b + REACH && Math.max(a, b) >= o.t;
  };
  const held = new Set(objs.filter((o) => o.b >= e.b - 4 || o.t <= e.t + 4 || o.l <= e.l + 4 || o.r >= e.r - 4 || ground.some((f) => over(o, f)) || tiles.some((t) => hit(o, t, REACH)) || ropes.some((t) => hit(o, t, 4))));
  for (let queue = [...held]; queue.length;) { const next = []; for (const h of queue) for (const o of objs) if (!held.has(o) && hit(o, h, 4)) { held.add(o); next.push(o); } queue = next; }
  // (what is under the lowest floor there is in front of the ground, not in the air)
  const buried = (o) => { const x = (o.l + o.r) / 2; return !doc.groundBelow(x, o.b) && ground.some((f) => f.l < f.r && x >= f.l && x <= f.r && Math.min(f.n.y1, f.n.y2) <= o.b); };
  return objs.filter((o) => !held.has(o) && !buried(o)).map((o) => {
    const x = (o.l + o.r) / 2, g = doc.groundBelow(x, o.b);
    return { path: o.it.path.join('/'), piece: `${o.it.n.oS}/${o.it.n.l0}/${o.it.n.l1}/${o.it.n.l2}`, x: Math.round(x), bottom: o.b, gap: g ? g.y - o.b : null, ground: g?.y ?? null };
  });
}
/** Where one can sit on the objects of a map, and no seat is yet: [[x, y, path]]. */
export async function freeSeats(doc) {
  const have = new Set(doc.items().filter((y) => y.kind === 'seat').map((y) => `${y.x},${y.y}`)), out = [];
  for (const it of doc.items().filter((y) => y.kind === 'obj')) for (const s of seatsOf((await setTree('Obj', it.n.oS))?.[it.n.l0]?.[it.n.l1]?.[it.n.l2])) { const x = it.x + (it.n.f ? -s[0] : s[0]), y = it.y + s[1]; if (!have.has(`${x},${y}`)) { have.add(`${x},${y}`); out.push([x, y, it.path.join('/')]); } }
  return out;
}

// ---------------------------------------------------------------- from one map onto another
/**
 * Puts what is on one map on another, exactly as it is there (its order, which way it faces, every field), moved by
 * (dx, dy). `what`: of COPIED. `area`: only what is in it (ground is cut at its sides). Gives { counts, layers, first }:
 * how many of each, layers that had to become others, and the first path of each kind.
 */
export function copyOnto(doc, from, { what, area = null, dx = 0, dy = 0 }) {
  const wants = (k) => what.includes(k), src = from.tree, dst = doc.tree, counts = {}, first = {}, layers = new Map(), moved = [];
  const box = area ? { l: Math.min(area[0], area[2]), t: Math.min(area[1], area[3]), r: Math.max(area[0], area[2]), b: Math.max(area[1], area[3]) } : null, inside = (x, y) => !box || (x >= box.l && x <= box.r && y >= box.t && y <= box.b);
  const did = (k, path) => { counts[k] = (counts[k] || 0) + 1; first[k] ??= path.join('/'); };
  const items = from.items(), onLayer = (l, kind) => items.filter((y) => y.kind === kind && y.layer === l && inside(y.x, y.y));
  // a layer's tiles are all of one set: where that layer has another's already, the whole layer goes to the nearest that is free
  for (let l = 0; l < 8; l++) {
    const tiles = wants('tiles') ? onLayer(l, 'tile') : [], set = src[l]?.info?.tS;
    let to = l;
    if (tiles.length) { to = doc.tileLayer(l, set); if (to === null) wrong(`Every layer has tiles of another set already, so the ${set} tiles of layer ${l} have no place. Remove some first.`); ((dst[to] ??= {}).info ??= {}).tS = set; }
    if (to !== l) moved.push([l, to]);
    layers.set(l, to);
    for (const t of tiles) did('tiles', doc.add([String(to), 'tile'], { ...structuredClone(t.n), x: t.x + dx, y: t.y + dy }));
    if (wants('objects')) for (const o of onLayer(l, 'obj')) did('objects', doc.add([String(to), 'obj'], { ...structuredClone(o.n), x: o.x + dx, y: o.y + dy }));
  }
  const ids = new Map();
  if (wants('ground')) {
    let id = doc.footholds().reduce((m, f) => Math.max(m, f.id), 0) + 1;
    const groups = new Map(), put = [];
    for (const f of from.footholds()) {
      let { x1, y1, x2, y2 } = f.n;
      if (box) {
        if (x1 === x2) { if (x1 < box.l || x1 > box.r || Math.max(y1, y2) < box.t || Math.min(y1, y2) > box.b) continue; }
        else {
          const at = (x) => Math.round(f.n.y1 + ((f.n.y2 - f.n.y1) * (x - f.n.x1)) / (f.n.x2 - f.n.x1)), a = Math.max(box.l, Math.min(x1, x2)), b = Math.min(box.r, Math.max(x1, x2));
          if (a >= b || (at(a) < box.t && at(b) < box.t) || (at(a) > box.b && at(b) > box.b)) continue;
          if (x1 < x2) [x1, y1, x2, y2] = [a, at(a), b, at(b)]; else [x1, y1, x2, y2] = [b, at(b), a, at(a)];
        }
      }
      const layer = String(layers.get(Number(f.layer)) ?? f.layer), key = `${f.layer}/${f.group}`, all = ((dst.foothold ??= {})[layer] ??= {});
      if (!groups.has(key)) { const g = all[f.group] === undefined ? f.group : String(Math.max(1, Number(nextKey(all)))); groups.set(key, g); all[g] = {}; }
      const n = { ...structuredClone(f.n), x1: x1 + dx, y1: y1 + dy, x2: x2 + dx, y2: y2 + dy };
      ids.set(f.id, id); all[groups.get(key)][id] = n; put.push(n);
      did('ground', ['foothold', layer, groups.get(key), String(id++)]);
    }
    for (const n of put) { n.prev = ids.get(Number(n.prev)) || 0; n.next = ids.get(Number(n.next)) || 0; }
  }
  if (wants('backgrounds')) for (const b of items.filter((y) => y.kind === 'back')) {   // (they keep their place against the rest when the view goes along by as much)
    const n = structuredClone(b.n); if (!DRIFTS.x.has(n.type)) n.x = Math.round(n.x - (dx * n.rx) / 100); if (!DRIFTS.y.has(n.type)) n.y = Math.round(n.y - (dy * n.ry) / 100);
    did('backgrounds', doc.add(['back'], n));
  }
  if (wants('ropes')) for (const r of items.filter((y) => y.kind === 'rope' && inside(y.x, (y.y + y.y2) / 2))) did('ropes', doc.add(['ladderRope'], { ...structuredClone(r.n), x: r.x + dx, y1: r.n.y1 + dy, y2: r.n.y2 + dy, page: layers.get(Number(r.n.page)) ?? r.n.page }));
  if (wants('seats')) for (const s of items.filter((y) => y.kind === 'seat' && inside(y.x, y.y))) did('seats', doc.addSeat(s.x + dx, s.y + dy));
  if (wants('reactors')) for (const r of items.filter((y) => y.kind === 'reactor' && inside(y.x, y.y))) did('reactors', doc.add(['reactor'], { ...structuredClone(r.n), x: r.x + dx, y: r.y + dy }));
  let loose = 0;
  for (const l of items.filter((y) => y.kind === 'life' && wants(y.n.type === 'm' ? 'monsters' : 'npcs') && inside(y.x, y.y))) {
    const n = structuredClone(l.n);
    for (const k of ['x', 'rx0', 'rx1']) if (Number.isFinite(n[k])) n[k] += dx;
    for (const k of ['y', 'cy']) if (Number.isFinite(n[k])) n[k] += dy;
    if (ids.has(Number(n.fh))) n.fh = ids.get(Number(n.fh)); else if (!doc.settle(n)) loose++;
    did(n.type === 'm' ? 'monsters' : 'npcs', doc.add(['life'], n));
  }
  if (wants('portals')) {
    const names = new Set(Object.values(dst.portal || {}).map((p) => p?.pn));
    for (const p of items.filter((y) => y.kind === 'portal' && y.n.pt !== 0 && inside(y.x, y.y))) {
      const n = { ...structuredClone(p.n), x: p.x + dx, y: p.y + dy };
      if (names.has(n.pn) && n.pt !== 6) { let i = 2; while (names.has(`${n.pn}_${i}`)) i++; n.pn = `${n.pn}_${i}`; }
      names.add(n.pn); did('portals', doc.add(['portal'], n));
    }
  }
  return { counts, first, moved, loose };
}

// ---------------------------------------------------------------- what a map is made of, in numbers
const spread = (l) => { const s = [...l].sort((p, q) => p - q), q = (p) => s[Math.floor(p * (s.length - 1))]; return s.length ? { least: s[0], low: q(0.25), median: q(0.5), high: q(0.75), most: s[s.length - 1] } : null; };
const tally = (l) => Object.entries(l.reduce((m, k) => { m[k] = (m[k] || 0) + 1; return m; }, {})).sort((p, q) => q[1] - p[1]);
/** The numbers of a map's make-up: its size, ground, tiles, objects, backgrounds, life. */
export async function measure(doc, floors) {
  const items = doc.items(), of = (k) => items.filter((y) => y.kind === k), e = edges(doc), wide = e.r - e.l, objs = of('obj'), tiles = of('tile'), backs = of('back'), life = of('life'), fh = doc.footholds().map((f) => f.n), walk = fh.filter((n) => n.x1 < n.x2);
  const lowest = Math.max(...walk.flatMap((n) => [n.y1, n.y2])), xs = objs.map((o) => o.x).sort((p, q) => p - q), gaps = xs.slice(1).map((x, i) => x - xs[i]), sizes = [];
  for (const o of objs) { const b = await boxOf(doc, o); if (b) sizes.push(b.b - b.t); }
  const heights = [...new Set(floors.map((f) => f.top))].sort((p, q) => q - p), steps = heights.slice(1).map((y, i) => heights[i] - y), pct = (n, of) => (of ? Math.round((100 * n) / of) : 0);
  return {
    size: { wide, tall: e.b - e.t, left: e.l, right: e.r, top: e.t, bottom: e.b, under_lowest_ground: Number.isFinite(lowest) ? e.b - lowest : null, limits_given: Number.isFinite(doc.tree.info?.VRLeft) },
    ground: { runs: floors.length, lengths: spread(floors.map((f) => f.r - f.l)), heights: heights.length, steps_between_heights: spread(steps), sloped_percent: pct(walk.filter((n) => n.y1 !== n.y2).length, walk.length), layers: Object.fromEntries(tally(floors.map((f) => f.layer))) },
    tiles: { count: tiles.length, per_1000_px: Math.round((1000 * tiles.length) / wide), sets: [0, 1, 2, 3, 4, 5, 6, 7].map((l) => [l, doc.tree[l]?.info?.tS, tiles.filter((t) => t.layer === l).length]).filter((x) => x[2]).map(([layer, set, count]) => ({ layer, set, count })), kinds: Object.fromEntries(tally(tiles.map((t) => t.n.u))) },
    objects: { count: objs.length, per_1000_px: Math.round((1000 * objs.length) / wide), layers: Object.fromEntries(tally(objs.map((o) => o.layer))), gaps_across: spread(gaps), gaps_up_to_60_percent: pct(gaps.filter((g) => g <= 60).length, gaps.length), flipped_percent: pct(objs.filter((o) => o.n.f).length, objs.length), heights: spread(sizes), groups: Object.fromEntries(tally(objs.map((o) => `${o.n.oS}/${o.n.l0}/${o.n.l1}`)).slice(0, 15)) },
    backgrounds: { count: backs.length, in_front: backs.filter((b) => b.n.front).length, animated: backs.filter((b) => b.n.ani).length, sets: Object.fromEntries(tally(backs.map((b) => b.n.bS))), types: Object.fromEntries(tally(backs.map((b) => b.n.type))), back_to_front: backs.map((b) => ({ path: b.path.join('/'), piece: `${b.n.bS} ${b.n.ani ? 'ani ' : ''}${b.n.no}`, type: b.n.type, rx: b.n.rx, ry: b.n.ry, front: b.n.front })) },
    others: { npcs: life.filter((l) => l.n.type === 'n').length, monsters: life.filter((l) => l.n.type === 'm').length, portals: of('portal').filter((p) => p.n.pt !== 0).length, ropes: of('rope').length, seats: of('seat').length, reactors: of('reactor').length },
  };
}
/** Between which most of the game's maps are (a tenth of them below, a tenth above): towns, then the rest. */
const USUAL = { density: [[7, 66], [11, 84]], gap: [[0, 89], [0, 47]], close: [[43, 100], [56, 100]], layers: [[2, 6], [2, 6]], tiles: [[0, 144], [0, 215]], backs: [[5, 28], [2, 31]], under: [[132, 316], [110, 315]] };
/** A map's numbers next to the usual ones, and next to one map's (`like`): { lines, verdict }. */
export function summary(m, town, like = null) {
  const of = (r) => ({ density: r.objects.per_1000_px, gap: r.objects.gaps_across?.median ?? null, close: r.objects.gaps_up_to_60_percent, layers: Object.keys(r.objects.layers).length, tiles: r.tiles.per_1000_px, backs: r.backgrounds.count, under: r.size.under_lowest_ground });
  const WORDS = { density: 'objects per 1000 across', gap: 'median distance between objects', close: '% of distances up to 60', layers: 'layers with objects', tiles: 'tiles per 1000 across', backs: 'backgrounds', under: 'height under the lowest ground' };
  const mine = of(m), his = like && of(like), lines = [], off = []; let n = 0;
  for (const [k, w] of Object.entries(WORDS)) {
    const v = mine[k]; if (v === null) continue;
    const [lo, hi] = USUAL[k][town ? 0 : 1], usual = v < lo ? 'less than usual' : v > hi ? 'more than usual' : 'usual';
    // (like another: within two thirds and one and a half times, or as near as makes no odds)
    const t = his?.[k], near = !his || t === null ? null : Math.abs(v - t) <= { density: 5, gap: 8, close: 12, layers: 1, tiles: 12, backs: 3, under: 40 }[k] || (v >= t * 0.66 && v <= t * 1.5);
    const good = his ? near !== false : usual === 'usual'; n++; if (!good) off.push(`${w} ${his ? (v < t ? 'less' : 'more') : usual.split(' ')[0]}`);
    lines.push(`  ${good ? 'ok ' : 'OFF'} ${w}: ${v}${his ? `, there ${t}` : ''} (usual ${lo} to ${hi}${his && usual !== 'usual' ? `; ${usual}` : ''})`);
  }
  return { lines, verdict: off.length ? `Verdict: ${n - off.length} of ${n} ${like ? 'as there' : 'as usual'}. Off: ${off.join('; ')}.` : `Verdict: all ${n} ${like ? 'as there' : 'as usual'}.` };
}
/** What is on a map, counted, in words. */
export function carried(doc) {
  const i = doc.items(), n = (k, f = () => true) => i.filter((y) => y.kind === k && f(y.n)).length;
  return `${doc.footholds().length} footholds, ${n('tile')} tiles, ${n('obj')} objects, ${n('back')} backgrounds, ${n('portal')} portals, ${n('life', (x) => x.type === 'n')} NPCs, ${n('life', (x) => x.type === 'm')} monsters, ${n('rope')} ropes and ladders, ${n('seat')} seats, ${n('reactor')} reactors`;
}
export const docFrom = (r) => new MapDoc({ id: r.id, tree: r.tree, name: r.words });
