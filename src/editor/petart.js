/**
 * A pet's own name tag and balloon, cut from one picture: the ends or the corners as they are, and what is between them
 * laid side by side for as long as the name or the words are. That is how the game keeps its own (UI/NameTag.img/pet and
 * UI/ChatBalloon.img/pet, by number); publishing puts a pet's in those files under the pet's number (petParts).
 * Used by the page (petartdialog.js) and the AI's tool.
 */
const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(w)), height: Math.max(1, Math.round(h)) });
const part = (c, x, y, w, h) => { const o = canvasOf(w, h); o.getContext('2d').drawImage(c, x, y, w, h, 0, 0, o.width, o.height); return o; };
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, Math.round(n)));
/** The most of the middle that is laid side by side, unless all of it is asked for: as wide as the game's own balloons'. */
const BIT = 13;

/** Where a tag picture is cut to begin with: how wide its ends are. */
export const tagCuts = (c) => { const end = clamp(c.height * 0.5, 1, Math.max(1, Math.floor((c.width - 1) / 2))); return { left: end, right: end }; };
/** A name tag's parts: { w, c, e: { canvas, origin } }. `all`: its whole middle is laid side by side, and not a bit of it. */
export function cutTag(c, { left, right, all = false }) {
  const l = clamp(left, 1, c.width - 2), r = clamp(right, 1, c.width - l - 1), mid = c.width - l - r, bit = all ? mid : Math.min(4, mid), h = c.height, y = Math.round((h - 11) / 2);   // (the name is 11 pixels tall, in its middle)
  return { w: { canvas: part(c, 0, 0, l, h), origin: [l, y] }, c: { canvas: part(c, l + Math.floor((mid - bit) / 2), 0, bit, h), origin: [0, y] }, e: { canvas: part(c, c.width - r, 0, r, h), origin: [0, y] } };
}

/** Where a balloon picture is cut to begin with: how thick each of its edges is. */
export const balloonCuts = (c) => { const at = (n) => clamp(n * 0.25, 1, Math.max(1, Math.min(12, Math.floor((n - 1) / 2)))), x = at(c.width), y = at(c.height); return { left: x, right: x, top: y, bottom: y }; };
/** The arrow of a balloon that came without one: in the colours of its bottom edge, from inside it down. */
function arrowOf(c, x, bottom) {
  const d = c.getContext('2d', { willReadFrequently: true }).getImageData(clamp(x, 0, c.width - 1), 0, 1, c.height).data, at = (y) => { const i = clamp(y, 0, c.height - 1) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
  let low = c.height - 1; while (low > 0 && at(low)[3] < 60) low--;
  // (its border: from its lowest pixel up to where it is the colour of the inside)
  const top = c.height - bottom, inside = at(top - 1); let first = low; while (first > top && Math.hypot(...at(first - 1).map((v, i) => v - inside[i])) > 40) first--;
  const line = at((first + low) >> 1), css = ([r, g, b, a]) => `rgba(${r}, ${g}, ${b}, ${a / 255})`, start = first - top, end = low - top, H = end + 8, o = canvasOf(13, H), g = o.getContext('2d');
  // (it opens the border, then narrows to its point)
  for (let y = start; y < H; y++) { const down = Math.max(0, y - end), half = 5 - Math.floor(down * 5 / 7); g.fillStyle = css(line); g.fillRect(6 - half, y, half * 2 + 1, 1); if (half > 0 && y < H - 1) { g.fillStyle = css(inside); g.fillRect(6 - half + 1, y, half * 2 - 1, 1); } }
  return { canvas: o, origin: [0, 0] };
}
/** A balloon's parts by the game's names for them. `arrow`: a picture of its own for that, or nothing (one is made). */
export function cutBalloon(c, { left, right, top, bottom, all = false }, arrow = null) {
  const l = clamp(left, 1, c.width - 2), r = clamp(right, 1, c.width - l - 1), t = clamp(top, 1, c.height - 2), b = clamp(bottom, 1, c.height - t - 1), mw = c.width - l - r, mh = c.height - t - b;
  const w = all ? mw : Math.min(BIT, mw), h = all ? mh : Math.min(BIT, mh), x = l + Math.floor((mw - w) / 2), y = t + Math.floor((mh - h) / 2), R = c.width - r, B = c.height - b;
  return {
    nw: { canvas: part(c, 0, 0, l, t), origin: [l, t] }, ne: { canvas: part(c, R, 0, r, t), origin: [0, t] }, sw: { canvas: part(c, 0, B, l, b), origin: [l, 0] }, se: { canvas: part(c, R, B, r, b), origin: [0, 0] },
    n: { canvas: part(c, x, 0, w, t), origin: [0, t] }, s: { canvas: part(c, x, B, w, b), origin: [0, 0] }, w: { canvas: part(c, 0, y, l, h), origin: [l, 0] }, e: { canvas: part(c, R, y, r, h), origin: [0, 0] },
    c: { canvas: part(c, x, y, w, h), origin: [0, 0] }, arrow: arrow ? { canvas: arrow, origin: [0, 0] } : arrowOf(c, x + Math.floor(w / 2), b),
  };
}
/** A colour (#rrggbb) as the game keeps it, and back. */
export const clrOf = (hex) => (0xff000000 | parseInt(String(hex).slice(1), 16)) | 0;
export const hexOf = (clr) => `#${((Number(clr) >>> 0) & 0xffffff).toString(16).padStart(6, '0')}`;
/** Black or white, whichever is read best on the middle of it. */
export function inkOn(canvas) {
  const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(Math.floor(canvas.width / 2), Math.floor(canvas.height / 2), 1, 1).data;
  return d[3] > 60 && d[0] * 0.3 + d[1] * 0.59 + d[2] * 0.11 < 140 ? '#ffffff' : '#000000';
}
