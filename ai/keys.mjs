/**
 * The keys AI apps get in with (data/ai/keys.json): only a print of each is kept, so one is shown once, when it is made.
 * A key says what whoever has it may do: publish (what it makes goes into the game), scripts (it may write scripts, which
 * the game server runs).
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';

const print = (key) => crypto.createHash('sha256').update(String(key)).digest('hex');
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
export const looksLikeKey = (s) => /^voyage_[A-Za-z0-9]{40}$/.test(s);

export class Keys {
  constructor(dir) {
    this.file = path.join(dir, 'keys.json');
    try { this.list = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.list = []; }
    if (!Array.isArray(this.list)) this.list = [];
  }
  save() {
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.list, null, 1), { mode: 0o600 });
    fs.renameSync(tmp, this.file);
  }
  /** The keys as the page lists them: without their prints. */
  shown() { return this.list.map(({ print: p, ...k }) => k); }
  /** A new key; the one time it is told. */
  make({ name, publish = true, scripts = false } = {}) {
    if (this.list.length >= 50) throw Object.assign(new Error('There are 50 keys already. Take one away first.'), { status: 400 });
    const key = `voyage_${Array.from({ length: 40 }, () => LETTERS[crypto.randomInt(LETTERS.length)]).join('')}`;
    const k = { id: crypto.randomBytes(6).toString('hex'), name: String(name || '').trim().slice(0, 60) || 'My AI app', publish: !!publish, scripts: !!scripts, made: Date.now(), used: 0, app: '', end: key.slice(-4), print: print(key) };
    this.list.push(k); this.save();
    const { print: p, ...rest } = k;
    return { ...rest, key };
  }
  change(id, { name, publish, scripts }) {
    const k = this.list.find((x) => x.id === id);
    if (!k) throw Object.assign(new Error('There is no such key.'), { status: 404 });
    if (typeof name === 'string' && name.trim()) k.name = name.trim().slice(0, 60);
    if (typeof publish === 'boolean') k.publish = publish;
    if (typeof scripts === 'boolean') k.scripts = scripts;
    this.save();
  }
  remove(id) { const n = this.list.length; this.list = this.list.filter((k) => k.id !== id); if (this.list.length !== n) this.save(); }
  /** Whose key this is, or null. */
  find(key) {
    if (!looksLikeKey(key)) return null;
    const p = Buffer.from(print(key), 'hex');
    return this.list.find((k) => { const q = Buffer.from(k.print, 'hex'); return q.length === p.length && crypto.timingSafeEqual(p, q); }) || null;
  }
  /** Notes when a key was last used, and by what app; written at most once a minute. */
  touch(k, app) {
    const now = Date.now(), name = String(app || '').replace(/[^\x20-\x7e]/g, '').slice(0, 60);
    if (now - k.used < 60000 && (!name || name === k.app)) return;
    k.used = now; if (name) k.app = name;
    try { this.save(); } catch { /* it is only when it was used */ }
  }
}
