/**
 * What pets wear and use, on the Items tab under Pet equips: its board (what it does, its icon, the pets that wear it),
 * and making a new one: from pictures, as a copy, or empty. What one is made of is in petwear.js, and putting it on pets in
 * petfit.js; the board is shown by things.js, which hands it what it needs of the tab (`c`).
 */
import { h, fill, toast, dialog, ask, pickFromList, pictureUrl, openOnTab } from './ui.js';
import { api } from './api.js';
import { loadCanvas } from './picedit.js';
import { keepFrames } from './effects.js';
import { iconsOf } from './petmake.js';
import { picturesWindow, dropped } from './pictures.js';
import { bringIn } from './petboard.js';
import { sellPanel } from './petextras.js';
import { fitDialog, petToDress, pickPets } from './petfit.js';
import { TOOL_DOES, TOOL_NUMBERS, bareIn, canBeClothes, canBeTool, isClothes, isForPet, isTool, ownWear, petsFor, putWear, setPetsFor, sameAsPet, takeOff, toolPlace, wearKind, wearProblems, wearersOf, wornAt } from './petwear.js';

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
  let free = 0, freeTool = 0, only = null, can = new Set();   // only: the pets it is for, when not for every one; can: what a tool lets a pet do
  const tool = () => way === 'tool' || (way === 'copy' && !!source && isTool(source.id));
  try { [free, freeTool] = (await Promise.all([api('/free/wear'), api('/free/tool')])).map((r) => r.id); } catch (e) { toast(e.message, true); return null; }
  return dialog('A new pet equip', (close) => {
    const name = h('input', { type: 'text', required: true, maxLength: 40, value: like ? `${like.name || ''}` : '', placeholder: 'Little Crown' }), id = h('input', { type: 'number', required: true, min: 1802000, max: 1812999, value: free });
    const note = h('p', { class: 'error', role: 'alert' }), box = h('div', { class: 'form-group' }), go = h('button', { class: 'primary', type: 'submit' }, 'Make it');
    const WAYS = { pics: ['From a picture', 'You put it on a pet once: it is then on every frame, for as many pets as you pick.'], copy: ['A copy of one', 'With all the pets that wear it, to change as you like.'], tool: ['A pet tool', 'It has no look on the pet but lets it do things: pick up mesos and items, give potions.'], none: ['Empty', 'Only a name: everything is put in on its board.'] };
    const cards = h('div', { class: 'type-cards', role: 'radiogroup', 'aria-label': 'What it starts as' }, Object.entries(WAYS).map(([k, [title, hint]]) => h('button', { type: 'button', role: 'radio', 'data-way': k, onclick: () => { way = k; draw(); } }, h('strong', null, title), h('span', null, hint))));
    const who = h('div', { class: 'form-group' });
    const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => { take([...e.target.files]); e.target.value = ''; } });
    const take = async (files) => { note.textContent = ''; try { pics = await bringIn(files, folderOf({ words: { name: name.value.trim() }, id: Number(id.value) }), 'equip'); draw(); } catch (e) { note.textContent = `That can’t be brought in: ${e.message}.`; } };
    const drop = h('div', { class: 'drop-here', ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: async (e) => { e.preventDefault(); drop.classList.remove('over'); take((await dropped(e.dataTransfer)).map(([f]) => f)); } });
    learn(() => draw());
    function draw() {
      for (const b of cards.children) { const on = b.dataset.way === way; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }
      go.textContent = way === 'pics' ? 'Put it on...' : 'Make it';
      if ([free, freeTool].includes(Number(id.value))) id.value = tool() ? freeTool : free;   // (one typed in stays)
      fill(who, h('strong', null, 'Which pets can use it'), onlySwitch(only, () => { only = null; draw(); }, async () => { const r = await pickPets('Which pets can use it?', only || pets); if (r) only = r; draw(); }, !tool()),
        only ? h('p', { class: 'muted' }, only.length < 5 ? only.map(nameOf).join(', ') : plural(only.length, 'pet')) : null);
      if (way === 'pics') {
        fill(drop, pics.length ? h('div', { class: 'nb-thumbs' }, pics.slice(0, 12).map((p) => h('img', { alt: p.name, src: pictureUrl('equip', p.name, p.at) }))) : h('p', { class: 'muted' }, 'Drop its picture here, as it looks on a pet that faces left. Several take turns from frame to frame.'),
          h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: () => file.click() }, 'Choose files...'), h('button', { type: 'button', onclick: async () => { const l = await picturesWindow('equip', { many: true }); if (l?.length) { pics = l; draw(); } } }, 'From your pictures...')));
        fill(box, drop, file, h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: async () => { const r = await pickPets('Which pets wear it?', pets); if (r) { pets = r; draw(); } } }, 'Which pets wear it...'), h('span', { class: 'muted' }, pets.length ? pets.length < 4 ? pets.map(nameOf).join(', ') : plural(pets.length, 'pet') : 'none picked yet')));
      } else if (way === 'copy') fill(box, h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: async () => {
        const r = await pickFromList('A copy of which?', async (q) => (await api(`/c/equip?pets=1&q=${encodeURIComponent(q)}`)).map((x) => ({ id: x.id, label: x.name || '(no name)' })));
        if (r) { source = { id: r.id, name: r.label }; if (!name.value.trim()) name.value = r.label; draw(); }
      } }, source ? `${source.id} ${source.name || ''}` : 'Which one...')));
      else if (way === 'tool') {
        fill(drop, pics.length ? h('div', { class: 'nb-thumbs' }, h('img', { alt: pics[0].name, src: pictureUrl('equip', pics[0].name, pics[0].at) })) : h('p', { class: 'muted' }, 'Drop the picture for its icon here.'),
          h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: () => file.click() }, 'Choose a file...'), h('button', { type: 'button', onclick: async () => { const l = await picturesWindow('equip', { pick: true }); if (l) { pics = [l].flat(); draw(); } } }, 'From your pictures...')));
        fill(box, h('strong', null, 'What the pet does with it'), ...TOOL_DOES.map(([k, label]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: can.has(k), onchange: (e) => { if (e.target.checked) can.add(k); else can.delete(k); } }), ` ${label}`)), drop, file);
      } else fill(box);
    }
    draw();
    return h('form', { class: 'form', onsubmit: async (e) => {
      e.preventDefault(); note.textContent = '';
      const n = Number(id.value), called = name.value.trim();
      if (!called) { note.textContent = 'Give it a name.'; return; }
      if (tool() && !canBeTool(n)) { note.textContent = `A tool’s number is one from ${TOOL_NUMBERS}.`; return; }
      if (way === 'tool' && !can.size) { note.textContent = 'Tick what the pet does with it.'; return; }
      if (way === 'tool' && !pics.length) { note.textContent = 'Bring in the picture for its icon first.'; return; }
      if (!tool() && !canBeClothes(n)) { note.textContent = 'Its number is 1802064 to 1802099, or 1803000 to 1809099 with the last three digits below 100: the game puts no others on a pet.'; return; }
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
          if (!isClothes(source.id) && !isTool(source.id)) throw new Error('A ring can’t be copied: the game knows those by their own numbers.');
          rec = { ...rec, tree: src.tree, words: { ...src.words, name: called }, layout: src.layout || {} };
        } else if (way === 'tool') {
          rec.tree.info = { cash: 1, reqLevel: 0, ...Object.fromEntries([...can].map((k) => [k, 1])), ...(await iconOf(n, await loadCanvas(pictureUrl('equip', pics[0].name, pics[0].at)), folderOf(rec))) };
        } else if (way === 'pics') {
          Object.assign(rec.tree.info, await iconOf(n, await loadCanvas(pictureUrl('equip', pics[0].name, pics[0].at)), folderOf(rec)));
          const worn = await fitDialog({ title: `Put ${called} on`, kind: 'equip', folder: folderOf(rec), base: String(n), pets, many: true, pics });
          if (!worn) return;
          for (const [pet, acts] of worn) putWear(rec.tree, pet, acts);
        }
        if (only) setPetsFor(rec.tree, only);
        close(rec);
      } catch (err) { note.textContent = err.message; } finally { go.disabled = false; }
    } }, h('div', { class: 'pet-new-top' }, h('label', null, 'Its name', name), h('label', null, 'Its number', id)), cards, box, who, note, h('div', { class: 'dialog-foot' }, go));
  }, { wide: true }).then((r) => r || null);
}

/** Every pet, or only these. */
const onlySwitch = (only, every, these, clothes) => h('div', { class: 'segmented', role: 'group', 'aria-label': 'Which pets can use it' },
  h('button', { type: 'button', class: only ? null : 'on', 'aria-pressed': !only, onclick: every }, clothes ? 'Every pet it is drawn for' : 'Every pet'), h('button', { type: 'button', class: only ? 'on' : null, 'aria-pressed': !!only, onclick: these }, 'Only these...'));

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
    wear: { label: WEAR_NAMES[kind], color: '#2a78d6', outs: () => [['for', 'who can use it'], ...(clothes ? [['pets', 'worn by']] : kind === 'tool' ? [['does', 'what it does']] : []), ['icon', 'icon'], ['stats', 'stats']].map(([name, label]) => ({ name, label, kind: name })),
      body: () => { const w = wearProblems(rec).stop.length; return [h('span', null, rec.words?.name || '(no name)'), w ? h('span', { class: 'nb-chip warn' }, `${plural(w, 'thing')} missing`) : h('span', { class: 'nb-chip' }, 'ready')]; } },
    stats: { label: 'Stats', color: '#7a5af5', ins: [{ name: 'in', accepts: ['stats'] }], body: () => { const s = Object.entries(t.info).filter(([k, v]) => typeof v === 'number' && v && !TOOL_DOES.some(([x]) => x === k)).slice(0, 5); return s.length ? h('div', { class: 'nb-facts' }, s.map(([k, v]) => h('span', null, `${k} ${v}`))) : none('none'); } },
    icon: { label: 'Icon', color: '#d97706', ins: [{ name: 'in', accepts: ['icon'] }], body: () => (isPic(t.info.icon) ? h('img', { alt: '', class: 'nb-icon', src: c.picSrc(t.info.icon) }) : none('none')) },
    does: { label: 'What it does', color: '#16a34a', ins: [{ name: 'in', accepts: ['does'] }], body: () => (does().length ? chips(does(), 4) : none('nothing')) },
    for: { label: 'Which pets can use it', color: '#0891b2', ins: [{ name: 'in', accepts: ['for'] }], body: () => { const l = petsFor(t); return l ? l.length ? chips(l.map(nameOf), 6) : none('none') : none(clothes ? 'every pet it is drawn for' : 'every pet'); } },
    pets: { label: 'Worn by', color: '#be185d', ins: [{ name: 'in', accepts: ['pets'] }], body: () => { const l = wearersOf(t); return l.length ? [h('div', { class: 'nb-thumbs' }, l.slice(0, 8).map((p) => wornAt(t, p, 'stand0', '0')).filter(Boolean).map((n) => h('img', { alt: '', loading: 'lazy', src: c.picSrc(n) }))), chips(l.map(nameOf), 6)] : none('no pet yet'); } },
  };
  function build() {
    const nodes = [{ id: 'wear', type: 'wear', title: String(rec.id) }], wires = [];
    for (const k of ['for', ...(clothes ? ['pets'] : kind === 'tool' ? ['does'] : []), 'icon', 'stats']) { nodes.push({ id: k, type: k }); wires.push({ from: ['wear', k], to: [k, 'in'], fixed: true }); }
    return { nodes, wires };
  }
  /** Puts it on pets, in the window: on these, or on those picked there. */
  async function putOn(pets, more = true) {
    if (!(await c.flush())) return;   // (pictures changed in Animate are kept first: what is worn as another wears it is copied from there)
    try {
      const worn = await fitDialog({ title: `Put ${rec.words?.name || 'it'} on`, kind: 'equip', folder: folderOf(rec), base: String(rec.id), pets, many: more, has: (p) => (t[p] ? 'wears it' : '') });
      if (!worn) return false;
      for (const [pet, acts] of worn) putWear(t, pet, acts);
      if (petsFor(t)) setPetsFor(t, [...petsFor(t), ...worn.keys()]);   // (put on a pet, it is for that pet)
      redo(); toast(`It is on ${worn.size === 1 ? nameOf([...worn.keys()][0]) : plural(worn.size, 'pet')}.`);
      return true;
    } catch (e) { toast(`It couldn’t be put on: ${e.message}`, true); }
  }
  const putOnMore = async () => { const r = await pickPets('Put it on which pets?', [], (p) => (t[p] ? 'wears it' : '')); if (r?.length) putOn(r); };
  /** Has a pet wear it just as another does: right for two with the same shape and the same frames. */
  async function asOn(pet) {
    const r = await pickPets(`Which wear it just as ${nameOf(pet)} does?`, [], (p) => (t[p] ? 'wears it' : ''));
    if (!r || !(await c.flush())) return;
    const at = sameAsPet(t, pet) || pet;
    for (const p of r) if (p !== at) { putWear(t, p, { _uol: String(at) }); }
    if (petsFor(t)) setPetsFor(t, [...petsFor(t), ...r]);
    redo();
  }
  /** The pets there is something of it to see on: those here, those dressed in it on their own board, and those that wear what one of these wears. */
  const drawnOn = () => { const l = wearersOf(t), th = c.things(), there = th.equips.find((e) => e.id === rec.id)?.there || []; return [...new Set([...l, ...there, ...Object.entries(th.likes || {}).filter(([, like]) => l.includes(like)).map(([p]) => Number(p))])]; };
  /** Picks the pets it is for; clothes are offered to be put on those they aren't drawn for yet. */
  async function choose() {
    const drawn = clothes ? drawnOn() : null, r = await pickPets('Which pets can use it?', petsFor(t) || drawn || [], (p) => (drawn && !drawn.includes(p) ? 'not drawn on it' : ''));
    if (!r) return;
    const bare = drawn ? r.filter((p) => !drawn.includes(p)) : [];
    if (bare.length === r.length && bare.length && !(petsFor(t) || []).length) { if (await ask(`It isn’t drawn on ${bare.length < 4 ? bare.map(nameOf).join(', ') : `these ${bare.length} pets`} yet, and only shows where it is.\nPut it on now?`, 'Put it on...')) { const before = petsFor(t); setPetsFor(t, []); if (!(await putOn(bare))) { setPetsFor(t, before); redo(); } } return; }
    setPetsFor(t, r.filter((p) => !bare.includes(p))); redo();
    if (bare.length && await ask(`It isn’t drawn on ${bare.length < 4 ? bare.map(nameOf).join(', ') : `${bare.length} of these pets`} yet, so ${bare.length === 1 ? 'that one is' : 'those are'} left out.\nPut it on now?`, 'Put it on...')) await putOn(bare);
  }
  /** Lets one pet use it or not; how it is drawn on it stays. */
  function allow(p, yes) { const l = petsFor(t) || drawnOn(); setPetsFor(t, yes ? [...l, p] : l.filter((x) => x !== p)); redo(); }
  const whoSwitch = () => onlySwitch(petsFor(t), () => { setPetsFor(t, null); redo(); }, choose, clothes);
  function forPanel() {
    const l = petsFor(t);
    return [h('h3', null, 'Which pets can use it'), whoSwitch(),
      h('p', { class: 'muted' }, l ? 'The game lets no other pet have it on. Where another pet comes to stand in its place, it isn’t shown and does nothing.' : clothes ? 'Any pet it is drawn for can wear it.' : 'Any pet can use it.'),
      kind === 'tool' && (Number(t.info.consumeHP) || Number(t.info.consumeMP)) ? h('p', { class: 'muted' }, 'Only the first pet gives potions: that one has to be among them.') : null,
      ...(l || []).map((p) => h('div', { class: 'tool-row' }, h('strong', null, nameOf(p)), h('span', { class: 'muted' }, String(p)), h('button', { type: 'button', class: 'quiet', onclick: () => allow(p, false) }, 'Leave it out'))), l && !l.length ? h('p', { class: 'error' }, 'None yet, so no pet can use it.') : null];
  }
  /** Large and live on a pet; one that wears it as another does gets its own first, or both would change. */
  async function animate(p) { if (sameAsPet(t, p)) { if (!(await c.flush())) return; ownWear(t, p); c.touch(); } c.animateOn(p); }
  function petsPanel() {
    const l = wearersOf(t), there = c.things().equips.find((e) => e.id === rec.id)?.there || [];
    return [h('h3', null, 'Worn by'), h('p', { class: 'muted' }, 'It is drawn for each pet apart. A pet that isn’t here can’t wear it.'),
      h('div', { class: 'side-buttons' }, h('button', { type: 'button', class: 'primary', onclick: putOnMore }, 'Put it on pets...')),
      ...there.map((p) => h('div', { class: 'tool-row' }, h('strong', null, nameOf(p)), h('span', { class: 'muted' }, 'is dressed in it on its own board, which goes first.'), h('button', { type: 'button', onclick: () => openPet(p) }, 'Open it'))),
      ...l.map((p) => { const n = wornAt(t, p, 'stand0', '0'), as = sameAsPet(t, p); return h('details', { class: 'group' }, h('summary', null, n ? h('img', { alt: '', class: 'pet-worn', loading: 'lazy', src: c.picSrc(n) }) : null, h('span', { class: 'group-name' }, nameOf(p)), h('span', { class: 'muted' }, as ? `as ${nameOf(as)}` : String(p)), isForPet(t, p) ? null : h('span', { class: 'chip' }, 'can’t use it')),
        h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: () => animate(p) }, 'Animate'), h('button', { type: 'button', onclick: () => c.tryOn(p) }, 'Try it'), h('button', { type: 'button', onclick: () => putOn([p], false) }, 'Put it on anew...'),
          h('button', { type: 'button', onclick: () => asOn(p) }, 'Others wear it so...'), h('button', { type: 'button', title: 'How it is drawn on it is kept', onclick: () => allow(p, !isForPet(t, p)) }, isForPet(t, p) ? 'Don’t let it use it' : 'Let it use it'), h('button', { type: 'button', class: 'quiet danger', onclick: async () => { if (await c.flush()) { takeOff(t, p); redo(); } } }, 'Take it off')), bare(p)); })];
  }
  /** A line about the animations it doesn't show in, once the pet is read. */
  function bare(p) {
    const line = h('p', { class: 'muted' });
    if (names.size && !names.has(p)) { line.textContent = 'The game has no such pet.'; return line; }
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
      h('div', { class: 'form-group' }, h('strong', null, 'Which pets can use it'), whoSwitch(), petsFor(t) ? h('p', { class: 'muted' }, petsFor(t).length ? petsFor(t).length < 5 ? petsFor(t).map(nameOf).join(', ') : plural(petsFor(t).length, 'pet') : 'none yet') : null),
      kind === 'label' || kind === 'quote' ? h('p', { class: 'muted' }, `It only shows ${kind === 'label' ? 'the pet’s name tag' : 'the pet’s balloon'}: how that looks is the pet’s own. It is picked, or made, on the pet’s board under Settings.`) : null,
      (clothes || kind === 'tool') && game ? h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: c.copyWear }, 'Copy into one of my own...')) : null, sellPanel(c, { shop: 'cat=6&sub=1', price: 1900, what: 'pet equip' }),
      h('h4', null, 'What is still missing'), stop.length || note.length ? h('ul', { class: 'problems' }, stop.map((x) => h('li', { class: 'bad' }, x)), note.map((x) => h('li', null, x))) : h('p', { class: 'muted' }, 'Nothing: it is ready to be published.')];
  }
  return {
    types, build, addable: [], problems: () => wearProblems(rec).stop,
    connect: () => false, disconnect: () => false, remove: () => false, add: () => null,
    inspect(id) {
      if (id === 'stats') return [h('h3', null, 'Stats'), h('p', { class: 'muted' }, clothes ? 'Required level is the level of the pet. What it adds goes to its owner while it is worn. Upgrades (tuc) is how many scrolls it takes.' : 'What it adds goes to its owner while it is worn.'), c.statFields()];
      if (id === 'icon') return iconPanel();
      if (id === 'pets') return petsPanel();
      if (id === 'for') return forPanel();
      if (id === 'does') return [h('h3', null, 'What it does'), h('p', { class: 'muted' }, 'What the pet does while it wears this.'), ...TOOL_DOES.map(([k, label]) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!Number(t.info[k]), onchange: (e) => { t.info[k] = e.target.checked ? 1 : 0; redo(); } }), label)),
        h('p', { class: 'muted' }, `${toolPlace(rec.id, t) ? `It goes in the place of the ${toolPlace(rec.id, t)}, so a pet has one or the other on. ` : ''}${Number(t.info.consumeHP) || Number(t.info.consumeMP) ? 'Only the first pet gives potions. ' : ''}${Number(t.info.pickupOthers) || Number(t.info.longRange) ? 'Picking up from further away and what others left goes with picking up mesos or items.' : ''}`)];
      return wearPanel();
    },
  };
}
const openPet = (id) => openOnTab('pet', id);
