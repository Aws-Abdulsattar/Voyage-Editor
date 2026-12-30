/**
 * Trying a pet: it follows a character about a small scene as it does in the game (walks after them, jumps up to them,
 * hangs on their back on a rope), and is spoken to, fed and dressed. And all its animations at once, beside one of the
 * game's pets and a character, to see how large it is. What is shown is the record as it is now, saved or not. How it
 * moves is close to the game's; how likely it obeys and what it says are the record's.
 */
import { h, pickFromList } from './ui.js';
import { api } from './api.js';
import { shared } from './preview.js';
import { prepare } from '../assets.js';
import { CharacterLook, drawParts, setCharSprites, lookCanvases } from '../character.js';
import { numbered, petPoses, hasFrames, commandWords, saidBy, clothesFile } from './pets.js';
import { wornBy } from './petwear.js';

const W = 720, H = 300, FLOOR = 236, SHELF = { x1: 430, x2: 640, y: 156 }, ROPE = { x: 200, y1: 40, y2: FLOOR - 24 };
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), pick = (l) => l[Math.floor(Math.random() * l.length)];
/** The name tags and balloons the game has for pets, asked for once. */
let art = null;
export function petArt() {
  const { assets } = shared();
  return (art ??= Promise.all(['UI/NameTag.img', 'UI/ChatBalloon.img'].map((f) => assets.json(f))).then(([n, b]) => ({ tags: n?.pet || {}, balloons: b?.pet || {} })));
}
/** A frame of a record's tree, links put through. */
function frameOf(t, pose, f) {
  let v = t[pose]?.[f];
  for (let i = 0; i < 4 && typeof v?._uol === 'string'; i++) { const m = /^\.\.\/([^/]+)\/(\d+)$/.exec(v._uol); v = m ? t[m[1]]?.[m[2]] : null; }
  return v && typeof v._canvas === 'string' ? v : null;
}
const images = new Map();
function imageAt(url) {
  let img = images.get(url);
  if (!img) { if (images.size > 1500) images.clear(); img = new Image(); img.src = url; images.set(url, img); }
  return img.complete && img.naturalWidth ? img : null;
}
/** Draws a tag of the game's, wide enough for `text`, its middle at x. */
export function drawTag(ctx, assets, N, text, x, top) {
  const w = N && assets.image(N.w), c = N && assets.image(N.c), e = N && assets.image(N.e);
  ctx.font = '12px "Segoe UI", system-ui, sans-serif'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
  const tw = Math.ceil(ctx.measureText(text).width);
  if (!w || !c || !e) { ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(Math.round(x - tw / 2) - 3, top, tw + 6, 16); ctx.fillStyle = '#fff'; ctx.fillText(text, Math.round(x - tw / 2), top + 2); return; }
  const mid = Math.max(1, Math.ceil(tw / c.width)) * c.width, x0 = Math.round(x - mid / 2), y = top + 5;
  ctx.drawImage(w, x0 - (N.w.origin?.[0] ?? w.width), y - (N.w.origin?.[1] ?? 0));
  for (let k = 0; k < mid; k += c.width) ctx.drawImage(c, x0 + k, y - (N.c.origin?.[1] ?? 0));
  ctx.drawImage(e, x0 + mid - (N.e.origin?.[0] ?? 0), y - (N.e.origin?.[1] ?? 0));
  ctx.fillStyle = `#${((N.clr >>> 0) & 0xffffff).toString(16).padStart(6, '0')}`;
  ctx.fillText(text, x0 + Math.floor((mid - tw) / 2), y - 3);
}
/** Draws a balloon of the game's with `text` in it, its arrow at x, y. */
export function drawBalloon(ctx, assets, B, text, x, y) {
  ctx.font = '12px "Segoe UI", system-ui, sans-serif'; ctx.textBaseline = 'top'; ctx.textAlign = 'left';
  const lines = [''];
  for (const w of String(text).split(/\s+/)) { const now = lines[lines.length - 1], next = now ? `${now} ${w}` : w; if (now && ctx.measureText(next).width > 96) lines.push(w); else lines[lines.length - 1] = next; }
  const im = (k) => B?.[k] && assets.image(B[k]), c = im('c'), tw = Math.max(20, ...lines.map((l) => Math.ceil(ctx.measureText(l).width))), th = lines.length * 14;
  if (!c || !im('nw')) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#444'; ctx.lineWidth = 1; ctx.beginPath(); ctx.roundRect(Math.round(x - tw / 2) - 6.5, y - th - 14.5, tw + 12, th + 8, 5); ctx.fill(); ctx.stroke(); ctx.fillStyle = '#000'; lines.forEach((l, i) => ctx.fillText(l, Math.round(x - ctx.measureText(l).width / 2), y - th - 10 + i * 14)); return; }
  const cols = Math.ceil(tw / c.width), rows = Math.ceil(th / c.height), w = cols * c.width, hh = rows * c.height, foot = im('arrow')?.height || 8, x0 = Math.round(x - w / 2), y0 = Math.round(y - foot - hh);
  const put = (k, px, py) => { const i = im(k); if (i) ctx.drawImage(i, px - (B[k].origin?.[0] ?? 0), py - (B[k].origin?.[1] ?? 0)); };
  for (let i = 0; i < cols; i++) { put('n', x0 + i * c.width, y0); put('s', x0 + i * c.width, y0 + hh); for (let j = 0; j < rows; j++) put('c', x0 + i * c.width, y0 + j * c.height); }
  for (let j = 0; j < rows; j++) { put('w', x0, y0 + j * c.height); put('e', x0 + w, y0 + j * c.height); }
  put('nw', x0, y0); put('ne', x0 + w, y0); put('sw', x0, y0 + hh); put('se', x0 + w, y0 + hh); put('arrow', Math.round(x), y0 + hh);
  ctx.fillStyle = `#${((B.clr >>> 0) & 0xffffff).toString(16).padStart(6, '0')}`;
  lines.forEach((l, i) => ctx.fillText(l, x0 + Math.round((w - ctx.measureText(l).width) / 2), y0 + Math.round((hh - th) / 2) + i * 14));
}
/** The character the pet belongs to. */
function owner() {
  const { assets, zmap } = shared();
  setCharSprites(false);
  const l = new CharacterLook(assets, { skin: 0, face: 20000, hair: 30030, equips: [1040002, 1060002, 1072001], gender: 0 });
  return zmap.then(() => l.load()).then(() => { assets.preload(lookCanvases(l, ['stand1', 'walk1', 'jump', 'rope'])); return l; });
}

/** `c`: { rec, picSrc(node), things (what dresses pets: { equips }), wears (the equip it has on to begin with), wearSrc(node), around (more beside it) }. Gives { el, stop() }. */
export function tryPet(c) {
  const { rec } = c, { assets } = shared(), keys = new Set();
  let look = null, tags = {}, alive = true, last = 0, view = 'scene', other = null, otherId = 0;
  const man = { x: 330, y: FLOOR, vy: 0, on: true, rope: false, right: false, act: 'stand1', f: 0, t: 0, back: false };
  const pet = { x: 270, y: FLOOR, vx: 0, vy: 0, on: true, left: false, act: 'stand0', f: 0, t: 0, once: null, pose: 'stand0', idle: 0, said: null, want: 0 };
  let level = 1, close = 0, full = true, tagged = false, ballooned = false, wears = c.wears || 0, wear = null;
  owner().then((l) => { look = l; }, () => {});
  petArt().then((a) => { tags = a; for (const [set, id] of [['tags', rec.tree.info?.nameTag], ['balloons', rec.tree.info?.chatBalloon]]) { const n = a[set][id]; if (n) assets.preload(Object.values(n).filter((v) => v?._canvas)); } }, () => {});

  /** A tag or a balloon of its own is drawn from the record's pictures. */
  const mineArt = { image: (n) => imageAt(c.picSrc(n)) }, drawOwn = (k, now) => (rec.pet[k] ? [mineArt, rec.pet[k]] : [assets, now]);
  const cv = h('canvas', { class: 'pet-scene', width: W, height: H, tabindex: 0, 'aria-label': 'The scene: arrow keys walk and climb, Alt or the space bar jumps' }), ctx = cv.getContext('2d');
  const KEYS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down', Alt: 'jump', ' ': 'jump' };
  cv.addEventListener('keydown', (e) => { const k = KEYS[e.key]; if (k) { e.preventDefault(); keys.add(k); } });
  cv.addEventListener('keyup', (e) => { const k = KEYS[e.key]; if (k) { e.preventDefault(); keys.delete(k); } });
  cv.addEventListener('blur', () => keys.clear());
  cv.addEventListener('pointerdown', () => cv.focus({ preventScroll: true }));
  const held = (label, k, title) => h('button', { type: 'button', title, onpointerdown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); keys.add(k); }, onpointerup: () => keys.delete(k), onpointercancel: () => keys.delete(k), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); keys.add(k); } }, onkeyup: () => keys.delete(k) }, label);

  // ---------------------------------------------------------------- what it answers
  const log = h('p', { class: 'muted', role: 'status' });
  function react(list, note) {
    const r = pick(Object.values(isObj(list) ? list : {}).filter(isObj)), text = r ? pick(saidBy(rec.pet.lines, r)) : '';
    if (r?.act && hasFrames(rec.tree, r.act)) { if (/^(move|stand0|stand1|jump|fly|hungry|rest0|rest1|hang)$/.test(r.act)) { pet.pose = r.act; pet.idle = 0; } else { pet.once = r.act; pet.f = 0; pet.t = 0; } }
    if (text) pet.said = { text, until: performance.now() + 5000 };
    log.textContent = `${note}${r?.act ? `: it does ${r.act}` : ''}${text ? `${r?.act ? ' and' : ': it'} says “${text}”` : ''}.`;
  }
  function tell(line) {
    const said = line.trim();
    if (!said) return;
    const list = Object.entries(isObj(rec.tree.interact) ? rec.tree.interact : {}).filter(([n, e]) => /^\d+$/.test(n) && isObj(e)), knows = list.filter(([, e]) => commandWords(rec, e).includes(said));
    const hit = knows.find(([, e]) => level >= (e.l0 ?? 1) && level <= (e.l1 ?? 30))?.[1];
    if (!hit) { log.textContent = knows.length ? `It obeys “${said}” from level ${knows.map(([, e]) => `${e.l0} to ${e.l1}`).join(', ')}, and is level ${level}.` : `It doesn’t know “${said}”: ${list.length ? 'the words have to be exactly those of a command.' : 'it obeys no commands yet.'}`; return; }
    const good = Math.random() * 100 < (hit.prob ?? 0);
    if (good) { close += Number(hit.inc) || 0; closeNow.textContent = `Closeness ${close}`; }
    react(hit[good ? 'success' : 'fail'], good ? `It obeyed (${hit.prob}% of the time), closeness +${hit.inc || 0}` : `It didn’t obey (it does ${hit.prob}% of the time)`);
  }
  function feed() {
    const e = Object.values(isObj(rec.tree.food) ? rec.tree.food : {}).find((f) => isObj(f) && level >= (f.l0 ?? 1) && level <= (f.l1 ?? 30));
    if (!e) { log.textContent = 'It answers nothing when it is fed at this level.'; return; }
    const good = !full; full = true; fullBox.checked = false;
    react(e[good ? 'success' : 'fail'], good ? 'It was hungry and ate' : 'It was full already');
  }

  // ---------------------------------------------------------------- moving
  function floorAt(x, y) { return x >= SHELF.x1 && x <= SHELF.x2 && y <= SHELF.y + 1 ? SHELF.y : FLOOR; }
  function step(dt) {
    const go = (keys.has('right') ? 1 : 0) - (keys.has('left') ? 1 : 0);
    if (man.rope) {
      const v = (keys.has('down') ? 1 : 0) - (keys.has('up') ? 1 : 0);
      man.y = Math.max(ROPE.y1 + 50, man.y + v * 100 * dt); man.x = ROPE.x; man.moving = !!v;
      if (man.y > ROPE.y2) { man.rope = false; man.on = false; }
      if (keys.has('jump') && go) { man.rope = false; man.on = false; man.vy = -280; man.vx = go * 125; man.right = go > 0; }
    } else {
      if (keys.has('up') && Math.abs(man.x - ROPE.x) < 14 && man.y > ROPE.y1 && man.y - 10 < ROPE.y2 + 24) { man.rope = true; man.on = false; man.vy = 0; man.y = Math.min(man.y - 8, ROPE.y2 - 2); }
      else {
        if (man.on) { man.vx = go * 125; if (keys.has('jump')) { if (keys.has('down') && man.y === SHELF.y) { man.y += 3; man.on = false; } else { man.vy = -555; man.on = false; } } }
        if (go) man.right = go > 0;
        man.x = Math.max(20, Math.min(W - 20, man.x + (man.vx || 0) * dt));
        fall(man, dt);
      }
    }
    man.act = man.rope ? 'rope' : !man.on ? 'jump' : go ? 'walk1' : 'stand1';
    follow(dt);
  }
  function fall(o, dt) {
    if (o.on) { if (o.y !== floorAt(o.x, o.y)) o.on = false; else return; }
    const was = o.y;
    o.vy = Math.min(670, o.vy + 2000 * dt); o.y += o.vy * dt;
    const f = floorAt(o.x, was);
    if (o.vy >= 0 && was <= f && o.y >= f) { o.y = f; o.vy = 0; o.on = true; }
  }
  function follow(dt) {
    if (man.rope) { pet.x = man.x; pet.y = man.y; pet.on = false; pet.vy = 0; pet.hang = true; pet.once = null; return; }
    if (pet.hang) { pet.hang = false; pet.vy = 0; }
    const far = Math.abs(man.x - pet.x), side = man.x > pet.x ? 1 : -1;
    if (!(far < 300 && Math.abs(man.y - pet.y) < 200)) { pet.x = man.x; pet.y = man.y - 10; pet.on = false; return; }
    if (pet.once) { fall(pet, dt); return; }
    if (far < 80) pet.want = 0; else if (far > 90) pet.want = side;
    if (pet.on) {
      if (man.on && man.y < pet.y - 20 && pet.x > SHELF.x1 && pet.x < SHELF.x2) { pet.vy = -555; pet.on = false; }
      pet.vx = pet.want * 125;
      if (pet.want && pet.y === SHELF.y && (pet.x + pet.vx * dt < SHELF.x1 || pet.x + pet.vx * dt > SHELF.x2) && man.y < pet.y + 5) { pet.vy = -555; pet.on = false; }
    }
    if (pet.vx && pet.on) { pet.idle = 0; if (!/^stand/.test(pet.pose)) pet.pose = 'stand0'; }
    if (pet.want) pet.left = pet.want < 0;
    pet.x = Math.max(15, Math.min(W - 15, pet.x + (pet.vx || 0) * dt));
    fall(pet, dt);
    if (pet.on && !pet.want) {
      pet.idle += dt;
      const list = Object.values(isObj(rec.tree.randAction) ? rec.tree.randAction : {}).filter(isObj);
      if (pet.idle > 5) { pet.idle = 0.01; if (list.length && Math.random() < 0.5) react({ 0: pick(list) }, 'By itself'); }
    }
  }
  const petAct = () => { const t = rec.tree, a = pet.once || (pet.hang ? 'hang' : !pet.on ? 'jump' : pet.want ? 'move' : !full && hasFrames(t, 'hungry') ? 'hungry' : pet.pose); return hasFrames(t, a) ? a : 'stand0'; };
  /** Goes on to the frame showing now of an animation: `o` keeps f and t. True when it came round to its start. */
  function play(o, t, pose, ms) {
    const fs = numbered(t[pose]);
    if (o.shown !== pose) { o.shown = pose; o.f = 0; o.t = 0; }
    if (!fs.length) return true;
    let round = false;
    o.t += ms;
    for (let i = 0; i < 20; i++) { const d = Math.abs(Number(frameOf(t, pose, fs[o.f])?.delay)) || 120; if (o.t < d) break; o.t -= d; if (++o.f >= fs.length) { o.f = 0; round = true; } }
    return round;
  }

  // ---------------------------------------------------------------- drawing
  /** The pet's frame (and what it wears) with its point at x, y. */
  function drawPet(g, t, pose, f, x, y, left, srcOf, dressed = null) {
    const n = frameOf(t, pose, numbered(t[pose])[f]), img = n && imageAt(srcOf(n));
    if (!img) return null;
    g.save(); g.translate(Math.round(x), Math.round(y)); if (!left && pose !== 'hang') g.scale(-1, 1);
    const o = n.origin || [0, 0];
    g.drawImage(img, -o[0], -o[1]);
    const d = dressed?.[pose]?.[numbered(t[pose])[f]], di = d && typeof d._canvas === 'string' && imageAt(c.wearSrc && wears === c.wears ? c.wearSrc(d) : `/assets/${/^Character\//.test(d._canvas) ? '' : d._canvas.startsWith('_custom/pets/') && !d._at ? 'Item/' : 'Character/'}${d._canvas}`);
    if (di) g.drawImage(di, -(d.origin?.[0] ?? 0), -(d.origin?.[1] ?? 0));
    g.restore();
    return n;
  }
  function drawMan(g, x, y, right, act, f) { if (look?.loaded && look.has(act)) drawParts(g, assets, look.compose(act, Math.min(f, look.frameCount(act) - 1)), x, y, right, 1, true); }
  function scene(now, ms) {
    if (pet.said && pet.said.until < now) pet.said = null;
    for (let left = Math.min(ms, 100); left > 0; left -= 10) step(Math.min(10, left) / 1000);
    if (look?.loaded && look.has(man.act)) {
      if (man.shown !== man.act) { man.shown = man.act; man.f = 0; man.t = 0; man.back = false; }
      if (man.act !== 'rope' || man.moving) man.t += ms;
      const d = look.delay(man.act, man.f); if (man.t >= d) { man.t = 0; const n = look.nextFrame(man.act, man.f, man.back); man.f = n.frame; man.back = n.back; }
    }
    const act = petAct(), once = pet.once;
    if (play(pet, rec.tree, act, ms)) { if (once) pet.once = null; else if (/^stand/.test(pet.pose)) pet.pose = Math.random() < 0.5 && hasFrames(rec.tree, 'stand1') ? 'stand1' : 'stand0'; }
    ctx.clearRect(0, 0, W, H);
    const sky = ctx.createLinearGradient(0, 0, 0, FLOOR); sky.addColorStop(0, '#a9d4f5'); sky.addColorStop(1, '#e6f4fd'); ctx.fillStyle = sky; ctx.fillRect(0, 0, W, FLOOR);
    ctx.fillStyle = '#8a6a43'; ctx.fillRect(0, FLOOR, W, H - FLOOR); ctx.fillStyle = '#6fb04a'; ctx.fillRect(0, FLOOR, W, 9);
    ctx.fillStyle = '#8a6a43'; ctx.fillRect(SHELF.x1, SHELF.y, SHELF.x2 - SHELF.x1, 14); ctx.fillStyle = '#6fb04a'; ctx.fillRect(SHELF.x1, SHELF.y, SHELF.x2 - SHELF.x1, 6);
    ctx.fillStyle = '#b98d50'; ctx.fillRect(ROPE.x - 2, ROPE.y1, 4, ROPE.y2 - ROPE.y1);
    const src = (n) => c.picSrc(n), dressed = wears ? rec.pet.clothes[wears] || wear : null;
    let n = null;
    if (!pet.hang) n = drawPet(ctx, rec.tree, petAct(), pet.f, pet.x, pet.y, pet.left, src, dressed);
    drawMan(ctx, man.x, man.y, man.right, man.act, man.f);
    if (pet.hang) n = drawPet(ctx, rec.tree, petAct(), pet.f, pet.x, pet.y, true, src, dressed);
    if (!pet.hang) drawTag(ctx, ...(tagged ? drawOwn('tag', tags.tags?.[rec.tree.info?.nameTag]) : [assets, null]), rec.words?.name || 'Pet', pet.x, pet.y + 2);
    if (pet.said) { const top = frameOf(rec.tree, 'stand0', numbered(rec.tree.stand0)[0]) || n; drawBalloon(ctx, ...(ballooned ? drawOwn('balloon', tags.balloons?.[rec.tree.info?.chatBalloon || 0]) : [assets, tags.balloons?.[0]]), pet.said.text, pet.x, pet.y - (top?.origin?.[1] ?? 40) - 4); }
  }
  const cells = new Map();
  /** Every animation at once, all as large as each other, a character and one of the game's pets first. */
  function sheet(ms) {
    const t = rec.tree, list = petPoses(t).filter((p) => hasFrames(t, p)), tall = Math.max(80, ...list.flatMap((p) => numbered(t[p]).map((f) => frameOf(t, p, f)?.origin?.[1] || 0))), wide = Math.max(90, ...list.flatMap((p) => numbered(t[p]).map((f) => (frameOf(t, p, f)?._w || 0) + 14)));
    const all = [['', 'you'], ...(other ? [['other', `pet ${otherId}`]] : []), ...list.map((p) => [p, p])], across = Math.max(1, Math.floor(W / wide)), hh = Math.ceil(all.length / across) * (tall + 30) + 6;
    if (sheetCv.height !== hh) sheetCv.height = hh;
    const g = sheetCv.getContext('2d');
    g.clearRect(0, 0, W, hh); g.imageSmoothingEnabled = false;
    all.forEach(([p, label], i) => {
      const x = (i % across + 0.5) * (W / across), y = Math.floor(i / across) * (tall + 30) + tall + 6, o = cells.get(p) || { f: 0, t: 0 };
      cells.set(p, o);
      g.strokeStyle = 'rgba(128,128,128,0.4)'; g.beginPath(); g.moveTo(x - wide / 2 + 6, y + 0.5); g.lineTo(x + wide / 2 - 6, y + 0.5); g.stroke();
      if (p === '') drawMan(g, x, y, false, 'stand1', 0);
      else if (p === 'other') { play(o, other, 'stand0', ms); drawPet(g, other, 'stand0', o.f, x, y, true, (n) => `/assets/${n._canvas}`); }
      else { play(o, t, p, ms); drawPet(g, t, p, o.f, x, y, true, (n) => c.picSrc(n)); }
      g.fillStyle = getComputedStyle(cv).color; g.font = '12px "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'top'; g.fillText(label, x, y + 5);
    });
  }

  // ---------------------------------------------------------------- around it
  const sheetCv = h('canvas', { class: 'pet-scene sheet', width: W, height: 200, hidden: true, 'aria-label': 'All its animations' });
  const say = h('input', { type: 'text', maxLength: 60, placeholder: 'Say something to it', 'aria-label': 'Say something to it' }), closeNow = h('span', { class: 'muted' }, 'Closeness 0');
  const levelBox = h('input', { type: 'number', min: 1, max: 30, value: 1, class: 'deg', onchange: (e) => { level = Math.max(1, Math.min(30, Math.round(Number(e.target.value) || 1))); e.target.value = level; } });
  const tick = (label, on, title) => h('label', { class: 'check', title }, h('input', { type: 'checkbox', onchange: (e) => on(e.target.checked) }), label), hungry = tick('Hungry', (v) => { full = !v; }, 'As it is when its fullness is 50 or less'), fullBox = hungry.querySelector('input');
  const words = h('div', { class: 'side-buttons' }, [...new Set(Object.values(isObj(rec.tree.interact) ? rec.tree.interact : {}).filter(isObj).map((e) => commandWords(rec, e)[0]).filter(Boolean))].slice(0, 14).map((w) => h('button', { type: 'button', class: 'quiet', onclick: () => tell(w) }, w)));
  const wardrobe = h('select', { 'aria-label': 'Wearing', onchange: async (e) => {
    wears = Number(e.target.value) || 0; wear = null;
    if (wears && !rec.pet.clothes[wears]) { const id = wears, mine = (c.things?.equips || []).find((q) => q.id === id)?.own, file = mine ? (await api(`/c/equip/${id}`)).tree : await assets.json(clothesFile(id)); if (wears === id) wear = file ? wornBy(file, [rec.id, rec.pet.like].find((p) => file[p])) : null; }
  } }, h('option', { value: 0 }, 'nothing'), (c.things?.equips || []).filter((q) => q.id === c.wears || ((rec.pet.clothes[q.id] || q.pets.includes(rec.id) || q.pets.includes(rec.pet.like)) && (!q.only || q.only.includes(rec.id)))).map((q) => h('option', { value: q.id, selected: q.id === wears }, q.name || q.id)));
  const scenePart = h('div', { class: 'pet-try-side' },
    h('form', { class: 'tool-row', onsubmit: (e) => { e.preventDefault(); tell(say.value); say.value = ''; } }, say, h('button', { type: 'submit' }, 'Say it')), words, log,
    h('div', { class: 'tool-row' }, h('label', { class: 'mini' }, 'Its level', levelBox), closeNow, h('button', { type: 'button', onclick: feed }, 'Feed it'), hungry),
    h('div', { class: 'tool-row' }, h('label', { class: 'mini' }, 'Wearing', wardrobe), tick('With its name tag', (v) => { tagged = v; }, 'As with a Pet Name Tag worn'), tick('With its balloon', (v) => { ballooned = v; }, 'As with a Pet Quote Ring worn')),
    h('p', { class: 'muted' }, 'Click the scene, then the arrow keys walk and climb the rope, and Alt or the space bar jumps. Or hold these:'),
    h('div', { class: 'tool-row' }, held('←', 'left', 'Walk left'), held('→', 'right', 'Walk right'), held('↑', 'up', 'Up the rope'), held('↓', 'down', 'Down the rope'), held('Jump', 'jump', 'Jump')));
  const compare = h('button', { type: 'button', onclick: async () => {
    const r = await pickFromList('Beside which pet?', async (q) => (await api(`/c/pet?q=${encodeURIComponent(q || '5000')}`)).map((x) => ({ id: x.id, label: x.name || '(no name)' })));
    if (!r) return;
    try { other = prepare((await api(`/c/pet/${r.id}`)).tree, 'Item'); otherId = r.id; } catch (e) { log.textContent = e.message; }
  } }, 'Beside another pet...');
  const sheetPart = h('div', { class: 'pet-try-side', hidden: true }, h('p', { class: 'muted' }, 'Every animation at the size it has in the game, beside a character. The line is the ground.'), compare);
  const tabs = h('div', { class: 'segmented', role: 'group', 'aria-label': 'What to see' }, [['scene', 'Following you'], ['sheet', 'All its animations']].map(([v, label]) => h('button', { type: 'button', class: v === view ? 'on' : null, 'aria-pressed': v === view, onclick: (e) => {
    view = v; for (const b of tabs.children) { b.classList.toggle('on', b === e.currentTarget); b.setAttribute('aria-pressed', b === e.currentTarget); }
    cv.hidden = scenePart.hidden = v !== 'scene'; sheetCv.hidden = sheetPart.hidden = v !== 'sheet';
  } }, label)));
  const el = h('div', { class: 'pet-try' }, h('div', { class: 'pet-try-stage' }, tabs, cv, sheetCv), h('div', { class: 'pet-try-box' }, h('h3', null, 'Try it'), h('p', { class: 'muted' }, !hasFrames(rec.tree, 'stand0') ? 'It has no pictures yet: give it some on the board first.' : 'It is shown as it is now, saved or not.'), c.around, scenePart, sheetPart));
  const loop = (now) => { if (!alive) return; const ms = Math.min(250, now - (last || now)); last = now; if (el.isConnected) { if (view === 'scene') scene(now, ms); else sheet(ms); } requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
  return { el, stop() { alive = false; } };
}
