/**
 * What AI apps changed, and what was there before, so that any of it can be undone (data/ai/history.json, and the files as
 * they were in data/ai/files by a print of what is in them). A change is one call of a tool: every file the store writes
 * or takes out while it runs is kept as it was. What only follows from the rest (the customs folder's copies) isn't: it is
 * made again from what is put back.
 */
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { AsyncLocalStorage } from 'async_hooks';
import { watchWrites } from '../store.mjs';

const MOST = 400;
/** Lists many things are in: put back only when nothing else has changed them since. */
const SHARED = /(?:folders|numbers|lengths|unused)\.json$/;
const print = (b) => crypto.createHash('sha256').update(b).digest('hex').slice(0, 40);
const read = (f) => { try { return fs.readFileSync(f); } catch { return null; } };

export class History {
  constructor(store, dir) {
    this.store = store; this.dir = dir; this.file = path.join(dir, 'history.json'); this.files = path.join(dir, 'files');
    this.now = new AsyncLocalStorage(); this.told = () => {};
    try { this.list = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch { this.list = []; }
    if (!Array.isArray(this.list)) this.list = [];
    this.next = this.list.reduce((m, e) => Math.max(m, e.id), 0) + 1;
    watchWrites((file, own) => {
      const call = this.now.getStore();
      if (!call || call.files.has(file) || file.startsWith(dir + path.sep)) return;
      if (!own && file.startsWith(store.customs + path.sep)) return;
      if (path.basename(file) === 'customs-written.json' || path.basename(file) === 'editor-id') return;
      const was = read(file);
      call.files.set(file, was ? this.keep(was) : null);
    });
  }
  keep(bytes) {
    const name = print(bytes), file = path.join(this.files, name);
    if (!fs.existsSync(file)) { fs.mkdirSync(this.files, { recursive: true }); fs.writeFileSync(`${file}.tmp`, bytes); fs.renameSync(`${file}.tmp`, file); }
    return name;
  }
  /** A call begins. Requests made for it run in during(call, fn). */
  begin(who, tool, says) { return { who, tool, says, files: new Map(), done: [] }; }
  during(call, fn) { return this.now.run(call, fn); }
  /** Where a file is told by: from the data folder, or from the customs folder. */
  nameOf(file) { for (const [k, d] of [['data', this.store.dir], ['customs', this.store.customs]]) if (file.startsWith(d + path.sep)) return `${k}/${path.relative(d, file).split(path.sep).join('/')}`; return null; }
  fileOf(name) { const i = name.indexOf('/'); return path.join(name.slice(0, i) === 'data' ? this.store.dir : this.store.customs, name.slice(i + 1)); }
  /** A call has ended: what it changed becomes one entry; null when it changed nothing. */
  end(call, { undid = null } = {}) {
    const files = [];
    for (const [file, was] of call.files) {
      const name = this.nameOf(file), b = read(file), is = b ? print(b) : null;
      if (name && is !== was) files.push([name, was, is]);
    }
    if (!files.length) return null;
    const e = { id: this.next++, at: Date.now(), who: call.who, tool: call.tool, says: String(call.says || call.tool).slice(0, 300), done: call.done.slice(0, 60), files };
    if (undid) e.undid = undid;
    this.list.push(e);
    this.save(); this.told(e);
    return e;
  }
  /** A call that went wrong: every file as it was before it. */
  back(call) {
    const list = [...call.files].filter(([file, was]) => { const b = read(file); return (b ? print(b) : null) !== was; }).map(([file, was]) => [file, was ? read(path.join(this.files, was)) : null]);
    if (list.length) this.store.putBack(list);
    call.files.clear();
  }
  save() {
    const gone = this.list.length > MOST ? this.list.splice(0, this.list.length - MOST) : [];
    fs.mkdirSync(this.dir, { recursive: true });
    fs.writeFileSync(`${this.file}.tmp`, JSON.stringify(this.list)); fs.renameSync(`${this.file}.tmp`, this.file);
    if (!gone.length) return;
    const used = new Set(this.list.flatMap((e) => e.files.map((f) => f[1])));
    for (const e of gone) for (const [, was] of e.files) if (was && !used.has(was)) fs.rmSync(path.join(this.files, was), { force: true });
  }
  /** The newest first, as they are shown. */
  shown(most = 60) { return this.list.slice(-most).reverse().map(({ files, ...e }) => ({ ...e, files: files.length })); }
  /**
   * Undoes these entries, the newest first. One whose files were changed again since is left, unless `force`. Gives
   * { undone: [ids], left: [{ id, why }], entry } (entry: the undoing itself, which can be undone too).
   */
  undo(ids, who, force = false) {
    const undone = [], left = [], call = this.begin(who, 'undo', '');
    for (const e of this.list.filter((x) => ids.includes(x.id)).sort((a, b) => b.id - a.id)) {
      if (e.undone) { left.push({ id: e.id, why: 'It was undone already.' }); continue; }
      const back = [], other = [];
      let lost = false;
      for (const [name, was, is] of e.files) {
        const file = this.fileOf(name), b = read(file), now = b ? print(b) : null;
        if (now === was) continue;
        if (now !== is) { if (SHARED.test(name)) continue; other.push(name); }
        const bytes = was ? read(path.join(this.files, was)) : null;
        if (was && !bytes) { lost = true; continue; }
        back.push([file, bytes]);
      }
      if (lost) { left.push({ id: e.id, why: 'What was there before isn’t kept any more.' }); continue; }
      if (other.length && !force) { left.push({ id: e.id, why: `Changed again since: ${other.slice(0, 4).map((n) => n.replace(/^data\//, '')).join(', ')}. Undo the later change first, or force it.` }); continue; }
      this.during(call, () => this.store.putBack(back));
      e.undone = Date.now(); undone.push(e.id);
      call.done.push(...e.done.filter((d) => !call.done.some((x) => x.kind === d.kind && x.id === d.id)));
    }
    const some = this.list.filter((e) => undone.includes(e.id));
    call.says = `Undid ${some.map((e) => `“${e.says}”`).slice(0, 3).join(', ')}${some.length > 3 ? ` and ${some.length - 3} more` : ''}`;
    const entry = undone.length ? this.end(call, { undid: undone }) : null;
    // (undoing an undoing: what it undid is done again)
    for (const e of some) if (e.undid) for (const x of this.list) if (e.undid.includes(x.id)) delete x.undone;
    if (undone.length) this.save();
    return { undone, left, entry };
  }
}
