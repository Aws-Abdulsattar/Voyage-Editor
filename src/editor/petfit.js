/**
 * Putting something on pets: the pictures, which pets, what it goes along with (the head, the body), how large and where,
 * seen on each of them as it moves. It is then on every frame each of them has. One window for both ways in: from the
 * equip (petequip.js: one or many pets) and from a pet (petextras.js: that pet). Where it goes is worked out in petwear.js.
 */
import { h, fill, toast, dialog, pictureUrl } from './ui.js';
import { api } from './api.js';
import { loadCanvas, made } from './picedit.js';
import { keepFrames, trimmed } from './effects.js';
import { picturesWindow, dropped } from './pictures.js';
import { shared } from './preview.js';
import { bringIn } from './petboard.js';
import { numbered, petPoses, PET_POSES } from './pets.js';
import { GOES_WITH, GUIDE_HATS, dress, firstPlace, petFrameAt, pictureFor, placesOf } from './petwear.js';

const W = 560, H = 400;
/** The game's hats that say where each pet's head is, read once. */
let guide = null;
export const guideHats = () => (guide ??= Promise.all(GUIDE_HATS.map((id) => shared().assets.json(`Character/PetEquip/0${id}.img`).catch(() => null))));
const pixels = (c) => c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, c.width, c.height);

/** A pet to put things on: { id, name, own, tree, src(node), like }, read once and kept while the page is open. */
const read = new Map();
export function petToDress(id, fresh = false) {
  if (fresh || !read.has(id)) read.set(id, api(`/c/pet/${id}`).then((r) => ({ id, name: r.words?.name || `Pet ${id}`, own: !r.state?.assets, tree: r.tree, like: r.state?.assets ? id : r.pet?.like || id, rec: r, src: (n) => `/assets/${n._canvas.startsWith('Item/') ? '' : 'Item/'}${n._canvas}` })).catch((e) => { read.delete(id); throw e; }));
  return read.get(id);
}
/** Forgets what was read of a pet, after it was changed. */
export const petChanged = (id) => read.delete(id);

/** Which pets: [number], or nothing. `on`: those picked to begin with; `has(id)`: a word about one that has it already. */
export async function pickPets(title, on = [], has = () => '') {
  let all = [], icons = {};
  try { [all, { icons = {} }] = await Promise.all([api('/c/pet?q='), api('/pet-things')]); } catch (e) { toast(e.message, true); return undefined; }
  const picked = new Set(on), own = all.filter((p) => p.id >= 5000200), game = all.filter((p) => p.id < 5000200);
  return dialog(title, (close) => {
    const list = h('div', { class: 'pet-picks' }), count = h('span', { class: 'muted', role: 'status' }), go = h('button', { type: 'button', class: 'primary', onclick: () => close([...picked].sort((a, b) => a - b)) }, 'These');
    let q = '';
    const shown = () => [...own, ...game].filter((p) => !q || `${p.id} ${p.name}`.toLowerCase().includes(q));
    const redo = () => {
      const icon = (p) => { const own = /^_custom\/pets\/(.+)\.png$/.exec(icons[p.id] || ''), i = h('img', { alt: '', loading: 'lazy', src: own ? pictureUrl('pet', own[1]) : `/assets/Item/${icons[p.id] || `Pet/${p.id}.img/info/icon.png`}` }); i.addEventListener('error', () => { i.style.visibility = 'hidden'; }); return i; };
      const row = (p) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: picked.has(p.id), onchange: (e) => { if (e.target.checked) picked.add(p.id); else picked.delete(p.id); tell(); } }), icon(p), h('span', null, p.name || '(no name)', h('span', { class: 'muted' }, `  ${p.id}`)), has(p.id) ? h('span', { class: 'nb-chip' }, has(p.id)) : null);
      const part = (label, l) => { const s = l.filter((p) => shown().includes(p)); return s.length ? [h('h4', null, label), h('div', { class: 'pet-pick-grid' }, s.map(row))] : null; };
      fill(list, part('Yours', own), part('The game’s', game), shown().length ? null : h('p', { class: 'empty' }, 'Nothing by that number or name.')); tell();
    };
    const tell = () => { count.textContent = picked.size === 1 ? '1 pet' : `${picked.size} pets`; go.disabled = !picked.size; };
    const all2 = (label, l) => h('button', { type: 'button', onclick: () => { for (const p of l()) picked.add(p.id); redo(); } }, label);
    redo();
    return h('div', { class: 'form' }, h('input', { type: 'search', placeholder: 'Number or name', 'aria-label': 'Find a pet', oninput: (e) => { q = e.target.value.trim().toLowerCase(); redo(); } }),
      h('div', { class: 'side-buttons' }, all2('All of them', shown), own.length ? all2('All of yours', () => own) : null, h('button', { type: 'button', class: 'quiet', onclick: () => { picked.clear(); redo(); } }, 'None')), list, h('div', { class: 'dialog-foot' }, count, go));
  }, { wide: true });
}

/**
 * The window. `o`: { title, kind ('equip' or 'pet': whose pictures these are), folder, base (what the kept pictures' names
 * start with), pets: [number] (first those shown), many (whether more pets can be picked), dress (a pet read already, by
 * number, in place of reading it: one with changes not saved), has(id), pick() (a picture of yours), pics (some to start with) }.
 * Resolves Map(pet -> { pose: { frame: picture } }), or nothing.
 */
export async function fitDialog(o) {
  const hats = await guideHats(), names = new Map();
  let ids = [...o.pets], pics = [], seen = null, along = 'head', only = false, pose = 'stand0', f = 0, playing = false, t = 0, last = 0, alive = true, seq = 0, held = null, busy = false;
  const base = { size: 1, turn: 0, at: null }, own = new Map();   // how it is put on all of them, and on those that differ
  const pets = new Map(), looks = new Map();   // (a pet -> itself with its places; size and turn -> the pictures so)
  const how = (id = seen?.id) => own.get(id) || base;
  const cv = h('canvas', { class: 'fx-canvas pet-dress pet-fit', width: W, height: H, tabindex: 0, 'aria-label': 'Drag it to where it is worn; the arrow keys nudge it' }), ctx = cv.getContext('2d');
  const note = h('p', { class: 'error', role: 'alert' }), hint = h('p', { class: 'muted', role: 'status' });

  // ---------------------------------------------------------------- what it is made of
  /** The pictures at a size and a turn, as canvases. */
  function sized({ size, turn }) {
    const key = `${size} ${turn}`;
    if (!looks.has(key)) { if (looks.size > 60) looks.clear(); looks.set(key, pics.map((p) => made(p.canvas, { origin: [0, 0], mid: true }, { scale: size, angle: turn, flipX: false, flipY: false, dx: 0, dy: 0 }).canvas)); }
    return looks.get(key);
  }
  async function takePictures(list) {
    if (!list?.length) return;
    try {
      const cs = await Promise.all(list.map((p) => loadCanvas(pictureUrl(o.kind, p.name, p.at)))), same = cs.every((c) => c.width === cs[0].width && c.height === cs[0].height);
      const cut = same ? trimmed(cs).list : cs.map((c) => trimmed([c]).list[0]);
      const first = !pics.length;
      pics = list.map((p, i) => ({ name: p.label || p.name, canvas: cut[i], url: cut[i].toDataURL() })); looks.clear();
      if (first) start();
      drawPics(); draw();
    } catch (e) { note.textContent = `That picture can’t be used: ${e.message}`; }
  }
  /** Where it begins: on the head it sits on it, no wider than the pet. */
  function start() {
    if (!pics.length || !seen) return;
    Object.assign(base, firstPlace(pics[0].canvas, petFrameAt(seen.tree, 'stand0', numbered(seen.tree.stand0)[0]), along));
    showNumbers();
  }

  // ---------------------------------------------------------------- the pets
  async function see(id) {
    const mine = ++seq;
    try {
      const p = await ready(id);
      if (mine !== seq || !alive) return;
      const was = !seen;
      seen = p;
      const ps = petPoses(p.tree).filter((x) => numbered(p.tree[x]).length);
      if (!ps.includes(pose)) pose = 'stand0';
      fill(poseSel, [...Object.keys(PET_POSES).filter((x) => ps.includes(x)), ...ps.filter((x) => !PET_POSES[x])].map((x) => h('option', { value: x, selected: x === pose }, PET_POSES[x] ? `${x}  ${PET_POSES[x]}` : x)));
      f = Math.min(f, numbered(p.tree[pose]).length - 1); if (f < 0) f = 0;
      if (was && !base.at) start();
      only = own.has(id); onlyBox.checked = only; showNumbers(); drawPets(); drawStrip(); draw();
    } catch (e) { note.textContent = `Pet ${id} can’t be read: ${e.message}`; }
  }
  /** A pet with where things go on it for what it goes along with now. */
  async function ready(id) {
    let p = pets.get(id);
    if (!p) { const r = o.dress?.id === id ? o.dress : await petToDress(id); p = { ...r, places: {}, shots: new Map() }; pets.set(id, p); names.set(id, p.name); }
    p.places[along] ??= await placesOf(p.tree, p.like || id, along, hats, async (n) => pixels(await shot(p, n)));
    return p;
  }
  const shot = (p, n) => { const url = p.src(n); if (!p.shots.has(url)) p.shots.set(url, loadCanvas(url)); return p.shots.get(url); };
  const shotNow = (p, n) => { const url = p.src(n); let s = p.now?.get(url); if (s === undefined) { (p.now ??= new Map()).set(url, null); shot(p, n).then((c) => { p.now.set(url, c); draw(); }, () => {}); s = null; } return s; };

  // ---------------------------------------------------------------- the stage
  const view = () => { const n = seen && petFrameAt(seen.tree, 'stand0', numbered(seen.tree.stand0)[0]), tall = Math.max(40, n?.origin?.[1] || 40), wide = Math.max(40, n?._w || 40); return Math.max(1, Math.min(6, Math.floor(Math.min((H - 60) / (tall * 1.7), (W - 40) / (wide * 1.8))))); };
  const foot = () => [Math.round(W / 2), pose === 'hang' ? Math.round(H * 0.8) : H - 50];
  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H); ctx.imageSmoothingEnabled = false;
    if (!seen) return;
    const k = view(), [x, y] = foot(), n = petFrameAt(seen.tree, pose, f), place = seen.places[along]?.[pose]?.[f];
    ctx.strokeStyle = 'rgba(128,128,128,0.45)'; ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); ctx.stroke();
    const img = n && shotNow(seen, n);
    if (img) ctx.drawImage(img, x - (n.origin?.[0] ?? 0) * k, y - (n.origin?.[1] ?? 0) * k, img.width * k, img.height * k);
    if (!pics.length || !place || !how().at) return;
    const i = pictureFor(pics.map((p) => p.name), Object.keys(seen.places[along]), pose, f), c = sized(how())[i];
    if (!c) return;
    const at = how().at, px = Math.round(place[0] + at[0] - c.width / 2), py = Math.round(place[1] + at[1] - c.height / 2);
    ctx.drawImage(c, x + px * k, y + py * k, c.width * k, c.height * k);
    if (held || document.activeElement === cv) { ctx.setLineDash([4, 3]); ctx.strokeStyle = '#2a78d6'; ctx.strokeRect(x + px * k - 1.5, y + py * k - 1.5, c.width * k + 3, c.height * k + 3); ctx.setLineDash([]); }
  }
  const nudge = (dx, dy) => { const s = how(); if (!s.at) return; s.at = [s.at[0] + dx, s.at[1] + dy]; draw(); };
  cv.addEventListener('pointerdown', (e) => { if (e.button !== 0 || !how().at) return; cv.focus({ preventScroll: true }); cv.setPointerCapture(e.pointerId); play(false); held = [e.clientX, e.clientY, ...how().at]; draw(); });
  cv.addEventListener('pointermove', (e) => { if (!held) return; const k = W / cv.getBoundingClientRect().width / view(); how().at = [Math.round(held[2] + (e.clientX - held[0]) * k), Math.round(held[3] + (e.clientY - held[1]) * k)]; draw(); });
  for (const w of ['pointerup', 'pointercancel']) cv.addEventListener(w, () => { held = null; draw(); });
  cv.addEventListener('keydown', (e) => { const by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (by) { e.preventDefault(); const n = e.shiftKey ? 10 : 1; nudge(by[0] * n, by[1] * n); } });
  for (const w of ['focus', 'blur']) cv.addEventListener(w, draw);

  // ---------------------------------------------------------------- around it
  const poseSel = h('select', { 'aria-label': 'Which animation', onchange: (e) => { pose = e.target.value; f = 0; t = 0; drawStrip(); draw(); } }), strip = h('div', { class: 'frame-strip', role: 'group', 'aria-label': 'Frames' }), playBtn = h('button', { type: 'button', onclick: () => play(!playing) }, 'Play');
  const play = (on) => { playing = on; playBtn.textContent = on ? 'Pause' : 'Play'; };
  const drawStrip = () => fill(strip, numbered(seen?.tree[pose]).map((_, i) => h('button', { type: 'button', class: i === f ? 'on' : null, 'aria-pressed': i === f, onclick: () => { play(false); f = i; drawStrip(); draw(); } }, String(i))));
  const loop = (now) => {
    if (!alive) return;
    if (playing && seen) {
      const fs = numbered(seen.tree[pose]); t += Math.min(250, now - (last || now));
      const d = Math.abs(Number(petFrameAt(seen.tree, pose, f)?.delay)) || 120;
      if (fs.length && t >= d) { t = 0; f = (f + 1) % fs.length; [...strip.children].forEach((b, i) => { b.classList.toggle('on', i === f); b.setAttribute('aria-pressed', i === f); }); draw(); }
    }
    last = now; requestAnimationFrame(loop);
  };
  const size = h('input', { type: 'range', min: 5, max: 300, 'aria-label': 'Its size', oninput: () => resize(Number(size.value) / 100) }), sizeNum = h('input', { type: 'number', class: 'deg', min: 1, max: 800, 'aria-label': 'Its size, in percent', onchange: () => resize(Math.max(1, Math.min(800, Number(sizeNum.value) || 100)) / 100) });
  const turn = h('input', { type: 'range', min: -180, max: 180, 'aria-label': 'How it is turned', oninput: () => { how().turn = Number(turn.value); showNumbers(); draw(); } }), turnNum = h('input', { type: 'number', class: 'deg', min: -180, max: 180, 'aria-label': 'How it is turned, in degrees', onchange: () => { how().turn = Math.max(-180, Math.min(180, Math.round(Number(turnNum.value)) || 0)); showNumbers(); draw(); } });
  /** Larger or smaller; what is on a head stays on it (its lower edge where it was). */
  function resize(k) { const s = how(), c = pics[0]?.canvas; if (c && s.at && along === 'head') s.at = [s.at[0], Math.round(s.at[1] + (c.height * (s.size - k)) / 2)]; s.size = k; showNumbers(); draw(); }
  function showNumbers() { const s = how(); size.value = Math.round(s.size * 100); if (document.activeElement !== sizeNum) sizeNum.value = Math.round(s.size * 100); turn.value = s.turn; if (document.activeElement !== turnNum) turnNum.value = s.turn; }
  const onlyBox = h('input', { type: 'checkbox', onchange: (e) => { only = e.target.checked; if (!seen) return; if (only) own.set(seen.id, structuredClone(base)); else own.delete(seen.id); showNumbers(); drawPets(); draw(); } });
  const goesWith = h('select', { 'aria-label': 'What it goes along with', onchange: async (e) => {
    const was = along, old = seen?.places[was]?.[pose]?.[f];
    along = e.target.value;
    if (!seen) return;
    await ready(seen.id);
    // (it stays where it is seen now; from there it goes along with something else)
    const now = seen.places[along]?.[pose]?.[f], by = old && now ? [Math.round(old[0] - now[0]), Math.round(old[1] - now[1])] : [0, 0];
    for (const s of [base, ...own.values()]) if (s.at) s.at = [s.at[0] + by[0], s.at[1] + by[1]];
    draw();
  } }, Object.entries(GOES_WITH).map(([k, label]) => h('option', { value: k }, label)));
  const petRow = h('div', { class: 'pet-fit-pets', role: 'group', 'aria-label': 'The pets it goes on' });
  function drawPets() {
    fill(petRow, ids.map((id) => h('button', { type: 'button', class: id === seen?.id ? 'on' : null, 'aria-pressed': id === seen?.id, title: String(id), onclick: () => see(id) }, names.get(id) || String(id), own.has(id) ? ' *' : '')));
    go.textContent = ids.length === 1 ? `Put it on ${names.get(ids[0]) || 'it'}` : `Put it on ${ids.length} pets`; go.disabled = busy || !ids.length || !pics.length;
    more.hidden = !o.many; oneOnly.hidden = ids.length < 2;
  }
  const more = h('button', { type: 'button', onclick: async () => {
    const r = await pickPets('Which pets wear it?', ids, o.has); if (!r) return;
    ids = r; await learn(); if (!ids.includes(seen?.id)) await see(ids[0]); drawPets();
  } }, 'Which pets...');
  async function learn() { if (ids.every((id) => names.has(id))) return; try { for (const p of await api('/c/pet?q=')) names.set(p.id, p.name || String(p.id)); } catch { /* their numbers do */ } }
  const file = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true, onchange: (e) => { bring([...e.target.files]); e.target.value = ''; } });
  const bring = async (files) => { note.textContent = ''; try { await takePictures(await bringIn(files, o.folder, o.kind)); } catch (e) { note.textContent = `That can’t be brought in: ${e.message}.`; } };
  const shots = h('div', { class: 'nb-thumbs' }), drop = h('div', { class: 'drop-here', ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); }, ondragleave: () => drop.classList.remove('over'), ondrop: async (e) => { e.preventDefault(); drop.classList.remove('over'); bring((await dropped(e.dataTransfer)).map(([x]) => x)); } },
    shots, h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: () => file.click() }, 'Choose files...'), h('button', { type: 'button', onclick: async () => takePictures(await picturesWindow(o.kind, { many: true })) }, 'From your pictures...')), file);
  function drawPics() {
    fill(shots, pics.length ? pics.slice(0, 16).map((p) => h('img', { alt: p.name, title: p.name, src: p.url })) : h('p', { class: 'muted' }, 'Drop a picture of it here: as it looks on a pet that faces left.'));
    hint.textContent = pics.length > 1 ? 'Several pictures take turns from frame to frame. One named after an animation (move, move_1, hang) is for that animation.' : ''; drawPets();
  }
  const go = h('button', { type: 'button', class: 'primary' }), oneOnly = h('label', { class: 'check' }, onlyBox, 'Place, size and turn are for this pet alone');

  await learn();
  requestAnimationFrame(loop);
  const done = await dialog(o.title, (close) => {
    go.addEventListener('click', async () => {
      if (busy) return;
      busy = true; note.textContent = ''; go.disabled = true;
      try {
        const out = new Map(), kept = new Map(), list = pics.map((p) => p.name);
        for (const [i, id] of ids.entries()) {
          go.textContent = `Putting it on: ${i + 1} of ${ids.length}...`;
          const p = await ready(id), s = how(id), key = `${s.size} ${s.turn}`;
          if (!kept.has(key)) kept.set(key, Object.values(await keepFrames(o.kind, sized(s).map((canvas) => ({ canvas, origin: [0, 0], delay: 0 })), `${o.base}-w${kept.size || ''}`, o.folder)));
          out.set(id, dress(p.places[along], kept.get(key), list, s.at || [0, 0]));
        }
        close(out);
      } catch (e) { note.textContent = `It couldn’t be put on: ${e.message}`; busy = false; drawPets(); }
    });
    drawPics();
    if (ids.length) see(ids[0]);
    if (o.pics?.length) takePictures(o.pics);
    return h('div', { class: 'pet-fit-window' }, h('div', { class: 'pet-fit-stage' }, petRow, cv, h('div', { class: 'tool-row' }, poseSel, strip, playBtn), h('p', { class: 'muted' }, 'Drag it to where it is worn. The arrow keys nudge it.')),
      h('div', { class: 'form' }, h('strong', null, 'Its picture'), drop, hint, h('label', { class: 'field' }, h('span', null, 'It goes with'), goesWith),
        h('label', { class: 'field' }, h('span', null, 'Size'), size, sizeNum, h('span', { class: 'muted' }, '%')), h('label', { class: 'field' }, h('span', null, 'Turned'), turn, turnNum, h('span', { class: 'muted' }, '°')), oneOnly, h('div', { class: 'side-buttons' }, more), note,
        h('p', { class: 'muted' }, 'It is put on every frame of every animation. Animate then moves, turns or takes it off frame by frame.'), h('div', { class: 'dialog-foot' }, go)));
  }, { wide: true, leave: () => !busy });
  alive = false;
  return done;
}
