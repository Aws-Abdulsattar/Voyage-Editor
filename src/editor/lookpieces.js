/**
 * What the UI and Login screen tabs can do to one window, or one step of the login, beside changing its pictures: move, hide, resize, fade, recolour and reword any
 * single thing it draws, or all that is in an area of it; give all of it another size or font; and put pictures and
 * texts of yours on it (loginscreens.js, whose tools these go on from). Kept in COLOURS / places / <window>, or
 * LOGIN / screens / <step>, and worked out by the client's own code for it (lookrules.js).
 */
import { h, toast } from './ui.js';
import { loginUi } from './loginscreens.js';
import { LOGIN_STEPS } from './uilook.js';
import { FACES, readPlaces, ruleFor, fontFor, wordsFor, isGround, versionFor } from './lookrules.js';

const near = (a, b, d) => Math.abs(a - b) <= d, NAMES = { text: 'Text', box: 'Box', area: 'Area' };

/** `host` as loginUi's, with keysOf(pic): the pictures of a piece, and nameOf(pic). */
export function windowUi(host) {
  const UI = !host.login, base = loginUi({ ...host, ui: UI, shifted, versionOf: (s) => keyOf(s), zoomOf: () => (isBar() ? barAt().k : 1) }), pen = document.createElement('canvas').getContext('2d'), keys = new Map();
  let sel = null, screen = null, drag = null, ready = null, made = '';
  const keysOf = (pic) => { if (!keys.has(pic)) keys.set(pic, host.keysOf(pic)); return keys.get(pic); };
  const can = (s = screen) => !!s && s.cls !== 'Tip';
  // the bar is laid out on the player's screen: `bar` is the size of one, for which it can have a version of its own
  let bar = [800, 600];
  const isBar = (s = screen) => UI && s?.cls === 'StatusBar', named = ([w, h], by = ' × ') => `${w}${by}${h}`, versions = () => Object.keys(base.data().places || {}).filter((k) => /^StatusBar@/.test(k));
  /** Where the bar begins on that screen, and whether its quick slots are beside it: as the client lays it out (statusbar.js). */
  function barAt() { const k = host.theirs() ? 1 : ready?.k || 1, w = bar[0] / k, side = w >= 955; return { k, side, x: Math.floor(side ? Math.min((w - 800) >> 1, w - 955) : (w - 800) >> 1), y: Math.ceil(bar[1] / k) - 600 }; }
  const isQuick = (o) => o.x >= 647 && o.y >= 449 && (o.k === 't' ? o.y : o.y + o.h) <= 529 && isBar();
  /** How far a drawing is from where it was recorded: with the board it is on, or beside the bar on a wide screen. */
  const shift = (o) => (isBar() ? (isQuick(o) && barAt().side ? [155, 71] : [0, 0]) : base.shift(o));
  const putOf = (o) => { if (!isBar()) return base.putOf(o); const { k, x, y } = barAt(); return { x: x * k, y: y * k, kx: k, ky: k }; };
  const keyOf = (s = screen) => (UI ? (isBar(s) ? versionFor(versions(), 'StatusBar', ...bar) : s.cls) : base.stepOf(s)), partOf = (s) => (UI ? base.data().places : base.data().screens)?.[keyOf(s)];
  const pieces = () => (screen && partOf(screen)?.pieces) || {};
  /** Where a drawing is before its rule: what is on a board of the login goes with it. */
  const at = (o) => { const [x, y] = o.boxes || isBar() ? shift(o) : [0, 0]; return x || y ? { ...o, x: o.x + x, y: o.y + y } : o; };
  /** A board was moved: what was said of the words and boxes on it is for where they are now. */
  function shifted(name, dx, dy) {
    before = (o) => { const p = at(o); return o.boxes?.includes(name) ? { ...p, x: p.x - dx, y: p.y - dy } : p; };
    for (const r of Object.values(pieces())) if (r.at && r.kind !== 'area' && screen.ops.some((o) => o.boxes?.includes(name) && o.k !== 'i' && same(r, targetOf(o)))) r.at = [Math.round(r.at[0] + dx), Math.round(r.at[1] + dy), ...r.at.slice(2)];
    before = null;
  }
  /** Which rule is for a thing ({ pic } or { kind, at }), or null. */
  const idOf = (t) => Object.keys(pieces()).find((k) => { const r = pieces()[k]; return t.pic ? r.pic === t.pic : r.kind === t.kind && near(r.at[0], t.at[0], t.kind === 'text' ? 6 : 1) && near(r.at[1], t.at[1], t.kind === 'text' ? 2 : 1) && (t.kind === 'text' || (near(r.at[2], t.at[2], 1) && near(r.at[3], t.at[3], 1))); }) ?? null;
  const get = (t) => { const id = idOf(t); return id === null ? {} : pieces()[id]; };
  /** Writes to a thing's rule, made when there is none yet and gone when it says nothing. */
  function write(t, fn) {
    const all = (base.part(keyOf()).pieces ??= {});
    let id = idOf(t);
    if (id === null) { id = String(Math.max(-1, ...Object.keys(all).map(Number)) + 1); all[id] = t.pic ? { pic: t.pic } : { kind: t.kind, at: t.at.map(Math.round) }; }
    const r = all[id];
    fn(r);
    if (r.move && !r.move[0] && !r.move[1]) delete r.move;
    if (!Object.keys(r).some((k) => !['pic', 'kind', 'at'].includes(k))) delete all[id];
  }
  const put = (t, k, v) => base.change(() => write(t, (r) => { if (v === undefined) delete r[k]; else r[k] = v; }));
  const move = (t, dx, dy) => base.change(() => write(t, (r) => { r.move = [Math.round((r.move?.[0] || 0) + dx), Math.round((r.move?.[1] || 0) + dy)]; }));
  /** What a drawing is, as a rule has it. */
  let before = null;   // (while a board is being moved: where its things were)
  const targetOf = (o0) => { const o = o0.k === 'i' ? o0 : before ? before(o0) : at(o0); return o.k === 'i' ? { pic: host.pieceOf(o.p) } : o.k === 't' ? { kind: 'text', at: [o.x, o.y] } : { kind: 'box', at: [o.x, o.y, o.w, o.h] }; };
  const same = (a, b) => !!a && !!b && (a.pic ? a.pic === b.pic : a.kind === b.kind && a.at.every((v, i) => near(v, b.at[i], 1)));
  function sequence(s) {
    screen = s;
    const own = partOf(s), part = UI ? own : own?.pieces ? { pieces: own.pieces } : null, now = JSON.stringify([s.id, keyOf(s), part || null]);
    if (now !== made) { made = now; ready = readPlaces(part, keysOf); }
    return base.sequence(s);
  }
  /** What becomes of a drawing: as ruleFor has it, with a drag that is on. `d`: where it is, when a picture's own place was changed. */
  function ruleOf(o0, d = null) {
    const o = d ? { ...o0, x: d.x, y: d.y, w: d.w, h: d.h } : at(o0);
    if (host.theirs() || !can()) return null;
    let r = ready ? ruleFor(ready, o.k === 'i' ? 'picture' : o.k === 't' ? 'text' : 'box', o.k === 't' ? o.t : o.p, o.x, o.y, o.k === 't' ? 0 : o.w, o.k === 't' ? 0 : o.h) : null;
    if (drag) {
      const t = drag.target, [ax, ay, aw, ah] = t.at || [], w = o.k === 't' ? 0 : o.w, hh = o.k === 't' ? 0 : o.h;
      if (t.kind === 'area' ? o.x >= ax - 1 && o.y >= ay - 1 && o.x + w <= ax + aw + 1 && o.y + hh <= ay + ah + 1 : same(t, targetOf(o0))) r = { size: 1, see: 1, hide: false, ...r, dx: (r?.dx || 0) + drag.dx, dy: (r?.dy || 0) + drag.dy };
    }
    return r;
  }
  const seeAll = () => (host.theirs() ? 1 : ready?.see ?? 1), face = () => (host.theirs() ? null : ready?.face);
  const fontOf = (o, r) => (host.theirs() ? o.f : fontFor(o.f, r, face()));
  /** Where a drawing is now. */
  function rectOf(o0) {
    const o = at(o0), r = ruleOf(o0), k = r?.size || 1, dx = r?.dx || 0, dy = r?.dy || 0;
    if (o.k !== 't') return { x: o.x + dx - (o.w * (k - 1)) / 2, y: o.y + dy - (o.h * (k - 1)) / 2, w: o.w * k, h: o.h * k };
    pen.font = fontOf(o, r);
    const w = pen.measureText(wordsFor(o.t, r)).width, size = Number(/([\d.]+)px/.exec(pen.font)?.[1]) || 12;
    return { x: o.x + dx - (o.al === 'center' ? w / 2 : o.al === 'right' || o.al === 'end' ? w : 0), y: o.y + dy - (o.b === 'top' ? 0 : o.b === 'middle' ? size / 2 : size), w, h: size + 2 };
  }
  const seen = (d, t) => ({ x: d.x * t.kx + t.x, y: d.y * t.ky + t.y, w: d.w * t.kx, h: d.h * t.ky });
  /** Where what is picked is: its frame on the window (on the login as it is sized). */
  function selRects() {
    if (!sel) return [];
    if (sel.kind === 'area') { const m = get(sel).move || [0, 0]; return [seen({ x: sel.at[0] + m[0] + (drag?.dx || 0), y: sel.at[1] + m[1] + (drag?.dy || 0), w: sel.at[2], h: sel.at[3] }, putOf({ on: 'stage' }))]; }
    return screen.ops.filter((o) => o.k !== 'i' && same(sel, targetOf(o))).map((o) => seen(rectOf(o), putOf(o)));
  }
  const words = (t) => screen.ops.find((o) => o.k === 't' && same(t, targetOf(o)));
  const nameOf = (t) => (t.pic ? host.nameOf(t.pic) : t.kind === 'text' ? `“${(get(t).say || words(t)?.t || 'Text').trim().slice(0, 24)}”` : NAMES[t.kind]);

  /** The tools for one thing of the window; `more`: those a picture has already (moving it where every window has it). */
  function tools(t, { moves = true } = {}) {
    const r = get(t), o = t.kind === 'text' ? words(t) : t.kind === 'box' ? screen.ops.find((x) => x.k === 'r' && same(t, targetOf(x))) : null, m = r.move || [0, 0], area = t.kind === 'area', set = (k, plain) => (v) => write(t, (x) => { if (v === plain) delete x[k]; else x[k] = v; });
    const say = base.live((v) => write(t, (x) => { if (v === o?.t || !v) delete x.say; else x.say = v; }));
    return [
      moves ? h('div', { class: 'look-move' }, base.number('Moved right', m[0], (v) => move(t, v - m[0], 0)), base.number('down', m[1], (v) => move(t, 0, v - m[1])), h('span', { class: 'muted' }, 'pixels, or drag it with Move')) : null,
      t.kind === 'text' ? [h('label', { class: 'look-word' }, 'What it says', h('input', { type: 'text', maxLength: 200, value: r.say ?? o?.t ?? '', oninput: (e) => say.on(e.target.value), onchange: say.done })), h('p', { class: 'muted' }, 'For words that are always the same. For a number or a name, write {} where the game’s goes: “{} mesos”.'),
        base.colour('Colour', r.ink || o?.c, (c) => write(t, (x) => { x.ink = c; }), r.ink ? () => put(t, 'ink') : null), base.colour('Outline', r.edge, (c) => write(t, (x) => { x.edge = c; }), () => put(t, 'edge')),
        base.slide('Letters', Math.round(r.font || Number(/([\d.]+)px/.exec(o?.f || '')?.[1]) || 12), 6, 48, ' px', (v) => write(t, (x) => { x.font = v; })),
        base.choose('Font', r.face || '', [['', 'As it is'], ...FACES.map((f) => [f, f])], (v) => put(t, 'face', v || undefined)), base.tick('Bold', r.bold ?? /bold/.test(o?.f || ''), (v) => put(t, 'bold', v === /bold/.test(o?.f || '') ? undefined : v))] : null,
      t.kind === 'box' ? base.colour('Colour', r.ink || o?.c, (c) => write(t, (x) => { x.ink = c; }), r.ink ? () => put(t, 'ink') : null) : null,
      area || (t.pic && host.isSet(t.pic)) ? null : base.slide('Size', Math.round(r.size || 100), 25, 400, '%', set('size', 100)), base.slide('Solid', Math.round((r.see ?? 1) * 100), 0, 100, '%', (v) => set('see', 1)(v / 100)),
      t.pic && !host.isSet(t.pic) ? base.tick('Turned round', !!r.flip, (v) => put(t, 'flip', v || undefined)) : null,
      base.tick(area ? 'Hide all that is in it' : 'Hide it here', !!r.hide, (v) => put(t, 'hide', v || undefined)),
      h('div', { class: 'side-buttons' }, base.btn('Back as it was', () => { const id = idOf(t); if (id !== null) base.change(() => { delete base.part(keyOf()).pieces[id]; }); }, { disabled: idOf(t) === null }))];
  }
  function pieceSide() {
    if (!sel) return base.pieceSide();
    return h('section', { class: 'group look-piece' }, h('h3', null, nameOf(sel)), h('p', { class: 'muted' }, sel.kind === 'area' ? 'Everything wholly inside the frame: pictures, text, icons, and where they are clicked. It goes for every page of it.' : sel.kind === 'text' ? UI ? 'What this window writes here, on every page of it.' : 'What the login writes here.' : UI ? 'A plain box this window fills with a colour.' : 'A plain box the login fills with a colour.'), tools(sel));
  }
  /** The window itself: its size, how solid it is, its font, what is yours on it and what was changed in it. */
  /** The size of the screen the bar is shown on, and whether that size has a bar of its own. */
  function sizeSide() {
    if (!isBar()) return UI ? null : base.sizeSide();
    const key = keyOf(), own = key === `StatusBar@${named(bar, 'x')}`, SIZES = [[800, 600], [1024, 768], [1280, 720], [1280, 960], [1366, 768], [1600, 900], [1920, 1080], [2560, 1440]], all = versions().map((k) => k.split('@')[1].split('x').map(Number)), some = [...SIZES];
    for (const v of [...all, bar]) if (!some.some((x) => named(x) === named(v))) some.push(v);
    some.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const go = (v) => { bar = v; sel = null; base.pick(null); host.sized(); }, put = [...bar], num = (i, label) => h('label', null, label, h('input', { type: 'number', min: [800, 400][i], max: [3840, 2160][i], value: bar[i], onchange: (e) => { put[i] = Math.max([800, 400][i], Math.min([3840, 2160][i], Math.round(Number(e.target.value)) || bar[i])); } }));
    return h('section', { class: 'group look-size' }, h('h3', null, 'Size of the screen'),
      h('select', { 'aria-label': 'Size of the screen', onchange: (e) => go(e.target.value.split('x').map(Number)) }, some.map((v) => h('option', { value: named(v, 'x'), selected: named(v) === named(bar) }, `${named(v, ' by ')}${all.some((x) => named(x) === named(v)) ? ' (has its own bar)' : named(v) === '800 × 600' ? ' (the game’s)' : ''}`))),
      h('div', { class: 'look-move' }, num(0, 'Or'), num(1, 'by'), base.btn('Use it', () => go(put))),
      h('p', { class: 'muted' }, own ? `This is the bar for screens of ${named(bar, ' by ')} and larger${all.length > 1 ? ', up to the next size with one of its own' : ''}. What you move or add here is for those only.`
        : key === 'StatusBar' ? 'This is the bar for every size without one of its own: what you move or add here shows on all of those.' : `This size uses the bar for ${key.split('@')[1].replace('x', ' by ')}: changes here are to that one.`),
      h('div', { class: 'side-buttons' }, own ? base.btn('Remove this version', () => { if (confirm(`Remove the bar for ${named(bar, ' by ')}? That size goes back to the one it had before (you can undo it).`)) { base.change(() => { delete base.data().places[key]; }); host.sized(); } })
        : base.btn(`Make a version for ${named(bar, ' by ')}`, () => { const from = structuredClone(partOf(screen) || {}); base.change(() => { Object.assign(base.part(`StatusBar@${named(bar, 'x')}`), from); }); host.sized(); toast(`The bar has a version for ${named(bar, ' by ')} now, begun from the one it had.`); }, { class: 'primary', disabled: named(bar) === '800 × 600', title: 'It begins as the bar is here, and can then be changed by itself' })),
      h('p', { class: 'muted' }, 'It is the Screen Size option of the game, divided by its UI Size. Pictures given to a button or background are in every version; to have another only here, hide the piece here and add your own.'));
  }
  function windowSide() {
    if (!UI) return h('section', { class: 'group' }, h('h3', null, 'Pieces of this screen'), h('p', { class: 'muted' }, 'With Move, drag any piece. Drag across the background to take in everything there (the whole channel list, say) and move it together.'), everything(), changedHere());
    const w = base.has(keyOf()), set = (k, plain) => (v) => { const p = base.part(keyOf()); if (v === plain) delete p[k]; else p[k] = v; }, tip = !can();
    return h('section', { class: 'group' }, h('h3', null, isBar() ? 'The bar' : 'This window'),
      tip ? null : base.slide('Size', Math.round(w.size || 100), 50, 300, '%', (v) => { set('size', 100)(v); host.resized(true); }), base.slide('Solid', Math.round((w.see ?? 1) * 100), 0, 100, '%', (v) => set('see', 1)(v / 100)),
      base.choose('Font', w.face || '', [['', 'The game’s'], ...FACES.map((f) => [f, f])], (v) => base.change(() => set('face', '')(v))),
      tip ? h('p', { class: 'muted' }, 'A tooltip is as large as what is in it, so its pieces can’t be moved one by one.') : [h('p', { class: 'muted' }, 'With Move, drag any piece. Drag across its background to take in everything there and move it together.'), base.addSide(),
        everything(),
        changedHere()]);
  }
  function changedHere() {
    const rules = Object.values(pieces());
    return rules.length ? h('div', { class: 'login-items' }, h('span', { class: 'muted' }, 'Moved or changed here'), rules.map((r) => base.btn(`${nameOf(r)}${r.hide ? ' (hidden)' : ''}`, () => { if (r.pic) host.pickPic(r.pic); else { pickThing({ kind: r.kind, at: r.at }); host.picked(); } }))) : null;
  }
  let open = false;
  /** All that the window shows, to pick what is hidden, very small or under something else. */
  function everything() {
    const all = [], seen = new Set();
    for (const o of screen.ops) { if (o.k === 'i' && !host.isPiece(o.p)) continue; const t = targetOf(o), k = JSON.stringify(t); if (!seen.has(k) && all.length < 400) { seen.add(k); all.push(t); } }
    return h('details', { class: 'look-box', open, ontoggle: (e) => { open = e.target.open; } }, h('summary', null, 'All its pieces'),
      h('div', { class: 'login-items look-all' }, all.map((t) => base.btn(`${nameOf(t)}${get(t).hide ? ' (hidden)' : ''}`, () => { if (t.pic) host.pickPic(t.pic); else { pickThing(t); host.picked(); } }))));
  }
  function pickThing(t) { base.pick(null); sel = t; }
  /** An area drawn across a box takes in all of it, not the few of its nine small pictures that are inside: those would be torn off. */
  function whole([x, y, w, h]) {
    const boxes = []; let last = null;
    for (const o0 of screen.ops) {
      const set = o0.k === 'i' ? host.pieceOf(o0.p) : null;
      if (!set || !host.isSet(set)) { last = null; continue; }
      const o = at(o0);
      if (last?.set !== set) boxes.push(last = { set, parts: [], x: o.x, y: o.y, r: o.x, b: o.y });
      last.parts.push(o); last.x = Math.min(last.x, o.x); last.y = Math.min(last.y, o.y); last.r = Math.max(last.r, o.x + o.w); last.b = Math.max(last.b, o.y + o.h);
    }
    let r = x + w, b = y + h;
    const inside = (o) => o.x >= x - 1 && o.y >= y - 1 && o.x + o.w <= r + 1 && o.y + o.h <= b + 1;
    for (let i = 0, more = true; more && i < 5; i++) {
      more = false;
      for (const s of boxes) {
        if (isGround(screen, s.r - s.x, s.b - s.y) || !s.parts.some(inside) || s.parts.every(inside)) continue;
        x = Math.min(x, s.x); y = Math.min(y, s.y); r = Math.max(r, s.r); b = Math.max(b, s.b); more = true;
      }
    }
    return [x, y, r - x, b - y].map(Math.round);
  }
  return { ...base, sequence, ruleOf, rectOf, fontOf, wordsFor, seeAll, targetOf, selRects, tools, pieceSide, windowSide, can, move, whole, pickThing,
    at: (s) => { screen = s; base.at(s); }, pick: (e) => { sel = null; base.pick(e); }, isPicked: (o) => same(sel, targetOf(o)),
    shift, putOf, sizeSide, keyOf, isBar, versionsOf: (cls) => Object.keys(base.data().places || {}).filter((k) => k === cls || k.startsWith(`${cls}@`)),
    canvas: () => (isBar() ? { w: bar[0], h: bar[1] } : null),
    ...(UI ? { boardOf: () => null, screenSide: () => null, wholeSide: () => null } : null),
    nameOf: (e) => (e.key ? base.nameOf(e) : nameOf(targetOf(e))),
    moveBy: (dx, dy) => { if (sel) { if (dx || dy) move(sel, dx, dy); } else base.moveBy(dx, dy); },
    remove: () => { if (sel) { put(sel, 'hide', true); toast('Hidden. It is in the list under This window.'); } else base.remove(); },
    scale: () => (host.theirs() || isBar() ? 1 : ready?.k || 1),
    get sel() { return sel ? { ...sel, thing: true, key: 'thing' } : base.sel; },
    set drag(v) { if (v?.target) drag = v; else { drag = null; base.drag = v; } }, get drag() { return drag || base.drag; },
    changedIn: (s) => (UI ? Object.keys(base.data().places || {}).some((k) => k === s.cls || k.startsWith(`${s.cls}@`)) : base.changedIn(s)),
    changes() {
      const out = UI ? [] : base.changes(), all = (UI ? base.data().places : base.data().screens) || {};
      for (const [cls, p] of Object.entries(all)) {
        const [name, size] = cls.split('@'), win = UI ? `${host.windowName(name)}${size ? `, ${size.replace('x', ' by ')}` : ''}` : LOGIN_STEPS[cls], take = (fn) => () => base.change(() => { fn(base.part(cls)); });
        if (UI) for (const [k, name] of [['size', 'its size'], ['see', 'how solid it is'], ['face', 'its font']]) if (p[k] !== undefined) out.push({ name: `${win}: ${name}`, take: take((x) => { delete x[k]; }) });
        for (const [id, r] of Object.entries(p.pieces || {})) out.push({ name: `${win}: ${r.pic ? host.nameOf(r.pic) : r.say ? `“${r.say.slice(0, 24)}”` : NAMES[r.kind]}${r.hide ? ' (hidden)' : r.move ? ' (moved)' : ''}`, take: take((x) => { delete x.pieces[id]; }) });
        if (UI) for (const [id, i] of Object.entries(p.pictures || {})) out.push({ name: `${win}: ${i.name || (i.text ? `“${i.text.slice(0, 24)}”` : 'Picture')}`, take: take((x) => { delete x.pictures[id]; }) });
      }
      return out;
    } };
}
