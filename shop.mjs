/**
 * The Cash Shop's part of what the editor keeps (store.mjs): its records are of the kind `cash`, one for each entry
 * changed or made, by SN. What the page asks for and the many-at-once saving, publishing and taking back are here; what
 * an entry is and what is written of it is in src/editor/shop.js.
 *
 * A draft here is a change that waits to be published: publishing one uses it up, and one that says the same as what
 * players have already isn't kept.
 */
import fs from 'fs';
import { inline } from './src/editor/uilook.js';
import { CASH_FILE, cleanEntry, entryName, entryProblem, freeSN, gameEntry, isMakeable, isPackage, isPet, itemKind, sameEntry, shopFile } from './src/editor/shop.js';

const MOST = 9999;   // (changed at once)
const bad = (message, status = 400) => Object.assign(new Error(message), { status });
const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);

export function addShop(CustomStore, { readJson, writeFile, removeFile }) {
  Object.assign(CustomStore.prototype, {
    /** The game's own shop: { items: Map SN -> tree, tabs: [{ cat, sub, name }] }; read once. */
    gameShop() {
      if (this.shopGame) return this.shopGame;
      const items = new Map(), pkg = this.baseJson('Etc/CashPackage.img') || {};
      const inside = (id) => { const sns = pkg[id]?.SN; return isObj(sns) ? Object.keys(sns).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b).map((k) => sns[k]) : null; };
      for (const c of Object.values(this.baseJson('Etc/Commodity.img') || {})) if (isObj(c) && c.SN) items.set(c.SN, gameEntry(c, isPackage(c.ItemId) ? inside(c.ItemId) || [] : null));
      const tabs = Object.values(this.baseJson('Etc/Category.img') || {}).filter((c) => isObj(c) && c.Name).map((c) => ({ cat: Number(c.Category), sub: Number(c.CategorySub), name: String(c.Name) })).sort((a, b) => a.cat - b.cat || a.sub - b.sub);
      return (this.shopGame = { items, tabs });
    },
    /** What an item is to players: 'game', 'live' (one of yours, published), 'draft' (one of yours, not published) or null. */
    itemIs(id) {
      if (!Number.isInteger(id) || id < 1000000) return null;
      if (isPet(id)) return fs.existsSync(this.baseFile(`Item/Pet/${id}.img`)) ? 'game' : null;
      if (id >= 9000000) return this.special(id) ? 'game' : null;
      if (id >= 6000000) return null;
      const k = itemKind(id);
      if (this.inAssets(k, id)) return 'game';
      return fs.existsSync(this.liveFile(k, id)) ? 'live' : fs.existsSync(this.draftFile(k, id)) ? 'draft' : null;
    },
    /** A package's or a slot's node of Item/Special. */
    special(id) { return (this.specials ??= { ...this.baseJson('Item/Special/0910.img'), ...this.baseJson('Item/Special/0911.img') })[id] || null; },
    /** The name of an item, yours as it is in the editor. */
    itemName(id) {
      if (id >= 9000000) return String(this.special(id)?.name || '');
      if (isPet(id)) return String(this.string('Pet')[id]?.name || '');
      if (!this.itemIs(id)) return '';
      const k = itemKind(id);
      return this.nameOf(k, id, this.state(k, id));
    },
    /**
     * itemIs and itemName for thousands of items at once: `mine`, the equips and items there are of yours, saves asking
     * the disk for each, and what the game's own are is asked once.
     */
    itemFacts(id, mine) {
      const k = itemKind(id), own = isMakeable(id) ? mine[k].get(id) : null, facts = (this.shopFacts ??= new Map());
      if (!own && facts.has(id)) return facts.get(id);
      if (!isMakeable(id)) { const f = { is: this.itemIs(id), name: this.itemName(id) }; facts.set(id, f); return f; }
      const game = this.inAssets(k, id), is = game ? 'game' : own?.live ? 'live' : own?.draft ? 'draft' : null, f = { is, name: is ? this.nameOf(k, id, { draft: !!own?.draft, live: !!own?.live }) : '' };
      if (!own) facts.set(id, f);
      return f;
    },
    /** An item's picture as the page asks for it: { src, w, h }, or null. */
    itemIcon(id) {
      this.shopIcons ??= new Map();
      const is = this.itemIs(id), own = is === 'live' || is === 'draft';
      if (!own && this.shopIcons.has(id)) return this.shopIcons.get(id);
      let info = null, wz = 'Item';
      if (id >= 9000000) { const all = this.specials, n = this.special(id); info = n ? inline(n, [all, n]) : null; }
      else if (isPet(id)) info = this.baseJson(`Item/Pet/${id}.img`)?.info;
      else if (is) {
        const k = itemKind(id), rec = own ? readJson(this.draftFile(k, id)) || readJson(this.liveFile(k, id)) : null, tree = rec ? rec.tree : this.gameItem(k, id);
        info = tree?.info ? inline(tree.info, [tree, tree.info]) : null; wz = k === 'equip' ? 'Character' : 'Item';
      }
      const c = info?.iconRaw?._canvas ? info.iconRaw : info?.icon?._canvas ? info.icon : null, out = c ? { src: `/assets/${wz}/${c._canvas}`, w: c._w, h: c._h, o: c.origin } : null;
      if (!own) this.shopIcons.set(id, out);
      return out;
    },
    /** One of the game's items or equips, its file read once when it holds many. */
    gameItem(k, id) {
      const p = this.place(k, id, k === 'equip' ? this.folderOf(id) : undefined);
      if (!p.node) return this.baseJson(p.rel);
      const file = this.bigJson(p.rel), t = file[p.node];
      return t ? inline(t, [file, t]) : null;
    },
    /** What can be sold, by number or name: your own first (all of them with nothing asked for), then the game's. Rows: { id, name, is, sub }. */
    sellable(q, limit = 60) {
      const words = String(q || '').trim().toLowerCase(), out = [], seen = new Set(), add = (id, name, sub) => { if (!seen.has(id) && out.length < limit) { seen.add(id); const is = this.itemIs(id); if (is) out.push({ id, name: name || '', sub: sub || '', is }); } };
      for (const k of ['equip', 'item']) for (const r of this.search(k, q, 400)) if ((r.live || r.draft) && !this.inAssets(k, r.id)) add(r.id, r.name, r.sub);
      if (!words) return out;
      for (const [id, n] of Object.entries(this.string('Pet'))) if (id.startsWith(words) || String(n?.name || '').toLowerCase().includes(words)) add(Number(id), n?.name, 'Pet');
      for (const k of ['equip', 'item']) for (const r of this.search(k, q, limit)) add(r.id, r.name, r.sub);
      return out;
    },
    /** The game's packages, to take the picture of one for a package of yours. */
    packageLooks() { this.special(9100000); return Object.keys(this.specials).map(Number).filter((id) => isPackage(id) && this.itemIcon(id)).sort((a, b) => a - b); },
    shopTree(sn) { return (readJson(this.draftFile('cash', sn)) || readJson(this.liveFile('cash', sn)))?.tree || this.gameShop().items.get(sn) || null; },
    shopName(sn) { const t = this.shopTree(sn); return t ? entryName(cleanEntry(t), (id) => this.itemName(id), (n) => this.shopTree(n)) : ''; },
    /**
     * Everything the page shows the shop from: { tabs, items: [[SN, the game's tree or null, your draft's, the published
     * one's]], names: { item: name }, own: { item: { is, name, cash } } }, the last for the items of yours in it.
     */
    shop() {
      const mine = { equip: this.own('equip'), item: this.own('item') };
      const { items, tabs } = this.gameShop(), all = new Map([...items].map(([sn, t]) => [sn, [sn, t, null, null]])), names = {}, own = {};
      for (const [sn, o] of this.own('cash')) {
        const row = all.get(sn) || [sn, null, null, null];
        for (const [at, has, file] of [[2, o.draft, this.draftFile('cash', sn)], [3, o.live, this.liveFile('cash', sn)]]) { const t = has ? readJson(file)?.tree : null; if (t) row[at] = cleanEntry(t); }
        if (row[1] || row[2] || row[3]) all.set(sn, row);
      }
      for (const [, ...trees] of all.values()) {
        for (const t of trees) {
          if (!t || t.ItemId in names) continue;
          const { is, name } = this.itemFacts(t.ItemId, mine);
          names[t.ItemId] = name;
          if (is !== 'game') own[t.ItemId] = this.shopItem(t.ItemId);
        }
      }
      return { file: `${CASH_FILE}.json`, tabs, items: [...all.values()], names, own };
    },
    /** Every entry with what it is called, to look through: [{ sn, item, name }]. */
    shopRows() {
      const { items, names } = this.shop(), now = new Map(items.map(([sn, game, draft, live]) => [sn, draft || live || game]));
      return [...now].map(([sn, t]) => ({ sn, item: t.ItemId, name: entryName(t, (id) => names[id] || '', (n) => now.get(n) || null) }));
    },
    shopItem(id) {
      const is = this.itemIs(id), k = itemKind(id), rec = is === 'live' || is === 'draft' ? readJson(this.draftFile(k, id)) || readJson(this.liveFile(k, id)) : null;
      return { is, name: this.itemName(id), cash: !rec || !!Number(rec.tree?.info?.cash) };
    },
    /** Saves one entry as a draft, or drops the draft when it says nothing new. */
    keepEntry(sn, tree, origin = null) {
      this.checkId('cash', sn);
      const why = entryProblem(tree, sn);
      if (why) throw bad(`SN ${sn}: ${why}`);
      const t = cleanEntry(tree), live = readJson(this.liveFile('cash', sn)), game = this.gameShop().items.get(sn) || null, draft = this.draftFile('cash', sn);
      if (t.Removed && game) { delete t.Removed; t.OnSale = 0; }   // (the game's own can only go off sale)
      if (t.Removed && !live) { removeFile(draft); return; }
      if (sameEntry(t, live?.tree || game)) { if (fs.existsSync(draft)) removeFile(draft); return; }
      writeFile(draft, JSON.stringify({ id: sn, kind: 'cash', origin: origin || undefined, words: {}, tree: t, savedAt: Date.now() }));
    },
    /** Many at once: { SN: tree }. All of them or none. */
    saveShop(entries) {
      const list = isObj(entries) ? Object.entries(entries) : [];
      if (!list.length || list.length > MOST) throw bad('That is not something to save.');
      for (const [sn, t] of list) { this.checkId('cash', Number(sn)); const why = entryProblem(t, Number(sn)); if (why) throw bad(`SN ${sn}: ${why}`); }
      for (const [sn, t] of list) this.keepEntry(Number(sn), t, this.originKept('cash', Number(sn)));
      return { saved: list.length };
    },
    /** Puts one draft in what players get, without writing the customs folder yet; whether there was one. */
    putEntry(sn) {
      const draft = this.draftFile('cash', sn), rec = readJson(draft);
      if (!rec?.tree) return false;
      const t = cleanEntry(rec.tree), game = this.gameShop().items.get(sn) || null;
      if (t.Removed || sameEntry(t, game)) { if (fs.existsSync(this.liveFile('cash', sn))) removeFile(this.liveFile('cash', sn)); } else writeFile(this.liveFile('cash', sn), JSON.stringify({ ...rec, tree: t }));
      removeFile(draft);
      return true;
    },
    sns(list) {
      if (!Array.isArray(list) || !list.length || list.length > MOST) throw bad('That is not a list of entries.');
      return [...new Set(list.map(Number))].map((sn) => this.checkId('cash', sn));
    },
    publishShop(list) { const n = this.sns(list).filter((sn) => this.putEntry(sn)).length; if (n) this.changed(); return { published: n }; },
    /** Drafts thrown away: what players have now stays. */
    discardShop(list) { let n = 0; for (const sn of this.sns(list)) if (fs.existsSync(this.draftFile('cash', sn))) { removeFile(this.draftFile('cash', sn)); n++; } return { discarded: n }; },
    /** Takes one out of what players get. One of yours that has no draft is kept as one. */
    takeEntry(sn) {
      const live = this.liveFile('cash', sn);
      if (!fs.existsSync(live)) return;
      if (!this.gameShop().items.has(sn) && !fs.existsSync(this.draftFile('cash', sn))) writeFile(this.draftFile('cash', sn), fs.readFileSync(live));
      removeFile(live);
    },
    freeSN(cat, sub) {
      if (!Number.isInteger(cat) || !Number.isInteger(sub) || cat < 1 || cat > 8 || sub < 0 || sub > 99) throw bad('There is no such tab.');
      const items = this.gameShop().items, own = this.own('cash'), sn = freeSN(cat, sub, (n) => items.has(n) || own.has(n));
      if (!sn) throw bad('There is no number left on that tab.');
      return sn;
    },
    /** The published shop's file, or null. */
    shopFileOf(live) { return live.size ? shopFile(live, (sn) => this.gameShop().items.get(sn) || null, (id) => { const is = this.itemIs(id); return is === 'draft' ? null : is; }) : null; },
  });
}

/** The page's routes for it. */
export function shopRoutes(api, guard, store) {
  const wrap = (fn) => (req, res, next) => { try { fn(req, res); } catch (e) { next(e); } };
  api.get('/shop', guard, wrap((req, res) => res.json(store.shop())));
  api.get('/shop/free', guard, wrap((req, res) => res.json({ sn: store.freeSN(Number(req.query.cat), Number(req.query.sub)) })));
  api.get('/shop/item/:id', guard, wrap((req, res) => res.json(store.shopItem(Number(req.params.id)))));
  api.get('/shop/find', guard, wrap((req, res) => res.json(store.sellable(req.query.q))));
  api.get('/shop/looks', guard, wrap((req, res) => res.json(store.packageLooks())));
  api.post('/shop/icons', guard, wrap((req, res) => { const ids = (Array.isArray(req.body?.ids) ? req.body.ids : []).slice(0, 400).map(Number); res.json(Object.fromEntries(ids.map((id) => [id, store.itemIcon(id)]))); }));
  api.put('/shop', guard, wrap((req, res) => res.json(store.saveShop(req.body?.entries))));
  api.post('/shop/publish', guard, wrap((req, res) => { const r = store.publishShop(req.body?.sns); res.json(r); console.log(`Cash Shop: ${r.published} published to ${store.customs}`); }));
  api.post('/shop/discard', guard, wrap((req, res) => res.json(store.discardShop(req.body?.sns))));
}
