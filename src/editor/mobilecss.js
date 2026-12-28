/**
 * What a look gives MOBILE UI, as CSS. The same as in Voyage-Client's src/ui/kit/look.js, so that the preview is what
 * players get: change both together.
 */
const COLOUR = /^(#[0-9a-f]{6}|rgba?\([0-9., ]{5,40}\))$/i;
export const IN_CSS = /#[0-9a-f]{6}\b|#[0-9a-f]{3}\b|rgba?\([^)]*\)/gi;
/** A colour of a style sheet as a look has it: "#rrggbb", or "rgba(r, g, b, a)" when it is see-through. */
export function cssColour(c) {
  let m = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(c);
  if (m) return `#${m[1]}${m[1]}${m[2]}${m[2]}${m[3]}${m[3]}`.toLowerCase();
  if (c[0] === '#') return c.toLowerCase();
  m = (c.match(/[\d.]+/g) || []).map(Number);
  return m.length < 4 || m[3] >= 1 ? `#${m.slice(0, 3).map((v) => v.toString(16).padStart(2, '0')).join('')}` : `rgba(${m.join(', ')})`;
}
export const SELECTOR = /^(?=.*\.(?:mh|tc)-)[a-z.][a-z0-9.-]*(?::(?:active|disabled|focus)|::(?:before|after))?(?: (?:> )?[a-z.][a-z0-9.-]*(?::(?:active|disabled|focus)|::(?:before|after))?)*$/i;
export const PICTURE = /^_custom\/ui\/[A-Za-z0-9_-]+\.png$/;
/**
 * What a rule of a look is as CSS: fill (a colour, or [top, bottom]), picture ({ _canvas }) with fit ('stretch', 'cover',
 * 'whole', 'tile' or 'frame', whose corners of `corner` px keep their size), ink (text and icons), edge and line (its
 * outline and how thick), round (corners), see (0 to 1), shadow (false: none), move ([right, down]), size (percent),
 * icon (a picture in place of the drawn one), hide.
 */
export function ruleCss(sel, r, urlOf) {
  if (!SELECTOR.test(sel) || !r || typeof r !== 'object') return '';
  const root = /(^| )\.tc-/.test(sel) ? '.touch-controls' : '.mhud', at = `${root} ${sel}`, out = [], more = [];
  const colour = (c) => typeof c === 'string' && COLOUR.test(c), num = (v, lo, hi) => typeof v === 'number' && v >= lo && v <= hi, pic = (p) => typeof p?._canvas === 'string' && PICTURE.test(p._canvas);
  if (colour(r.fill)) out.push(`background: ${r.fill}`); else if (Array.isArray(r.fill) && r.fill.length === 2 && r.fill.every(colour)) out.push(`background: linear-gradient(180deg, ${r.fill[0]}, ${r.fill[1]})`);
  if (pic(r.picture)) {
    const url = `url("${urlOf(r.picture._canvas)}")`, n = num(r.corner, 1, 200) ? r.corner : 8;
    if (r.fit === 'frame') out.push('background: none', `border: ${n}px solid transparent`, `border-image: ${url} ${n} fill / ${n}px stretch`, 'box-shadow: none', '-webkit-backdrop-filter: none', 'backdrop-filter: none');
    else out.push(`background-image: ${url}`, `background-position: center`, `background-repeat: ${r.fit === 'tile' ? 'repeat' : 'no-repeat'}`, `background-size: ${{ cover: 'cover', whole: 'contain', tile: 'auto' }[r.fit] || '100% 100%'}`);
  }
  if (colour(r.ink)) out.push(`color: ${r.ink}`);
  if (colour(r.edge) || r.line === 0) { const w = num(r.line, 0, 20) ? r.line : 1; out.push('border-color: transparent', w ? `outline: ${w}px solid ${r.edge}` : 'outline: 0', `outline-offset: ${-w}px`); if (!w) out.push('box-shadow: none'); }
  if (num(r.round, 0, 200)) out.push(`border-radius: ${r.round}px`);
  if (num(r.see, 0, 1)) out.push(`opacity: ${r.see}`);
  if (r.shadow === false) out.push('box-shadow: none');
  if (Array.isArray(r.move) && r.move.length === 2 && r.move.every((v) => num(v, -2000, 2000))) out.push(`translate: ${r.move[0]}px ${r.move[1]}px`);
  if (num(r.size, 25, 400)) out.push(`zoom: ${r.size / 100}`);
  if (r.hide === true) out.push('display: none !important');
  if (pic(r.icon)) more.push(`${at} svg { background: url("${urlOf(r.icon._canvas)}") center / contain no-repeat; }`, `${at} svg > * { display: none; }`);
  return [out.length ? `${at} { ${out.join('; ')}; }` : '', ...more].filter(Boolean).join('\n');
}
/** The rules of a look as one sheet: what every panel has first, so that a panel's own comes over it. */
export function rulesCss(rules, urlOf) {
  return Object.entries(rules || {}).sort(([a], [b]) => (b === '.mh-glass') - (a === '.mh-glass')).map(([sel, r]) => ruleCss(sel, r, urlOf)).filter(Boolean).join('\n');
}
/** A style sheet with some colours in place of others ({ colour: colour }, as cssColour writes them). */
export const swapColours = (css, to) => (to ? css.replace(IN_CSS, (c) => to[cssColour(c)] || c) : css);
