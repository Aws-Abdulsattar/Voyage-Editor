/** Drafts of the whole Cash Shop, kept side by side: brought in with a zip or kept from the shop as it is. One of them is published. */
import { h, fill, toast, dialog } from './ui.js';
import { api } from './api.js';
import { contentsOf, isMakeable, itemKind, periodWords, placeOf } from './shop.js';
import { differences, fillIcons, iconOf, priceWords } from './cashshop.js';
import { exportShop } from './import.js';

const num = (n) => Number(n).toLocaleString('en-US');
const entries = (n) => `${num(n)} ${n === 1 ? 'entry' : 'entries'}`;
const button = (name, onclick, cls = null, off = false) => h('button', { type: 'button', class: cls, disabled: off, onclick }, name);
const foot = (...kids) => h('div', { class: 'dialog-foot' }, ...kids);
const when = (at) => new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

/** The list of them. `m`: the page's shop; `load(id, entries)` puts one among the changes on the page. Resolves whether the shop was changed. */
export function draftsDialog(m, { load }) {
  let changed = false;
  return dialog('Drafts of the shop', (close) => {
    const body = h('div', { class: 'cs-add' });
    const fail = (e) => toast(e.message, true);
    async function list() {
      let all = [];
      try { all = await api('/shop/kept'); } catch (e) { fail(e); }
      const mine = [...m.items.values()].filter((e) => (e.draft || e.live) && !e.now.Removed);
      fill(body, h('p', { class: 'muted' }, 'Each is a whole set of changes to the shop, apart from the others. Import as many as you like, look through them, and publish the one you want.'),
        all.length ? h('div', { class: 'cs-review' }, all.map((k) => h('div', { class: 'cs-row cs-kept' },
          h('div', { class: 'cs-what' }, h('strong', null, k.name), h('span', { class: 'muted cs-small' }, `${entries(k.count)}, kept ${when(k.at)}`)),
          h('span', { class: 'spacer' }), k.live ? h('span', { class: 'chip on' }, 'in the game now') : null,
          button('Look...', () => look(k)), k.live ? null : button('Publish...', () => ask(k), 'primary')))) : h('p', { class: 'empty' }, 'There are none yet. Import a zip with entries of the Cash Shop, or keep the shop as it is now.'),
        foot(button('Import a zip...', () => { close(); location.hash = '#import'; }), button('Keep the shop as it is now...', () => keep(mine), null, !mine.length), button('Close', () => close(), 'primary')));
    }
    function keep(mine) {
      const name = h('input', { type: 'text', maxLength: 80, placeholder: 'What to call it, such as Summer sale', 'aria-label': 'Its name' });
      fill(body, h('p', null, `This keeps all you changed in the shop (${entries(mine.length)}), published or not, as a draft you can come back to.`), h('label', { class: 'cs-field' }, h('span', null, 'Name'), name),
        foot(button('Back', list), button('Keep it', async () => {
          try { await m.saved(); const r = await api('/shop/kept', { method: 'POST', body: { name: name.value, entries: Object.fromEntries(mine.map((e) => [e.sn, e.now])) } }); toast(r.had ? `You have that already: ${r.name}` : `Kept as ${r.name}`); list(); } catch (e) { fail(e); }
        }, 'primary')));
      name.focus();
    }
    /** What a draft has, with the entries of its own to look up what is in its packages. */
    async function read(k) {
      const { entries: got } = await api(`/shop/kept/${k.id}`), ids = [...new Set(Object.values(got).map((t) => t.ItemId))].filter((id) => !(id in m.names) || m.own[id]);
      await Promise.all(ids.map((id) => m.learn(id)));
      return new Map(Object.entries(got).map(([sn, t]) => [Number(sn), t]));
    }
    const nameIn = (got, sn, t) => m.name(sn, t) + (m.is(t.ItemId) === null ? ' (not here)' : '');
    async function look(k) {
      let got;
      try { got = await read(k); } catch (e) { fail(e); return; }
      const rows = [...got].sort(([a], [b]) => a - b), box = h('div', { class: 'cs-review' });
      fill(box, rows.slice(0, 400).map(([sn, t]) => {
        const e = m.items.get(sn), base = e?.game || null, now = e?.live || base, diff = base ? differences(m, sn, base, t) : [];
        return h('div', { class: 'cs-row' }, iconOf(m, t.ItemId), h('div', { class: 'cs-what' }, h('strong', null, nameIn(got, sn, t)),
          h('span', { class: 'cs-small' }, !base ? `New: ${m.tabName(...placeOf(sn, t))}, ${priceWords(sn, t)}, ${periodWords(t)}${t.OnSale ? '' : ', not on sale'}` : diff.map(([what, a, b], i) => [i ? '; ' : '', `${what}: `, h('del', null, a), ' ', h('ins', null, b)])),
          !now?.OnSale && t.OnSale ? h('span', { class: 'muted cs-small' }, 'Not on sale for players now') : null));
      }), rows.length > 400 ? h('p', { class: 'muted' }, `And ${num(rows.length - 400)} more.`) : null);
      const name = h('input', { type: 'text', maxLength: 80, value: k.name, 'aria-label': 'Its name', onchange: async () => { try { k.name = (await api(`/shop/kept/${k.id}`, { method: 'PUT', body: { name: name.value } })).name; toast('Renamed'); } catch (e) { fail(e); name.value = k.name; } } });
      fill(body, h('label', { class: 'cs-field' }, h('span', null, 'Name'), name), h('p', { class: 'muted' }, `${entries(rows.length)}, against the game’s own shop:`), box,
        foot(button('Back', list), button('Delete', async () => { if (!confirm(`Delete the draft ${k.name}? What players have stays as it is.`)) return; try { await api(`/shop/kept/${k.id}`, { method: 'DELETE' }); list(); } catch (e) { fail(e); } }),
          button('Export zip', () => { const trees = new Map(got); trees.called = (sn) => m.name(sn, got.get(sn)); close(); exportShop(rows.map(([sn]) => sn), { trees, name: k.name }).catch((e) => toast(`It could not be exported: ${e.message}`, true)); }),
          button('Edit it on the page', () => { if (load(k.name, got)) close(); }), k.live ? null : button('Publish...', () => ask(k), 'primary')));
      fillIcons(m, box);
    }
    async function ask(k) {
      let got;
      try { await m.saved(); got = await read(k); } catch (e) { fail(e); return; }
      const now = [...m.items.values()].filter((e) => e.live), waits = m.changed().length;
      // (what it sells, also in its packages)
      const ids = new Set();
      for (const t of got.values()) if (t.OnSale) for (const id of [t.ItemId, ...contentsOf(t).map((sn) => (got.get(sn) || m.at(sn))?.ItemId)]) if (id) ids.add(id);
      const mine = [...ids].filter((id) => m.is(id) === 'draft'), gone = [...ids].filter((id) => isMakeable(id) && m.is(id) === null), leave = new Set();
      let add = false;
      const way = (v, text) => h('label', { class: 'check' }, h('input', { type: 'radio', name: 'cs-way', checked: add === v, onchange: () => { add = v; } }), text);
      const go = button('Publish it', () => run(), 'primary');
      fill(body, h('p', null, 'Players get ', h('strong', null, k.name), ` (${entries(got.size)}) the next time they open the shop.`),
        now.length ? h('fieldset', { class: 'pack-clash' }, h('legend', null, `You have ${entries(now.length)} published now`), way(false, 'This one takes its place'), way(true, 'Add this one to it'),
          h('p', { class: 'muted' }, 'What is published now is kept as a draft, so you can go back to it.')) : null,
        mine.length ? h('fieldset', { class: 'pack-clash' }, h('legend', null, 'Items of yours that aren’t published'), h('p', null, 'Players don’t have these yet, so the shop can’t sell them. Publish them too?'), mine.map((id) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { if (e.target.checked) leave.delete(id); else leave.add(id); } }), `${m.nameOf(id)} (${id})`))) : null,
        gone.length ? h('p', { class: 'cs-problem' }, `You don’t have ${gone.length === 1 ? 'item' : 'items'} ${gone.join(', ')}: what sells ${gone.length === 1 ? 'it' : 'them'} stays off sale until you do.`) : null,
        waits ? h('p', { class: 'muted' }, `The ${num(waits)} change${waits === 1 ? '' : 's'} on the page you haven’t published ${waits === 1 ? 'stays' : 'stay'} as ${waits === 1 ? 'it is' : 'they are'}, not published.`) : null,
        foot(button('Back', list), go));
      async function run() {
        go.disabled = true; go.textContent = 'Publishing...';
        const put = [];
        try {
          for (const id of mine) if (!leave.has(id)) { await api(`/c/${itemKind(id)}/${id}/publish`, { method: 'POST', body: {} }); put.push(id); }
          const r = await api(`/shop/kept/${k.id}/publish`, { method: 'POST', body: { add } });
          changed = true;
          fill(body, h('p', null, h('strong', null, `${k.name} is published.`), ' Players have it the next time they open the shop. Nothing has to be restarted for that.'),
            r.before ? h('p', null, r.before.had ? `What was published before is still here as the draft ${r.before.name}.` : `What was published before is kept as the draft ${r.before.name}.`) : null,
            r.moved.length ? h('p', null, `${entries(r.moved.length)} got another SN, because you had a different one with it.`) : null,
            put.length ? h('p', null, h('strong', null, 'Restart Voyage-Server'), ` for ${put.map((id) => m.nameOf(id)).join(', ')}: a new item is known to the game server only once it has started again.`) : null,
            foot(button('OK', () => close(), 'primary')));
        } catch (e) { toast(`It was not published: ${e.message}`, true); if (put.length) changed = true; go.disabled = false; go.textContent = 'Publish it'; }
      }
    }
    list();
    return body;
  }, { wide: true }).then(() => changed);
}
