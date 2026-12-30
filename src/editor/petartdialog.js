/** Making a pet's own name tag or balloon from a picture (petart.js cuts it), seen with a name or words in it as it is cut. */
import { h, fill, dialog, pictureUrl } from './ui.js';
import { loadCanvas, shrink } from './picedit.js';
import { keepFrames, trimmed } from './effects.js';
import { picturesWindow } from './pictures.js';
import { bringIn } from './petboard.js';
import { drawBalloon, drawTag } from './pettry.js';
import { balloonCuts, clrOf, cutBalloon, cutTag, inkOn, tagCuts } from './petart.js';

/** `what`: 'tag' or 'balloon'. `o`: { name (the pet's), id, folder }. Resolves the parts as pictures of yours, with the colour of the words, or nothing. */
export function artDialog(what, o) {
  const tag = what === 'tag';
  let pic = null, tall = 0, cuts = null, all = false, ink = '#000000', arrow = null, picName = '';
  return dialog(tag ? 'A name tag of its own' : 'A balloon of its own', (close) => {
    const cv = h('canvas', { class: 'fx-canvas pet-art', width: 420, height: 200, 'aria-label': 'What it looks like' }), src = h('canvas', { class: 'fx-canvas pet-art', width: 420, height: 170, 'aria-label': 'The picture and where it is cut' });
    const note = h('p', { class: 'error', role: 'alert' }), go = h('button', { type: 'button', class: 'primary', disabled: true }, 'Use it'), marks = h('div', { class: 'form-group' });
    const parts = () => (tag ? cutTag(pic, { ...cuts, all }) : cutBalloon(pic, { ...cuts, all }, arrow));
    const nodes = (ps) => ({ ...Object.fromEntries(Object.entries(ps).map(([k, p]) => [k, { origin: p.origin, _w: p.canvas.width, _h: p.canvas.height, _cv: p.canvas }])), clr: clrOf(ink) }), art = { image: (n) => n._cv };
    function draw() {
      const g = cv.getContext('2d'), s = src.getContext('2d');
      for (const [x, c] of [[g, cv], [s, src]]) { x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, c.width, c.height); x.imageSmoothingEnabled = false; }
      if (!pic) return;
      const n = nodes(parts()); g.scale(2, 2);
      if (tag) { drawTag(g, art, n, o.name || 'Pet', 105, 20); drawTag(g, art, n, 'A rather long name', 105, 60); } else { drawBalloon(g, art, n, 'Hi!', 45, 90); drawBalloon(g, art, n, 'Shall we go for a walk now?', 145, 90); }
      const k = Math.max(1, Math.floor(Math.min(400 / pic.width, 150 / pic.height))), x0 = Math.round((420 - pic.width * k) / 2), y0 = Math.round((170 - pic.height * k) / 2);
      s.drawImage(pic, x0, y0, pic.width * k, pic.height * k); s.strokeStyle = '#e8590c'; s.setLineDash([5, 3]);
      const line = (x1, y1, x2, y2) => { s.beginPath(); s.moveTo(x1, y1); s.lineTo(x2, y2); s.stroke(); };
      for (const x of [cuts.left, pic.width - cuts.right]) line(x0 + x * k + 0.5, y0 - 8, x0 + x * k + 0.5, y0 + pic.height * k + 8);
      if (!tag) for (const y of [cuts.top, pic.height - cuts.bottom]) line(x0 - 8, y0 + y * k + 0.5, x0 + pic.width * k + 8, y0 + y * k + 0.5);
      s.setLineDash([]);
    }
    let full = null;
    function size() {
      pic = tall < full.height ? shrink(full, Math.max(3, Math.round(full.width * tall / full.height)), Math.max(3, tall)) : full;
      cuts = tag ? tagCuts(pic) : balloonCuts(pic); controls(); draw();
    }
    function controls() {
      const cut = (key, label, most) => { const r = h('input', { type: 'range', min: 1, max: most, value: cuts[key], oninput: () => { cuts[key] = Number(r.value); draw(); } }); return h('label', { class: 'field' }, h('span', null, label), r); };
      fill(marks, h('label', { class: 'field' }, h('span', null, 'Height (pixels)'), h('input', { type: 'number', min: 3, max: Math.min(200, full.height), value: pic.height, onchange: (e) => { tall = Math.max(3, Math.min(full.height, Math.round(Number(e.target.value)) || tall)); size(); } })),
        cut('left', tag ? 'Left end' : 'Left edge', Math.max(1, Math.floor(pic.width / 2) - 1)), cut('right', tag ? 'Right end' : 'Right edge', Math.max(1, Math.floor(pic.width / 2) - 1)),
        ...(tag ? [] : [cut('top', 'Top edge', Math.max(1, Math.floor(pic.height / 2) - 1)), cut('bottom', 'Bottom edge', Math.max(1, Math.floor(pic.height / 2) - 1))]),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: all, onchange: (e) => { all = e.target.checked; draw(); } }), 'Repeat its whole middle (for a pattern), and not a bit of it'),
        h('label', { class: 'field' }, h('span', null, tag ? 'The name’s colour' : 'The words’ colour'), h('input', { type: 'color', value: ink, oninput: (e) => { ink = e.target.value; draw(); } })),
        tag ? null : h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: async () => { const p = await picturesWindow('pet', { pick: true }); if (p) { arrow = trimmed([await loadCanvas(pictureUrl('pet', p.name, p.at))]).list[0]; draw(); } } }, 'A picture for its arrow...'), arrow ? h('button', { type: 'button', class: 'quiet', onclick: () => { arrow = null; controls(); draw(); } }, 'Make one') : null));
    }
    async function take(p) {
      note.textContent = '';
      try { full = trimmed([await loadCanvas(pictureUrl('pet', p.name, p.at))]).list[0]; if (full.width < 3 || full.height < 3) throw new Error('it is too small'); picName = p.label || p.name; tall = Math.min(full.height, tag ? 21 : 48); size(); ink = inkOn(pic); controls(); draw(); go.disabled = false; } catch (e) { note.textContent = `That picture can’t be used: ${e.message}`; }
    }
    const file = h('input', { type: 'file', accept: 'image/*', hidden: true, onchange: async (e) => { const f = [...e.target.files]; e.target.value = ''; try { take((await bringIn(f, o.folder))[0]); } catch (err) { note.textContent = `That can’t be brought in: ${err.message}.`; } } });
    go.addEventListener('click', async () => {
      go.disabled = true;
      try {
        const ps = parts(), out = { clr: clrOf(ink) };
        const kept = await keepFrames('pet', Object.values(ps).map((p) => ({ canvas: p.canvas, origin: p.origin, delay: 0 })), `${o.id}-${what}`, o.folder);
        Object.keys(ps).forEach((k, i) => { const { delay, ...n } = kept[i]; out[k] = n; });
        close(out);
      } catch (e) { note.textContent = `It couldn’t be kept: ${e.message}`; go.disabled = false; }
    });
    return h('div', { class: 'pet-fit-window' }, h('div', { class: 'pet-fit-stage' }, h('strong', null, 'As it will look'), cv, h('strong', null, 'Where it is cut'), src),
      h('div', { class: 'form' }, h('p', { class: 'muted' }, tag ? 'One picture of an empty tag. Its two ends stay as they are; what is between them grows with the name.' : 'One picture of an empty balloon, without its arrow. Its corners stay as they are; what is between them grows with the words.'),
        h('div', { class: 'side-buttons' }, h('button', { type: 'button', onclick: () => file.click() }, 'Choose a file...'), h('button', { type: 'button', onclick: async () => { const p = await picturesWindow('pet', { pick: true }); if (p) take(p); } }, 'From your pictures...')), file, marks, note, h('div', { class: 'dialog-foot' }, go)));
  }, { wide: true });
}
