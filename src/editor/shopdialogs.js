/** The windows of the Cash Shop tab: adding an item, making a package, filling one, and publishing. */
import { h, fill, toast, dialog, settled } from './ui.js';
import { api } from './api.js';
import { contentsOf, isMeso, isPackage, itemKind, periodWords, placeOf } from './shop.js';
import { differences, fillIcons, iconOf, priceWords } from './cashshop.js';

const num = (n) => Number(n).toLocaleString('en-US');
const WHAT = { live: ['yours', 'on'], draft: ['yours, not published yet', 'warn'], game: null };
const chip = (is) => (WHAT[is] ? h('span', { class: `chip ${WHAT[is][1]}` }, WHAT[is][0]) : null);
const foot = (...kids) => h('div', { class: 'dialog-foot' }, ...kids);
const button = (name, onclick, cls = null, off = false) => h('button', { type: 'button', class: cls, disabled: off, onclick }, name);

/** Finds an item: yours, or any of the game's. Resolves { id }, or { sn } when an entry for it that is not on sale is taken. */
export function addDialog(m, q = '', where = null) {
  return dialog('Add an item to the shop', (close) => {
    const list = h('div', { class: 'cs-pick' }), box = h('input', { type: 'search', value: q, placeholder: 'Name or number of any item, equip or pet', 'aria-label': 'Find an item' });
    let asked = 0;
    const run = async () => {
      const mine = ++asked, text = box.value.trim();
      let rows = [];
      if (!list.childElementCount) fill(list, h('p', { class: 'empty' }, 'Looking...'));
      try { rows = await api(`/shop/find?q=${encodeURIComponent(text)}`); } catch (e) { toast(e.message, true); }
      if (mine !== asked) return;
      for (const r of rows) m.learnRow(r);
      fill(list, rows.length ? [!text ? h('p', { class: 'muted cs-note' }, 'Your own items. Type to look among the game’s too.') : null, rows.map(row)] : h('p', { class: 'empty' }, text ? 'Nothing by that name or number.' : 'You have no items of your own yet: the Items tab makes them. Type to look among the game’s.'));
      fillIcons(m, list);
    };
    const has = (id) => [...m.items.values()].filter((e) => e.now.ItemId === id && !e.now.Removed);
    const row = (r) => {
      const all = has(r.id), on = all.filter((e) => e.now.OnSale), off = all.filter((e) => !e.now.OnSale && !isMeso(e.sn));
      return h('div', { class: 'cs-found' }, h('button', { type: 'button', onclick: () => (off.length && !on.length ? choose(r, off) : close({ id: r.id })) }, iconOf(m, r.id), h('span', { class: 'cs-what' }, h('strong', null, r.name || `Item ${r.id}`), h('span', { class: 'muted cs-small' }, `${r.id}${r.sub ? `, ${r.sub}` : ''}${on.length ? `. On sale already: ${m.tabName(...placeOf(on[0].sn, on[0].now))}, ${priceWords(on[0].sn, on[0].now)}` : off.length ? '. The shop has it, not on sale' : ''}`)), chip(r.is)));
    };
    /** The entries there are already, to put one on sale with its price and its days, or a new one. */
    function choose(r, off) {
      fill(all2, h('p', null, h('strong', null, r.name), ' is in the shop’s list already, only not on sale. Put one of these on sale, or make a new one.'),
        h('div', { class: 'cs-pick' }, off.slice(0, 40).map((e) => h('div', { class: 'cs-found' }, h('button', { type: 'button', onclick: () => close({ sn: e.sn }) }, iconOf(m, r.id), h('span', { class: 'cs-what' }, h('strong', null, priceWords(e.sn, e.now)), h('span', { class: 'muted cs-small' }, `${periodWords(e.now)}${e.now.Count > 1 ? `, ${e.now.Count} of it` : ''} · ${m.tabName(...placeOf(e.sn, e.now))} · SN ${e.sn}`)))))),
        foot(button('Back', () => { fill(all2, first); }), button('A new one', () => close({ id: r.id }), 'primary')));
      fillIcons(m, all2);
    }
    box.addEventListener('input', settled(run, 200));
    const first = [h('p', { class: 'muted' }, where ? `It goes on ${where}, where you are now, and is on sale as soon as you publish.` : 'It goes on the tab things like it are on, and is on sale as soon as you publish.'), box, list], all2 = h('div', { class: 'cs-add' }, first);
    setTimeout(() => { box.focus(); run(); }, 0);
    return all2;
  }, { wide: true });
}

/** The entries of the shop to put in a package; resolves a list of SNs. An item that has none yet gets one, not on sale. */
export function contentsDialog(m, title = 'Put in the package') {
  return dialog(title, (close) => {
    const got = [], list = h('div', { class: 'cs-pick' }), chosen = h('p', { class: 'muted' }), box = h('input', { type: 'search', placeholder: 'Name or number', 'aria-label': 'Find something for the package' });
    const done = button('Put them in', () => close(got), 'primary', true);
    const told = () => { fill(chosen, got.length ? `Chosen: ${got.map((sn) => m.name(sn)).join(', ')}` : 'Click everything that goes in, then Put them in.'); done.disabled = !got.length; };
    let asked = 0;
    const run = async () => {
      const mine = ++asked, q = box.value.trim().toLowerCase(), hits = [...m.items.values()].filter((e) => !e.now.Removed && !isPackage(e.now.ItemId) && !isMeso(e.sn) && Math.floor(e.now.ItemId / 10000) !== 911 && (q ? `${m.name(e.sn)} ${e.sn} ${e.now.ItemId}`.toLowerCase().includes(q) : m.own[e.now.ItemId])).sort((a, b) => b.now.OnSale - a.now.OnSale || a.now.ItemId - b.now.ItemId).slice(0, 80);
      let more = [], looking = true;
      const put = (sn) => { got.push(sn); told(); };
      const show = () => {
        fill(list, !hits.length && !more.length ? h('p', { class: 'empty' }, looking ? 'Looking...' : q ? 'Nothing by that name or number.' : 'Type the name of something.') : null,
          hits.map((e) => h('div', { class: 'cs-found' }, h('button', { type: 'button', onclick: () => put(e.sn) }, iconOf(m, e.now.ItemId), h('span', { class: 'cs-what' }, h('strong', null, m.name(e.sn)), h('span', { class: 'muted cs-small' }, `${priceWords(e.sn, e.now)}, ${periodWords(e.now)}${e.now.Count > 1 ? `, ${e.now.Count} of it` : ''}${e.now.OnSale ? '' : ', not sold by itself'}`)), chip(m.own[e.now.ItemId]?.is)))),
          more.map((r) => h('div', { class: 'cs-found' }, h('button', { type: 'button', onclick: async (ev) => { ev.currentTarget.disabled = true; try { put(await m.makeInside(r.id)); run(); } catch (err) { toast(err.message, true); } } }, iconOf(m, r.id), h('span', { class: 'cs-what' }, h('strong', null, r.name || `Item ${r.id}`), h('span', { class: 'muted cs-small' }, `${r.id}${r.sub ? `, ${r.sub}` : ''}. Not in the shop yet: it is added, not sold by itself`)), chip(r.is)))));
        fillIcons(m, list);
      };
      show(); // those in the shop at once, so what is listed is always what was typed
      try { more = (await api(`/shop/find?q=${encodeURIComponent(q)}`)).filter((r) => ![...m.items.values()].some((e) => e.now.ItemId === r.id && !e.now.Removed)); } catch { /* only those in the shop */ }
      if (mine !== asked) return;
      for (const r of more) m.learnRow(r);
      looking = false;
      if (more.length || !hits.length) show();
    };
    box.addEventListener('input', settled(run, 200));
    setTimeout(() => { box.focus(); run(); told(); }, 0);
    return [box, list, chosen, foot(button('Cancel', () => close(undefined)), done)];
  }, { wide: true });
}

/** A new package: its picture (one of the game's), its name, what is in it, its price. Resolves { id, name, sns, price }. */
export function packageDialog(m, where) {
  return dialog('A new package', (close) => {
    let id = 0, sns = [];
    const name = h('input', { type: 'text', maxLength: 60, placeholder: 'What it is called', oninput: () => told() }), looks = h('div', { class: 'cs-looks', role: 'group', 'aria-label': 'Its picture' }), inside = h('div', { class: 'cs-inside' }), price = h('input', { type: 'number', min: 0, value: '', oninput: () => { typed = true; told(); } });
    let typed = false;
    const go = button('Add the package', () => close({ id, name: name.value.trim(), sns, price: Math.round(Number(price.value) || 0) }), 'primary', true);
    const sum = () => sns.reduce((n, s) => n + (m.at(s)?.Price || 0), 0);
    const told = () => { go.disabled = !id || !name.value.trim() || !sns.length || !(Number(price.value) > 0); };
    const draw = () => {
      if (!typed) price.value = sns.length ? String(Math.max(100, Math.round((sum() * 0.8) / 100) * 100)) : '';
      fill(inside, sns.map((s, i) => h('div', { class: 'cs-in' }, iconOf(m, m.at(s).ItemId), h('span', null, m.name(s)), h('span', { class: 'muted cs-small' }, `${num(m.at(s).Price)} NX, ${periodWords(m.at(s))}`), h('button', { type: 'button', class: 'quiet', 'aria-label': `Take ${m.name(s)} out`, onclick: () => { sns = sns.filter((_, j) => j !== i); draw(); } }, '×'))),
        h('div', { class: 'cs-place' }, button('Put something in...', async () => { const got = await contentsDialog(m); if (got) { sns = [...sns, ...got].slice(0, 30); draw(); } }), sns.length ? h('span', { class: 'muted cs-small' }, `One by one: ${num(sum())} NX`) : null));
      fillIcons(m, inside); told();
    };
    api('/shop/looks').then((ids) => {
      const seen = new Set();
      const show = async () => {
        await m.want(ids, () => {});
        fill(looks, ids.filter((n) => { const s = m.icons.get(n)?.src; if (!s || seen.has(s)) return false; seen.add(s); return true; }).map((n) => h('button', { type: 'button', 'aria-label': `Picture of package ${n}`, onclick: (e) => { id = n; for (const b of looks.children) b.classList.toggle('on', b === e.currentTarget); told(); } }, iconOf(m, n))));
        looks.firstElementChild?.click();
      };
      show();
    }, (e) => toast(e.message, true));
    fill(looks, h('p', { class: 'empty' }, 'Getting the pictures...'));
    draw();
    return h('div', { class: 'cs-add' }, h('p', { class: 'muted' }, `It goes on ${where}, and is on sale as soon as you publish.`), h('label', { class: 'cs-field' }, h('span', null, 'Name'), name), h('h4', null, 'What is in it'), inside, h('label', { class: 'cs-field' }, h('span', null, 'Price (NX)'), price), h('h4', null, 'Its picture'), looks, foot(button('Cancel', () => close(undefined)), go));
  }, { wide: true });
}

/**
 * What publishing would change, to look through and leave out of; items of yours it needs that players don't have can go
 * along. Resolves whether anything was published.
 */
export function publishDialog(m, goTo) {
  const list = m.changed().sort((a, b) => a.sn - b.sn), take = new Set(list.map((e) => e.sn));
  return dialog(`Publish ${num(list.length)} change${list.length === 1 ? '' : 's'}`, (close) => {
    const waits = () => { const out = new Set(); for (const e of list) if (take.has(e.sn) && !e.now.Removed && e.now.OnSale) for (const id of [e.now.ItemId, ...contentsOf(e.now).map((sn) => m.at(sn)?.ItemId)]) if (m.is(id) === 'draft') out.add(id); return [...out]; };
    const body = h('div', { class: 'cs-add' }), leave = new Set(), rows = h('div', { class: 'cs-review' }), under = h('div'), go = button('Publish', () => run(), 'primary');
    const tell = () => {
      const w = waits();
      go.disabled = !take.size; go.textContent = take.size === list.length ? 'Publish' : `Publish ${num(take.size)}`;
      fill(under, w.length ? h('fieldset', { class: 'pack-clash' }, h('legend', null, 'Items of yours that aren’t published'), h('p', null, 'Players don’t have these yet, so the shop can’t sell them. Publish them too?'), w.map((id) => h('label', { class: 'check cs-w' }, h('input', { type: 'checkbox', checked: !leave.has(id), onchange: (e) => { if (e.target.checked) leave.delete(id); else leave.add(id); } }), iconOf(m, id), h('strong', null, m.nameOf(id)), h('span', { class: 'muted' }, id)))) : null);
      fillIcons(m, under);
    };
    fill(rows, list.slice(0, 400).map((e) => {
      const was = m.publishedOf(e), diff = was ? differences(m, e.sn, was, e.now) : [], bad = m.problems(e.sn);
      return h('div', { class: 'cs-row' }, h('input', { type: 'checkbox', checked: true, 'aria-label': `Publish ${m.name(e.sn)}`, onchange: (ev) => { if (ev.target.checked) take.add(e.sn); else take.delete(e.sn); tell(); } }), iconOf(m, e.now.ItemId),
        h('div', { class: 'cs-what' }, h('button', { type: 'button', class: 'link', onclick: () => { close(false); goTo(e.sn); } }, m.name(e.sn)),
          h('span', { class: 'cs-small' }, e.now.Removed ? 'Goes out of the shop' : !was ? `New: ${m.tabName(...placeOf(e.sn, e.now))}, ${priceWords(e.sn, e.now)}, ${periodWords(e.now)}${e.now.OnSale ? '' : ', not on sale'}` : diff.map(([what, a, b], i) => [i ? ' · ' : '', `${what}: `, h('del', null, a || 'none'), ' → ', h('ins', null, b || 'none')])),
          bad.map((p) => h('span', { class: `cs-small cs-problem${p.bad ? ' bad' : ''}` }, p.text))));
    }), list.length > 400 ? h('p', { class: 'muted' }, `And ${num(list.length - 400)} more.`) : null);
    async function run() {
      go.disabled = true; go.textContent = 'Publishing...';
      const ids = waits().filter((id) => !leave.has(id)), put = [];
      try {
        for (const id of ids) { await api(`/c/${itemKind(id)}/${id}/publish`, { method: 'POST', body: {} }); put.push(id); }
        const { published } = await api('/shop/publish', { method: 'POST', body: { sns: [...take] } });
        fill(body, h('p', null, h('strong', null, `${num(published)} change${published === 1 ? ' is' : 's are'} published.`), ' Players have the shop like this the next time they open it. Nothing has to be restarted for that; whoever is in the shop now sees it, and pays, as it was when they came in.'),
          put.length ? h('p', null, h('strong', null, 'Restart Voyage-Server'), ` for ${put.map((id) => m.nameOf(id)).join(', ')}: a new item is known to the game server only once it has started again. Until then the shop may show ${put.length === 1 ? 'it' : 'them'}, but not sell ${put.length === 1 ? 'it' : 'them'}.`) : null,
          foot(button('OK', () => close(true), 'primary')));
      } catch (e) { toast(`It was not all published: ${e.message}`, true); if (put.length) close(true); else tell(); }
    }
    fill(body, h('p', { class: 'muted' }, 'This is what players will find changed. Untick what should wait.'), rows, under, foot(button('Cancel', () => close(false)), go));
    tell(); setTimeout(() => fillIcons(m, rows), 0);
    return body;
  }, { wide: true }).then(Boolean);
}
