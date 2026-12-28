/**
 * The boards of the game's own skills and jobs, on the Skills and Jobs tabs beside those of your own (classes.js): a
 * skill's levels as the game keeps them, its animations, icon and sounds; a job's name, icon and skills, and a questline
 * of yours that makes you it. Only what is published of them goes to the customs folder; the assets stay as they are.
 */
import { h, toast, pickFromList, openOnTab, pictureUrl } from './ui.js';
import { api } from './api.js';
import { loadCanvas } from './picedit.js';
import { makeAnimation, iconsFrom, letterIcon, keepIcons } from './effects.js';
import { framesOf, standing } from './skillview.js';
import { questline, soundRow, standStill, castAgain, hitsAfter, pickGameSkill, problemList, newSkillRecord, keepDraft, changeJobs } from './classes.js';
import { TIER, TYPES, LOOKS, WEAPONS, ELEMENTS, ACTIONS, MOST_GAME_LEVELS, MOVE_AFTER, gameLooks, atPath, putAt, gameBook, gameJobName, beforeGame, gameTier, gameSkillProblems, gameQuests, topOf, listed, numbered } from './made.js';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
const isPic = (v) => typeof v?._canvas === 'string';
/** What the values of a level are. x, y and z are the skill's own: what each level says tells which is which. */
const VALUES = {
  mpCon: 'MP it costs', hpCon: 'HP it costs', moneyCon: 'Mesos it costs', itemCon: 'Item it uses up', itemConNo: 'How many of the item', itemConsume: 'Item it needs', bulletCount: 'Shots at once', bulletConsume: 'Shots it uses up',
  damage: 'Damage (%)', fixdamage: 'Damage, exactly', attackCount: 'Hits on each', mobCount: 'Targets', mad: 'Magic power', mastery: 'Mastery', criticalDamage: 'Critical damage (%)', prop: 'Chance (%)', time: 'Lasts (seconds)', cooltime: 'Cooldown (seconds)', range: 'How far',
  pad: 'Weapon attack', pdd: 'Weapon defense', mdd: 'Magic defense', acc: 'Accuracy', eva: 'Avoidability', speed: 'Speed', jump: 'Jump', hp: 'HP', mp: 'MP', str: 'STR', morph: 'Turns you into', x: 'x (its own value)', y: 'y (its own value)', z: 'z (its own value)',
};
const HIDE = new Set(['hs', 'action', 'dateExpire']);
const BOX = [['In front', 'lt', 0, -1], ['Up', 'lt', 1, -1], ['Behind', 'rb', 0, 1], ['Down', 'rb', 1, 1]];
/** `text` with the number `was` as `now`, when it is there once. */
const reworded = (text, was, now) => { const re = new RegExp(`(?<![\\d.])${Math.abs(was)}(?![\\d.])`, 'g'), hits = String(text || '').match(re); return hits?.length === 1 ? text.replace(re, String(Math.abs(now))) : text; };

// ---------------------------------------------------------------- a skill of the game's
export function gameSkillSpec(c) {
  const { rec } = c, t = rec.tree;
  t.level ??= {}; rec.words ??= {};
  const looks = () => gameLooks(t), again = () => { c.touch(); c.showBoard(); c.side(); }, job = gameBook(rec.id), folder = () => rec.words.name?.trim() || `Skill ${rec.id}`;
  const keys = () => { const out = new Set(); for (let i = 1; i <= topOf(t); i++) for (const [k, v] of Object.entries(t.level[i])) if (typeof v === 'number' && !HIDE.has(k)) out.add(k); const order = Object.keys(VALUES); return [...out].sort((a, b) => (order.indexOf(a) + 1 || 99) - (order.indexOf(b) + 1 || 99)); };
  const says = (i) => String(rec.words[`h${i}`] || '');
  const types = {
    skill: { label: 'Skill', color: '#2a78d6', outs: () => [['icon', 'icon'], ['how', 'how it works'], ['levels', 'levels'], ...(looks().length ? [['looks', 'looks']] : []), ['sounds', 'sounds'], ['job', 'who has it']].map(([name, label]) => ({ name, label, kind: 'x' })), body: () => h('span', null, rec.words.name || '(no name)') },
    icon: { label: 'Icon', color: '#d97706', ins: [{ name: 'in', accepts: ['x'] }], body: () => (isPic(t.icon) ? h('img', { alt: '', class: 'nb-icon', src: c.picSrc(t.icon) }) : h('span', { class: 'bad-text' }, 'none')) },
    how: { label: 'How it works', color: '#7a5af5', ins: [{ name: 'in', accepts: ['x'] }], body: () => h('span', null, [t.action?.[0] ? ACTIONS[t.action[0]] || t.action[0] : 'no motion', ELEMENTS[t.elemAttr] && t.elemAttr ? ELEMENTS[t.elemAttr] : null, t.poseTime ? `still for ${t.poseTime / 1000} s` : null, t.castAgain ? `again after ${t.castAgain} ms` : null, t.hitTime !== undefined ? `hits after ${t.hitTime / 1000} s` : null, MOVE_AFTER[t.moveAfter] ? `free to move ${MOVE_AFTER[t.moveAfter]}` : null, t.invisible ? 'hidden until learned' : null].filter(Boolean).join(', ')) },
    levels: { label: 'Levels', color: '#dc2626', ins: [{ name: 'in', accepts: ['x'] }], body: () => { const n = topOf(t); return n ? [h('span', null, plural(n, 'level')), says(n) ? h('span', { class: 'nb-text' }, `${n}: ${says(n)}`) : null] : h('span', { class: 'bad-text' }, 'none'); } },
    looks: { label: 'Looks', color: '#0891b2', ins: [{ name: 'in', accepts: ['x'] }], outs: () => looks().map((l) => ({ name: l.path, label: l.path, kind: 'x' })), body: () => h('span', { class: 'muted' }, plural(looks().length, 'animation')) },
    slot: { label: 'Animation', color: '#0e7490', ins: [{ name: 'in', accepts: ['x'] }], body: (n) => c.thumbs(c.flat(), n.data.slot, 'skill', 6) },
    sounds: { label: 'Sounds', color: '#db2777', ins: [{ name: 'in', accepts: ['x'] }], body: () => { const s = Object.keys(t.own?.sound || {}); return h('span', { class: 'muted' }, s.length ? `yours: ${s.map((k) => (k === 'use' ? 'using it' : 'hitting')).join(', ')}` : 'the game’s'); } },
    job: { label: 'Who has it', color: '#16a34a', ins: [{ name: 'in', accepts: ['x'] }], body: () => h('span', null, gameJobName(job) || `job ${job}`) },
  };
  function build() {
    const parts = types.skill.outs().map((o) => o.name), nodes = [{ id: 'skill', type: 'skill', title: String(rec.id) }, ...parts.map((k) => ({ id: k, type: k }))], wires = parts.map((k) => ({ from: ['skill', k], to: [k, 'in'], fixed: true }));
    for (const l of looks()) { nodes.push({ id: `pose:${l.path}`, type: 'slot', title: l.name, data: { slot: l.path } }); wires.push({ from: ['looks', l.path], to: [`pose:${l.path}`, 'in'], fixed: true }); }
    return { nodes, wires };
  }
  const defaults = () => ({ skill: [0, 120], icon: [280, 0], how: [280, 120], levels: [280, 230], looks: [280, 390], sounds: [280, 390 + Math.max(150, 40 + looks().length * 24)], job: [280, 500 + Math.max(150, 40 + looks().length * 24)], ...Object.fromEntries(looks().map((l, i) => [`pose:${l.path}`, [580 + Math.floor(i / 6) * 260, (i % 6) * 130]])) });
  const num = (value, fn, label) => h('input', { type: 'number', step: 1, value: value ?? '', 'aria-label': label, onchange: (e) => { const v = Math.trunc(Number(e.target.value)); if (e.target.value !== '' && Number.isFinite(v)) fn(v); else e.target.value = value ?? ''; } });
  /** Sets a level's value, and the number in what that level says when it is the only one there. */
  function put(i, k, v) { const was = t.level[i][k]; t.level[i][k] = v; if (typeof was === 'number' && was !== v && rec.words[`h${i}`]) rec.words[`h${i}`] = reworded(rec.words[`h${i}`], was, v); }

  function levelsPanel() {
    const n = topOf(t), ks = keys(), all = Array.from({ length: n }, (_, i) => i + 1), box = all.some((i) => Array.isArray(t.level[i].lt) && Array.isArray(t.level[i].rb)), was = c.gameTop();
    const pick = h('select', { 'aria-label': 'Which value' }, ks.map((k) => h('option', { value: k }, VALUES[k] || k))), by = h('input', { type: 'number', value: 150, min: 0, 'aria-label': 'Percent', class: 'short' });
    return [h('h3', null, 'Levels'), h('p', { class: 'muted' }, 'Both the game server and the players’ game go by these. The words are what players read: a number you change is changed there too when it is easy to find.'),
      ks.length ? h('div', { class: 'tool-row' }, h('span', null, 'Make'), pick, by, h('span', null, '% of what it is'), h('button', { type: 'button', onclick: () => { const p = Number(by.value), k = pick.value; if (!(p >= 0)) return; for (const i of all) if (typeof t.level[i][k] === 'number') put(i, k, Math.round((t.level[i][k] * p) / 100)); again(); } }, 'Do it'),
        h('button', { type: 'button', title: 'The levels between go evenly from what level 1 has to what the highest has', onclick: () => { const k = pick.value, a = t.level[1]?.[k] ?? 0, b = t.level[n]?.[k] ?? 0; for (const i of all) put(i, k, n < 2 ? b : Math.round(a + ((b - a) * (i - 1)) / (n - 1))); again(); } }, 'Even it out')) : null,
      h('div', null, h('div', { class: 'table-wrap level-scroll' }, h('table', { class: 'level-table' }, h('thead', null, h('tr', null, h('th', null, ''), ks.map((k) => h('th', { title: k }, VALUES[k] || k)), box ? BOX.map(([label]) => h('th', null, label)) : null)),
        h('tbody', null, all.map((i) => h('tr', null, h('th', null, i), ks.map((k) => h('td', null, num(t.level[i][k], (v) => { put(i, k, v); again(); }, `${VALUES[k] || k}, level ${i}`))),
          box ? BOX.map(([label, key, at, sign]) => h('td', null, Array.isArray(t.level[i][key]) ? num(t.level[i][key][at] * sign, (v) => { t.level[i][key] = [...t.level[i][key]]; t.level[i][key][at] = v * sign; again(); }, `${label}, level ${i}`) : null)) : null)))))),
      h('div', { class: 'side-buttons' }, h('select', { class: 'adder', 'aria-label': 'Add a value', onchange: (e) => { const k = e.target.value; if (!k) return; for (const i of all) t.level[i][k] ??= 1; again(); } }, h('option', { value: '' }, 'Add a value...'), Object.keys(VALUES).filter((k) => !ks.includes(k)).map((k) => h('option', { value: k }, VALUES[k]))),
        h('select', { class: 'adder', 'aria-label': 'Take a value off', onchange: (e) => { const k = e.target.value; if (!k) return; for (const i of all) delete t.level[i][k]; again(); } }, h('option', { value: '' }, 'Take one off...'), ks.map((k) => h('option', { value: k }, VALUES[k] || k))),
        n && n < MOST_GAME_LEVELS ? h('button', { type: 'button', onclick: () => { t.level[n + 1] = { ...structuredClone(t.level[n]), hs: `h${n + 1}` }; rec.words[`h${n + 1}`] = says(n); if ('masterLevel' in t) t.masterLevel = Math.max(t.masterLevel, 1); again(); } }, 'One more level') : null,
        n > Math.max(1, was) ? h('button', { type: 'button', onclick: () => { delete t.level[n]; rec.words[`h${n}`] = ''; again(); } }, `Take level ${n} off`) : null),
      h('p', { class: 'muted' }, 'A value the game’s skill hasn’t got may do nothing: the game only looks at those it expects of this skill.'),
      h('details', { class: 'group', open: true }, h('summary', null, h('span', { class: 'group-name' }, 'What players read')), h('div', { class: 'says-edit' }, all.map((i) => h('label', null, h('strong', null, i), h('input', { type: 'text', maxLength: 600, value: says(i), oninput: (e) => { rec.words[`h${i}`] = e.target.value; c.touch(); } })))))];
  }
  function howPanel() {
    const act = t.action?.[0], w = t.weapon, select = (options, value, fn) => h('select', { onchange: (e) => fn(e.target.value) }, options.map(([v, name]) => h('option', { value: v, selected: String(v) === String(value ?? '') }, name)));
    const req = Object.entries(t.req || {}).filter(([k]) => /^\d+$/.test(k));
    return [h('h3', null, 'How it works'), h('p', { class: 'muted' }, 'What the game’s skill does is part of the game itself. To have another kind of skill, make one of your own and give it this one’s looks; to put this one away, hide it.'),
      act !== undefined ? h('label', { class: 'field' }, h('span', null, 'The character'), select([...Object.entries(ACTIONS), ...(ACTIONS[act] ? [] : [[act, act]])], act, (v) => { t.action = { ...t.action, 0: v }; again(); })) : null,
      standStill(t, act, again),
      castAgain(t, again),
      ['damage', 'mad', 'fixdamage'].some((k) => k in (t.level?.[1] || {})) ? hitsAfter(t, act, again, !!t.ball) : null,
      h('label', { class: 'field' }, h('span', null, 'Its element'), select(Object.entries(ELEMENTS), t.elemAttr, (v) => { if (v) t.elemAttr = v; else delete t.elemAttr; again(); })),
      typeof w === 'number' || typeof w === 'string' ? h('label', { class: 'field' }, h('span', null, 'Its weapon'), select([...Object.entries(WEAPONS), ...(WEAPONS[w] ? [] : [[w, `kind ${w}`]])], w, (v) => { t.weapon = typeof w === 'number' ? Number(v) : v; again(); })) : null,
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!t.invisible, onchange: (e) => { if (e.target.checked) t.invisible = 1; else delete t.invisible; again(); } }), 'Hidden in the skill window from those who haven’t learned it'),
      'masterLevel' in t ? h('label', { class: 'field', title: 'How far it goes before a mastery book is used' }, h('span', null, 'Without a book, to level'), num(t.masterLevel, (v) => { t.masterLevel = Math.max(0, v); again(); }, 'Without a book, to level')) : null,
      req.length ? [h('h4', null, 'Needs first'), req.map(([k, v]) => h('div', { class: 'line-row' }, h('div', null, h('strong', null, c.skillName(Number(k)))), h('label', { class: 'mini' }, 'level', num(v, (x) => { t.req[k] = Math.max(0, x); again(); }, `Level of ${k}`)), h('button', { type: 'button', class: 'quiet danger', 'aria-label': 'Don’t need it', onclick: () => { delete t.req[k]; if (!Object.keys(t.req).filter((x) => /^\d+$/.test(x)).length) delete t.req; again(); } }, '×')))] : null];
  }
  const clearLook = (p) => { for (const f of framesOf(atPath(t, p))) c.dropEdit(f); };
  function slotPanel(p) {
    const g = atPath(t, p), frames = framesOf(g), look = looks().find((l) => l.path === p), kind = p.split('/')[0].replace(/\d+$/, ''), slot = LOOKS[kind] ? kind : 'effect', all = frames.reduce((s, f) => s + (Number(f.delay) || 100), 0);
    // (what else the group holds, a point or a turning time, stays with the new frames)
    const swap = (next) => { clearLook(p); const rest = Object.fromEntries(Object.entries(g).filter(([k]) => !/^\d+$/.test(k) && k !== '_order')); putAt(t, p, { ...rest, ...Object.fromEntries(framesOf(next).map((f, i) => [i, f])) }); again(); };
    return [h('h3', null, look?.name || p), h('p', { class: 'muted' }, LOOKS[kind]?.[1] || `The game’s part ${p}.`), c.animateButton(p, 'Animate: move, turn, paint'), c.thumbs(c.flat(), p, 'skill', 40), h('p', null, `${plural(frames.length, 'frame')}, ${all} ms.`),
      h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: async () => { const next = await makeAnimation({ slot, name: rec.words.name, id: rec.id, folder: folder(), backdrop: slot === 'ball' || slot === 'hit' ? null : standing() }); if (next) swap(next); } }, 'Make another...'),
        h('button', { type: 'button', onclick: async () => { try { const s = await pickGameSkill('Take it from which of the game’s skills?'); if (!s) return; const from = s.looks[slot] || Object.keys(LOOKS).map((x) => s.looks[x]).find(Boolean); if (from) swap(structuredClone(from)); else toast(`${s.name} has no pictures.`, true); } catch (e) { toast(e.message, true); } } }, 'From a game skill...')),
      h('div', { class: 'fields' }, h('label', { class: 'field' }, h('span', null, 'It takes (ms)'), h('input', { type: 'number', min: 10, value: all, onchange: (e) => { const v = Number(e.target.value); if (v >= 10) { for (const f of frames) f.delay = Math.max(10, Math.round(((Number(f.delay) || 100) * v) / all)); again(); } } }))),
      h('button', { type: 'button', class: 'quiet danger', onclick: () => { if (!confirm('Take this animation off? The game may expect the skill to have one.')) return; clearLook(p); putAt(t, p, undefined); again(); } }, 'Take it off')];
  }
  function iconPanel() {
    const put2 = async (canvas) => { for (const k of ['icon', 'iconMouseOver', 'iconDisabled']) c.dropEdit(t[k]); Object.assign(t, await keepIcons('skill', rec.id, iconsFrom(canvas), [0, 32], folder())); again(); };
    const tried = (fn) => async () => { try { await fn(); } catch (e) { toast(e.message, true); } };
    return [h('h3', null, 'Icon'), h('div', { class: 'icon-row' }, [['icon', 'as it is'], ['iconMouseOver', 'pointed at'], ['iconDisabled', 'not learned']].map(([k, label]) => h('figure', null, isPic(t[k]) ? h('img', { alt: '', src: c.picSrc(t[k]) }) : h('span', { class: 'muted' }, 'none'), h('figcaption', null, label)))),
      h('div', { class: 'side-buttons' }, h('button', { type: 'button', class: 'primary', onclick: tried(async () => { const p = await c.pickPicture(); if (p) await put2(await loadCanvas(pictureUrl('skill', p.name, p.at))); }) }, 'Use a picture...'),
        h('button', { type: 'button', onclick: tried(async () => { const s = await pickGameSkill('The icon of which skill?'); if (!s) return; for (const k of ['icon', 'iconMouseOver', 'iconDisabled']) if (s.looks[k]) { c.dropEdit(t[k]); t[k] = structuredClone(s.looks[k]); } again(); }) }, 'From a game skill...'),
        isPic(t.icon) ? h('button', { type: 'button', onclick: tried(async () => { await c.paintDialog(t.icon); if (c.edits.get(t.icon) && await c.flush()) await put2(await loadCanvas(c.picSrc(t.icon))); }) }, 'Paint...') : null,
        h('button', { type: 'button', onclick: tried(() => put2(letterIcon(rec.words.name || '?', 210))) }, 'Its first letter'))];
  }
  const problems = () => gameSkillProblems(rec, c.gameTop());
  return {
    types, build, defaults, addable: [], connect: () => false, disconnect: () => false, remove: () => false, problems,
    inspect(id) {
      if (id === 'icon') return iconPanel();
      if (id === 'how') return howPanel();
      if (id === 'levels') return levelsPanel();
      if (id === 'sounds') return [h('h3', null, 'Sounds'), h('p', { class: 'muted' }, 'With none of yours, it sounds as it does in the game.'), soundRow(t, again, 'use', 'Using it'), soundRow(t, again, 'hit', 'Hitting')];
      if (id === 'job') return [h('h3', null, 'Who has it'), h('p', null, `${gameJobName(job) || `Job ${job}`} (${job}).`), h('p', { class: 'muted' }, 'A skill of the game’s belongs to its job. To give another job one like it, make a skill of your own with its looks.'), gameJobName(job) ? h('button', { type: 'button', onclick: () => openOnTab('gjob', job) }, 'Open the job') : null];
      if (id?.startsWith('pose:') && framesOf(atPath(t, id.slice(5))).length) return slotPanel(id.slice(5));
      const words = (k, label, area) => h('label', { class: 'word' }, label, h(area ? 'textarea' : 'input', { ...(area ? { rows: 4, maxLength: 600 } : { type: 'text', maxLength: 100 }), value: rec.words[k] || '', oninput: (e) => { rec.words[k] = e.target.value; c.touch(); } }));
      return [h('h3', null, 'The skill'), words('name', 'Its name'), words('desc', 'What it is', true), h('p', { class: 'muted' }, 'In a description, \\n starts a new line.'), h('h4', null, 'Check'), problemList(problems()),
        h('p', { class: 'muted' }, 'This is one of the game’s own. The game’s files stay as they are: what you publish is put in front of them, and Unpublish (under More) gives players the original again. Pick a box on the board to change that part.')];
    },
  };
}

// ---------------------------------------------------------------- a job of the game's
export function gameJobSpec(c) {
  const { rec } = c, t = rec.tree;
  t.info ??= {}; t.quests ??= {}; rec.words ??= {};
  const again = () => { c.touch(); c.showBoard(); c.side(); }, before = beforeGame(rec.id), name = () => rec.words.name || gameJobName(rec.id), skills = () => c.jobSkills() || [], given = () => (c.made()?.skills || []).filter((s) => s.jobs.includes(rec.id));
  const known = () => new Map((c.made()?.gameJobs || []).flatMap((g) => g.quests.map((q) => [q.id, q])));
  const line = questline(c, { job: () => ({ id: rec.id, name: name(), from: before, level: t.level, quests: gameQuests(t) }), put: (l) => { t.quests = numbered(l); }, fromName: () => gameJobName(before) || 'Beginner', known, again,
    empty: `It has none, so a ${gameJobName(before) || 'Beginner'} becomes one through the game’s own NPCs alone.`, more: 'The game’s own way, its job NPC, stays open beside it.' });
  const types = {
    job: { label: 'Job', color: '#7a5af5', ins: before === null ? [] : [{ name: 'in', accepts: ['x'] }], outs: () => [{ name: 'skills', label: 'skills', kind: 'x' }, { name: 'given', label: 'yours', kind: 'x' }], body: () => [isPic(t.info.icon) ? h('img', { alt: '', class: 'nb-icon', src: c.picSrc(t.info.icon) }) : null, h('span', null, name())] },
    line: { label: 'Questline of yours', color: '#d97706', outs: () => [{ name: 'next', label: 'makes you', kind: 'x' }], body: () => { const l = gameQuests(t); return l.length ? h('ol', { class: 'nb-list' }, l.map((q) => h('li', null, known().get(q)?.name || `Quest ${q}`))) : h('span', { class: 'muted' }, 'none: only the game’s own way'); } },
    skills: { label: 'The game’s skills', color: '#16a34a', ins: [{ name: 'in', accepts: ['x'] }], body: () => (c.jobSkills() ? h('ul', { class: 'nb-list' }, skills().slice(0, 12).map((s) => h('li', null, s.name || s.id, s.live || s.draft ? ' (changed)' : '')), skills().length > 12 ? h('li', null, `and ${skills().length - 12} more`) : null) : h('span', { class: 'muted' }, 'reading them...')) },
    given: { label: 'Skills of yours', color: '#0891b2', ins: [{ name: 'in', accepts: ['x'] }], body: () => (given().length ? h('ul', { class: 'nb-list' }, given().map((s) => h('li', null, s.name))) : h('span', { class: 'muted' }, 'none')) },
  };
  const build = () => ({ nodes: [...(before === null ? [] : [{ id: 'line', type: 'line' }]), { id: 'job', type: 'job', title: String(rec.id) }, { id: 'skills', type: 'skills' }, { id: 'given', type: 'given' }],
    wires: [...(before === null ? [] : [{ from: ['line', 'next'], to: ['job', 'in'], fixed: true }]), { from: ['job', 'skills'], to: ['skills', 'in'], fixed: true }, { from: ['job', 'given'], to: ['given', 'in'], fixed: true }] });
  const defaults = () => ({ line: [0, 60], job: [290, 60], skills: [580, 0], given: [580, 330] });
  const give = async (id, fn) => { try { await changeJobs(id, fn); await c.reloadMade(); c.showBoard(); c.side(); } catch (e) { toast(e.message, true); } };
  return {
    types, build, defaults, addable: [], connect: () => false, disconnect: () => false, remove: () => false,
    problems: () => [...(name().trim() ? [] : ['It has no name.']), ...gameQuests(t).flatMap((q) => { const k = known().get(q); return !k ? [] : !k.here ? [`Quest ${q} isn’t here.`] : [...(k.gives ? [] : [`${k.name || `Quest ${q}`} has no NPC giving it.`]), ...(k.takes ? [] : [`${k.name || `Quest ${q}`} has no NPC to hand it in to.`])]; })],
    inspect(id) {
      if (id === 'line') return line.panel();
      if (id === 'skills') return [h('h3', null, `${name()}’s own skills`), h('p', { class: 'muted' }, 'Open one to change it. One that is hidden isn’t shown to those who haven’t learned it.'),
        h('div', { class: 'line-list' }, skills().map((s) => h('div', { class: 'line-row' }, s.icon ? h('img', { alt: '', class: 'line-icon', src: c.picSrc(s.icon) }) : null, h('div', null, h('strong', null, s.name || '(no name)'), h('span', { class: 'muted' }, `  ${s.id}, ${plural(s.max, 'level')}${s.hidden ? ', hidden' : ''}`), s.live ? h('span', { class: 'chip on' }, 'changed') : s.draft ? h('span', { class: 'chip' }, 'draft') : null),
          h('div', { class: 'line-buttons' }, h('button', { type: 'button', class: 'primary', onclick: () => openOnTab('gskill', s.id) }, 'Open')))))];
      if (id === 'given') return [h('h3', null, 'Skills of yours it has'), given().length ? h('div', { class: 'line-list' }, given().map((s) => h('div', { class: 'line-row' }, h('div', null, h('strong', null, s.name || `Skill ${s.id}`), h('span', { class: 'muted' }, `  ${TYPES[s.type]?.name || '?'}`), s.live ? h('span', { class: 'chip on' }, 'published') : h('span', { class: 'chip' }, 'draft')),
        h('div', { class: 'line-buttons' }, h('button', { type: 'button', class: 'primary', onclick: () => openOnTab('skill', s.id) }, 'Open'), h('button', { type: 'button', class: 'quiet danger', 'aria-label': `Take ${s.name} off`, title: 'This job no longer has it', onclick: () => give(s.id, (l) => l.filter((x) => x !== rec.id)) }, '×'))))) : h('p', null, 'None yet.'),
      h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: async () => { const s = await newSkillRecord([rec.id]); if (!s) return; try { await keepDraft('skill', s); await c.reloadMade(); openOnTab('skill', s.id); } catch (e) { toast(e.message, true); } } }, 'A new skill...'),
        h('button', { type: 'button', onclick: async () => { const r = await pickFromList('Which of your skills?', async (q) => (c.made()?.skills || []).filter((s) => !s.jobs.includes(rec.id) && (!q || `${s.id} ${s.name}`.toLowerCase().includes(q.toLowerCase()))).map((s) => ({ id: s.id, label: s.name }))); if (r) give(r.id, (l) => [...l, rec.id]); } }, 'One of my skills...'))];
      return [h('h3', null, `${TIER[gameTier(rec.id)] || 'Beginner'}  (${rec.id})`), h('label', { class: 'word' }, 'Its name', h('input', { type: 'text', maxLength: 40, value: rec.words.name || '', oninput: (e) => { rec.words.name = e.target.value; c.touch(); } })), h('label', { class: 'word' }, 'Its page in the skill window', h('input', { type: 'text', maxLength: 60, value: rec.words.bookName || '', oninput: (e) => { rec.words.bookName = e.target.value; c.touch(); } })),
        before === null ? null : h('label', { class: 'field', title: 'For your questline; the game’s own NPCs keep theirs' }, h('span', null, 'Your questline, from level'), h('input', { type: 'number', min: 1, max: 200, value: t.level, onchange: (e) => { t.level = Math.max(1, Math.min(200, Number(e.target.value) || 1)); again(); } })),
        h('h4', null, 'Its icon'), h('div', { class: 'pic-row' }, h('div', { class: 'pic-frame small' }, isPic(t.info.icon) ? h('img', { alt: '', src: c.picSrc(t.info.icon) }) : 'none'), h('div', { class: 'pic-buttons' },
          h('button', { type: 'button', onclick: async () => { const p = await c.pickPicture(); if (!p) return; try { c.dropEdit(t.info.icon); Object.assign(t.info, await keepIcons('job', rec.id, { icon: iconsFrom(await loadCanvas(pictureUrl('job', p.name, p.at)), 26, 30).icon }, [-4, 30])); again(); } catch (e) { toast(e.message, true); } } }, 'Use a picture...'), isPic(t.info.icon) ? h('button', { type: 'button', onclick: () => c.paintDialog(t.info.icon) }, 'Paint...') : null)),
        h('h4', null, 'Check'), problemList(this.problems()),
        h('p', { class: 'muted' }, 'This is one of the game’s own jobs. How much HP and MP a level gives, and which gear it can wear, are part of the game itself. Its number stays, so everyone who is one still is.')];
    },
  };
}
