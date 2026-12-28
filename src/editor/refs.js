/**
 * What a record names besides itself: the NPCs on a map, the items a monster drops, the quest before a quest, the
 * pictures of yours anything is drawn with... Exporting follows these to take everything along (pack.js); importing
 * uses them to say what is missing, to take that out, and to point at a thing where it is here.
 *
 * refs(kind, rec) lists them: { key ("npc:9999100"), kind, id, set(id) (names another one in its place), and either
 * fix (what taking it out would be, in words) with remove() (does it), or soft (it is only spoken of: never missing) }.
 * Beside the editor's kinds there are: picture ("maps/Palm"), bgm ("BgmCustom/Theme"), reactor, and the art sets obj,
 * tile and back. After remove(), list them again before set(): a numbered list closes up (tidy()).
 */
import { classOf, isMadeJob } from './made.js';
export const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
export const DIR_OF = { map: 'maps', npc: 'npcs', equip: 'equips', item: 'items', mob: 'mobs', job: 'jobs', skill: 'skills' };
const LAYERS = ['0', '1', '2', '3', '4', '5', '6', '7'], NOWHERE = 999999999;
const PIC = /^_custom\/(maps|npcs|equips|items|mobs|jobs|skills)\/([A-Za-z0-9][A-Za-z0-9_-]{0,39})\.png$/;
export const itemKind = (id) => (id >= 1000000 && id < 2000000 ? 'equip' : 'item');
/** An id written the way it was: a string padded as it was, or a number. */
const sameForm = (was, id) => (typeof was === 'string' ? String(id).padStart(was.length, '0') : id);
const numOf = (v) => ((typeof v === 'number' && Number.isInteger(v)) || (typeof v === 'string' && /^\d{1,10}$/.test(v)) ? Number(v) : null);
const entries = (o) => (isObj(o) ? Object.entries(o).filter(([k]) => !k.startsWith('_')) : []);

/** Every picture in a tree: [{ node, parent, key }]. */
export function canvases(tree) {
  const out = [];
  const walk = (o) => { for (const [k, v] of Object.entries(o)) if (v && typeof v === 'object') { if (typeof v._canvas === 'string') out.push({ node: v, parent: o, key: k }); walk(v); } };
  if (isObj(tree)) walk(tree);
  return out;
}

/** The codes in what is said that name something: #t2000000#, #p1012100#... and #a301501# (a quest and one of its monsters). */
const CODES = /#([tzivcopmyuRa])(\d{1,10})(:?)#/g;
const CODE_KIND = { o: 'mob', p: 'npc', m: 'map', y: 'quest', u: 'quest', R: 'quest', a: 'quest' };
const codeOf = (c, digits) => { const id = Number(c === 'a' ? digits.slice(0, -1) : digits); return { kind: CODE_KIND[c] || itemKind(id), id }; };
/** Every text of a record, each put through fn (which gives it back, changed or not). */
function texts(kind, rec, fn) {
  const walk = (o) => { for (const [k, v] of Object.entries(o)) { if (typeof v === 'string') { if (v.includes('#')) o[k] = fn(v); } else if (v && typeof v === 'object') walk(v); } };
  if (kind === 'quest' && isObj(rec.tree)) walk(rec.tree);
  if (kind === 'npc' && isObj(rec.dialogue)) for (const n of rec.dialogue.nodes || []) if (isObj(n?.data)) walk(n.data);
}

/** Takes a box out of a dialogue: what led to it leads to what came after it (after a check: its "no"). */
function cutNode(dialogue, node) {
  const id = String(node.id), out = node.type === 'check' ? 'no' : 'next';
  const after = dialogue.wires.find((w) => String(w.from?.[0]) === id && w.from?.[1] === out)?.to;
  dialogue.nodes = dialogue.nodes.filter((n) => n !== node);
  dialogue.wires = dialogue.wires.filter((w) => String(w.from?.[0]) !== id)
    .flatMap((w) => (String(w.to?.[0]) !== id ? [w] : after && String(after[0]) !== id ? [{ ...w, to: after }] : []));
}

export function refs(kind, rec) {
  const out = [], tree = isObj(rec.tree) ? rec.tree : {}, holes = new Set();
  const add = (k, id, set, fix, remove) => { if (id !== null && id !== undefined && id !== '') out.push({ key: `${k}:${id}`, kind: k, id, set, fix, remove }); };
  /** A value `key` of `o` that is a number of kind `k` (or of whichever of items and equips it is). */
  const val = (o, key, k, fix, remove = () => { delete o[key]; }) => {
    const id = isObj(o) ? numOf(o[key]) : null;
    if (id === null || id === 0) return;
    add(k === 'item' ? itemKind(id) : k, id, (n) => { o[key] = sameForm(o[key], n); }, fix, remove);
  };
  /** A numbered list: of numbers, or of things with one at `at`. Taking one out closes the list up. */
  const listOf = (list, at, k, fix) => {
    for (const [key, v] of entries(list)) {
      const gone = () => { delete list[key]; holes.add(list); };
      if (at === null) val(list, key, k, fix, gone); else if (isObj(v)) val(v, at, k, fix, gone);
    }
  };
  const info = isObj(tree.info) ? tree.info : {};

  if (kind === 'map') {
    for (const [key, l] of entries(tree.life)) if (isObj(l) && (l.type === 'n' || l.type === 'm')) val(l, 'id', l.type === 'n' ? 'npc' : 'mob', 'Delete it from the map', () => { delete tree.life[key]; });
    for (const [key, r] of entries(tree.reactor)) if (isObj(r)) val(r, 'id', 'reactor', 'Delete it from the map', () => { delete tree.reactor[key]; });
    for (const [key, p] of entries(tree.portal)) if (isObj(p) && numOf(p.tm) !== NOWHERE) val(p, 'tm', 'map', 'Delete the portals that lead to it', () => { delete tree.portal[key]; });
    if (numOf(info.returnMap) !== NOWHERE) val(info, 'returnMap', 'map', 'Return to this map itself instead', () => { info.returnMap = rec.id; });
    if (numOf(info.forcedReturn) !== NOWHERE) val(info, 'forcedReturn', 'map', 'Send nobody there', () => { info.forcedReturn = NOWHERE; });
    val(info, 'link', 'map', null, null);
    val(info, 'protectItem', 'item', 'Take it off the map’s settings');
    if (isObj(info.timeMob)) val(info.timeMob, 'id', 'mob', 'Take it off the map’s settings', () => { delete info.timeMob; });
    listOf(info.allowedItem, null, 'item', 'Take it off the map’s settings');
    for (const e of entries(tree.mobMassacre?.countEffect)) val(e[1], 'buff', 'item', 'Take it off the map’s settings');
    if (typeof info.bgm === 'string' && info.bgm.includes('/')) add('bgm', info.bgm, (v) => { info.bgm = v; }, 'Leave the map without music', () => { info.bgm = ''; });
    for (const l of LAYERS) {
      const layer = tree[l];
      if (!isObj(layer)) continue;
      for (const [key, o] of entries(layer.obj)) {
        if (!isObj(o) || typeof o.oS !== 'string') continue;
        const gone = () => { delete layer.obj[key]; };
        if (o.oS === 'custom' && o.l0 === 'pictures') add('picture', `maps/${o.l1}`, (v) => { o.l1 = v.slice(5); }, 'Delete it from the map', gone);
        else add('obj', o.oS, (v) => { o.oS = v; }, 'Delete its objects from the map', gone);
        for (const q of entries(o.quest)) { const id = numOf(q[0]); if (id) add('quest', id, (n) => { const v = o.quest[q[0]]; delete o.quest[q[0]]; o.quest[n] = v; }, 'Take it off the map’s objects', () => { delete o.quest[q[0]]; }); }
      }
      if (layer.info?.tS === 'custom') {
        for (const [key, t] of entries(layer.tile)) if (isObj(t)) add('picture', `maps/${t.u}`, (v) => { t.u = v.slice(5); }, 'Delete it from the map', () => { delete layer.tile[key]; });
      } else if (typeof layer.info?.tS === 'string' && entries(layer.tile).length) add('tile', layer.info.tS, (v) => { layer.info.tS = v; }, 'Delete its tiles from the map', () => { layer.tile = {}; delete layer.info.tS; });
    }
    for (const [key, b] of entries(tree.back)) {
      if (!isObj(b) || typeof b.bS !== 'string' || !b.bS) continue;
      const gone = () => { delete tree.back[key]; };
      if (b.bS === 'custom') add('picture', `maps/${b._pic ?? `background ${b.no}`}`, (v) => { b._pic = v.slice(5); }, 'Delete it from the map', gone);
      else add('back', b.bS, (v) => { b.bS = v; }, 'Delete its backgrounds from the map', gone);
    }
  }
  if (kind === 'mob') {
    val(info, 'link', 'mob', null, null);
    listOf(info.revive, null, 'mob', 'Don’t turn into it');
    val(info, 'buff', 'item', 'Give no effect when it dies');
    listOf(info.loseItem, 'id', 'item', 'Take it off the monster');
    for (const [, b] of entries(info.ban?.banMap)) val(b, 'field', 'map', 'Send nobody there', () => { delete info.ban; });
    for (const d of rec.drops || []) {
      val(d, 'item', 'item', 'Take it out of its drops', () => { rec.drops = rec.drops.filter((x) => x !== d); });
      val(d, 'quest', 'quest', 'Take what drops for it out of its drops', () => { rec.drops = rec.drops.filter((x) => x !== d); });
    }
  }
  if (kind === 'npc') {
    val(info, 'link', 'npc', null, null);
    for (const side of ['sells', 'buys']) for (const e of rec.shop?.[side] || []) val(e, 'item', 'item', 'Take it out of its shop', () => { rec.shop[side] = rec.shop[side].filter((x) => x !== e); });
    const of = { item: 'item', canHold: 'item', warp: 'map', questStarted: 'quest', questDone: 'quest', startQuest: 'quest', completeQuest: 'quest' };
    for (const n of rec.dialogue?.nodes || []) if (of[n?.data?.what] && (n.type === 'check' || n.type === 'act')) val(n.data, 'id', of[n.data.what], 'Take the box that uses it out of its dialogue', () => cutNode(rec.dialogue, n));
  }
  if (kind === 'item') {
    const spec = isObj(tree.spec) ? tree.spec : {}, off = 'Take it off the item';
    listOf(tree.mob, 'id', 'mob', 'Don’t summon it');
    listOf(tree.reward, 'item', 'item', 'Take it out of what is in it');
    listOf(tree.req, null, 'item', off);
    for (const [, c] of entries(info.consumeItem)) val(c, '0', 'item', off, () => { delete info.consumeItem; });
    val(info, 'mob', 'mob', off); val(info, 'npc', 'npc', off); val(info, 'create', 'item', off); val(info, 'stateChangeItem', 'item', off); val(info, 'questId', 'quest', off);
    if (isObj(info.replace)) val(info.replace, 'itemid', 'item', off, () => { delete info.replace; });
    if (numOf(spec.moveTo) !== NOWHERE) val(spec, 'moveTo', 'map', off);
    val(spec, 'npc', 'npc', off); val(spec, 'itemCode', 'item', off);
  }
  if (kind === 'quest') {
    const off = 'Take it out of the quest';
    for (const step of ['0', '1']) {
      const c = tree.Check?.[step], a = tree.Act?.[step];
      for (const o of [c, a]) {
        if (!isObj(o)) continue;
        val(o, 'npc', 'npc', off);
        listOf(o.item, 'id', 'item', off); listOf(o.quest, 'id', 'quest', off); listOf(o.fieldEnter, null, 'map', off); listOf(o.pet, 'id', 'item', off);
      }
      if (isObj(c)) {
        listOf(c.mob, 'id', 'mob', off); listOf(c.mbcard, 'id', 'item', off);
        listOf(c.equipAllNeed, null, 'item', off); listOf(c.equipSelectNeed, null, 'item', off);
        val(c, 'buff', 'item', off); val(c, 'exceptbuff', 'item', off);
      }
      if (isObj(a)) { val(a, 'nextQuest', 'quest', off); val(a, 'buffItemID', 'item', off); listOf(a.map, null, 'map', off); }
    }
    val(tree.QuestInfo, 'viewMedalItem', 'item', off);
  }
  /** A job's number that is one of a class of yours: it names the class. */
  const madeJob = (list, key, fix) => {
    const v = numOf(list[key]);
    if (isMadeJob(v)) add('job', classOf(v), (n) => { list[key] = n + (v - classOf(v)); }, fix, () => { delete list[key]; holes.add(list); });
  };
  if (kind === 'quest') for (const step of ['0', '1']) for (const [key] of entries(tree.Check?.[step]?.job)) madeJob(tree.Check[step].job, key, 'Don’t ask for that job');
  if (kind === 'job') for (const [, j] of entries(tree.jobs)) if (isObj(j)) listOf(j.quests, null, 'quest', 'Take it out of the questline');
  if (kind === 'gjob') listOf(tree.quests, null, 'quest', 'Take it out of the questline');
  if (kind === 'skill' || kind === 'gskill') {
    for (const [key] of entries(info.jobs)) madeJob(info.jobs, key, 'Don’t give it to that class');
    for (const [key, n] of entries(info.needs)) if (isObj(n)) val(n, 'skill', 'skill', 'Don’t need it first', () => { delete info.needs[key]; holes.add(info.needs); });
    listOf(tree.own?.ammo, null, 'item', 'Don’t let the skill use it');
    for (const which of ['use', 'hit']) { const s = tree.own?.sound?.[which]; if (typeof s === 'string' && s.startsWith('BgmCustom/')) add('bgm', s, (v) => { tree.own.sound[which] = v; }, 'Leave it without that sound', () => { delete tree.own.sound[which]; }); }
  }
  // what it is drawn with that is yours, and (with a draft) the pictures turned ones were made from
  for (const { node, parent, key } of canvases(tree)) {
    const m = PIC.exec(node._canvas);
    if (m) add('picture', `${m[1]}/${m[2]}`, (v) => { node._canvas = `_custom/${v}.png`; }, 'Take it out of its looks', () => { delete parent[key]; holes.add(parent); });
  }
  if (isObj(rec.layout?.pics)) for (const p of Object.values(rec.layout.pics)) {
    const m = PIC.exec(isObj(p) ? p.from : '');
    if (m) out.push({ key: `picture:${m[1]}/${m[2]}`, kind: 'picture', id: `${m[1]}/${m[2]}`, soft: true, set: (v) => { p.from = `_custom/${v}.png`; } });
  }
  // what is only spoken of
  texts(kind, rec, (s) => { for (const m of s.matchAll(CODES)) { const { kind: k, id } = codeOf(m[1], m[2]); if (id) out.push({ key: `${k}:${id}`, kind: k, id, soft: true, set() {} }); } return s; });
  out.tidy = () => { for (const l of holes) closeUp(l); holes.clear(); };
  return out;
}
/** A numbered list with gaps, numbered again without (one that isn't all numbers is left as it is). */
function closeUp(list) {
  const keys = Object.keys(list).filter((k) => !k.startsWith('_'));
  if (keys.length && keys.every((k) => /^\d+$/.test(k))) {
    const vals = keys.map(Number).sort((a, b) => a - b).map((k) => list[k]);
    for (const k of keys) delete list[k];
    vals.forEach((v, i) => { list[i] = v; });
  }
  if (Array.isArray(list._order)) list._order = list._order.filter((k) => k in list);
}

/** Everything a record names put through to(kind, id), which gives what it is called now (or the same). */
export function renumber(kind, rec, to) {
  for (const r of refs(kind, rec)) { const n = to(r.kind, r.id); if (n !== r.id) r.set(n); }
  texts(kind, rec, (s) => s.replace(CODES, (all, c, digits, colon) => {
    const { kind: k, id } = codeOf(c, digits), n = to(k, id);
    return n === id ? all : `#${c}${String(n).padStart(c === 'a' ? 0 : digits.length, '0')}${c === 'a' ? digits.slice(-1) : ''}${colon}#`;
  }));
  const pics = rec.layout?.pics;
  if (isObj(pics)) for (const name of Object.keys(pics)) { const was = `${DIR_OF[kind]}/${name}`, n = to('picture', was); if (n !== was) { pics[n.slice(n.indexOf('/') + 1)] = pics[name]; delete pics[name]; } }
}
