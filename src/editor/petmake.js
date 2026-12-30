/**
 * One still picture made into a pet's icons and animations, as canvases: the page and the AI's tool each keep them their
 * own way.
 */
import { lively, trimmed } from './effects.js';
import { shrink } from './picedit.js';

/** What each animation starts as when it is made of one picture: the motion, and how long it takes. */
export const MOVES = { stand0: ['breathe', 1200], stand1: ['swing', 1400], move: ['waddle', 600], jump: ['stretch', 500], hang: ['swing', 1200], fly: ['float', 900], hungry: ['shake', 900], rest0: ['breathe', 1800], love: ['hop', 600], angry: ['shake', 500], dance: ['waddle', 500], happy: ['hop', 500], cry: ['shake', 700], eat: ['stretch', 500], chat: ['stretch', 500] };
/** Those a new one is given. */
export const FIRST_MOVES = ['stand0', 'move', 'jump', 'hang', 'love', 'angry'];

/** An icon and a doll's (grey), as large as the game's: { icon, doll, origin }. */
export function iconsOf(canvas) {
  const cut = trimmed([canvas]).list[0], k = Math.min(1, 32 / cut.width, 32 / cut.height);
  const icon = k < 1 ? shrink(cut, Math.max(1, Math.round(cut.width * k)), Math.max(1, Math.round(cut.height * k))) : cut;
  const doll = Object.assign(document.createElement('canvas'), { width: icon.width, height: icon.height }), x = doll.getContext('2d');
  x.drawImage(icon, 0, 0);
  const d = x.getImageData(0, 0, icon.width, icon.height);
  for (let i = 0; i < d.data.length; i += 4) { const g = Math.round((d.data[i] * 0.3 + d.data[i + 1] * 0.59 + d.data[i + 2] * 0.11) * 0.75 + 40); d.data[i] = d.data[i + 1] = d.data[i + 2] = g; }
  x.putImageData(d, 0, 0);
  return { icon, doll, origin: [-Math.round((32 - icon.width) / 2), icon.height] };
}
/** The frames of an animation made of one picture (`size`: how much larger it gets): [{ canvas, origin, delay }]. */
export function movesOf(cut, pose, size = 1) {
  const [motion, ms] = MOVES[pose], n = pose === 'jump' ? 3 : 6, { list, at } = lively(cut, motion, n, 1, size, 1), out = trimmed(list), up = pose === 'hang' ? 16 : 0;
  return out.list.map((canvas) => ({ canvas, origin: [at[0] - out.dx, at[1] - out.dy + up], delay: Math.round(ms / n) }));
}
/** How far a frame reaches round its point, as the game keeps it with each. */
export const boxed = (f) => { f.lt = [-f.origin[0], -f.origin[1]]; f.rb = [f._w - f.origin[0], f._h - f.origin[1]]; return f; };
