/**
 * The game server's scripts written by hand (customs/scripts/<path>.js), as far as zips need to know them: which ones
 * a thing runs, what a script itself leads to, and a script made to name things by the numbers they have here. A script
 * is only read as text: nothing here runs one.
 */
import { refs, itemKind } from './refs.js';

export const SCRIPT_PATH = /^(?:npc|portal|quest|item|reactor|event|map\/onUserEnter|map\/onFirstUserEnter)\/[A-Za-z0-9_-]{1,80}$/;
/** The kind a script named by a number belongs to. */
const NUMBERED = { npc: 'npc', quest: 'quest', reactor: 'reactor', 'map/onUserEnter': 'map', 'map/onFirstUserEnter': 'map' };
const LONG = /(?<![\w.$])\d{6,9}(?![\w.$])/g, QUEST_CALL = /([qQ]uest\w*\(\s*)(\d{1,5})(?=\s*[,)])/g;
const bare = (js) => js.replace(/\/\*[\s\S]*?\*\/|(^|[^:"'])\/\/.*$/gm, '$1');

/** The scripts a thing runs, by path: its own, and those of the NPCs and reactors it has. */
export function scriptsOf(t) {
  const out = new Set(), add = (dir, name) => { const p = `${dir}/${name}`; if (SCRIPT_PATH.test(p)) out.add(p); }, tree = t.tree;
  if (t.kind === 'npc') add('npc', t.id);
  if (t.kind === 'quest') add('quest', t.id);
  if (t.kind === 'item' && tree.spec?.script) add('item', tree.spec.script);
  if (t.kind === 'map') {
    for (const p of Object.values(tree.portal || {})) if (p?.script) add('portal', p.script);
    for (const k of ['onUserEnter', 'onFirstUserEnter']) if (typeof tree.info?.[k] === 'string') add(`map/${k}`, tree.info[k] || t.id);
  }
  if (t.kind === 'map' || t.kind === 'quest') for (const r of refs(t.kind, t)) if (!r.soft && (r.kind === 'npc' || r.kind === 'reactor')) add(r.kind, r.id);
  return [...out];
}
/** What a script leads to: other scripts, and the keys of what its numbers may be (a number doesn't say of what kind it is). */
export function scriptLeads(js) {
  const text = bare(js), scripts = new Set(), keys = new Set(), add = (p) => { if (SCRIPT_PATH.test(p)) scripts.add(p); };
  for (const m of text.matchAll(/openNpc\(\s*(\d+)\s*(?:,\s*["']([^"']+)["'])?/g)) add(`npc/${m[2] || Number(m[1])}`);
  for (const m of text.matchAll(/(?:getEventManager|getEm)\(\s*["']([^"']+)["']/g)) add(`event/${m[1]}`);
  for (const m of text.matchAll(LONG)) { const n = Number(m[0]); for (const k of ['map', 'npc', 'mob', itemKind(n)]) keys.add(`${k}:${n}`); }
  for (const m of text.matchAll(QUEST_CALL)) keys.add(`quest:${Number(m[2])}`);
  return { scripts: [...scripts], keys: [...keys] };
}
/** Where a script goes when what it is for has another number here: to(kind, id) gives that. */
export function movedPath(path, to) {
  const at = path.lastIndexOf('/'), dir = path.slice(0, at), name = path.slice(at + 1);
  return NUMBERED[dir] && /^\d+$/.test(name) ? `${dir}/${to(NUMBERED[dir], Number(name))}` : path;
}
/**
 * A script naming things by the numbers they have here. `has(kind, id)`: whether the zip has that thing. A number that
 * two things of the zip have, only one of which moved, can't be told apart: it stays, and is given in `unsure`.
 */
export function movedScript(js, to, has) {
  const unsure = new Set();
  const text = js.replace(LONG, (was) => {
    const n = Number(was), now = new Set(['map', 'npc', 'mob', itemKind(n), 'reactor'].filter((k) => has(k, n)).map((k) => to(k, n)));
    if (now.size > 1) unsure.add(n);
    return now.size === 1 ? String([...now][0]) : was;
  }).replace(QUEST_CALL, (all, call, was) => (has('quest', Number(was)) ? `${call}${to('quest', Number(was))}` : all));
  return { text, unsure: [...unsure] };
}
