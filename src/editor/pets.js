/**
 * Pets: what one is made of, and what is kept of it besides its own file. Used by the page (petboard.js) and by the
 * editor's server (store.mjs).
 *
 * A pet's tree is its file, Item/Pet/<number>.img: info (its icons, how fast it gets hungry, how many days it lives),
 * its animations (numbered frames, drawn facing left), and what it answers: interact (the commands it obeys, each for
 * some of its levels), food (being fed), slang (being sworn at) and randAction (what it does by itself). What it says
 * is spoken of there by a key, and is in another file of the game's. So a pet's record has beside its tree
 *
 *   pet: {
 *     lines    what it says, by key, and the words of its commands: its part of String/PetDialog.img
 *     like     a pet of the game's whose clothes it wears too (0: none): for one with the same frames
 *     clothes  clothes drawn for it: { <equip>: { <animation>: { <frame>: picture } } }, its part of each
 *              Character/PetEquip/<equip>.img
 *     food     the Cash Shop foods it eats, its part of Item/Cash/0524.img (null: as the game has it)
 *   }
 *
 * Publishing lays each of those over the game's own file: only what is this pet's is put in it (petParts()).
 */
export const PET_MIN = 5000000, PET_MAX = 5000999, PET_OWN = 5000200;
export const isPetId = (id) => id >= PET_MIN && id <= PET_MAX;
export const PET_WORDS = 'String/PetDialog.img', PET_FOOD = 'Item/Cash/0524.img';
/**
 * Evolving, as the game's own dragon and robo do: a pet whose item is 0 is an egg, which hatches when it is called out; one
 * with the Rock of Evolution is taken to Garnox, whose quest (Pet's Re-Evolution) names the pets it is for.
 */
export const EVOLVE_ITEM = 5380000, EVOLVE_QUEST = '8189', EVOLVE_LEVEL = 15, EVOLVE_MOST = 5, PET_QUESTS = 'Quest/Check.img';
/** What a pet turns into: { way: '' | 'egg' | 'rock', level, into: [[pet, chance]] }. */
export function evolving(t) {
  const i = t?.info || {};
  if (!Number(i.evol)) return { way: '', level: EVOLVE_LEVEL, into: [] };
  const into = Array.from({ length: Number(i.evolNo) || 0 }, (_, n) => [Number(i[`evol${n + 1}`]) || 0, Number(i[`evolProb${n + 1}`]) || 0]).filter(([id]) => id);
  return { way: Number(i.evolReqItemID) ? 'rock' : 'egg', level: Number(i.evolReqPetLvl) || EVOLVE_LEVEL, into };
}
/** Puts it in the pet's settings, as the game keeps it. */
export function setEvolving(t, { way, level, into }) {
  const i = (t.info ??= {});
  for (const k of Object.keys(i)) if (/^evol/.test(k)) delete i[k];
  if (!way) return;
  Object.assign(i, { evol: 1, evolNo: Math.min(EVOLVE_MOST, into.length), evolReqItemID: way === 'egg' ? 0 : EVOLVE_ITEM });
  if (way === 'rock') i.evolReqPetLvl = Math.max(EVOLVE_LEVEL, Math.min(30, Math.round(level) || EVOLVE_LEVEL));
  into.slice(0, EVOLVE_MOST).forEach(([id, chance], n) => { i[`evol${n + 1}`] = id; i[`evolProb${n + 1}`] = Math.max(1, Math.round(chance) || 1); });
}
export const clothesFile = (equip) => `Character/PetEquip/${String(equip).padStart(8, '0')}.img`;
/** The animations every pet has: without one of these it isn't drawn while it does that. */
export const PET_MUST = ['stand0', 'move', 'jump', 'hang', 'stand1'];
/** What each is, in a few words. The first nine the game plays by itself; the others only as an answer. */
export const PET_POSES = {
  stand0: 'standing', stand1: 'standing, now and then', move: 'walking', jump: 'jumping and falling', hang: 'on your back, on a rope', fly: 'swimming', hungry: 'standing hungry', rest0: 'sitting', rest1: 'lying',
  chat: 'talking', love: 'in love', angry: 'cross', cry: 'crying', eat: 'eating', sleep: 'sleeping', dance: 'dancing', happy: 'happy', alert: 'startled', sit: 'sitting down', nap: 'napping', smile: 'smiling', no: 'saying no', play: 'playing', sulk: 'sulking',
  angry_short: 'cross for a moment', transform: 'changing', warp: 'joining you on a rope',
};
/** The animations offered first for a new one, with what each is made from while it has no pictures of its own. */
export const PET_FROM = { stand1: ['stand0'], move: ['fly', 'stand0'], jump: ['move', 'stand0'], hang: ['stand0'], fly: ['jump', 'move', 'stand0'], hungry: ['cry', 'rest0', 'stand0'], rest0: ['sit', 'stand1', 'stand0'] };
/** The keys of a pet's file that are no animation. */
const NOT_POSES = new Set(['info', 'interact', 'food', 'slang', 'randAction', 'monolog']);
const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v), isCanvas = (v) => isObj(v) && typeof v._canvas === 'string';
export const numbered = (o) => Object.keys(isObj(o) ? o : {}).filter((k) => /^\d+$/.test(k)).sort((a, b) => a - b);
export const petPoses = (t) => Object.keys(t || {}).filter((k) => !NOT_POSES.has(k) && !k.startsWith('_') && isObj(t[k]));
const int = (v, lo, hi, d) => { const n = Math.trunc(Number(v)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : d; };

// ---------------------------------------------------------------- what is kept
const KEY = /^[A-Za-z0-9][A-Za-z0-9_-]{0,39}$/, line = (s) => String(s).slice(0, 200);
/** What is kept of a pet besides its tree, made safe. */
/** The parts of a name tag and of a balloon, and the files the game keeps its own in. */
export const TAG_PARTS = ['w', 'c', 'e'], BALLOON_PARTS = ['nw', 'ne', 'sw', 'se', 'n', 's', 'w', 'e', 'c', 'arrow'], PET_TAGS = 'UI/NameTag.img', PET_BALLOONS = 'UI/ChatBalloon.img';
/** A tag or a balloon of its own, whole, or null. */
const cleanArt = (art, parts) => (isObj(art) && parts.every((k) => isCanvas(art[k])) ? { ...Object.fromEntries(parts.map((k) => [k, art[k]])), clr: Number.isInteger(art.clr) ? art.clr : -16777216 } : null);
export function cleanPet(pet) {
  const p = isObj(pet) ? pet : {}, lines = {}, clothes = {};
  for (const [k, v] of Object.entries(isObj(p.lines) ? p.lines : {}).slice(0, 2000)) {
    if (!KEY.test(k)) continue;
    if (typeof v === 'string' || typeof v === 'number') lines[k] = line(v);
    else if (isObj(v)) lines[k] = Object.fromEntries(Object.entries(v).filter(([n, s]) => KEY.test(n) && typeof s === 'string').slice(0, 200).map(([n, s]) => [n, line(s)]));
  }
  for (const [equip, acts] of Object.entries(isObj(p.clothes) ? p.clothes : {}).slice(0, 300)) {
    if (!/^18\d{5}$/.test(equip) || !isObj(acts)) continue;
    const kept = {};
    for (const [act, frames] of Object.entries(acts)) {
      if (!KEY.test(act) || !isObj(frames)) continue;
      const own = Object.fromEntries(numbered(frames).filter((f) => isCanvas(frames[f])).map((f) => [f, frames[f]]));
      if (Object.keys(own).length) kept[act] = own;
    }
    if (Object.keys(kept).length) clothes[equip] = kept;
  }
  const like = int(p.like, 0, PET_MAX, 0), tag = cleanArt(p.tag, TAG_PARTS), balloon = cleanArt(p.balloon, BALLOON_PARTS);
  return { ...(tag ? { tag } : {}), ...(balloon ? { balloon } : {}), lines, like: isPetId(like) ? like : 0, clothes, food: Array.isArray(p.food) ? [...new Set(p.food.map((n) => int(n, 0, 9999999, 0)).filter((n) => Math.floor(n / 10000) === 524))].slice(0, 200) : null };
}
/**
 * What publishing pet `id` puts into files it shares: [[file, (tree) => void]], each laying its part over the tree
 * given. `dressed`: the equips the game has clothes in for the pet it is like.
 */
export function petParts(id, pet, dressed = [], tree = null) {
  const p = cleanPet(pet), key = String(id), out = [];
  const put = (tree, k, v) => { tree[k] = v; if (Array.isArray(tree._order) && !tree._order.map(String).includes(k)) tree._order.push(k); };
  if (Object.keys(p.lines).length) out.push([PET_WORDS, (tree) => put(tree, key, structuredClone(p.lines))]);
  // its own tag and balloon go by its own number, which its file then names
  for (const [art, file, name] of [[p.tag, PET_TAGS, 'nameTag'], [p.balloon, PET_BALLOONS, 'chatBalloon']]) if (art) {
    out.push([file, (tree) => put((tree.pet ??= {}), key, structuredClone(art))]);
    out.push([`Item/Pet/${String(id).padStart(7, '0')}.img`, (tree) => { (tree.info ??= {})[name] = id; }]);
  }
  const worn = new Set(Object.keys(p.clothes));
  if (p.like && p.like !== id) for (const equip of dressed) if (!worn.has(String(equip))) out.push([clothesFile(equip), (tree) => { if (isObj(tree[p.like]) && !tree[key]) put(tree, key, { _uol: String(p.like) }); }]);   // (one of yours may have it drawn already)
  for (const [equip, acts] of Object.entries(p.clothes)) out.push([clothesFile(equip), (tree) => put(tree, key, structuredClone(acts))]);
  if (id >= PET_OWN && Number(tree?.info?.evol) && Number(tree.info.evolReqItemID) === EVOLVE_ITEM) out.push([PET_QUESTS, (file) => {
    for (const end of ['0', '1']) { const list = file[EVOLVE_QUEST]?.[end]?.pet; if (isObj(list) && !numbered(list).some((k) => Number(list[k]?.id) === id)) put(list, String(numbered(list).reduce((m, k) => Math.max(m, Number(k) + 1), 0)), { id }); }
  }]);
  if (p.food) {
    out.push([PET_FOOD, (tree) => {
      for (const [d, food] of Object.entries(tree)) {
        if (!/^\d{8}$/.test(d) || !isObj(food)) continue;
        const spec = food.spec, eats = numbered(spec).find((k) => Number(spec[k]) === id), wants = p.food.includes(Number(d));
        if (wants && eats === undefined) put(food.spec ??= {}, String(numbered(food.spec).reduce((m, k) => Math.max(m, Number(k) + 1), 0)), id);
        if (!wants && eats !== undefined) {   // (the list closes up: the server reads it from 0 until one is missing)
          const left = numbered(spec).filter((k) => k !== eats).map((k) => spec[k]);
          for (const k of numbered(spec)) delete spec[k];
          left.forEach((v, i) => { spec[i] = v; });
          if (Array.isArray(spec._order)) spec._order = [...spec._order.filter((k) => !/^\d+$/.test(k)), ...left.map((_, i) => String(i))];
        }
      }
    }]);
  }
  return out;
}

// ---------------------------------------------------------------- making one
/** Where a frame's point is: under its feet, in the middle; hanging, below it, so that it is on its owner's back. */
export const petPoint = (pose, w, h) => (pose === 'hang' ? [Math.round(w / 2), h + 16] : [Math.round(w / 2), h]);
/** A frame of a picture ({ w, h, name } of yours, or a _canvas of its own). */
export function petFrame(pose, p, delay = 180) {
  const o = petPoint(pose, p.w, p.h);
  return { origin: o, lt: [-o[0], -o[1]], rb: [p.w - o[0], p.h - o[1]], delay, _w: p.w, _h: p.h, _canvas: p.canvas || `_custom/pets/${p.name}.png` };
}
/** Whether every frame of an animation is a link to another's. */
export const petLink = (t, pose) => {
  let to = null;
  const fs = numbered(t[pose]);
  for (const f of fs) { const m = /^\.\.\/([^/]+)\/(\d+)$/.exec(t[pose][f]?._uol || ''); if (!m || (to && to !== m[1])) return null; to = m[1]; }
  return to;
};
export const hasFrames = (t, pose) => numbered(t?.[pose]).length > 0;
/** The animations of PET_MUST and the game's others that it lacks. */
export const petLacks = (t, all = false) => (all ? ['stand0', ...Object.keys(PET_FROM)] : PET_MUST).filter((p) => !hasFrames(t, p));
/**
 * Gives a pet the animations it lacks, from those it has: each the same as another (so changing that one changes it
 * too), but hanging, which has a point of its own. Gives the names of those it made.
 */
export function fillIn(t) {
  const made = [], first = petPoses(t).find((p) => hasFrames(t, p));
  if (!first) return made;
  const same = (to, from) => {
    const at = petLink(t, from) || from;
    t[to] = Object.fromEntries(numbered(t[at]).map((f) => [f, { _uol: `../${at}/${f}` }]));
    made.push(to);
  };
  if (!hasFrames(t, 'stand0')) same('stand0', first);
  for (const [pose, from] of Object.entries(PET_FROM)) {
    if (hasFrames(t, pose)) continue;
    if (pose !== 'hang') { same(pose, from.find((p) => hasFrames(t, p) && !made.includes(p)) || 'stand0'); continue; }
    const at = petLink(t, 'stand0') || 'stand0', f = t[at][numbered(t[at])[0]];
    if (!isCanvas(f)) continue;
    const { _at, ...rest } = f;
    t.hang = { 0: { ...structuredClone(rest), origin: petPoint('hang', f._w, f._h) } };
    t.hang[0].lt = [-t.hang[0].origin[0], -t.hang[0].origin[1]]; t.hang[0].rb = [f._w - t.hang[0].origin[0], f._h - t.hang[0].origin[1]];
    made.push('hang');
  }
  return made;
}

// ---------------------------------------------------------------- what it answers
/** The lines something it does may say: [text]. `r`: a reaction ({ act, 0: key, 1: key... }). */
export const saidBy = (lines, r) => numbered(r).map((k) => lines[r[k]]).filter((s) => typeof s === 'string');
/** A key for a line nothing uses yet: <base>, or with a number after it. */
export function freshKey(lines, base) { for (let i = 1; ; i++) { const k = `${base}${i}`; if (!Object.hasOwn(lines, k)) return k; } }
/** Every key of `lines` that something of the pet's names. */
function keysUsed(t) {
  const used = new Set();
  const of = (r) => { for (const k of numbered(r)) if (typeof r[k] === 'string') used.add(r[k]); };
  for (const e of Object.values(t.interact || {})) if (isObj(e)) { used.add(e.command); for (const side of ['success', 'fail']) for (const r of Object.values(e[side] || {})) of(r); }
  for (const e of Object.values(t.food || {})) if (isObj(e)) for (const side of ['success', 'fail']) for (const r of Object.values(e[side] || {})) of(r);
  for (const g of [t.slang, t.randAction]) for (const e of Object.values(g || {})) of(e);
  return used;
}
/** Has a reaction say these lines (one at random each time), and no others. */
export function say(rec, r, list, base) {
  const { lines } = rec.pet, was = numbered(r).map((k) => r[k]);
  for (const k of numbered(r)) delete r[k];
  const used = keysUsed(rec.tree);
  for (const k of was) if (!used.has(k)) delete lines[k];
  list.map((s) => String(s).trim()).filter(Boolean).forEach((s, i) => { const k = freshKey(lines, base); lines[k] = s; r[i] = k; });
  if (Array.isArray(r._order)) r._order = ['act', ...numbered(r)].filter((k) => k in r);
}
/** A command's words, any of which gives it. */
export const commandWords = (rec, e) => String(rec.pet.lines[e.command] ?? '').split('|').map((w) => w.trim()).filter(Boolean);
/** A new command: { words, from, to (levels), chance (%), closeness, act, says, failAct, failSays }. Gives its number. */
export function addCommand(rec, c) {
  const t = rec.tree, { lines } = rec.pet, list = (t.interact = isObj(t.interact) ? t.interact : {});
  const n = String(numbered(list).reduce((m, k) => Math.max(m, Number(k) + 1), 0)), key = freshKey(lines, 'c');
  lines[key] = (c.words || []).join('|');
  const e = { command: key, inc: int(c.closeness, -100, 100, 1), prob: int(c.chance, 0, 100, 60), l0: int(c.from, 1, 30, 1), l1: int(c.to, 1, 30, 30), success: { 0: { act: c.act || 'stand1' } }, fail: { 0: { act: c.failAct || 'stand0' } } };
  list[n] = e;
  if (Array.isArray(list._order)) list._order.push(n);
  say(rec, e.success[0], c.says || [], `${key}_s`); say(rec, e.fail[0], c.failSays || [], `${key}_f`);
  return n;
}
export function removeCommand(rec, n) {
  const e = rec.tree.interact?.[n];
  if (!e) return;
  for (const side of ['success', 'fail']) for (const r of Object.values(e[side] || {})) if (isObj(r)) say(rec, r, [], 'x');
  delete rec.tree.interact[n];
  if (Array.isArray(rec.tree.interact._order)) rec.tree.interact._order = rec.tree.interact._order.filter((k) => String(k) !== String(n));
  if (!keysUsed(rec.tree).has(e.command)) delete rec.pet.lines[e.command];
}
/** The first of these animations it has pictures of, else one it surely has. */
export const poseOf = (t, ...list) => list.find((p) => hasFrames(t, p)) || 'stand1';
/** Has a pet with no answers of its own obey a few commands and answer being fed, to start from. */
export function giveManners(rec) {
  const t = rec.tree, p = (...l) => poseOf(t, ...l);
  if (!numbered(t.interact).length) {
    addCommand(rec, { words: ['sit'], chance: 60, act: p('sit', 'rest0'), says: ['Like this?', 'Sitting!'], failSays: ['Not now.'] });
    addCommand(rec, { words: ['hello', 'hi'], chance: 80, act: p('chat', 'happy'), says: ['Hello!', 'Hi there!'], failSays: ['...'] });
    addCommand(rec, { words: ['good', 'good pet'], chance: 70, act: p('love', 'happy', 'smile'), says: ['Hehe.', 'You are kind!'], failSays: ['Hm?'] });
    addCommand(rec, { words: ['bad', 'no'], chance: 70, act: p('cry', 'sulk', 'angry'), says: ['Sorry...'], failAct: p('angry', 'no'), failSays: ['It wasn’t me!'] });
    addCommand(rec, { words: ['i love you', 'iloveyou'], from: 5, chance: 60, closeness: 2, act: p('love', 'happy'), says: ['I love you too!'], failSays: ['Oh!'] });
    addCommand(rec, { words: ['dance'], from: 10, chance: 50, closeness: 2, act: p('dance', 'play', 'happy', 'love'), says: ['Watch me!'], failSays: ['I forgot how.'] });
  }
  if (!numbered(t.food).length) {
    const e = { l0: 1, l1: 30, success: { 0: { act: p('eat', 'love', 'happy') } }, fail: { 0: { act: p('no', 'angry', 'cry') } } };
    t.food = { 0: e };
    say(rec, e.success[0], ['Yum!', 'Tasty!'], 'f1_s'); say(rec, e.fail[0], ['I’m full.'], 'f1_f');
  }
}
/** The lines it says when something happens, by key: with the auto-speaking skill only. */
export const PET_EVENTS = { e_levelup: 'You go up a level', e_prelevelup: 'You are close to a level', e_rest: 'You have been standing about', e_HPAlert: 'Your HP is low', e_NOHPPotion: 'Its HP potions have run out', e_NOMPPotion: 'Its MP potions have run out' };
/** What the game looks for its own lines under (every half hour, one of them). */
export const PET_MONOLOG = 'autoSpekaing';

/** What is wrong with a pet, or still missing, as lines to show; `stop`: what would leave it broken in the game. */
export function petProblems(rec) {
  const t = rec.tree || {}, i = t.info || {}, stop = [], note = [];
  const lacks = petLacks(t);
  if (lacks.length) stop.push(`It has no pictures for ${lacks.map((p) => `${p} (${PET_POSES[p]})`).join(', ')}. Fill in what is missing makes them from those it has.`);
  if (!isCanvas(i.icon)) stop.push('It has no icon: nothing of it shows in the inventory or the shop.');
  if (!String(rec.words?.name || '').trim()) stop.push('It has no name.');
  else if (rec.words.name.trim().length > 13) note.push(`A pet’s name has room for 13 letters: over its head it is “${rec.words.name.trim().slice(0, 13).trim()}”.`);
  for (const p of petPoses(t)) if (!numbered(t[p]).length) stop.push(`${p} has no frames.`);
  for (const [n, e] of Object.entries(isObj(t.interact) ? t.interact : {})) {
    if (!/^\d+$/.test(n) || !isObj(e)) continue;
    const words = commandWords(rec, e);
    if (!words.length) note.push(`Command ${Number(n) + 1} has no words, so nobody can give it.`);
    for (const side of ['success', 'fail']) for (const r of Object.values(e[side] || {})) if (r?.act && !hasFrames(t, r.act)) note.push(`“${words[0] || n}” has it do ${r.act}, which it has no pictures for.`);
  }
  if (!numbered(t.interact).length) note.push('It obeys no commands.');
  if (!numbered(t.food).length) note.push('It answers nothing when it is fed.');
  const e = evolving(t);
  if (e.way && !e.into.length) stop.push('It is to evolve, but not into anything yet.');
  if (e.into.some(([id]) => id === rec.id)) stop.push('It evolves into itself.');
  if (!Number(i.cash)) note.push('It is no Cash item (cash), as every pet of the game is.');
  return { stop, note };
}
