/** Recolours pictures away from the page (LookArt.recolourMany): a few at a time, each given back as a PNG with its name. */
import { MADE_PIC } from './uilook.js';
import { recolourPixels, printOf } from './recolour.js';

async function one({ path, blob, bytes: raw, url }, f) {
  const bytes = raw ? new Blob([raw], { type: 'image/png' }) : blob || await fetch(url).then((r) => (r.ok ? r.blob() : null));
  if (!bytes) return null;
  const bmp = await createImageBitmap(bytes), { width: w, height: h } = bmp, c = new OffscreenCanvas(w, h), g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(bmp, 0, 0);
  const img = g.getImageData(0, 0, w, h);
  recolourPixels(img.data, f);
  g.putImageData(img, 0, 0);
  return { path, name: MADE_PIC + printOf(g.getImageData(0, 0, w, h).data, w, h), w, h, blob: await c.convertToBlob({ type: 'image/png' }) };
}
self.onmessage = async ({ data }) => self.postMessage((await Promise.all(data.jobs.map((j) => one(j, data.f).catch(() => null)))).filter(Boolean));
