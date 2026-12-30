/**
 * The game's own expressions, changed. Each face of the game's has its own pictures of every expression in its file,
 * over a thousand of them, so what is changed isn't written there: it is one file of the customs folder
 * (CHANGED_FILE), which the client lays over a face as it loads it. A change says who shows it:
 *   all    every face shows these pictures, whatever its eye colour
 *   faces  only the faces listed (each in every eye colour)
 *   times  every face keeps its own pictures, and its frames take these times
 * A face made in the editor keeps what it has of its own. Fifteen of them have an item players put on a key (5160000 to
 * 5160014): the change is kept with that item, whose name and icon can be changed with it. The first seven, and the
 * blink, have none, and are records of a kind of their own ('emote'), called after the expression's number.
 */
import { EMOTES, FACE_FIRST, isOwn, numbered, styleOf } from './player.js';

export const CHANGED_FILE = 'Item/CustomExpressions.img', BLINK = 100;
const NAMES = Object.keys(EMOTES), ITEMS = 5160000, WITHOUT = 7;
const isObj = (o) => !!o && typeof o === 'object' && !Array.isArray(o), isCanvas = (n) => isObj(n) && typeof n._canvas === 'string';
/** Every one of them: { key, kind, id, name, how }. */
export const GAME_EMOTES = [{ key: 'blink', kind: 'emote', id: BLINK, name: FACE_FIRST.blink[0], how: FACE_FIRST.blink[1] },
  ...NAMES.map((key, i) => ({ key, kind: i < WITHOUT ? 'emote' : 'item', id: i < WITHOUT ? i + 1 : ITEMS + i - WITHOUT, name: EMOTES[key][0], how: EMOTES[key][1] }))];
/** The game's expression a record is, or null. */
export const emoteOf = (kind, id) => GAME_EMOTES.find((e) => e.kind === kind && e.id === id) || null;
/** How a change is kept, made safe. */
export function cleanChange(own) {
  const face = {}, given = isObj(own?.face) ? own.face : {};
  for (const [i, f] of numbered(given).slice(0, 100).entries()) if (isCanvas(given[f]?.face)) face[i] = given[f];
  if (Number(given.delay) > 0) face.delay = Math.min(600000, Math.round(Number(given.delay)));
  const faces = [...new Set((isObj(own?.faces) ? Object.values(own.faces) : []).map(Number).filter((n) => Number.isInteger(n) && n >= 20000 && n < 30000).map((n) => styleOf('face', n).id))].slice(0, 2000);
  return { ...own, face, who: ['all', 'faces', 'times'].includes(own?.who) ? own.who : 'all', faces: Object.fromEntries(faces.map((n, i) => [i, n])) };
}
/** What the client is given: { smile: { who, faces, face }, ... } of [[key, own]], or null. */
export function changesFile(list) {
  const out = {};
  for (const [key, own] of list) { const c = cleanChange(own); if (numbered(c.face).length && (c.who !== 'faces' || Object.keys(c.faces).length)) out[key] = { who: c.who, faces: c.faces, face: c.face }; }
  return Object.keys(out).length ? out : null;
}
/** A face with these changes in it, as the client does it (its own-looks.js); `always`: the one being made, whoever it is for. */
export function withChanged(face, id, changed) {
  if (!face || !changed) return face;
  const { id: first } = styleOf('face', id), own = isOwn('face', first), out = { ...face };
  for (const [name, c] of Object.entries(changed)) {
    if (!c?.face || (!c.always && ((own && face[name]) || (c.who === 'faces' && !Object.values(c.faces || {}).some((n) => Number(n) === first))))) continue;
    if (c.who !== 'times') { out[name] = c.face; continue; }
    if (!face[name]) continue;
    const node = out[name] = { ...face[name] };
    if (c.face.delay !== undefined) node.delay = c.face.delay;
    for (const f of numbered(node)) if (c.face[f]?.delay !== undefined) node[f] = { ...node[f], delay: c.face[f].delay };
  }
  return out;
}
