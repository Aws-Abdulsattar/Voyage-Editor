/**
 * Drawing a hair's part, a face, an expression's frame or a piece of the skin right on the character: the board
 * (drawboard.js) with what is behind it and in front of it on the character, and the character beside it, moving, in
 * whatever is drawn. While it is drawn, the picture stands in the style as it will when it is kept; then it is cut to
 * what is on it and sent to the editor's server as a picture of yours.
 */
import { h, toast } from './ui.js';
import { drawWindow, trimmed } from './drawboard.js';
import { drawingPicture, gameShades, lookOf, model, playerStage } from './playerstage.js';
import { shared } from './preview.js';
import { exprKey } from './playersell.js';
import { EMOTES, isOwn, styleOf } from './player.js';

const canvasOf = (w, hh) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(hh)) });
let count = 0;

/** x: what the Player tab gives (playertab.js). */
export function playerDraw(x) {
  /** The pose, frame and expression a place is seen in: the likeliest first. */
  function seenIn(part) {
    const s = part.split('/'), k = x.kind(), poses = (l) => l.map((p) => ({ pose: p, frame: 0, expr: null }));
    if (k === 'expr') return [{ pose: 'stand1', frame: 0, expr: { name: exprKey(x.rec()), frame: Number(s[0]), node: x.live() } }];
    if (k === 'face') return [{ pose: 'stand1', frame: 0, expr: s[0] === 'default' ? null : { name: s[0], frame: Number(s[1]) } }];
    if (k === 'hair') return s[0] === 'backDefault' ? poses(['ladder', 'rope']) : s[0] === 'default' ? poses(['stand1', 'alert', 'walk1', 'jump', 'sit', 'fly']) : [{ pose: s[0], frame: Number(s[1]), expr: null }];
    if (s[0] === 'body' && s.length > 3) return [{ pose: s[1], frame: Number(s[2]), expr: null }];
    return s[1] === 'back' ? poses(['ladder', 'rope']) : s.length > 3 ? [{ pose: s[1], frame: Number(s[2]), expr: null }, ...poses(['stand1'])] : poses(['stand1', 'alert', 'walk1', 'jump']);
  }
  /** A character with every part in, in one of these poses in which `is(node)` is seen: { parts, i }, or null. */
  async function seen(who, ways, is) {
    const look = await lookOf({ ...model, hat: 0, ...who }), { assets } = shared();
    for (const w of ways) {
      if (!look.has(w.pose)) continue;
      await assets.preload(look.compose(w.pose, w.frame, w.expr).map((p) => p.node));
      const parts = look.compose(w.pose, w.frame, w.expr), i = parts.findIndex((p) => is(p.node));
      if (i >= 0) return { parts, i, way: w };
    }
    return null;
  }
  const one = (part) => (n) => n._part === part && n._kind === x.kind();
  function drawOn(g, parts, dx, dy) { const { assets } = shared(); for (const p of parts) { const s = assets.slice(p.node); if (s) g.drawImage(s.img, s.x, s.y, s.w, s.h, p.x - dx, p.y - dy, s.w, s.h); } }

  /** Opens the board on a place, one with nothing yet too. */
  async function draw(part) {
    await x.madeNow();
    const r = x.rec(), k = x.kind(), key = part.split('/').pop(), was = x.nodeOf(part), wasPic = was && await x.canvasAt(part);
    if (was && !wasPic) { toast('That picture can’t be read.', true); return; }
    // (an expression not drawn yet starts as the plain face)
    const like = !was && k === 'face' && part !== 'default/face' && x.nodeOf('default/face') ? 'default/face' : null, pic = wasPic || (like && await x.canvasAt(like)) || null;
    x.begin();
    let kept = null, next = null, stage = null, timer = 0, undone = false;
    const nameNow = `drawing-${++count}`, file = x.nameOf(nameNow);
    const back = () => { if (!undone) { undone = true; clearTimeout(timer); x.end(); } };
    try {
      const node = { ...structuredClone(was || (like && x.nodeOf(like)) || x.blank(part, nameNow)), _canvas: file };
      for (const q of ['_at', '_part', '_kind', '_sheet', '_live']) delete node[q];
      const place = (c, origin) => { node._w = c.width; node._h = c.height; node.origin = origin; drawingPicture(file, c); x.putNode(part, structuredClone(node)); };
      const o0 = [...(node.origin || [0, 0])];
      place(pic || canvasOf(1, 1), o0);
      await x.apply();
      const at = await seen(x.who(), seenIn(part), one(part)), p = at?.parts[at.i], brow = at?.parts.brow || null, w = pic?.width || 1, hh = pic?.height || 1;
      // the paper: the part and what is round it, so there is room to draw
      const near = !p ? null : (k === 'face' || k === 'expr') && brow ? [brow[0] - 26, brow[1] - 16, brow[0] + 26, brow[1] + 34] : k === 'hair' && brow ? [brow[0] - 38, brow[1] - 34, brow[0] + 42, brow[1] + (/Below|Over|back/.test(key) && key !== 'hairOverHead' ? 62 : 40)] : [p.x - 12, p.y - 12, p.x + w + 12, p.y + hh + 12];
      const px = p ? p.x : 0, py = p ? p.y : 0, l = Math.min(px - 4, near ? near[0] : px - 16), t = Math.min(py - 4, near ? near[1] : py - 16), right = Math.max(px + w + 4, near ? near[2] : px + w + 16), bottom = Math.max(py + hh + 4, near ? near[3] : py + hh + 16);
      const board = canvasOf(right - l, bottom - t), blank = () => canvasOf(right - l, bottom - t);
      if (pic) board.getContext('2d', { willReadFrequently: true }).drawImage(pic, px - l, py - t);
      let origin = [o0[0] + px - l, o0[1] + py - t];
      place(board, origin);
      const layer = (list) => { const c = blank(); drawOn(c.getContext('2d', { willReadFrequently: true }), list, l, t); return c; };
      const under = at ? layer(at.parts.slice(0, at.i)) : null, over = at ? layer(at.parts.slice(at.i + 1)) : null;

      // the character beside it
      const show = async () => { await x.apply(); if (!undone) await stage.show(x.who()); };
      const soon = () => { if (!timer) timer = setTimeout(() => { timer = 0; show().catch(() => {}); }, 160); };
      stage = playerStage({ zoom: 3, canMove: () => false, onPick() {}, onMove() {}, extra: x.extra, changed: () => soon(), name: () => r.words?.name || 'character' });

      /** Another picture as large as the paper, its place on the head the same: what is(node) finds of a character. */
      const copyOf = async (who, ways, is) => { const s = await seen(who, ways, is); if (!s) return null; const b = s.parts.brow, dx = b && brow ? b[0] - brow[0] : 0, dy = b && brow ? b[1] - brow[1] : 0, c = blank(); drawOn(c.getContext('2d', { willReadFrequently: true }), s.parts.filter((q) => is(q.node)), l + dx, t + dy); return c; };
      const face = (node2) => /(^|\/)Face\//.test(node2._canvas) || node2._kind === 'face';
      const wornFace = isOwn('face', styleOf('face', model.face).id) ? 20000 : model.face;
      const choices = [
        ...x.parts().filter(([q, , there]) => there && q !== part).map(([q, name]) => [name, () => copyOf(x.who(), seenIn(q), one(q))]),
        ...(k === 'expr' ? [['The plain face it wears', () => copyOf({ face: model.face }, [{ pose: 'stand1', frame: 0, expr: null }], face)], ...Object.entries(EMOTES).map(([e, [name]]) => [`The game’s: ${name}`, () => copyOf({ face: wornFace }, [{ pose: 'stand1', frame: 0, expr: { name: e, frame: 0 } }], face)])] : []),
        ...(k === 'hair' || k === 'face' ? [['One of the game’s...', async () => {
          const n = await x.pickGame(k);
          if (!n) return undefined;
          const z = node.z || key, ways = seenIn(part), c = await copyOf({ [k]: n }, ways, k === 'face' ? face : (q) => /(^|\/)Hair\//.test(q._canvas) && q.z === z);
          // (one that hasn't this expression shows its plain face; one without this part, all of its hair from there)
          return c || (k === 'hair' ? copyOf({ [k]: n }, ways, (q) => /(^|\/)Hair\//.test(q._canvas)) : null);
        }]] : []),
      ];
      const beside = (pe) => {
        const menu = (label, first, fn) => h('label', { class: 'field' }, label, h('select', { onchange: async (e) => {
          const el = e.target, i = el.value;
          if (i === '') { if (fn === trace) trace(null); return; }
          try { const c = i === 'none' ? null : await choices[Number(i)][1](); if (c === null && i !== 'none') toast('It has no picture for this.', true); else if (c !== undefined) fn(c); } catch (err) { toast(err.message, true); }
          if (fn !== trace) el.value = '';
        } }, h('option', { value: '' }, first), fn === start ? h('option', { value: 'none' }, 'Nothing: empty it') : null, choices.map(([name], i) => h('option', { value: i }, name))));
        const trace = (c) => pe.see({ trace: c }), start = (c) => pe.replace(c);
        pe.see({ under, over });
        if (p) { const m = x.middle(part); pe.mirrorAt(m !== null && brow ? brow[0] + m - l : px + w / 2 - l); }
        return h('div', { class: 'draw-beside' }, stage.el, choices.length ? h('div', { class: 'draw-from' }, menu('Trace over', 'Nothing', trace), menu('Start again from', 'As it is', start)) : null);
      };
      const missing = x.isBase() ? x.parts().find(([q, , there]) => !there && q !== part) : null;
      show().then(() => { if (undone) return; const w2 = at?.way; if (w2) stage.setPose(w2.pose); if (w2?.expr) stage.setExpr(w2.expr.name, w2.expr.frame); }).catch(() => {});
      const colour = !x.isBase() && k !== 'skin' ? ` This is for the colour ${x.colourName()} only.` : '';
      const how = await drawWindow({ title: `Draw: ${x.partName(part)}`, pixels: board, shades: () => gameShades(k), next: missing?.[1] || null, beside,
        note: `Draw with the mouse, a pen or a finger; right-click picks a colour, two fingers move and zoom.${colour}`,
        onChange: () => { drawingPicture(file, board); if (node._w !== board.width) place(board, origin); soon(); }, onRoom: (n) => { origin = [origin[0] + n, origin[1] + n]; place(board, origin); } });
      if (how) {
        const cut = trimmed(board);
        if (!cut) toast(was ? 'Nothing is left on it, so it stays as it was. Take it out if you don’t want it.' : 'Nothing is drawn on it, so it was not kept.', !!was);
        else {
          const sent = await x.keepPicture(part, cut.canvas);
          kept = { ...node, origin: [origin[0] - cut.x, origin[1] - cut.y], _w: sent.w, _h: sent.h, _canvas: x.nameOf(sent.name) };
          if (how === 'next') next = missing[0];
        }
      }
    } finally { stage?.stop(); back(); }
    if (x.rec() !== r) return;
    if (!kept) { x.redraw(); return; }
    x.putNode(part, kept);
    x.done(part);
    if (next) await draw(next);
  }
  return { draw };
}
