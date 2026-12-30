/**
 * Beside a pet's board: where players get it (the Cash Shop, a monster, an NPC, a quest), what it wears (clothes put on
 * it from one picture, moved along with its head), and an animation of it as a GIF.
 */
import { h, toast, dialog, pickFromList, openOnTab, savedElsewhere, pictureUrl } from './ui.js';
import { api } from './api.js';
import { loadCanvas, shrink } from './picedit.js';
import { keepFrames } from './effects.js';
import { gifWriter } from './gif.js';
import { hasFrames, numbered, petPoses, PET_POSES } from './pets.js';

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), isPic = (v) => isObj(v) && typeof v._canvas === 'string';
/** A frame of a pet's animation, links put through, or null. */
export function petPicture(t, pose, f) {
  let v = t[pose]?.[f];
  for (let i = 0; i < 4 && typeof v?._uol === 'string'; i++) { const m = /^\.\.\/([^/]+)\/(\d+)$/.exec(v._uol); v = m ? t[m[1]]?.[m[2]] : null; }
  return isPic(v) ? v : null;
}

// ---------------------------------------------------------------- where players get it
export function sellPanel(c) {
  const { rec } = c, find = (kind, title) => pickFromList(title, async (q) => (await api(`/c/${kind}?q=${encodeURIComponent(q)}`)).map((x) => ({ id: x.id, label: x.name || '(no name)' })));
  const ready = async () => { if (rec.state?.draft && !c.changed()) return true; return c.save(); };   // (what gives it needs it to be there)
  /** Changes one of the things that can give it, kept as a draft of that thing. */
  const change = async (kind, id, fn, what) => {
    try {
      const { kind: k, id: n, state, ...r } = await api(`/c/${kind}/${id}`);
      if (await fn(r) === false) return;
      await api(`/c/${kind}/${id}`, { method: 'PUT', body: r });
      savedElsewhere(kind, id);
      if (confirm(`${what}\n\nIt is saved as your draft of it, to publish there once the pet is published. Open it now?`)) openOnTab(kind, id);
    } catch (e) { toast(e.message, true); }
  };
  async function shop() {
    if (!(await ready())) return;
    const price = h('input', { type: 'number', min: 0, max: 999999999, value: 4900, required: true }), days = h('input', { type: 'number', min: 1, max: 3650, value: 90 }), ever = h('input', { type: 'checkbox', onchange: () => { days.disabled = ever.checked; } }), note = h('p', { class: 'error', role: 'alert' });
    const sn = await dialog('Sell it in the Cash Shop', (close) => h('form', { class: 'form', onsubmit: async (e) => {
      e.preventDefault(); note.textContent = '';
      try {
        const { sn: n } = await api('/shop/free?cat=6&sub=0');
        await api('/shop', { method: 'PUT', body: { entries: { [n]: { ItemId: rec.id, Count: 1, Price: Math.round(Number(price.value)), Period: ever.checked ? -1 : Math.round(Number(days.value)) || 90, Priority: 9, Gender: 2, OnSale: 1, Class: 0 } } } });
        close(n);
      } catch (err) { note.textContent = err.message; }
    } }, h('label', null, 'Price (NX)', price), h('label', null, 'It lives (days)', days), h('label', { class: 'check' }, ever, 'For ever: it never runs out'), note,
    h('p', { class: 'muted' }, 'It goes on the shop’s Pet tab as a draft. Publish the pet first, then the shop.'), h('div', { class: 'dialog-foot' }, h('button', { class: 'primary', type: 'submit' }, 'Put it in the shop'))));
    if (!sn) return;
    savedElsewhere('cash', sn);
    openOnTab('cash', sn);
  }
  async function monster() {
    if (!(await ready())) return;
    const r = await find('mob', 'Which monster drops it?');
    if (r) await change('mob', r.id, (m) => {
      if (!Array.isArray(m.drops)) { if (!confirm(`${r.label} drops what the game server has for it. With a list of its own it drops only what is on that list: this pet, and what you add. Go on?`)) return false; m.drops = []; }
      if (!m.drops.some((d) => d.item === rec.id)) m.drops.push({ item: rec.id, chance: 1000, min: 1, max: 1, quest: 0 });
      return true;
    }, `${r.label} drops it, 0.1% of the time.`);
  }
  async function seller() {
    if (!(await ready())) return;
    const r = await find('npc', 'Which NPC sells it?');
    if (r) await change('npc', r.id, (n) => { n.shop = isObj(n.shop) ? n.shop : { sells: [], buys: [], wish: false, closed: false }; if (!n.shop.sells.some((s) => s.item === rec.id)) n.shop.sells.push({ item: rec.id, price: 1000000, max: 1, off: false }); return true; }, `${r.label} sells it for 1,000,000 mesos.`);
  }
  async function quest() {
    if (!(await ready())) return;
    const r = await find('quest', 'Which quest gives it?');
    if (r) await change('quest', r.id, (q) => {
      const act = (q.tree.Act ??= {}), end = (act[1] = isObj(act[1]) ? act[1] : {}), items = (end.item = isObj(end.item) ? end.item : {});
      if (!Object.values(items).some((x) => x?.id === rec.id)) items[numbered(items).reduce((m, k) => Math.max(m, Number(k) + 1), 0)] = { id: rec.id, count: 1 };
      return true;
    }, `Quest ${r.id} gives it when it is finished.`);
  }
  return h('div', { class: 'form-group' }, h('h4', null, 'Where players get it'), h('div', { class: 'side-buttons' }, [['The Cash Shop...', shop], ['A monster drops it...', monster], ['An NPC sells it...', seller], ['A quest gives it...', quest]].map(([label, run]) => h('button', { type: 'button', onclick: run }, label))));
}

// ---------------------------------------------------------------- clothes
/** Where the top of what is drawn is, from the picture's own corner: [x, y]. */
function headOf(canvas) {
  const { width: w, height: hh } = canvas, d = canvas.getContext('2d').getImageData(0, 0, w, hh).data;
  for (let y = 0; y < hh; y++) {
    let sum = 0, n = 0;
    for (let yy = y; yy < Math.min(hh, y + 6); yy++) for (let x = 0; x < w; x++) if (d[(yy * w + x) * 4 + 3] > 40) { sum += x; n++; }
    let first = false;
    for (let x = 0; x < w && !first; x++) first = d[(y * w + x) * 4 + 3] > 40;
    if (first) return [sum / n, y];
  }
  return [w / 2, 0];
}
/** A picture put on the pet: dragged to its place on how it stands, and then on every frame it has, moving with its head. */
async function putOn(c, equip, name) {
  const { rec } = c, t = rec.tree, first = petPicture(t, 'stand0', numbered(t.stand0)[0]);
  if (!first) { toast('It needs pictures of its own first: how it stands, at least.', true); return false; }
  const pick = await c.pickPicture();
  if (!pick) return false;
  const pic = await loadCanvas(pictureUrl('pet', pick.name, pick.at)), base = await loadCanvas(c.picSrc(first)), head = headOf(base), o = first.origin || [0, 0];
  let size = Math.min(1, (base.width * 0.9) / pic.width), at = null, held = null, follow = true;
  const K = 4, W = 420, H = 340, cv = h('canvas', { class: 'fx-canvas pet-dress', width: W, height: H, 'aria-label': 'Drag it to where it is worn' }), ctx = cv.getContext('2d'), X = Math.round((W - base.width * K) / 2), Y = Math.round((H - base.height * K) / 2) + 20;
  const wide = () => [Math.max(1, Math.round(pic.width * size)), Math.max(1, Math.round(pic.height * size))];
  at = [Math.round(head[0] - wide()[0] / 2), Math.round(head[1] - wide()[1] * 0.6)];
  const draw = () => { const [w, hh] = wide(); ctx.clearRect(0, 0, W, H); ctx.imageSmoothingEnabled = false; ctx.drawImage(base, X, Y, base.width * K, base.height * K); ctx.drawImage(pic, X + at[0] * K, Y + at[1] * K, w * K, hh * K); };
  cv.addEventListener('pointerdown', (e) => { cv.setPointerCapture(e.pointerId); held = [e.clientX, e.clientY, ...at]; });
  cv.addEventListener('pointermove', (e) => { if (!held) return; const k = W / cv.getBoundingClientRect().width / K; at = [Math.round(held[2] + (e.clientX - held[0]) * k), Math.round(held[3] + (e.clientY - held[1]) * k)]; draw(); });
  cv.addEventListener('pointerup', () => { held = null; });
  draw();
  const go = await dialog(`${name}: put it on`, (close) => h('div', { class: 'form' }, cv, h('p', { class: 'muted' }, 'Drag it to where it is worn.'),
    h('label', { class: 'field' }, h('span', null, 'Size'), h('input', { type: 'range', min: 5, max: 300, value: Math.round(size * 100), oninput: (e) => { size = Number(e.target.value) / 100; draw(); } })),
    h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: true, onchange: (e) => { follow = e.target.checked; } }), 'It moves with its head from frame to frame'),
    h('div', { class: 'dialog-foot' }, h('button', { type: 'button', class: 'primary', onclick: () => close(true) }, 'Put it on every frame'))), { wide: true });
  if (!go) return false;
  try {
    const [w, hh] = wide(), small = size < 1 ? shrink(pic, w, hh) : size > 1 ? Object.assign(document.createElement('canvas'), { width: w, height: hh }) : pic;
    if (size > 1) { const x = small.getContext('2d'); x.imageSmoothingEnabled = false; x.drawImage(pic, 0, 0, w, hh); }
    const kept = (await keepFrames('pet', [{ canvas: small, origin: [0, 0], delay: 0 }], `${rec.id}-w${equip}`, rec.words?.name || `Pet ${rec.id}`))[0], out = {}, heads = new Map();
    for (const pose of petPoses(t)) for (const f of numbered(t[pose])) {
      const n = petPicture(t, pose, f);
      if (!n) continue;
      if (!heads.has(n)) heads.set(n, headOf(await loadCanvas(c.picSrc(n))));
      // (from the point it stands on: the picture's head, and as far from it as it was put on the first)
      const p = n.origin || [0, 0], hd = heads.get(n), dx = follow ? hd[0] - p[0] + (at[0] - head[0]) : at[0] - o[0], dy = follow ? hd[1] - p[1] + (at[1] - head[1]) : at[1] - o[1];
      (out[pose] ??= {})[f] = { origin: [-Math.round(dx), -Math.round(dy)], _w: kept._w, _h: kept._h, _canvas: kept._canvas };
    }
    rec.pet.clothes[equip] = out;
    return true;
  } catch (e) { toast(`It couldn’t be put on: ${e.message}`, true); return false; }
}
export function clothesPanel(c, redo) {
  const { rec } = c, p = rec.pet, things = c.things(), named = (id) => things.equips.find((e) => e.id === Number(id))?.name || `Equip ${id}`, of = rec.state?.assets ? rec.id : p.like;
  const game = of ? things.equips.filter((e) => e.pets.includes(of) && !p.clothes[e.id]) : [];
  return [h('h3', null, 'Clothes'), h('p', { class: 'muted' }, 'Pet equips (hats, scarves, capes) are drawn for each pet apart: one nobody drew for it can be worn, but doesn’t show.'),
    rec.state?.assets ? null : h('div', { class: 'form-group' }, h('strong', null, 'Those of one of the game’s pets'), h('p', { class: 'muted' }, 'For a pet with the same shape and the same frames, as a copy of it has.'),
      h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: async () => { const r = await pickFromList('Whose clothes fit it?', async (q) => (await api(`/c/pet?q=${encodeURIComponent(q || '5000')}`)).filter((x) => x.id < 5000200).map((x) => ({ id: x.id, label: x.name || '(no name)' }))); if (r) { p.like = r.id; redo(); } } }, p.like ? `Those of pet ${p.like}` : 'Whose...'),
        p.like ? h('button', { type: 'button', class: 'quiet', onclick: () => { p.like = 0; redo(); } }, 'None') : null)),
    game.length ? h('details', { class: 'group' }, h('summary', null, h('span', { class: 'group-name' }, `${game.length} of the game’s fit it`)), h('p', { class: 'muted' }, game.map((e) => e.name || e.id).join(', '))) : null,
    h('h4', null, 'Drawn for it'),
    ...Object.entries(p.clothes).map(([equip, acts]) => h('details', { class: 'group' }, h('summary', null, h('span', { class: 'group-name' }, named(equip)), h('span', { class: 'muted' }, `${Object.keys(acts).length} animations`)),
      h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: async () => { if (await putOn(c, equip, named(equip))) redo(); } }, 'Put it on anew...'), h('button', { type: 'button', class: 'quiet danger', onclick: () => { delete p.clothes[equip]; redo(); } }, 'Take it off')),
      petPoses(rec.tree).filter((x) => acts[x]).map((pose) => h('details', { class: 'group' }, h('summary', null, h('span', { class: 'group-name' }, pose)), numbered(acts[pose]).map((f) => { const n = acts[pose][f]; return h('div', { class: 'tool-row' }, h('span', { class: 'muted' }, `Frame ${f}`), ['x', 'y'].map((a, i) => h('label', { class: 'mini' }, a, h('input', { type: 'number', class: 'deg', value: -(n.origin?.[i] ?? 0), title: 'Where its corner is, from the point the pet stands on', onchange: (e) => { n.origin = [...(n.origin || [0, 0])]; n.origin[i] = -(Math.round(Number(e.target.value)) || 0); redo(); } })))); }))))),
    h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: async () => {
      const r = await pickFromList('Which pet equip?', async (q) => things.equips.filter((e) => !q || `${e.name} ${e.id}`.toLowerCase().includes(q.toLowerCase())).slice(0, 80).map((e) => ({ id: e.id, label: `${e.name || '(no name)'}${e.own ? '  (yours)' : ''}` })));
      if (r && await putOn(c, r.id, r.label)) redo();
    } }, 'Dress it in one, from a picture...')), h('p', { class: 'muted' }, 'A pet equip of your own is made on the Items tab, as a copy of one (1802xxx).')];
}

// ---------------------------------------------------------------- a GIF
export async function petGif(c, first = 'stand0') {
  const { rec } = c, t = rec.tree, list = petPoses(t).filter((p) => hasFrames(t, p));
  if (!list.length) { toast('It has no pictures yet.', true); return; }
  const pose = h('select', null, list.map((p) => h('option', { value: p, selected: p === first }, PET_POSES[p] ? `${p}  ${PET_POSES[p]}` : p))), scale = h('select', null, [1, 2, 3, 4].map((n) => h('option', { value: n, selected: n === 2 }, `${n} times as large`))), back = h('input', { type: 'color', value: '#ffffff' });
  const go = await dialog('Download GIF', (close) => h('form', { class: 'form', onsubmit: (e) => { e.preventDefault(); close(true); } }, h('label', null, 'Which animation', pose), h('label', null, 'Size', scale), h('label', null, 'Behind it', back), h('div', { class: 'dialog-foot' }, h('button', { class: 'primary', type: 'submit' }, 'Download'))));
  if (!go) return;
  try {
    const frames = [];
    for (const f of numbered(t[pose.value])) { const n = petPicture(t, pose.value, f); if (n) frames.push({ n, img: await loadCanvas(c.picSrc(n)), o: n.origin || [0, 0] }); }
    const l = Math.max(...frames.map((f) => f.o[0])) + 4, up = Math.max(...frames.map((f) => f.o[1])) + 4, w = l + Math.max(...frames.map((f) => f.img.width - f.o[0])) + 4, hh = up + Math.max(...frames.map((f) => f.img.height - f.o[1])) + 4;
    const cv = Object.assign(document.createElement('canvas'), { width: w, height: hh }), x = cv.getContext('2d', { willReadFrequently: true }), out = gifWriter(w, hh, Number(scale.value));
    for (const f of frames) { x.fillStyle = back.value; x.fillRect(0, 0, w, hh); x.drawImage(f.img, l - f.o[0], up - f.o[1]); out.add(x.getImageData(0, 0, w, hh).data, Math.abs(Number(f.n.delay)) || 120); }
    const url = URL.createObjectURL(out.done());
    h('a', { href: url, download: `${(rec.words?.name || `pet ${rec.id}`).replace(/[^\w -]+/g, '') || 'pet'} ${pose.value}.gif` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } catch (e) { toast(`It couldn’t be made: ${e.message}`, true); }
}
