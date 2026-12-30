/** Pets: made from one picture or a copy, with what they obey, say, eat, wear and turn into. */
import { trimmed } from '../../src/editor/effects.js';
import { FIRST_MOVES, boxed, iconsOf, movesOf } from '../../src/editor/petmake.js';
import { EVOLVE_MOST, PET_EVENTS, PET_MONOLOG, PET_POSES, addCommand, evolving, fillIn, giveManners, commandWords, hasFrames, numbered, petPoses, poseOf, removeCommand, say, setEvolving } from '../../src/editor/pets.js';
import { str, int, bool, one, arr, obj, ref, api, wrong, idOf, open, save, called, nameOf, numberFor, slug, RESTART } from '../kit.mjs';
import { SOURCE, RECOLOUR, make, keep, recoloured } from '../pics.mjs';
import { ANIMATION, animation, kept } from './art.mjs';
import { pictureOf, poseFrames, strip } from '../draw.mjs';
import { publish, problemsOf } from './general.mjs';

const folderOf = (name) => slug(name, 30).replace(/_/g, ' ');
const COMMAND = obj({
  words: arr(str(), 'What its owner says: any of these', { minItems: 1, maxItems: 12 }), does: str('The animation it answers with'), says: arr(str(), 'Its lines, one at random'), refuses_with: str('The animation when it doesn’t obey'), refuses_saying: arr(str(), 'Its lines then'),
  chance: int('How often it obeys, in percent (60)', { minimum: 0, maximum: 100 }), closeness: int('The closeness it gives (1)', { minimum: -100, maximum: 100 }), from_level: int('From its level (1)', { minimum: 1, maximum: 30 }), to_level: int('To its level (30)', { minimum: 1, maximum: 30 }),
}, ['words'], 'A command');

export default [
  {
    name: 'make_pet', title: 'Make a pet', idempotent: false,
    description: 'Makes a pet of the person’s own, or changes one (give its id). One picture of it, facing left, is enough: it is made to breathe, waddle, jump and hang on a back, its icon with it, and animations it lacks are filled in. Or start from a copy of any pet (like). Then give it commands, lines and animations of its own. Sell it with edit_shop, or have a monster drop it, a quest give it or an NPC sell it by its number.',
    input: obj({
      id: int('The pet to change. Left out: a new one'), name: str('Its name'), description: str('What it says when pointed at'), picture: SOURCE, height: int('How tall it is made, in pixels (40; a character is about 65)', { minimum: 10, maximum: 400 }), like: ref('Or: a copy of this pet, which wears the same clothes'), recolour: RECOLOUR, icon: SOURCE,
      animations: arr(obj({ name: str(`Which: ${Object.entries(PET_POSES).slice(0, 9).map(([k, v]) => `${k} (${v})`).join(', ')}; or another for a command, as ${Object.keys(PET_POSES).slice(9).join(', ')}`), animation: ANIMATION }, ['name', 'animation']), 'Animations of its own, facing left'),
      days: int('How many days it lives before it is a doll (90)', { minimum: 1, maximum: 9999 }), hungry: int('How fast it gets hungry: 0 never, 1 slowly, 2 as most, up to 6', { minimum: 0, maximum: 6 }),
      commands: arr(COMMAND, 'What it obeys, in place of what it obeyed'), fed: arr(str(), 'What it says when it eats'), full: arr(str(), 'What it says when it doesn’t want to'),
      says: obj(Object.fromEntries([...Object.entries(PET_EVENTS).map(([k, v]) => [k, str(v)]), ['now_and_then', arr(str(), 'Of itself, once in half an hour')]]), [], 'What it says by itself, for an owner with the auto-speaking item'),
      evolves: obj({ how: one(['egg', 'rock', 'no'], 'egg: hatches when it is called out; rock: at Garnox with a Rock of Evolution, as the game’s dragons'), level: int('For rock: from its level (15)', { minimum: 15, maximum: 30 }), into: arr(obj({ pet: ref('Which pet'), share: int('How likely, next to the others', { minimum: 1 }) }, ['pet']), 'Into one of these', { maxItems: EVOLVE_MOST }) }, ['how'], 'What it turns into'),
      publish: bool('Put it in the game too'),
    }),
    async run(x, a) {
      let rec = x.id === undefined ? null : await open('pet', x.id).catch(() => null);
      const fresh = !rec;
      if (rec?.state?.assets) wrong('That is one of the game’s pets, which stay as they are: make one of your own with like.');
      if (fresh) {
        if (!x.name) wrong('Give it a name.');
        if (!x.picture && x.like === undefined && !x.animations) wrong('Give a picture of it, or like: a pet to start from.');
        rec = { id: await numberFor('pet', x.id), kind: 'pet', tree: { info: { cash: 1, hungry: 2, life: 90 } }, words: { name: x.name, desc: '', descD: '' }, pet: { lines: {}, like: 0, clothes: {}, food: [] }, layout: {} };
        if (x.like !== undefined) {
          const n = await idOf('pet', x.like, a), b = await open('pet', n);
          Object.assign(rec, { tree: structuredClone(b.tree), words: { ...b.words, name: x.name }, pet: { ...structuredClone(b.pet), like: b.state?.assets ? n : b.pet.like, food: b.pet.food || [] } });
          setEvolving(rec.tree, { way: '' });
        }
      }
      const t = rec.tree, i = (t.info ??= {}), name = x.name || nameOf('pet', rec), folder = folderOf(name);
      rec.words = { ...rec.words, name, ...(x.description === undefined ? {} : { desc: x.description }) };
      const icons = async (canvas) => { const { icon, doll, origin } = iconsOf(canvas); for (const [k, c] of [['icon', icon], ['iconD', doll]]) { i[k] = { origin, ...(await keep(c, 'pet', `${slug(name, 24)}_${k}`, { folder })).node }; i[k.replace('icon', 'iconRaw')] = structuredClone(i[k]); } };
      if (x.picture) {
        const cut = trimmed([await make(x.picture, { kind: 'pet', answer: a })]).list[0], size = (x.height || 40) / cut.height;
        await icons(cut);
        for (const pose of FIRST_MOVES) { t[pose] = await kept(movesOf(cut, pose, size), 'pet', `${slug(name, 20)}_${pose}`, folder); Object.values(t[pose]).forEach(boxed); }
      }
      for (const y of x.animations || []) {
        if (!/^[A-Za-z][A-Za-z0-9_]{0,30}$/.test(y.name) || ['info', 'interact', 'food', 'slang', 'randAction', 'monolog', 'constructor', 'prototype'].includes(y.name)) wrong(`“${y.name}” can’t be an animation’s name.`);
        const list = await animation(y.animation, 'feet', 'pet', a);
        if (y.name === 'hang') for (const f of list) f.origin = [f.origin[0], f.origin[1] + 16];
        t[y.name] = await kept(list, 'pet', `${slug(name, 20)}_${y.name}`, folder); Object.values(t[y.name]).forEach(boxed);
        if (!i.icon && !x.icon) await icons(list[0].canvas);
      }
      if (x.icon) await icons(await make(x.icon, { kind: 'pet', answer: a }));
      if (x.recolour) {
        const seen = new Map();
        const each = async (o) => { if (typeof o._canvas === 'string') { if (!seen.has(o._canvas)) { const c = await pictureOf(o, 'Item'); seen.set(o._canvas, c ? (await keep(recoloured(c, x.recolour), 'pet', `${slug(name, 24)}_c${seen.size}`, { folder })).node._canvas : o._canvas); } o._canvas = seen.get(o._canvas); delete o._hash; } else for (const v of Object.values(o)) if (v && typeof v === 'object' && !Array.isArray(v)) await each(v); };
        for (const k of ['icon', 'iconRaw', ...petPoses(t)]) if (t[k] || i[k]) await each(t[k] || i[k]);
      }
      const filled = fillIn(t);
      if (filled.length && (fresh || x.animations)) a.line(`Made from its others, for now: ${filled.join(', ')}.`);
      if (x.days) i.life = x.days;
      if (x.hungry !== undefined) i.hungry = x.hungry;
      if (x.commands) {
        for (const n of numbered(t.interact)) removeCommand(rec, n);
        for (const c of x.commands) {
          for (const p of [c.does, c.refuses_with]) if (p && !hasFrames(t, p)) wrong(`It has no animation “${p}”. It has ${petPoses(t).join(', ')}.`);
          addCommand(rec, { words: c.words, act: c.does || poseOf(t, 'love', 'happy'), says: c.says, failAct: c.refuses_with, failSays: c.refuses_saying, chance: c.chance, closeness: c.closeness, from: c.from_level, to: c.to_level });
        }
      }
      if (fresh) giveManners(rec);
      if (x.fed || x.full) for (const n of numbered(t.food)) for (const [side, list] of [['success', x.fed], ['fail', x.full]]) if (list && t.food[n][side]?.[0]) say(rec, t.food[n][side][0], list, `f${Number(n) + 1}_${side[0]}`);
      for (const [k, v] of Object.entries(x.says || {})) if (k === 'now_and_then') rec.pet.lines[PET_MONOLOG] = Object.fromEntries(v.map((s, n) => [n, s])); else rec.pet.lines[k] = v;
      if (x.evolves) {
        const into = [];
        for (const e of x.evolves.into || []) into.push([await idOf('pet', e.pet, a), e.share || 1]);
        if (x.evolves.how !== 'no' && !into.length) wrong('Say what it turns into: into.');
        setEvolving(t, { way: x.evolves.how === 'no' ? '' : x.evolves.how, level: x.evolves.level || evolving(t).level, into });
      }
      await save(rec);
      const say2 = called('pet', rec.id, name);
      a.did(`${fresh ? 'made' : 'changed'} ${say2}`).line(`${fresh ? 'Made' : 'Changed'} ${say2}, a draft. It obeys: ${numbered(t.interact).map((n) => commandWords(rec, t.interact[n])[0]).filter(Boolean).join(', ') || 'nothing'}.`);
      for (const p of ['stand0', 'move', ...(x.animations || []).map((y) => y.name)].filter((p, n, l) => l.indexOf(p) === n && hasFrames(t, p)).slice(0, 5)) { const f = await poseFrames('pet', t, p); a.show(strip(f.list), `${p}:`); }
      for (const b of await problemsOf('pet', rec)) a.note(b);
      if (x.publish) { const p = await publish('pet', rec.id, a); if (p.length) a.line(`Published: ${p.join(', ')}. ${RESTART}`); }
    },
  },
];
