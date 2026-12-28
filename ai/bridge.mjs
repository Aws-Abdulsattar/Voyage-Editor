#!/usr/bin/env node
/**
 * Voyage-Editor for AI apps that start a program rather than open an address: it passes what the app says on to the
 * editor, and sends pictures from this computer along. It needs Node.js 18 or newer, and nothing else.
 *
 *   node voyage-mcp.mjs http://192.168.1.10:3011 voyage_yourkey
 *   (or the same as VOYAGE_EDITOR and VOYAGE_KEY in its environment)
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import readline from 'node:readline';

const [, , address = process.env.VOYAGE_EDITOR, key = process.env.VOYAGE_KEY] = process.argv;
const say = (t) => process.stderr.write(`voyage-mcp: ${t}\n`);
if (!address || !key) { say('say where the editor is and your key: node voyage-mcp.mjs http://localhost:3011 voyage_...'); process.exit(1); }
const base = (/^https?:\/\//.test(address) ? address : `http://${address}`).replace(/\/(?:mcp)?\/*$/, '');
const TYPES = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.svg': 'image/svg+xml', '.avif': 'image/avif', '.mp3': 'audio/mpeg', '.zip': 'application/zip' };
let version = null;

/** Sends a file of this computer to the editor; gives what a tool's source is then. */
async function upload(file) {
  const at = path.resolve(file.replace(/^file:\/\//, '').replace(/^~(?=\/|\\|$)/, os.homedir())), type = TYPES[path.extname(at).toLowerCase()];
  if (!type) throw new Error(`${at} is not a picture, an MP3 or a zip.`);
  let bytes;
  try { bytes = fs.readFileSync(at); } catch (e) { throw new Error(`${at} can't be read on this computer (${e.code || e.message}).`); }
  const res = await fetch(`${base}/mcp/upload?name=${encodeURIComponent(path.basename(at))}`, { method: 'POST', headers: { Authorization: `Bearer ${key}`, 'Content-Type': type }, body: bytes });
  const said = await res.json().catch(() => null);
  if (!res.ok) throw new Error(said?.error || `The editor answered ${res.status}.`);
  return said.upload;
}
/** Every { file: "..." } in a tool's arguments, sent along and put in as { upload: "..." }. */
async function withFiles(v) {
  if (Array.isArray(v)) return Promise.all(v.map(withFiles));
  if (!v || typeof v !== 'object') return v;
  if (typeof v.file === 'string' && !v.upload) { const { file, ...rest } = v; return { ...(await withFiles(rest)), upload: await upload(file) }; }
  return Object.fromEntries(await Promise.all(Object.entries(v).map(async ([k, x]) => [k, await withFiles(x)])));
}
const out = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
async function pass(m) {
  const asks = m.id !== undefined && m.method;
  try {
    if (m.method === 'tools/call' && m.params?.arguments) {
      try { m.params.arguments = await withFiles(m.params.arguments); }
      catch (e) { out({ jsonrpc: '2.0', id: m.id, result: { resultType: 'complete', content: [{ type: 'text', text: e.message }], isError: true } }); return; }
    }
    const v = m.params?._meta?.['io.modelcontextprotocol/protocolVersion'] || (m.method === 'initialize' ? null : version);
    const named = m.method === 'resources/read' ? m.params?.uri : m.params?.name;
    const res = await fetch(`${base}/mcp`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', 'X-Voyage-Bridge': '1', ...(v ? { 'MCP-Protocol-Version': v, 'Mcp-Method': m.method, ...(typeof named === 'string' && /^[\x20-\x7e]+$/.test(named) ? { 'Mcp-Name': named } : {}) } : {}) },
      body: JSON.stringify(m),
    });
    if (res.status === 202) return;
    const said = await res.json().catch(() => null);
    if (m.method === 'initialize' && said?.result?.protocolVersion) version = said.result.protocolVersion;
    if (said?.jsonrpc) { if (asks) out({ ...said, id: m.id }); return; }
    throw new Error(said?.error || `The editor answered ${res.status}.`);
  } catch (e) {
    const why = e.cause?.code ? `The editor at ${base} can't be reached (${e.cause.code}). Is it running?` : e.message;
    say(why);
    if (asks) out({ jsonrpc: '2.0', id: m.id, error: { code: -32603, message: why } });
  }
}
let open = 0, ended = false;
const over = () => { if (ended && !open) process.exit(0); };
readline.createInterface({ input: process.stdin, crlfDelay: Infinity }).on('line', (line) => {
  if (!line.trim()) return;
  let m;
  try { m = JSON.parse(line); } catch { out({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'That is not JSON.' } }); return; }
  open++;
  Promise.all((Array.isArray(m) ? m : [m]).map(pass)).finally(() => { open--; over(); });
}).on('close', () => { ended = true; over(); });
