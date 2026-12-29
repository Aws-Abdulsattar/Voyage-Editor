/**
 * The Cash Shop: what an entry of it is, where it stands, what is wrong with it, and what publishing writes of it. Used
 * by the page (cashshop.js), the editor's server (store.mjs) and the AI tools (ai/tools/shop.mjs), so all three see the
 * same shop.
 *
 * An entry is one thing for sale, by its SN (8 digits): the game's (Etc/Commodity.img) or one of yours. Its record's tree:
 *   ItemId, Count, Price (NX; mesos for an SN that starts with 8), Period (days; 0: the 90 the game server makes of it;
 *   -1: it never runs out), Priority (the highest stands first), Gender (0 male, 1 female, 2 either: an equip then has
 *   its own, -1 unmarked), OnSale (0 or 1), Class (its mark: 0 New, 1 Sale, 2 Hot, 3 Event, -1 none)
 * and only when it needs them:
 *   Category, CategorySub   the tab and sub-tab it is shown on, when that isn't what its SN says (the SN stays the same,
 *                           so wish lists, gifts and packages still find it)
 *   Order                   where it stands among those of the same Priority, in place of its item's number
 *   Name, Package           a package's name, and what is in it: { 0: an SN, 1: an SN ... }
 *   Removed                 1: one of yours that goes out of the shop at the next publish
 *
 * Publishing writes one file, Etc/CustomCashShop.img: { items: { <SN>: only the values that differ from the game's } }.
 * Client and server lay it over the game's files, so one changed entry leaves all the others as they are.
 */
export const CASH_FILE = 'Etc/CustomCashShop.img';
export const MARKS = { [-1]: 'None', 0: 'New', 1: 'Sale', 2: 'Hot', 3: 'Event' };
export const GENDERS = { 2: 'Anyone', 0: 'Male', 1: 'Female' };
export const TABS = { 1: 'Event', 2: 'Equip', 3: 'Use', 4: 'Set-up', 5: 'Etc', 6: 'Pet', 7: 'Package', 8: 'For mesos' };
export const MESO = 8, PACKAGE = 7;
const VALUES = { ItemId: [0, 9999999, 0], Count: [1, 1000, 1], Price: [0, 999999999, 0], Period: [-1, 3650, 1], Priority: [0, 255, 0], Gender: [-1, 2, -1], OnSale: [0, 1, 0], Class: [-1, 127, -1] };
const EXTRA = ['Category', 'CategorySub', 'Order', 'Name', 'Package', 'Removed'];
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const digits = (sn, down, of) => Math.floor(sn / down) % of;

export const isPackage = (id) => Math.floor(id / 10000) === 910;
export const isPet = (id) => Math.floor(id / 1000) === 5000;
export const isEquip = (id) => id >= 1000000 && id < 2000000;
export const isMeso = (sn) => digits(sn, 10000000, 10) === MESO;
/** Whether an item is one the editor's tabs can hold (packages and slots are only the game's). */
export const isMakeable = (id) => id >= 1000000 && id < 6000000;
/** The kind of the editor's an item's number is one of. */
export const itemKind = (id) => (isEquip(id) ? 'equip' : isPet(id) ? 'pet' : 'item');
export const contentsOf = (c) => (isObj(c?.Package) ? Object.keys(c.Package).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b).map((k) => Number(c.Package[k])) : []);
export const packageOf = (sns) => Object.fromEntries(sns.map((sn, i) => [i, sn]));

/** An entry as it is kept: every value there and within what it can be. */
export function cleanEntry(t) {
  const out = {};
  for (const [k, [lo, hi, none]] of Object.entries(VALUES)) { const n = t?.[k] === undefined || t[k] === null || t[k] === '' ? NaN : Math.round(Number(t[k])); out[k] = Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : none; }
  if (Number.isInteger(t?.Category) && Number.isInteger(t?.CategorySub)) { out.Category = t.Category; out.CategorySub = t.CategorySub; }
  if (Number.isFinite(t?.Order)) out.Order = t.Order;
  if (isPackage(out.ItemId)) {
    const name = String(t?.Name ?? '').trim().slice(0, 60);
    if (name) out.Name = name;
    out.Package = packageOf(contentsOf(t).filter((n) => Number.isInteger(n) && n > 0).slice(0, 30));
  }
  if (t?.Removed) out.Removed = 1;
  return out;
}
/** What is wrong with an entry typed by hand, in words, or null. */
export function entryProblem(t, sn = 0) {
  if (!isObj(t)) return 'It has to be one { ... } with everything in it.';
  for (const k of Object.keys(t)) if (!(k in VALUES) && !EXTRA.includes(k)) return `There is no place for ${k}: an entry has ${[...Object.keys(VALUES), ...EXTRA].join(', ')}.`;
  for (const [k, [lo, hi]] of Object.entries(VALUES)) if (t[k] !== undefined && (!Number.isInteger(t[k]) || t[k] < lo || t[k] > hi)) return `${k} has to be a whole number from ${lo} to ${hi}.`;
  if (!t.ItemId) return 'It needs its ItemId: the number of the item it sells.';
  if ((t.Category === undefined) !== (t.CategorySub === undefined)) return 'Category and CategorySub go together: the tab and the sub-tab.';
  for (const k of ['Category', 'CategorySub']) if (t[k] !== undefined && !Number.isInteger(t[k])) return `${k} has to be a whole number.`;
  if (t.Category !== undefined && (t.Category === MESO) !== (sn > 0 && isMeso(sn))) return 'What is sold for mesos is told by its SN (it starts with 8), so it can’t be moved to or from the other tabs.';
  if (t.Order !== undefined && !Number.isFinite(t.Order)) return 'Order has to be a number.';
  if (t.Name !== undefined && typeof t.Name !== 'string') return 'Name has to be text.';
  if ((t.Name !== undefined || t.Package !== undefined) && !isPackage(t.ItemId)) return 'Only a package (an item 9100000 to 9109999) has a Name and a Package.';
  if (t.Package !== undefined && (!isObj(t.Package) || Object.entries(t.Package).some(([k, v]) => !/^\d+$/.test(k) || !Number.isInteger(v)))) return 'Package has to be { "0": an SN, "1": an SN, ... }.';
  return null;
}
/** One of the game's entries (as Commodity.img has it) as a record's tree; `contents`: its package's SNs. */
export function gameEntry(c, contents = null) {
  const t = cleanEntry({ ...c, Category: undefined, Order: undefined, Name: undefined, Package: contents ? packageOf(contents) : undefined });
  t.Price = Number(c.Price) || 0;
  return t;
}
const text = (t) => JSON.stringify(Object.entries(t).sort(([a], [b]) => (a < b ? -1 : 1)));
export const sameEntry = (a, b) => (!a || !b ? !a && !b : text(cleanEntry(a)) === text(cleanEntry(b)));
/** The values of `t` that aren't the game's (`game`; null: one of yours, all of it). */
export function changesOf(t, game) {
  const out = {};
  for (const [k, v] of Object.entries(cleanEntry(t))) if (!game || JSON.stringify(game[k]) !== JSON.stringify(v)) out[k] = v;
  return out;
}

/** The tab and sub-tab an entry is shown on. */
export const placeOf = (sn, t) => (t?.Category !== undefined ? [t.Category, t.CategorySub] : [digits(sn, 10000000, 10), digits(sn, 100000, 100)]);
/** An entry moved to a tab: with no word of it when its SN says so already. */
export function movedTo(sn, t, cat, sub) {
  const out = { ...t }, [c, s] = placeOf(sn, null);
  delete out.Category; delete out.CategorySub; delete out.Order;
  if (c !== cat || s !== sub) { out.Category = cat; out.CategorySub = sub; }
  return out;
}
const rank = (t) => t.Order ?? t.ItemId;
/** The order of the shop, of [sn, tree] pairs: the highest Priority first, then by Order or the item's number. */
export const inOrder = ([, a], [, b]) => b.Priority - a.Priority || rank(a) - rank(b);
/**
 * Puts `moving` (entries [sn, tree]) into `list` (the others of that sub-tab, in order) before the one at `at`. Gives
 * what changes: Map sn -> tree. Only the ones moved change, but where several of the same item stand next to each
 * other, which then need an Order to stay apart.
 */
export function placed(list, moving, at) {
  const out = new Map(), a = list[at - 1]?.[1], b = list[at]?.[1], k = moving.length;
  const put = ([sn, t], Priority, Order) => out.set(sn, { ...t, Priority, Order });
  if (!a && !b) { moving.forEach((m, i) => put(m, m[1].Priority, i + 1)); return out; }
  if (a && b && a.Priority === b.Priority) {
    const lo = rank(a), run = [];
    let j = at;
    while (j < list.length && list[j][1].Priority === a.Priority && rank(list[j][1]) <= lo) run.push(list[j++]);
    const next = list[j]?.[1], hi = next && next.Priority === a.Priority ? rank(next) : lo + k + run.length + 1, step = (hi - lo) / (k + run.length + 1);
    [...moving, ...run].forEach((m, i) => put(m, a.Priority, lo + step * (i + 1)));
    return out;
  }
  // (between two priorities, or at an end: with the ones after it, else with the ones before)
  if (b) moving.forEach((m, i) => put(m, b.Priority, rank(b) - k + i)); else moving.forEach((m, i) => put(m, a.Priority, rank(a) + 1 + i));
  return out;
}
/** An SN nobody has for a new entry on a tab: high in the tab's own range, where the game has none. */
export function freeSN(cat, sub, taken) {
  const start = (cat === MESO ? MESO : cat) * 10000000 + sub * 100000;
  for (let i = 90000; i < 190000; i++) { const sn = start + (i % 100000); if (i % 100000 && !taken(sn)) return sn; }
  return null;
}

/** What an entry is called in the shop. `name(itemId)`, `at(sn)`: the entry with that SN, or null. */
export function entryName(t, name, at) {
  if (!isPackage(t.ItemId)) return name(t.ItemId) || '';
  if (t.Name) return t.Name;
  const own = name(t.ItemId);
  if (own && /^[\x20-\x7e]+$/.test(own)) return own;
  const items = contentsOf(t), first = items[0] && at(items[0]), word = first && name(first.ItemId);
  return word ? `${word}${items.length > 1 ? ` + ${items.length - 1} more` : ''}` : 'Package';
}
export const periodWords = (t) => (t.Period < 0 ? 'never runs out' : t.Period === 0 ? '90 days' : t.Period === 1 ? '1 day' : `${t.Period} days`);

/**
 * What is to look at with an entry: [{ bad (it can't be sold like this), text }]. `is(itemId)`: 'game', 'hand', 'live' (yours,
 * published), 'draft' (yours, not published) or null; `at(sn)`: an entry or null; `subs(cat, sub)`: whether there is such
 * a sub-tab; `twin`: the SN of another one like it on the same sub-tab.
 */
export function problemsOf(sn, t, { is, at, subs, twin = null, cash = true }) {
  const out = [], add = (bad, words) => out.push({ bad, text: words }), what = is(t.ItemId), [cat, sub] = placeOf(sn, t);
  if (t.Removed) return out;
  if (!what) add(true, `There is no item ${t.ItemId}, here or in the game. Players won’t see this until there is.`);
  else if (what === 'draft') add(true, 'Its item is yours and isn’t published yet. Players won’t see this until it is.');
  if (isPackage(t.ItemId)) {
    const sns = contentsOf(t), gone = sns.filter((s) => !at(s) || at(s).Removed), waits = sns.filter((s) => at(s) && !['game', 'hand', 'live'].includes(is(at(s).ItemId)));
    if (!sns.length) add(true, 'There is nothing in the package. Players won’t see it until there is.');
    if (gone.length) add(true, `It has something in it that isn’t in the shop’s list any more (SN ${gone.join(', ')}). Players won’t see it until that is taken out.`);
    if (waits.length) add(true, 'It has an item of yours in it that isn’t published. Players won’t see the package until it is.');
    if (sns.some((s) => at(s) && isPackage(at(s).ItemId))) add(true, 'A package can’t have a package in it.');
  }
  if (!isMeso(sn) && !subs(cat, sub)) add(false, 'It is on a tab the shop doesn’t show. Move it to one that players can open.');
  if (!t.OnSale) return out;
  if (!t.Price) add(isMeso(sn), isMeso(sn) ? 'It costs no mesos: the game server doesn’t sell it like that.' : 'It costs nothing: players take it with Maple Points picked, and only while they have none of it.');
  if (twin) add(false, `The same item for as long and as many is on this tab a second time (SN ${twin}).`);
  if (!cash) add(false, 'It isn’t a cash item: tick “Cash item” on the Items tab, or it can’t be put back into the shop’s inventory.');
  if (t.Count > 1 && (isEquip(t.ItemId) || isPet(t.ItemId))) add(false, 'Of an equip or a pet players get one, whatever the count says.');
  return out;
}
/** What tells two entries for the same thing: on one sub-tab only one of each makes sense. */
export const twinKey = (sn, t) => `${placeOf(sn, t).join(':')}:${t.ItemId}:${t.Count}:${t.Period}:${t.Gender}:${contentsOf(t).join(',')}`;

/**
 * What publishing writes, or null when it would be nothing. `live`: SN -> tree, what is published; `game(sn)`: the game's
 * or null; `is(itemId)` as above. One whose item (or whose package's items) players don't have is written as not on sale.
 */
export function shopFile(live, game, is) {
  const items = {}, there = (id) => ['game', 'hand', 'live'].includes(is(id)), at = (sn) => live.get(sn) || game(sn);
  for (const [sn, tree] of [...live].sort(([a], [b]) => a - b)) {
    const t = cleanEntry(tree);
    if (t.Removed) continue;
    const inside = isPackage(t.ItemId) ? contentsOf(t) : [];
    if (!there(t.ItemId) || (isPackage(t.ItemId) && (!inside.length || inside.some((s) => !at(s) || !there(at(s).ItemId) || isPackage(at(s).ItemId))))) t.OnSale = 0;
    const d = changesOf(t, game(sn));
    if (Object.keys(d).length) items[sn] = d;
  }
  return Object.keys(items).length ? { items } : null;
}
