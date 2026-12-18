/* D-0209 (MOD-195, MOD-199): the MDSE exchange package — one ZIP that carries a vault out (to another vault,
 * another team or a next-generation tool) and back in. Byte-exact files for a lossless copy, plus JSON/CSV that a
 * converter can read without parsing Markdown or knowing folder rules. Names are prefixed (exchange…) because the
 * importer bundles modules into one script scope. */
import MDSE from "./mdse_core.js";

export const EXCHANGE_FORMAT = "mdse-exchange";
export const EXCHANGE_FORMAT_VERSION = 1;
export const EXCHANGE_PACKAGE_LIMIT = 2 * 1024 * 1024 * 1024;
export type ExchangeRole = "note" | "markdown" | "config" | "record" | "attachment";
export interface ExchangeFile { path: string; sha256: string; bytes: number; role: ExchangeRole; included: boolean }
export interface ExchangeNote {
  uid?: string; id?: string; type: string; subtype?: string; status?: string; title: string; path?: string;
  properties?: Record<string, unknown>; userText?: string; sourceText?: string | null; sysml?: string | null; primarySymbol?: string | undefined;
}
export interface ExchangeRelationship { from_uid: string; from_id: string; kind: string; to_uid: string; to_id: string; to_symbol: string; label: string; via: string; detail: string }
export interface ExchangeManifest {
  format: string; formatVersion: number; vaultSchema: string; mdseRelease: string; exportedAt: string; exportedBy: string; vaultUid: string | null;
  counts: { notes: number; relationships: number; files: number; attachmentsListedOnly: number; bytes: number };
  files: ExchangeFile[]; notesSha256: string; excluded: string[];
}
export interface ExchangeSourceFile { path: string; bytes: Uint8Array | null; size?: number; sha256?: string }

/** What the vault's .gitignore keeps on each machine, plus the tool installation (MOD-195). */
export const EXCHANGE_EXCLUDED = [".git/", ".obsidian/", ".mdse/", ".trash/", "_ops/Transactions/", "99_System/22_Views/ (scratch views)", "OS leftovers (.DS_Store, Thumbs.db, desktop.ini)"];
export function exchangeExcluded(path: string): boolean {
  const p = path.replace(/\\/g, "/"), first = p.split("/")[0]!, last = p.split("/").pop()!;
  if (first.startsWith(".") && first !== ".vault.yaml" && first !== ".gitignore") return true;
  if (/^_ops\/Transactions\//.test(p)) return true;
  if (/^99_System\/22_Views\//.test(p) && p !== "99_System/22_Views/README.md") return true;
  return [".DS_Store", "Thumbs.db", "desktop.ini"].includes(last);
}
export function exchangeRole(path: string, text: string | null): ExchangeRole {
  if (path === ".vault.yaml" || path === ".gitignore" || path.startsWith("99_System/")) return "config";
  if (path.startsWith("_ops/")) return "record";
  if (!/\.md$/i.test(path)) return "attachment";
  return text !== null && exchangeIsGoverned(text) ? "note" : "markdown";
}
const exchangeFm = (text: string): string | null => { const m = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(text); return m ? m[1]! : null; };
export function exchangeIsGoverned(text: string): boolean {
  const fm = exchangeFm(text); return !!fm && /^type:\s*\S/m.test(fm) && /^uid:\s*\S/m.test(fm);
}
const exchangeScalar = (raw: string): string => { const t = raw.trim(); return t.length >= 2 && t[0] === t[t.length - 1] && "\"'".includes(t[0]!) ? (t[0] === '"' ? exchangeUnquote(t) : t.slice(1, -1)) : t; };
const exchangeUnquote = (t: string): string => { try { return JSON.parse(t); } catch { return t.slice(1, -1); } };
/** Frontmatter as values: scalars, inline lists `[a, b]` and block lists (`key:` then `  - item`). */
export function exchangeProperties(text: string): Record<string, unknown> {
  const fm = exchangeFm(text), out: Record<string, unknown> = {}, open = new Set<string>();
  if (fm === null) return out;
  let listKey: string | null = null;
  for (const line of fm.replace(/\r\n/g, "\n").split("\n")) {
    const item = /^\s+-\s+(.*)$/.exec(line);
    if (item && listKey) { (out[listKey] as string[]).push(exchangeScalar(item[1]!)); continue; }
    const m = /^([A-Za-z][\w-]*):(.*)$/.exec(line);
    listKey = null;
    if (!m) continue;
    const key = m[1]!, raw = m[2]!.trim();
    if (raw === "") { out[key] = []; open.add(key); listKey = key; continue; }
    const inline = /^\[(.*)\]$/.exec(raw);
    out[key] = inline ? (inline[1]!.trim() === "" ? [] : inline[1]!.split(",").map(exchangeScalar)) : exchangeScalar(raw);
  }
  for (const k of open) if ((out[k] as string[]).length === 0) out[k] = "";   // `key:` with no list items is an empty value
  return out;
}
const EXCHANGE_IDENTITY = ["uid", "id", "type", "subtype", "status"];
/** One governed note as a notes.jsonl record (MOD-195). Null for a file that is not a governed note. */
export function exchangeNoteOf(path: string, text: string): ExchangeNote | null {
  if (!exchangeIsGoverned(text)) return null;
  let n: any; try { n = MDSE.parse(text); } catch { return null; }
  const props = exchangeProperties(text);
  const managed = n.h2.find(([, h]: [number, string]) => h === MDSE.SOURCE_HEADING || h === MDSE.SYSML_HEADING);
  const zone = n.text.slice(n.fmEnd, managed ? managed[0] : n.text.length);
  const head = /^\s*# (.+)\n?/.exec(zone), title = head ? head[1]!.trim() : path.split("/").pop()!.replace(/\.md$/i, "");
  const userText = (head ? zone.slice(head.index + head[0].length) : zone).replace(/^\n+|\s+$/g, "");
  const src = n.h2.findIndex(([, h]: [number, string]) => h === MDSE.SOURCE_HEADING);
  const sourceText = src < 0 ? null : n.text.slice(n.h2[src][0] + MDSE.SOURCE_HEADING.length, n.h2[src + 1]?.[0] ?? n.text.length).replace(/^\n+|\s+$/g, "");
  const properties: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) if (!EXCHANGE_IDENTITY.includes(k)) properties[k] = v;
  return {
    uid: String(props.uid ?? ""), id: String(props.id ?? ""), type: String(props.type ?? ""), subtype: String(props.subtype ?? ""), status: String(props.status ?? ""),
    title, path, properties, userText, sourceText, sysml: MDSE.extractSysml(text), primarySymbol: typeof props.primarySymbol === "string" ? props.primarySymbol : undefined,
  };
}
/** Relationships as the Workbench index resolves them (MOD-195). `ix` is a ModelIndex: notes by path and edges. */
export function exchangeRelationships(ix: { notes: Map<string, { uid: string; id: string }>; edges: Array<{ from: string; to: string | null; toSymbol: string; kind: string; label: string; via: string; detail: string; reverse?: boolean }> }): ExchangeRelationship[] {
  const out: ExchangeRelationship[] = [];
  for (const e of ix.edges) {
    const a = ix.notes.get(e.from), b = e.to ? ix.notes.get(e.to) : undefined;
    if (e.reverse) out.push({ from_uid: "", from_id: "", kind: e.kind, to_uid: a?.uid ?? "", to_id: a?.id ?? "", to_symbol: e.toSymbol, label: e.label, via: e.via, detail: e.detail });
    else out.push({ from_uid: a?.uid ?? "", from_id: a?.id ?? "", kind: e.kind, to_uid: b?.uid ?? "", to_id: b?.id ?? "", to_symbol: e.toSymbol, label: e.label, via: e.via, detail: e.detail });
  }
  return out;
}
const exchangeCsvCell = (v: unknown): string => { const s = Array.isArray(v) ? v.join("; ") : v === undefined || v === null ? "" : String(v); return /[",\r\n]/.test(s) || /^[=+\-@]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
export const exchangeCsv = (header: string[], rows: unknown[][]): string => [header, ...rows].map((r) => r.map(exchangeCsvCell).join(",")).join("\r\n") + "\r\n";
export async function exchangeSha256(bytes: Uint8Array): Promise<string> {
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as Uint8Array<ArrayBuffer>)), (b) => b.toString(16).padStart(2, "0")).join("");
}
export function exchangeNotesCsv(notes: ExchangeNote[]): string {
  const keys = [...new Set(notes.flatMap((n) => Object.keys(n.properties ?? {})))].sort();
  return exchangeCsv(["uid", "id", "type", "subtype", "status", "title", "path", ...keys], notes.map((n) => [n.uid, n.id, n.type, n.subtype, n.status, n.title, n.path, ...keys.map((k) => n.properties?.[k])]));
}
const EXCHANGE_REL_HEAD: Array<keyof ExchangeRelationship> = ["from_uid", "from_id", "kind", "to_uid", "to_id", "to_symbol", "label", "via", "detail"];

/** Builds the package (MOD-195). Files with `bytes: null` are listed with their hash but not included. */
export async function buildExchangePackage(input: {
  files: ExchangeSourceFile[]; relationships: ExchangeRelationship[]; vaultSchema: string; mdseRelease: string; exportedAt: string; exportedBy: string;
  vaultUid: string | null; contract: string; onProgress?: (done: number, total: number) => void;
}): Promise<{ zip: Uint8Array; manifest: ExchangeManifest; notes: ExchangeNote[] }> {
  const enc = new TextEncoder(), dec = new TextDecoder("utf-8", { fatal: true });
  const files = input.files.filter((f) => !exchangeExcluded(f.path)).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const listed: ExchangeFile[] = [], notes: ExchangeNote[] = [], entries: Array<[string, Uint8Array]> = [];
  let total = 0, listedOnly = 0;
  for (let i = 0; i < files.length; i++) {
    const f = files[i]!;
    let text: string | null = null;
    if (f.bytes && /\.md$/i.test(f.path)) { try { text = dec.decode(f.bytes); } catch { text = null; } }
    const role = exchangeRole(f.path, text), sha = f.bytes ? await exchangeSha256(f.bytes) : f.sha256 ?? "", size = f.bytes ? f.bytes.length : f.size ?? 0;
    if (!f.bytes && !/^[0-9a-f]{64}$/.test(sha)) throw Error("A file listed without its bytes needs its SHA-256: " + f.path);
    listed.push({ path: f.path, sha256: sha, bytes: size, role, included: !!f.bytes });
    if (f.bytes) { entries.push(["files/" + f.path, f.bytes]); total += size; } else listedOnly++;
    if (role === "note" && text !== null) { const n = exchangeNoteOf(f.path, text); if (n) notes.push(n); }
    if (total > EXCHANGE_PACKAGE_LIMIT) throw Error("The vault is larger than one exchange package can hold. Export without attachments.");
    if (i % 500 === 0) input.onProgress?.(i, files.length);
  }
  const notesJsonl = notes.map((n) => JSON.stringify(n)).join("\n") + (notes.length ? "\n" : "");
  const notesBytes = enc.encode(notesJsonl);
  const manifest: ExchangeManifest = {
    format: EXCHANGE_FORMAT, formatVersion: EXCHANGE_FORMAT_VERSION, vaultSchema: input.vaultSchema, mdseRelease: input.mdseRelease,
    exportedAt: input.exportedAt, exportedBy: input.exportedBy, vaultUid: input.vaultUid,
    counts: { notes: notes.length, relationships: input.relationships.length, files: listed.length, attachmentsListedOnly: listedOnly, bytes: total },
    files: listed, notesSha256: await exchangeSha256(notesBytes), excluded: EXCHANGE_EXCLUDED,
  };
  entries.unshift(
    ["manifest.json", enc.encode(JSON.stringify(manifest, null, 1) + "\n")],
    ["notes.jsonl", notesBytes],
    ["relationships.csv", enc.encode(exchangeCsv(EXCHANGE_REL_HEAD, input.relationships.map((r) => EXCHANGE_REL_HEAD.map((k) => r[k]))))],
    ["notes.csv", enc.encode(exchangeNotesCsv(notes))],
    ["CONTRACT.md", enc.encode(input.contract)],
  );
  const zip: Uint8Array = MDSE.zip(entries);
  MDSE.verifyZip(zip, entries);
  input.onProgress?.(files.length, files.length);
  return { zip, manifest, notes };
}

/** Reads any ZIP (stored or deflated, as other teams' tools may write it); every entry's CRC is checked. */
export async function exchangeUnzip(bytes: Uint8Array): Promise<Map<string, Uint8Array>> {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), out = new Map<string, Uint8Array>(), dec = new TextDecoder();
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) throw Error("Not a ZIP file.");
  const count = v.getUint16(eocd + 10, true);
  if (count === 0xffff || v.getUint32(eocd + 16, true) === 0xffffffff) throw Error("ZIP64 packages are not supported yet.");
  let p = v.getUint32(eocd + 16, true);
  for (let n = 0; n < count; n++) {
    if (v.getUint32(p, true) !== 0x02014b50) throw Error("ZIP central directory is damaged.");
    const method = v.getUint16(p + 10, true), crc = v.getUint32(p + 16, true), csize = v.getUint32(p + 20, true), usize = v.getUint32(p + 24, true);
    const nlen = v.getUint16(p + 28, true), xlen = v.getUint16(p + 30, true), clen = v.getUint16(p + 32, true), off = v.getUint32(p + 42, true);
    const name = dec.decode(bytes.subarray(p + 46, p + 46 + nlen)).replace(/\\/g, "/");
    p += 46 + nlen + xlen + clen;
    if (name.endsWith("/")) continue;
    if (out.has(name)) throw Error("Duplicate ZIP entry: " + name);
    const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true), raw = bytes.subarray(start, start + csize);
    let data: Uint8Array;
    if (method === 0) data = raw.slice();
    else if (method === 8) { const ds = new DecompressionStream("deflate-raw"), w = ds.writable.getWriter(); void w.write(raw as Uint8Array<ArrayBuffer>).then(() => w.close()); data = new Uint8Array(await new Response(ds.readable).arrayBuffer()); }
    else throw Error(`ZIP entry ${name} uses compression method ${method}, which is not supported.`);
    if (data.length !== usize || MDSE.crc32(data) !== crc) throw Error("ZIP entry is damaged: " + name);
    out.set(name, data);
  }
  return out;
}

export interface ExchangePackage { manifest: ExchangeManifest; notes: ExchangeNote[]; files: Map<string, Uint8Array>; notesOnly: boolean }
export const exchangeSafePath = (p: string): boolean => typeof p === "string" && !p.startsWith("/") && !p.includes("\\") && p.split("/").every((s) => !!s && s !== "." && s !== ".." && !/[<>:"|?*\x00-\x1f]|[. ]$/.test(s) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(s));
/** Opens and checks a package (MOD-196, MOD-198): format, version, every listed file's hash, the notes' hash.
 * A notes-only package (another team's) has manifest.json and notes.jsonl and no files/. */
export async function readExchangePackage(bytes: Uint8Array): Promise<ExchangePackage> {
  if (bytes.length > EXCHANGE_PACKAGE_LIMIT) throw Error("The package is too large.");
  const zip = await exchangeUnzip(bytes), dec = new TextDecoder("utf-8", { fatal: true });
  const mf = zip.get("manifest.json"), nj = zip.get("notes.jsonl");
  if (!mf || !nj) throw Error("Not an MDSE exchange package: manifest.json and notes.jsonl are required.");
  let manifest: ExchangeManifest;
  try { manifest = JSON.parse(dec.decode(mf)); } catch { throw Error("manifest.json is not valid JSON."); }
  if (manifest?.format !== EXCHANGE_FORMAT) throw Error(`Unknown package format: ${String(manifest?.format)}.`);
  if (manifest.formatVersion !== EXCHANGE_FORMAT_VERSION) throw Error(`Package format version ${String(manifest.formatVersion)} is not supported by this toolset (it reads ${EXCHANGE_FORMAT_VERSION}).`);
  if (typeof manifest.vaultSchema !== "string" || !/^mdse-vault\/\d+\.\d+$/.test(manifest.vaultSchema)) throw Error("manifest.json names no vault schema (mdse-vault/<major>.<minor>).");
  const notes: ExchangeNote[] = [];
  const lines = dec.decode(nj).split(/\r?\n/);
  lines.forEach((l, i) => {
    if (!l.trim()) return;
    let n: ExchangeNote; try { n = JSON.parse(l); } catch { throw Error(`notes.jsonl line ${i + 1} is not valid JSON.`); }
    if (!n || typeof n.type !== "string" || !n.type.trim() || typeof n.title !== "string" || !n.title.trim()) throw Error(`notes.jsonl line ${i + 1} needs "type" and "title".`);
    notes.push(n);
  });
  if (manifest.notesSha256 && manifest.notesSha256 !== await exchangeSha256(nj)) throw Error("notes.jsonl does not match the manifest's hash.");
  const files = new Map<string, Uint8Array>(), listed = Array.isArray(manifest.files) ? manifest.files : [];
  for (const f of listed) {
    if (!exchangeSafePath(f.path)) throw Error("Unsafe path in the package: " + String(f.path));
    const b = zip.get("files/" + f.path);
    if (f.included === false) { if (b) throw Error("A file marked as not included is in the package: " + f.path); continue; }
    if (!b) throw Error("A listed file is missing from the package: " + f.path);
    if (b.length !== f.bytes || (await exchangeSha256(b)) !== f.sha256) throw Error("A file does not match its hash: " + f.path);
    files.set(f.path, b);
  }
  for (const k of zip.keys()) if (k.startsWith("files/") && !files.has(k.slice(6))) throw Error("The package holds a file its manifest does not list: " + k.slice(6));
  const notesOnly = listed.length === 0;
  if (!manifest.counts) manifest.counts = { notes: notes.length, relationships: 0, files: 0, attachmentsListedOnly: 0, bytes: 0 };
  if (manifest.counts.notes !== notes.length) throw Error(`The manifest counts ${manifest.counts.notes} notes; notes.jsonl has ${notes.length}.`);
  return { manifest, notes, files, notesOnly };
}
