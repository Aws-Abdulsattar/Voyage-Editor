/**
 * What pets wear and use (18xxxxx): which numbers there are, what a tool lets a pet do, and how a picture is put on a
 * pet: on every frame it has, where its head (or its body) is in that frame. Used by the page (petequip.js, petfit.js),
 * the AI's tool and the editor's server.
 *
 * Clothes (180xxxx) are drawn for each pet apart: the equip's file has, by the pet's number, that pet's animations, each
 * with a picture for a frame and where it goes from the point the pet stands on. A pet that isn't in it can't wear it.
 * Tools (181xxxx) and the two rings have no pictures but their icon: a tool's settings say what the pet does with it, and
 * a ring shows the name tag or the balloon that is the pet's own (its nameTag and chatBalloon).
 */
import { numbered, petPoses } from './pets.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), isPic = (v) => isObj(v) && typeof v._canvas === 'string';

// ---------------------------------------------------------------- the numbers
export const isPetEquip = (id) => { const c = Math.floor(id / 10000); return c >= 180 && c <= 183; };
export const COLLAR = 1802100, LABEL_RING = 1822000, QUOTE_RING = 1832000;
/** The game puts clothes on a pet only when their last three digits are below 100. */
export const isClothes = (id) => Math.floor(id / 10000) === 180 && id % 1000 < 100;
export const isTool = (id) => Math.floor(id / 10000) === 181;
/** Whether one of your own can have this number: clothes from 1802064 on, the game's own being below. */
export const canBeClothes = (id) => isClothes(id) && id >= 1802000 && id <= 1809099;
/** The numbers for clothes of your own, first to last. */
export function* clothesNumbers() { for (let t = 1802; t <= 1809; t++) for (let i = t === 1802 ? 64 : 0; i < 100; i++) yield t * 1000 + i; }
/** Whether a tool of your own can have this number: the game's own eight stop at 1812007. */
export const canBeTool = (id) => id > 1812007 && id < 1813000;
export const TOOL_NUMBERS = '1812008 to 1812999';
/** The numbers for tools of your own, first to last. */
export function* toolNumbers() { for (let i = 1812100; i < 1813000; i++) yield i; for (let i = 1812008; i < 1812100; i++) yield i; }
/** What each kind is called on its board. */
export const wearKind = (id) => (isClothes(id) ? 'clothes' : isTool(id) ? 'tool' : id === COLLAR || Math.floor(id / 10000) === 182 ? 'label' : 'quote');
/** What a tool may let its pet do: [setting, what it does]. */
export const TOOL_DOES = [['pickupMeso', 'It picks up mesos'], ['pickupItem', 'It picks up items'], ['longRange', 'It picks up from further away'], ['sweepForDrop', 'It walks over to what lies about'], ['pickupOthers', 'It picks up what others left lying'],
  ['ignorePickup', 'It leaves alone what its owner has listed'], ['consumeHP', 'It gives its owner HP potions'], ['consumeMP', 'It gives its owner MP potions']];
/** The place a tool goes in, in this order: that of the game's tool for the first thing it does. [setting, that tool, its number] */
const TOOL_PLACES = [['pickupMeso', 'Meso Magnet', 1812000], ['pickupItem', 'Item Pouch', 1812001], ['consumeHP', 'Auto HP Potion Pouch', 1812002], ['consumeMP', 'Auto MP Potion Pouch', 1812003], ['sweepForDrop', 'Wing Boots', 1812004], ['longRange', 'Binocular', 1812005], ['pickupOthers', 'Magic Scales', 1812006], ['ignorePickup', 'Item Ignore Pendant', 1812007]];
/** The game's tool whose place a tool takes, or null: the game knows its own by their numbers. */
export const toolPlace = (id, t) => { const at = TOOL_PLACES.find(([k, , n]) => (canBeTool(id) ? Number(t?.info?.[k]) : n === id)); return at ? at[1] : null; };

// ---------------------------------------------------------------- reading what is there
/** The pets an equip has pictures for. */
export const wearersOf = (t) => Object.keys(isObj(t) ? t : {}).filter((k) => /^500\d{4}$/.test(k) && isObj(t[k])).map(Number).sort((a, b) => a - b);
/** Follows a link from where it stands: `path` is the names down to the thing that is the link. */
function follow(t, path, uol) {
  const at = path.slice(0, -1);
  for (const s of String(uol).split('/')) { if (s === '..') at.pop(); else if (s && s !== '.') at.push(s); }
  let v = t;
  for (const s of at) v = isObj(v) ? v[s] : null;
  return [v, at];
}
/** What is at a path of a tree, links put through on the way: [the thing, where it really is], or [null]. */
function reach(t, path) {
  let v = t, at = [];
  for (const s of path) {
    v = isObj(v) ? v[s] : null; at = [...at, String(s)];
    for (let i = 0; i < 6 && typeof v?._uol === 'string'; i++) [v, at] = follow(t, at, v._uol);
    if (!isObj(v)) return [null, at];
  }
  return [v, at];
}
/** The picture a pet wears in a frame, or null (nothing is drawn then). */
export function wornAt(t, pet, pose, f) { const [v] = reach(t, [pet, pose, f]); return isPic(v) ? v : null; }
/** The pet another's clothes are taken from as they are (its whole look is a link), or 0. */
export const sameAsPet = (t, pet) => { const u = t?.[pet]?._uol, m = typeof u === 'string' && /(\d{7})$/.exec(u); return m ? Number(m[1]) : 0; };
/** All a pet wears of it as pictures of its own, no links: { pose: { frame: picture } }. */
export function wornBy(t, pet) {
  const [mine] = reach(t, [pet]), out = {};
  for (const pose of Object.keys(isObj(mine) ? mine : {})) {
    if (pose.startsWith('_')) continue;
    const [fr] = reach(t, [pet, pose]);
    for (const f of numbered(fr)) { const p = wornAt(t, pet, pose, f); if (p) (out[pose] ??= {})[f] = structuredClone(p); }
  }
  return out;
}
/** Gives a pet that wears it as another does a copy of its own, so that changing one leaves the other. */
export function ownWear(t, pet) { t[pet] = wornBy(t, pet); return t[pet]; }
/** What a pet wears in an animation as the equip's file has it, to change: links (of the pet, of the animation) made copies of their own. */
export function ownPose(t, pet, pose) {
  if (typeof t[pet]?._uol === 'string') ownWear(t, pet);
  t[pet] ??= {};
  if (typeof t[pet][pose]?._uol === 'string') { const all = wornBy(t, pet)[pose] || {}; t[pet][pose] = all; }
  return (t[pet][pose] ??= {});
}
/** Takes it off a pet; those that wore it as that one did get it for themselves first. */
export function takeOff(t, pet) {
  for (const p of wearersOf(t)) if (p !== pet && sameAsPet(t, p) === pet) ownWear(t, p);
  delete t[pet];
  if (Array.isArray(t._order)) t._order = t._order.filter((k) => String(k) !== String(pet));
}
/** Puts what a pet wears in the equip's tree. */
export function putWear(t, pet, acts) {
  for (const p of wearersOf(t)) if (p !== pet && sameAsPet(t, p) === pet) ownWear(t, p);
  t[pet] = acts;
  if (Array.isArray(t._order) && !t._order.map(String).includes(String(pet))) t._order.push(String(pet));
}
/** The animations and frames it isn't drawn in though the pet has them: [pose]. */
export function bareIn(t, pet, petTree) {
  return petPoses(petTree).filter((p) => numbered(petTree[p]).some((f) => !wornAt(t, pet, p, f)));
}

// ---------------------------------------------------------------- where it goes
/** A pet's frame, links put through, or null. */
export function petFrameAt(t, pose, f) { const [v] = reach(t, [pose, f]); return isPic(v) ? v : null; }
/** The hats the game has for nearly every pet: where they are drawn says where each pet's head is, frame by frame. */
export const GUIDE_HATS = [1802001, 1802006, 1802000];
/**
 * Where a pet's head is in a frame, from the point it stands on: the middle of a hat's lower edge, by the game's own hats;
 * null where the game draws none (it is from behind, say). `hats`: those hats' trees.
 */
export function headByHat(hats, pet, pose, f) {
  for (const t of hats) { const p = t && wornAt(t, pet, pose, f); if (p) return [(p._w || 0) / 2 - (p.origin?.[0] ?? 0), (p._h || 0) - (p.origin?.[1] ?? 0)]; }
  return null;
}
/** The top of what is drawn in a picture (its pixels: { width, height, data }): [x, y] from its corner. */
export function topOf({ width: w, height: hh, data: d }) {
  for (let y = 0; y < hh; y++) {
    let any = false;
    for (let x = 0; x < w && !any; x++) any = d[(y * w + x) * 4 + 3] > 40;
    if (!any) continue;
    let sum = 0, n = 0;
    for (let yy = y; yy < Math.min(hh, y + 6); yy++) for (let x = 0; x < w; x++) if (d[(yy * w + x) * 4 + 3] > 40) { sum += x; n++; }
    return [sum / n, y];
  }
  return [w / 2, 0];
}
/** The middle of what is drawn in a picture: [x, y] from its corner. */
export function middleOf({ width: w, height: hh, data: d }) {
  let l = w, r = -1, t = hh, b = -1;
  for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 40) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; }
  return r < 0 ? [w / 2, hh / 2] : [(l + r + 1) / 2, (t + b + 1) / 2];
}
/** What a picture put on a pet may go along with. */
export const GOES_WITH = { head: 'Its head', body: 'The middle of its body', point: 'Nothing: the same place in every frame' };
/**
 * The places of what a pet is put on with, for each of its frames: { pose: { frame: [x, y] } }, from the point it stands on.
 * `pixels(node)`: a frame's picture as pixels (asked for only where the hats don't say).
 */
export async function placesOf(petTree, pet, along, hats, pixels) {
  const out = {}, look = new Map(), at = (pose, f, xy) => { (out[pose] ??= {})[f] = xy; };   // (look: a picture -> where it is shown)
  for (const pose of petPoses(petTree)) for (const f of numbered(petTree[pose])) {
    const n = petFrameAt(petTree, pose, f);
    if (!n) continue;
    const xy = along === 'point' ? [0, 0] : along === 'head' ? headByHat(hats, pet, pose, f) : null;
    at(pose, f, xy);
    if (!xy) { if (!look.has(n)) look.set(n, []); look.get(n).push([pose, f]); }
  }
  // (several pictures at once: one after the other takes long over the network)
  const list = [...look]; let next = 0;
  await Promise.all(Array.from({ length: Math.min(16, list.length) }, async () => {
    while (next < list.length) {
      const [n, shown] = list[next++], [x, y] = (along === 'head' ? topOf : middleOf)(await pixels(n)), o = n.origin || [0, 0];
      for (const [pose, f] of shown) at(pose, f, [x - o[0], y - o[1]]);
    }
  }));
  return out;
}
/** How large a picture is on a pet to begin with, and where: no wider than the pet, and on a head sitting on it. `stand`: a frame of the pet standing. */
export function firstPlace({ width, height }, stand, along) {
  const size = Math.round(Math.min(1, ((stand?._w || 40) * 0.95) / width, 60 / height) * 100) / 100 || 0.01;
  return { size, at: along === 'head' ? [0, Math.round(-(height * size) / 2)] : [0, 0] };
}
/**
 * Which of several pictures a frame shows: those named after the animation (stand0, stand0_1, move-2) when there are any,
 * else the ones named after none, one after the other. Gives its place in the list, or -1 (nothing there).
 */
export function pictureFor(names, poses, pose, f) {
  const of = names.map((n) => { const m = /^(.*?)(?:[_-]?(\d+))?$/.exec(n), hit = poses.find((p) => p === n) || (m && poses.find((p) => p === m[1].replace(/[_-]+$/, ''))); return hit || null; });
  const mine = of.flatMap((p, i) => (p === pose ? [i] : [])), any = of.flatMap((p, i) => (p ? [] : [i])), list = mine.length ? mine : any.length ? any : of.flatMap((p, i) => (p === 'stand0' ? [i] : []));
  return list.length ? list[Number(f) % list.length] : -1;
}
/**
 * What a pet wears made of its places and the pictures: `pics` are kept pictures ({ _canvas, _w, _h }), `names` theirs,
 * `at` where the picture's middle goes from the place. Gives { pose: { frame: picture } }.
 */
export function dress(places, pics, names, at) {
  const out = {}, poses = Object.keys(places);
  for (const pose of poses) for (const [f, [x, y]] of Object.entries(places[pose])) {
    const p = pics[pictureFor(names, poses, pose, f)];
    if (p) (out[pose] ??= {})[f] = { origin: [Math.round(p._w / 2 - x - at[0]), Math.round(p._h / 2 - y - at[1])], _w: p._w, _h: p._h, _canvas: p._canvas };
  }
  return out;
}

/**
 * Which pets it is for: [number], or null for every pet (clothes: every one it is drawn for). It is kept in info/forPets,
 * by number, which the game goes by; the game's own have none. How it is drawn on a pet stays when that pet is left out.
 */
export const petsFor = (t) => (isObj(t?.info?.forPets) ? Object.keys(t.info.forPets).filter((k) => /^\d{7}$/.test(k)).map(Number).sort((a, b) => a - b) : null);
export const isForPet = (t, pet) => { const l = petsFor(t); return !l || l.includes(Number(pet)); };
export function setPetsFor(t, list) { if (list) (t.info ??= {}).forPets = Object.fromEntries([...new Set(list)].sort((a, b) => a - b).map((p) => [p, 1])); else delete t.info?.forPets; }

/** What is wrong with one, or still missing: { stop, note }. */
export function wearProblems(rec) {
  const t = rec.tree || {}, id = rec.id, stop = [], note = [], kind = wearKind(id);
  if (!isPic(t.info?.icon)) stop.push('It has no icon: nothing of it shows in the inventory or the shop.');
  if (!String(rec.words?.name || '').trim()) stop.push('It has no name.');
  const only = petsFor(t);
  if (only && !only.length) stop.push('No pet can use it: say which ones can, or have every pet use it.');
  if (kind === 'clothes') {
    const pets = wearersOf(t);
    if (only?.length && pets.length && !only.some((p) => pets.includes(p) || p >= 5000200)) stop.push('It is drawn on none of the pets it is for.');
    if (!pets.length) stop.push('No pet can wear it yet: put it on at least one.');
    for (const p of pets) if (!wornAt(t, p, 'stand0', '0')) note.push(`On pet ${p} nothing shows while it stands.`);
  }
  if (kind === 'tool' && !TOOL_DOES.some(([k]) => Number(t.info?.[k]))) stop.push('A pet can do nothing with it: tick what it is for.');
  if (!Number(t.info?.cash)) note.push('It is no Cash item (cash), as everything pets wear is.');
  return { stop, note };
}
