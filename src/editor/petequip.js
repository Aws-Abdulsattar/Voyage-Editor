/**
 * What pets wear and use, on the Items tab under Pet equips: its board (what it does, its icon, the pets that wear it),
 * and making a new one: from pictures, as a copy, or empty. What one is made of is in petwear.js, and putting it on pets in
 * petfit.js; the board is shown by things.js, which hands it what it needs of the tab (`c`).
 */
import { h, fill, toast, dialog, pickFromList, pictureUrl, openOnTab } from './ui.js';
import { api } from './api.js';
import { loadCanvas } from './picedit.js';
import { keepFrames } from './effects.js';
import { iconsOf } from './petmake.js';
import { picturesWindow, dropped } from './pictures.js';
import { bringIn } from './petboard.js';
import { sellPanel } from './petextras.js';
import { fitDialog, petToDress, pickPets } from './petfit.js';
import { TOOL_DOES, bareIn, canBeClothes, isClothes, ownWear, putWear, sameAsPet, takeOff, wearKind, wearProblems, wearersOf, wornAt } from './petwear.js';

const isPic = (v) => !!v && typeof v === 'object' && typeof v._canvas === 'string', plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
export const WEAR_NAMES = { clothes: 'Pet clothes', tool: 'Pet tool', label: 'Pet name tag', quote: 'Pet balloon' };
const FRESH = { assets: false, draft: false, live: false };
const folderOf = (rec) => (rec.words?.name || `Equip ${rec.id}`).replace(/[\\/:*?"<>|\x00-\x1f]+/g, ' ').trim().slice(0, 40) || `Equip ${rec.id}`;
/** An icon made of a picture, as large as the game's: { icon, iconRaw }. */
async function iconOf(id, canvas, folder) {
  const { icon, origin } = iconsOf(canvas), kept = (await keepFrames('equip', [{ canvas: icon, origin: [Math.max(0, origin[0]), 32] }], `${id}-icon`, folder))[0];
  delete kept.delay; kept.origin = [origin[0], icon.height];
  return { icon: kept, iconRaw: structuredClone(kept) };
}

// ---------------------------------------------------------------- the pets' names
const names = new Map();
let asked = null;
const learn = (done) => { if (names.size) return; (asked ??= api('/c/pet?q=').then((l) => { for (const p of l) names.set(p.id, p.name || ''); }, () => { asked = null; })).then(done); };
const nameOf = (id) => names.get(id) || `Pet ${id}`;

// ---------------------------------------------------------------- a new one
export async function newWear(like = null) {
  let way = like ? 'copy' : 'pics', pics = [], source = like, pets = [];
  let free = 0;
  try { free = (await api('/free/wear')).id; } catch (e) { toast(e.message, true); return null; }
  return dialog('A new pet equip', (close) => {
    const name = h('input', { type: 'text', required: true, maxLength: 40, value: like ? `${like.name || ''}` : '', placeholder: 'Little Crown' }), id = h('input', { type: 'number', required: true, min: 1802000, max: 1809099, value: free });
    const note = h('p', { class: 'error', role: 'alert' }), box = h('div', { class: 'form-group' }), go = h('button', { class: 'primary', type: 'submit' }, 'Make it');
    const WAYS = { pics: ['From a picture', 'You put it on a pet once: it is then on every frame, for as many pets as you pick.'], copy: ['A copy of one', 'With all the pets that wear it, to change as you like.'], none: ['Empty', 'Only a name: everything is put in on its board.'] };
    const cards = h('div', { class: 'type-cards', role: 'radiogroup', 'aria-label': 'What it starts as' }, Object.entries(WAYS).map(([k, [title, hint]]) => h('button', { type: 'button', role: 'radio', 'data-way': k, onclick: () => { way = k; draw(); } }, h('strong', null, title), h('span', null, hint))));
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => { take([...e.target.files]); e.target.value = ''; } });
    const take = async (files) => { note.textContent = ''; try { pics = await bringIn(files, folderOf({ words: { name: name.value.trim() }, id: Number(id.value) }), 'equip'); draw(); } catch (e) { note.textContent = `That can’t be brought in: ${e.message}.`; } };
    const drop = h('div', { class: 'drop-here', ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: async (e) => { e.preventDefault(); drop.classList.remove('over'); take((await dropped(e.dataTransfer)).map(([f]) => f)); } });
    learn(() => draw());
    function draw() {
      for (const b of cards.children) { const on = b.dataset.way === way; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
      go.textContent = way === 'pics' ? 'Put it on...' : 'Make it';
      if (way === 'pics') {
        fill(drop, pics.length ? h('div', { class: 'nb-thumbs' }, pics.slice(0, 12).map((p) => h('img', { alt: p.name, src: pictureUrl('equip', p.name, p.at) }))) : h('p', { class: 'muted' }, 'Drop its picture here, as it looks on a pet that faces left. Several take turns from frame to frame.'),
          h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: () => file.click() }, 'Choose files...'), h('button', { type: 'button', onclick: async () => { const l = await picturesWindow('equip', { many: true }); if (l?.length) { pics = l; draw(); } } }, 'From your pictures...')));
        fill(box, drop, file, h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: async () => { const r = await pickPets('Which pets wear it?', pets); if (r) { pets = r; draw(); } } }, 'Which pets wear it...'), h('span', { class: 'muted' }, pets.length ? pets.length < 4 ? pets.map(nameOf).join(', ') : plural(pets.length, 'pet') : 'none picked yet')));
      } else if (way === 'copy') fill(box, h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: async () => {
        const r = await pickFromList('A copy of which?', async (q) => (await api(`/c/equip?pets=1&q=${encodeURIComponent(q)}`)).map((x) => ({ id: x.id, label: x.name || '(no name)' })));
        if (r) { source = { id: r.id, name: r.label }; if (!name.value.trim()) name.value = r.label; draw(); }
      } }, source ? `${source.id} ${source.name || ''}` : 'Which one...')));
      else fill(box);
    }
    draw();
    return h('form', { class: 'form', onsubmit: async (e) => {
      e.preventDefault(); note.textContent = '';
      const n = Number(id.value), called = name.value.trim();
      if (!called) { note.textContent = 'Give it a name.'; return; }
      if (!canBeClothes(n)) { note.textContent = 'Its number is 1802064 to 1802099, or 1803000 to 1809099 with the last three digits below 100: the game puts no others on a pet.'; return; }
      if (way === 'pics' && !pics.length) { note.textContent = 'Bring in a picture of it first, or start empty.'; return; }
      if (way === 'pics' && !pets.length) { note.textContent = 'Pick the pets that wear it.'; return; }
      if (way === 'copy' && !source) { note.textContent = 'Say which one it is a copy of.'; return; }
      go.disabled = true;
      try {
        const st = await api(`/c/equip/${n}/state`);
        if (st.assets || st.draft || st.live) throw new Error(`Equip ${n} is there already. Take a free number.`);
        let rec = { id: n, kind: 'equip', folder: 'PetEquip', tree: { info: { cash: 1, reqLevel: 0, tuc: 7 } }, words: { name: called, desc: '' }, layout: {}, state: { ...FRESH } };
        if (way === 'copy') {
          const src = await api(`/c/equip/${source.id}`);
          if (!isClothes(source.id)) throw new Error('A tool or a ring can’t be copied: the game knows those by their own numbers.');
          rec = { ...rec, tree: src.tree, words: { ...src.words, name: called }, layout: src.layout || {} };
        } else if (way === 'pics') {
          Object.assign(rec.tree.info, await iconOf(n, await loadCanvas(pictureUrl('equip', pics[0].name, pics[0].at)), folderOf(rec)));
          const worn = await fitDialog({ title: `Put ${called} on`, kind: 'equip', folder: folderOf(rec), base: String(n), pets, many: true, pics });
          if (!worn) return;
          for (const [pet, acts] of worn) putWear(rec.tree, pet, acts);
        }
        close(rec);
      } catch (err) { note.textContent = err.message; } finally { go.disabled = false; }
    } }, h('div', { class: 'pet-new-top' }, h('label', null, 'Its name', name), h('label', null, 'Its number', id)), cards, box, note, h('div', { class: 'dialog-foot' }, go));
  }, { wide: true }).then((r) => r || null);
}

// ---------------------------------------------------------------- the board
/** `c`: what things.js hands over: { rec, touch, side, showBoard, picSrc, wordsPanel, statFields, pictureRow, flush, animateOn(pet), tryOn(pet), petNow(), changeNumber, copyWear... }. */
export function wearSpec(c) {
  const { rec } = c, t = rec.tree, kind = wearKind(rec.id), clothes = kind === 'clothes';
  t.info ??= {};
  const redo = () => { c.touch(); c.showBoard(); c.side(); };
  learn(() => { if (c.showing(rec)) { c.showBoard(); c.side(); } });
  const none = (text) => h('span', { class: 'muted' }, text), chips = (list, most = 8) => h('div', { class: 'nb-chips' }, list.slice(0, most).map((x) => h('span', { class: 'nb-chip' }, x)), list.length > most ? none(`+${list.length - most}`) : null);
  const does = () => TOOL_DOES.filter(([k]) => Number(t.info[k])).map(([, label]) => label);
  const types = {
    wear: { label: WEAR_NAMES[kind], color: '#2a78d6', outs: () => [['stats', 'stats'], ['icon', 'icon'], ...(clothes ? [['pets', 'worn by']] : kind === 'tool' ? [['does', 'what it does']] : [])].map(([name, label]) => ({ name, label, kind: name })),
      body: () => { const w = wearProblems(rec).stop.length; return [h('span', null, rec.words?.name || '(no name)'), w ? h('span', { class: 'nb-chip warn' }, `${plural(w, 'thing')} missing`) : h('span', { class: 'nb-chip' }, 'ready')]; } },
    stats: { label: 'Stats', color: '#7a5af5', ins: [{ name: 'in', accepts: ['stats'] }], body: () => { const s = Object.entries(t.info).filter(([k, v]) => typeof v === 'number' && v && !TOOL_DOES.some(([x]) => x === k)).slice(0, 5); return s.length ? h('div', { class: 'nb-facts' }, s.map(([k, v]) => h('span', null, `${k} ${v}`))) : none('none'); } },
    icon: { label: 'Icon', color: '#d97706', ins: [{ name: 'in', accepts: ['icon'] }], body: () => (isPic(t.info.icon) ? h('img', { alt: '', class: 'nb-icon', src: c.picSrc(t.info.icon) }) : none('none')) },
    does: { label: 'What it does', color: '#16a34a', ins: [{ name: 'in', accepts: ['does'] }], body: () => (does().length ? chips(does(), 4) : none('nothing')) },
    pets: { label: 'Worn by', color: '#be185d', ins: [{ name: 'in', accepts: ['pets'] }], body: () => { const l = wearersOf(t); return l.length ? [h('div', { class: 'nb-thumbs' }, l.slice(0, 8).map((p) => wornAt(t, p, 'stand0', '0')).filter(Boolean).map((n) => h('img', { alt: '', loading: 'lazy', src: c.picSrc(n) }))), chips(l.map(nameOf), 6)] : none('no pet yet'); } },
  };
  function build() {
    const nodes = [{ id: 'wear', type: 'wear', title: String(rec.id) }], wires = [];
    for (const k of ['stats', 'icon', ...(clothes ? ['pets'] : kind === 'tool' ? ['does'] : [])]) { nodes.push({ id: k, type: k }); wires.push({ from: ['wear', k], to: [k, 'in'], fixed: true }); }
    return { nodes, wires };
  }
  /** Puts it on pets, in the window: on these, or on those picked there. */
  async function putOn(pets, more = true) {
    if (!(await c.flush())) return;   // (pictures changed in Animate are kept first: what is worn as another wears it is copied from there)
    try {
      const worn = await fitDialog({ title: `Put ${rec.words?.name || 'it'} on`, kind: 'equip', folder: folderOf(rec), base: String(rec.id), pets, many: more, has: (p) => (t[p] ? 'wears it' : '') });
      if (!worn) return;
      for (const [pet, acts] of worn) putWear(t, pet, acts);
      redo(); toast(`It is on ${worn.size === 1 ? nameOf([...worn.keys()][0]) : plural(worn.size, 'pet')}.`);
    } catch (e) { toast(`It couldn’t be put on: ${e.message}`, true); }
  }
  const putOnMore = async () => { const r = await pickPets('Put it on which pets?', [], (p) => (t[p] ? 'wears it' : '')); if (r?.length) putOn(r); };
  /** Has a pet wear it just as another does: right for two with the same shape and the same frames. */
  async function asOn(pet) {
    const r = await pickPets(`Which wear it just as ${nameOf(pet)} does?`, [], (p) => (t[p] ? 'wears it' : ''));
    if (!r || !(await c.flush())) return;
    const at = sameAsPet(t, pet) || pet;
    for (const p of r) if (p !== at) { putWear(t, p, { _uol: String(at) }); }
    redo();
  }
  /** Large and live on a pet; one that wears it as another does gets its own first, or both would change. */
  async function animate(p) { if (sameAsPet(t, p)) { if (!(await c.flush())) return; ownWear(t, p); c.touch(); } c.animateOn(p); }
  function petsPanel() {
    const l = wearersOf(t), there = c.things().equips.find((e) => e.id === rec.id)?.there || [];
    return [h('h3', null, 'Worn by'), h('p', { class: 'muted' }, 'It is drawn for each pet apart. A pet that isn’t here can’t wear it.'),
      h('div', { class: 'side-buttons' }, h('button', { type: 'button', class: 'primary', onclick: putOnMore }, 'Put it on pets...')),
      ...there.map((p) => h('div', { class: 'tool-row' }, h('strong', null, nameOf(p)), h('span', { class: 'muted' }, 'is dressed in it on its own board, which goes first.'), h('button', { type: 'button', onclick: () => openPet(p) }, 'Open it'))),
      ...l.map((p) => { const n = wornAt(t, p, 'stand0', '0'), as = sameAsPet(t, p); return h('details', { class: 'group' }, h('summary', null, n ? h('img', { alt: '', class: 'pet-worn', loading: 'lazy', src: c.picSrc(n) }) : null, h('span', { class: 'group-name' }, nameOf(p)), h('span', { class: 'muted' }, as ? `as ${nameOf(as)}` : String(p))),
        h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: () => animate(p) }, 'Animate'), h('button', { type: 'button', onclick: () => c.tryOn(p) }, 'Try it'), h('button', { type: 'button', onclick: () => putOn([p], false) }, 'Put it on anew...'),
          h('button', { type: 'button', onclick: () => asOn(p) }, 'Others wear it so...'), h('button', { type: 'button', class: 'quiet danger', onclick: async () => { if (await c.flush()) { takeOff(t, p); redo(); } } }, 'Take it off')), bare(p)); })];
  }
  /** A line about the animations it doesn't show in, once the pet is read. */
  function bare(p) {
    const line = h('p', { class: 'muted' });
    petToDress(p).then((x) => { const l = bareIn(t, p, x.tree); line.textContent = l.length ? `Not on it in every frame of ${l.join(', ')}.` : ''; }, () => {});
    return line;
  }
  function iconPanel() {
    const from = async (canvas) => { try { for (const k of ['icon', 'iconRaw']) c.dropEdit(t.info[k]); Object.assign(t.info, await iconOf(rec.id, canvas, folderOf(rec))); redo(); } catch (e) { toast(`It couldn’t be made: ${e.message}`, true); } };
    const first = clothes && wearersOf(t).map((p) => wornAt(t, p, 'stand0', '0')).find(Boolean);
    return [h('h3', null, 'Icon'), h('p', { class: 'muted' }, 'What it is in the inventory and the shop.'), h('div', { class: 'side-buttons' }, h('button', { type: 'button', class: isPic(t.info.icon) ? null : 'primary', onclick: async () => { const x = await c.pickPicture(); if (x) from(await loadCanvas(pictureUrl('equip', x.name, x.at))); } }, 'Make it from a picture...'),
      clothes ? h('button', { type: 'button', disabled: !first, onclick: async () => from(await loadCanvas(c.picSrc(first))) }, 'Make it from how it is worn') : null),
    c.pictureRow(t.info, 'icon', 'The icon', (x) => [-Math.round((32 - x.w) / 2), x.h]), c.pictureRow(t.info, 'iconRaw', 'While it is dragged', (x) => [-Math.round((32 - x.w) / 2), x.h])];
  }
  function wearPanel() {
    const { stop, note } = wearProblems(rec), l = wearersOf(t), game = rec.state?.assets;
    return [h('h3', null, WEAR_NAMES[kind]), clothes && l.length ? h('div', { class: 'side-buttons' }, h('button', { type: 'button', class: 'primary', onclick: () => c.tryOn(c.petNow()) }, 'Try it...'), h('button', { type: 'button', onclick: () => animate(c.petNow()) }, 'Animate it')) : null,
      clothes && !l.length ? h('div', { class: 'side-buttons' }, h('button', { type: 'button', class: 'primary', onclick: putOnMore }, 'Put it on pets...')) : null,
      c.wordsPanel(), game ? null : h('div', null, h('button', { type: 'button', class: 'link', onclick: c.changeNumber }, 'Change number...')),
      kind === 'label' || kind === 'quote' ? h('p', { class: 'muted' }, `It only shows ${kind === 'label' ? 'the pet’s name tag' : 'the pet’s balloon'}: how that looks is the pet’s own. It is picked, or made, on the pet’s board under Settings.`) : null,
      clothes && game ? h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: c.copyWear }, 'Copy into one of my own...')) : null, sellPanel(c, { shop: 'cat=6&sub=1', price: 1900, what: 'pet equip' }),
      h('h4', null, 'What is still missing'), stop.length || note.length ? h('ul', { class: 'problems' }, stop.map((x) => h('li', { class: 'bad' }, x)), note.map((x) => h('li', null, x))) : h('p', { class: 'muted' }, 'Nothing: it is ready to be published.')];
  }
  return {
    types, build, addable: [], problems: () => wearProblems(rec).stop,
    connect: () => false, disconnect: () => false, remove: () => false, add: () => null,
    inspect(id) {
      if (id === 'stats') return [h('h3', null, 'Stats'), h('p', { class: 'muted' }, clothes ? 'Required level is the level of the pet. What it adds goes to its owner while it is worn. Upgrades (tuc) is how many scrolls it takes.' : 'What it adds goes to its owner while it is worn.'), c.statFields()];
      if (id === 'icon') return iconPanel();
      if (id === 'pets') return petsPanel();
      if (id === 'does') return [h('h3', null, 'What it does'), h('p', { class: 'muted' }, 'What the pet does while it wears this.'), ...TOOL_DOES.map(([k, label]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!Number(t.info[k]), onchange: (e) => { t.info[k] = e.target.checked ? 1 : 0; redo(); } }), label)),
        h('p', { class: 'muted' }, 'Picking up mesos, picking up items and leaving things alone only work on the Meso Magnet, the Item Pouch and the Item Ignore Pendant: the game server goes by their numbers. The rest works on any of them.')];
      return wearPanel();
    },
  };
}
const openPet = (id) => openOnTab('pet', id);
