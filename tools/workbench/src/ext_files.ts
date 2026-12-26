/* External files (D-0173, WKB-080): drawings and datasheets that other systems own stay where those systems put them.
 * A note references a file with an `mdse-file` block: the named folder (a setting on each computer), the path below it,
 * the revision read from the file name, and the file's SHA-256, size and modified time when it was added. Nothing is
 * copied into the vault. Plain data and text; the Obsidian shell lists folders, hashes files and draws the block. */
import type { EditPlan } from "./edit.ts";
import { documentSafeRelative, verifyDocumentBytes } from "../../core/src/document_identity.ts";

export const EXT_BLOCK = "mdse-file";
export const EXT_KINDS = ["drawing", "datasheet", "document"] as const;
export type ExtKind = (typeof EXT_KINDS)[number];
/** The section heading each kind is written under, at the end of the note's user zone. */
export const EXT_HEADING: Record<ExtKind, string> = { drawing: "## Drawing", datasheet: "## Datasheets", document: "## Documents" };
/** One folder setting on this computer: a name the notes use, the kind of file kept there, and the folder's path here. */
export interface ExtRoot { name: string; kind: ExtKind; path: string }
export const DEFAULT_EXT_ROOTS: ExtRoot[] = [
  { name: "drawings", kind: "drawing", path: "" },
  { name: "datasheets", kind: "datasheet", path: "" },
  { name: "redlines", kind: "drawing", path: "" },   // D-0210: where exported redlines are kept (WKB-087)
];
export interface ManufacturerPart {manufacturer:string;mpn:string}
export interface ExtRef {
  kind: ExtKind; root: string; file: string; rev: string; sha256: string; size: number; mtime: number;
  added: string; by: string; flow?: string; drawingRole?: "current" | "historical" | "redline"; baseline?: string; manufacturerParts?: ManufacturerPart[];
}
/** A file found under a root, path relative to it with forward slashes. */
export interface ExtEntry { root: string; file: string; size: number; mtime: number }

const EXT_KEYS = ["kind", "root", "file", "rev", "sha256", "size", "mtime", "added", "by", "flow", "drawingRole", "baseline"] as const;
/** YAML-safe single line: quoted when it holds anything but plain path characters. */
const extQ = (v: string): string => (/^[\w./ ()#+-]*$/.test(v) && !/^[\s-]|\s$|: /.test(v) && v !== "" ? v : JSON.stringify(v));
const extUnq = (v: string): string => { const t = v.trim(); if (t.startsWith('"')) { try { return JSON.parse(t) as string; } catch { return t; } } return t; };

export function renderExtBlock(r: ExtRef): string {
  const lines = ["```" + EXT_BLOCK];
  for (const k of EXT_KEYS) { const v = r[k]; if (v === undefined || v === "") continue; lines.push(`${k}: ${typeof v === "number" ? String(v) : extQ(v)}`); }
  if(r.manufacturerParts?.length) lines.push("manufacturerParts: "+extQ(JSON.stringify(r.manufacturerParts)));
  lines.push("```");
  return lines.join("\n");
}
/** The body of an `mdse-file` block (the text between the fences). Null when kind, root or file is missing. */
export function parseExtBlock(body: string): ExtRef | null {
  const m: Record<string, string> = {};
  for (const line of body.split(/\r?\n/)) { const i = line.indexOf(":"); if (i > 0) m[line.slice(0, i).trim()] = extUnq(line.slice(i + 1)); }
  const kind = m.kind as ExtKind;
  if (!EXT_KINDS.includes(kind) || !m.root || !m.file) return null;
  const r: ExtRef = { kind, root: m.root, file: m.file, rev: m.rev ?? "", sha256: (m.sha256 ?? "").toLowerCase(), size: Number(m.size) || 0, mtime: Number(m.mtime) || 0, added: m.added ?? "", by: m.by ?? "" };
  if (m.flow) r.flow = m.flow;
  if (m.drawingRole === "current" || m.drawingRole === "historical" || m.drawingRole === "redline") r.drawingRole = m.drawingRole;
  if (m.baseline) r.baseline = m.baseline;
  if (m.manufacturerParts) { try { const parts=JSON.parse(m.manufacturerParts); if(validManufacturerParts(parts)) r.manufacturerParts=parts; } catch { /* malformed legacy metadata does not establish coverage */ } }
  return r;
}
const EXT_FENCE = new RegExp("^```" + EXT_BLOCK + "[ \\t]*\\r?\\n([\\s\\S]*?)\\r?\\n```[ \\t]*$", "gm");
/** Every external-file block in a note, in order, with where it sits. */
export function extRefsOf(text: string): Array<{ ref: ExtRef; start: number; end: number }> {
  const out: Array<{ ref: ExtRef; start: number; end: number }> = [];
  for (const m of text.matchAll(EXT_FENCE)) { const ref = parseExtBlock(m[1]!); if (ref) out.push({ ref, start: m.index!, end: m.index! + m[0].length }); }
  return out;
}

/* ---- finding files ---- */
const EXT_SEP = /[\s._\-–()[\]]/;
/** The file's name is the part number, or starts with it followed by a separator: `3445547.pdf`, `3445547 B02.pdf`,
 * `3445547-60 B02.pdf`; not `30414190.pdf`. Case is ignored. */
export function nameMatchesPn(fileName: string, pn: string): boolean {
  const base = fileName.slice(fileName.lastIndexOf("/") + 1).toLowerCase(), p = pn.trim().toLowerCase();
  if (!p || !base.startsWith(p)) return false;
  const next = base.charAt(p.length);
  return next === "" || EXT_SEP.test(next);
}
/** A normalized CL1 target accepts its own CL2 labels; a legacy joined target stays exact. */
export function drawingRevisionMatches(want:string, actual:string):boolean {
  const w=want.trim().toUpperCase(), a=actual.trim().toUpperCase();
  return !!w && !!a && (w===a || (/^-?[A-Z]$|^#$/.test(w) && a.startsWith(w) && /^\d{1,3}$/.test(a.slice(w.length))));
}
/** Redlines are change evidence, not released drawings. Never auto-associate them. */
export const isRedlineName = (file:string):boolean => /(?:^|[\s_.-])(?:red[ -]?line|markup|marked[ -]?up)(?=[\s_.-]|$)/i.test(file.slice(file.lastIndexOf("/")+1));
const EXT_REV = /^(?:rev\.?\s*)?(-?[a-z]{1,2}\d{0,3}|#\d{1,3}|z\d{2})$/i;
/** The revision written in a file name after the part number (`3445547 B02.pdf` → `B02`), or "" when none is readable. */
export function revFromName(fileName: string, pn: string): string {
  let base = fileName.slice(fileName.lastIndexOf("/") + 1); base = base.replace(/\.[^.]+$/, "");
  if (pn && base.toLowerCase().startsWith(pn.toLowerCase())) base = base.slice(pn.length);
  const toks = base.replace(/[()\[\]]/g," ").split(/[\s_]+/).filter(Boolean);
  for (let i = toks.length - 1; i >= 0; i--) { const t = toks[i]!.replace(/^rev\.?/i, ""); const m = EXT_REV.exec(t); if (m && !/^-\d/.test(t)) return m[1]!.toUpperCase(); }
  return "";
}
export const EXT_FILE_TYPES: Record<ExtKind, RegExp> = { drawing: /\.(pdf|png|jpe?g|tiff?)$/i, datasheet: /\.(pdf|png|jpe?g|html?)$/i, document: /\.(pdf|docx?|xlsx?|csv|txt|html?)$/i };
/** A name the folder walk skips: hidden files and Office lock files. */
export const skippedName = (name: string): boolean => name.startsWith(".") || name.startsWith("~$");

export interface ExtHit extends ExtEntry { rev: string; pnMatch: boolean; revMatch: boolean }
/** Files under the roots for a kind: by part number when one is given, and by every word of the search text (in the
 * path, case ignored). Part-number matches first, the wanted revision first among them, then by path. */
/** WKB-085: a name or word compared without letter case or the separators `-`, `_`, `.` and spaces. */
export const extNorm = (s: string): string => s.normalize("NFKC").toLowerCase().replace(/[-_.\s]+/g, "");
/** The part number inside a normalized name, not run together with other digits. */
const extHasPn = (name: string, npn: string): boolean => { for (let i = name.indexOf(npn); i >= 0; i = name.indexOf(npn, i + 1)) if (!/\d/.test(name[i - 1] ?? "") && !/\d/.test(name[i + npn.length] ?? "")) return true; return false; };
export interface ExtSearch { kind: ExtKind; pn?: string; rev?: string; text?: string; limit?: number; offset?: number }
export interface ExtRankedHit extends ExtHit { words: "all" | "close" | "none"; pnLoose: boolean }
/** WKB-085: part-number match, wanted revision, all words, all but one word, part number anywhere in the name, then path. */
export function findExtFiles(entries: ExtEntry[], o: ExtSearch): { hits: ExtRankedHit[]; total: number } {
  const words = (o.text ?? "").split(/\s+/).map(extNorm).filter(Boolean), pn = (o.pn ?? "").trim(), npn = extNorm(pn), want = (o.rev ?? "").toUpperCase();
  const hits: ExtRankedHit[] = [];
  for (const e of entries) {
    if (!EXT_FILE_TYPES[o.kind].test(e.file)) continue;
    const name = e.file.slice(e.file.lastIndexOf("/") + 1), low = extNorm(e.file);
    const match = pn ? matchDocumentToPart(e.file, { pn, rev: "", manufacturerPn: [] }) : null;
    const pnMatch = !!match?.matched, pnLoose = !pnMatch && !!npn && extHasPn(extNorm(name), npn);
    const found = words.filter((w) => low.includes(w)).length;
    const wordsHit: ExtRankedHit["words"] = !words.length ? "none" : found === words.length ? "all" : words.length >= 2 && found === words.length - 1 ? "close" : "none";
    if (words.length ? wordsHit === "none" : !(pnMatch || pnLoose)) continue;
    const rev = pnMatch ? match!.revision : revFromName(e.file, "");
    hits.push({ ...e, rev, pnMatch, revMatch: !!want && drawingRevisionMatches(want, rev), words: wordsHit, pnLoose });
  }
  const wr = (h: ExtRankedHit) => (h.words === "all" ? 2 : h.words === "close" ? 1 : 0);
  hits.sort((a, b) => wr(b) - wr(a) || Number(b.pnMatch) - Number(a.pnMatch) || Number(b.revMatch) - Number(a.revMatch) || Number(b.pnLoose) - Number(a.pnLoose) || a.file.localeCompare(b.file));
  const from = Math.max(0, o.offset ?? 0);
  return { hits: hits.slice(from, from + (o.limit ?? 100)), total: hits.length };
}

/* ---- WKB-085: the folder listing each computer keeps ---- */
/** One folder as last read: its modified time, its files and its sub-folders. */
export interface ExtTreeDir { mtime: number; files: string[]; dirs: string[] }
export interface ExtTree { version: 1; root: string; dirs: Record<string, ExtTreeDir> }
export interface ExtTreeHost { stat(rel: string): Promise<{ mtime: number } | null>; list(rel: string): Promise<Array<{ name: string; dir: boolean }>> }
/** Reads a folder tree, reusing every folder whose modified time is unchanged since `prev` (a folder's time changes when
 * a file or folder directly in it is added, removed or renamed). `full` reads every folder again. */
export async function scanExtTree(host: ExtTreeHost, rootName: string, prev: ExtTree | null, o: { full?: boolean; limit?: number; onProgress?: (files: number) => void | Promise<void> } = {}): Promise<{ tree: ExtTree; entries: ExtEntry[]; capped: boolean; read: number; reused: number }> {
  const limit = o.limit ?? 200_000, dirs: Record<string, ExtTreeDir> = {}, entries: ExtEntry[] = [], stack = [""];
  let read = 0, reused = 0, capped = false;
  while (stack.length && !capped) {
    const rel = stack.pop()!, st = await host.stat(rel);
    if (!st) continue;
    const old = !o.full ? prev?.dirs[rel] : undefined;
    let d: ExtTreeDir;
    if (old && old.mtime === st.mtime) { d = old; reused++; }
    else {
      let items: Array<{ name: string; dir: boolean }>;
      try { items = await host.list(rel); } catch { continue; }
      d = { mtime: st.mtime, files: [], dirs: [] }; read++;
      for (const it of items) { if (skippedName(it.name)) continue; (it.dir ? d.dirs : d.files).push(it.name); }
      d.files.sort(); d.dirs.sort();
    }
    dirs[rel] = d;
    for (const f of d.files) { entries.push({ root: rootName, file: rel ? rel + "/" + f : f, size: 0, mtime: 0 }); if (entries.length >= limit) { capped = true; break; } }
    for (const sub of [...d.dirs].reverse()) stack.push(rel ? rel + "/" + sub : sub);
    if ((read + reused) % 200 === 0) await o.onProgress?.(entries.length);
  }
  return { tree: { version: 1, root: rootName, dirs }, entries, capped, read, reused };
}

/* ---- writing the reference into a note ---- */
/** Where the user zone ends: the first `## Source: EA` or `## SysML v2` heading outside a code fence, else the end. */
export function userZoneEnd(text: string): number {
  let fence = false, at = 0;
  for (const line of text.split("\n")) {
    if (/^```/.test(line)) fence = !fence;
    else if (!fence && (/^## Source: EA\s*$/.test(line) || /^## SysML v2\s*$/.test(line))) return at;
    at += line.length + 1;
  }
  return text.length;
}
export function externalDocumentHref(r:Pick<ExtRef,"root"|"file"|"sha256">):string {
 const enc=(s:string)=>encodeURIComponent(s).replace(/\(/g,"%28").replace(/\)/g,"%29");
 return "obsidian://mdse-document?root="+enc(r.root)+"&file="+enc(r.file)+"&sha="+enc(r.sha256);
}
export function exactExternalDocumentRef(files:ReadonlyMap<string,string>,params:Record<string,string>):ExtRef|null {
 if(!/^[a-f0-9]{64}$/.test(params.sha??"")||!params.root||!params.file)return null;
 for(const raw of files.values()){if(!raw.includes(params.sha))continue;const hit=extRefsOf(raw).find(({ref})=>ref.root===params.root&&ref.file===params.file&&ref.sha256===params.sha);if(hit)return hit.ref;}
 return null;
}
/** Registered references are source-scoped; identical bytes at another location do not authorize substitution. */
export function registeredDocumentRefs(files:ReadonlyMap<string,string>):Array<{ref:ExtRef;notes:string[]}> {
 const refs=new Map<string,{ref:ExtRef;notes:string[]}>();
 for(const [note,raw] of files)for(const {ref} of extRefsOf(raw)){
  const key=JSON.stringify([ref.root,ref.file,ref.sha256,ref.size]);
  const row=refs.get(key);if(row){if(!row.notes.includes(note))row.notes.push(note);}else refs.set(key,{ref,notes:[note]});
 }
 return [...refs.values()].sort((a,b)=>a.ref.root.localeCompare(b.ref.root)||a.ref.file.localeCompare(b.ref.file)||a.ref.sha256.localeCompare(b.ref.sha256));
}
export function scopedExternalPageRef(files:ReadonlyMap<string,string>,params:Record<string,string>):ExtRef|null {
 const sha=String(params.sha??"").toLowerCase();
 if(!/^[a-f0-9]{64}$/.test(sha))return null;
 const matches=registeredDocumentRefs(files).filter(({ref})=>ref.sha256===sha&&(params.root!==undefined||params.file!==undefined?ref.root===params.root&&ref.file===params.file:true));
 return matches.length===1?matches[0]!.ref:null;
}
export type DocumentReachability="verified"|"unmapped"|"missing"|"changed"|"held";
export interface PortableReadHost {binding():unknown;stat(file:string):Promise<{size:number;mtime:number}|null>;read(file:string):Promise<Uint8Array|null>}
export interface PortableDocumentCheck {state:DocumentReachability;reason:string;bytes:Uint8Array|null}
export async function verifyPortableDocument(ref:Pick<ExtRef,"file"|"sha256"|"size">,host:PortableReadHost|null,limit=25*1024*1024):Promise<PortableDocumentCheck>{
 const fail=(state:DocumentReachability,reason:string):PortableDocumentCheck=>({state,reason,bytes:null});
 if(!documentSafeRelative(ref.file)||!/^[a-f0-9]{64}$/.test(ref.sha256)||!Number.isSafeInteger(ref.size)||ref.size<0)return fail("held","Unsafe or incomplete recorded identity");
 if(!host)return fail("unmapped","Configure the shared root on this computer");
 if(ref.size>limit)return fail("held","Above the 25 MiB verified-read limit");
 try{
  const binding=JSON.stringify(host.binding()),first=await host.stat(ref.file);
  if(!first)return fail("missing","File unavailable at the mapped location");
  if(first.size!==ref.size)return fail("changed","Source size differs from the recorded version");
  const bytes=await host.read(ref.file),last=await host.stat(ref.file);
  if(!bytes||!last||last.size!==first.size||last.mtime!==first.mtime||binding!==JSON.stringify(host.binding()))return fail("held","Source or mapping changed during verification");
  if(!await verifyDocumentBytes(bytes,ref))return fail("changed","Source bytes differ from the recorded version");
  return {state:"verified",reason:"Exact recorded bytes verified at the configured source",bytes};
 }catch{return fail("held","Source inaccessible or unsafe; check permissions, connectivity and mapping");}
}
const extReadable = (r: ExtRef): string => `${r.kind === "drawing" ? "Drawing" : r.kind === "datasheet" ? "Datasheet" : "Document"} \`${r.root}:${r.file}\`${r.rev ? `, revision ${r.rev} on the file name` : ""}, added ${r.added.slice(0, 10)} by ${r.by}${r.flow ? ` in ${r.flow}` : ""}. [Open source](${externalDocumentHref(r)}). The file stays in its folder; it is shown here, not copied.`;
/** The note with the reference added. A drawing replaces the note's drawing; a datasheet replaces one with the same
 * root and path and is otherwise added. The section is written at the end of the user zone, so the importer and the
 * EA merge never touch it. */
export function withExtRef(text: string, ref: ExtRef): string {
  const nl = text.includes("\r\n") ? "\r\n" : "\n", t = text.replace(/\r\n/g, "\n");
  const keep = extRefsOf(t).filter((x) => x.ref.kind === ref.kind && x.ref.root === ref.root && x.ref.file === ref.file);
  let body = t;
  for (const x of [...keep].reverse()) {                                 // drop the replaced block and its readable line
    let s = x.start, e = x.end;
    const after = body.slice(e); const line = /^\n[^\n]*The file stays in its folder; it is shown here, not copied\.[^\n]*/.exec(after); if (line) e += line[0].length;
    body = body.slice(0, s).replace(/\n+$/, "\n") + body.slice(e).replace(/^\n+/, "\n");
  }
  const heading = EXT_HEADING[ref.kind], entry = `${renderExtBlock(ref)}\n${extReadable(ref)}\n`;
  const hAt = new RegExp("^" + heading + "\\s*$", "m").exec(body.slice(0, userZoneEnd(body)));
  if (hAt) {                                                             // add to the end of the existing section
    const from = hAt.index + hAt[0].length, rest = body.slice(from), next = /\n## /.exec(rest), cut = Math.min(next ? next.index : rest.length, userZoneEnd(body) - from);
    const sec = rest.slice(0, cut).replace(/\s+$/, "");
    body = body.slice(0, from) + sec + "\n\n" + entry + "\n" + rest.slice(cut).replace(/^\n+/, "");
  } else {
    const at = userZoneEnd(body), head = body.slice(0, at).replace(/\s+$/, ""), tail = body.slice(at);
    body = head + "\n\n" + heading + "\n\n" + entry + (tail ? "\n" + tail : "");
  }
  return nl === "\n" ? body : body.replace(/\n/g, nl);
}
/** The note with one reference removed, and its section when it becomes empty. */
export function withoutExtRef(text: string, ref: Pick<ExtRef, "kind" | "root" | "file">): string {
  const nl = text.includes("\r\n") ? "\r\n" : "\n"; let t = text.replace(/\r\n/g, "\n");
  const hit = extRefsOf(t).find((x) => x.ref.kind === ref.kind && x.ref.root === ref.root && x.ref.file === ref.file);
  if (!hit) return text;
  let e = hit.end; const line = /^\n[^\n]*The file stays in its folder; it is shown here, not copied\.[^\n]*/.exec(t.slice(e)); if (line) e += line[0].length;
  t = t.slice(0, hit.start).replace(/\n+$/, "\n") + t.slice(e).replace(/^\n+/, "\n");
  const heading = EXT_HEADING[ref.kind];
  if (!extRefsOf(t).some((x) => x.ref.kind === ref.kind)) t = t.replace(new RegExp("\\n*^" + heading + "[ \\t]*\\n+(?=## |\\s*$)", "m"), "\n\n").replace(/\n{3,}/g, "\n\n");
  return nl === "\n" ? t : t.replace(/\n/g, nl);
}
export function planAddExtRef(files: Map<string, string>, notePath: string, ref: ExtRef): EditPlan {
  const before = files.get(notePath), problems: string[] = [];
  if (before === undefined) problems.push(`${notePath} is not in the vault.`);
  const same = before === undefined ? null : extRefsOf(before).find((x) => x.ref.kind === ref.kind && x.ref.root === ref.root && x.ref.file === ref.file)?.ref;
  if (ref.manufacturerParts!==undefined && (!validManufacturerParts(ref.manufacturerParts)||ref.kind==="drawing"||before===undefined||ref.manufacturerParts.some(p=>!manufacturerPartsOf(before).some(q=>manufacturerPartKey(p)===manufacturerPartKey(q))))) problems.push("Manufacturer applicability must be explicitly selected from the target's existing manufacturer / ordering-code pairs on a supporting document.");
  if (same && same.manufacturerParts?.length) {
    const combined=[...new Map([...same.manufacturerParts,...(ref.manufacturerParts??[])].map(p=>[manufacturerPartKey(p),p])).values()];
    ref={...ref,manufacturerParts:combined,added:same.added,by:same.by};
  }
  if (same && same.sha256 && same.sha256!==ref.sha256) problems.push("Document content changed at the same path; preserve the old reference and use a distinct versioned file.");
  if (before!==undefined && ref.kind==="drawing" && ref.drawingRole!=="redline" && isRedlineName(ref.file)) problems.push("A redline must be associated with an explicit baseline revision.");
  if (before!==undefined && ref.drawingRole==="redline" && (!ref.baseline || extTargetOf(notePath,before).rev!==ref.baseline || !ref.rev || !drawingRevisionMatches(ref.baseline,ref.rev))) problems.push("Redline baseline must match the selected historical revision and filename revision.");
  if (before!==undefined && ref.kind==="drawing" && ref.drawingRole!=="redline") { const t=extTargetOf(notePath,before); if (t.rev && !drawingRevisionMatches(t.rev,ref.rev)) problems.push("Drawing revision does not match the selected part revision."); }
  const after = before === undefined || problems.length ? before ?? "" : same && same.sha256 === ref.sha256 && same.size === ref.size && same.mtime === ref.mtime && JSON.stringify(same.manufacturerParts??[])===JSON.stringify(ref.manufacturerParts??[]) && (!ref.drawingRole || (same.drawingRole===ref.drawingRole && same.baseline===ref.baseline)) ? before : withExtRef(before, ref);
  const what = ref.kind === "drawing" ? "drawing" : "datasheet";
  return { summary: `Added the ${what} ${ref.file} to ${notePath.slice(notePath.lastIndexOf("/") + 1).replace(/\.md$/, "")}.`, writes: before === undefined || after === before ? [] : [{ path: notePath, before, after }], problems } as EditPlan;
}
export function planRemoveExtRef(files: Map<string, string>, notePath: string, ref: Pick<ExtRef, "kind" | "root" | "file">): EditPlan {
  const before = files.get(notePath), problems: string[] = [];
  if (before === undefined) problems.push(`${notePath} is not in the vault.`);
  const after = before === undefined ? "" : withoutExtRef(before, ref);
  return { summary: `Removed ${ref.file} from ${notePath.slice(notePath.lastIndexOf("/") + 1).replace(/\.md$/, "")}.`, writes: before === undefined || after === before ? [] : [{ path: notePath, before, after }], problems } as EditPlan;
}

/* ---- which note, and which part number ---- */
/** The part number and revision to search for, from the note's frontmatter (`partNumber`, `revision`), else its file name. */
export function extTargetOf(path: string, text: string): { pn: string; rev: string; manufacturerPn: string[] } {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? "";
  const get = (k: string): string => extUnq(new RegExp(`^${k}:\\s*(.*)$`, "m").exec(fm)?.[1] ?? "").replace(/^['"]|['"]$/g, "");
  const name = path.slice(path.lastIndexOf("/") + 1).replace(/\.md$/i, "");
  const pn = get("partNumber") || name.split(/\s+/)[0]!;
  const suffix = name.includes(" ") ? name.slice(name.indexOf(" ") + 1).trim() : "";
  const rev = get("revision") || get("cl1") || (!get("partNumber") && /^[A-Za-z]{1,2}\d{0,3}$/.test(suffix) ? suffix : "");
  const manufacturerPn = ["manufacturerPartNumber", "manufacturerPn", "mfrPartNumber", "mfgPartNumber", "mpn", "manufacturerPartNo", ...[...fm.matchAll(/^mfgPn(\d+):/gm)].map(m=>"mfgPn"+m[1])].map(get).filter(Boolean);
  return { pn, rev, manufacturerPn: [...new Set(manufacturerPn)] };
}
/** Exact, existing manufacturer/ordering-code pairs; no inferred applicability.
 * Preserve manufacturer identity even when different manufacturers use the same code. */
export const manufacturerPartKey=(p:ManufacturerPart)=>JSON.stringify([p.manufacturer,p.mpn]);
function validManufacturerParts(parts:unknown):parts is ManufacturerPart[]{
 return Array.isArray(parts)&&parts.length<=200&&parts.every(p=>p&&typeof p.manufacturer==="string"&&typeof p.mpn==="string"&&p.mpn.length>0&&p.mpn.length<=500&&p.manufacturer.length<=500&&!/[\x00-\x1f]/.test(p.manufacturer+p.mpn))&&new Set(parts.map(manufacturerPartKey)).size===parts.length;
}
export function manufacturerPartsOf(text:string):ManufacturerPart[]{
 const fm=/^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1]??"";
 const values=new Map<string,string>();for(const line of fm.split(/\r?\n/)){const m=/^([A-Za-z0-9]+):[ \t]*(.*)$/.exec(line);if(m)values.set(m[1]!,extUnq(m[2]!).replace(/^['"]|['"]$/g,""));}
 const parts:ManufacturerPart[]=[];
 for(const [k,v] of values){const m=/^mfgPn(\d+)$/.exec(k);if(m&&v)parts.push({manufacturer:values.get("manufacturer"+m[1])??"",mpn:v});}
 for(const k of ["manufacturerPartNumber","manufacturerPn","mfrPartNumber","mfgPartNumber","mpn","manufacturerPartNo"]){const v=values.get(k);if(v&&!parts.some(p=>p.mpn===v))parts.push({manufacturer:values.get("manufacturer")??values.get("manufacturer1")??"",mpn:v});}
 return [...new Map(parts.filter(p=>validManufacturerParts([p])).map(p=>[manufacturerPartKey(p),p])).values()];
}
export function manufacturerDocumentCoverage(raw:string,refs:readonly ExtRef[]){
 return manufacturerPartsOf(raw).map(part=>({part,refs:refs.filter(r=>r.kind!=="drawing"&&/^[a-f0-9]{64}$/.test(r.sha256)&&r.manufacturerParts?.some(p=>manufacturerPartKey(p)===manufacturerPartKey(part)))}));
}
export function noteDocumentControl(raw:string):string {
 const fm=/^---\r?\n([\s\S]*?)\r?\n---/.exec(raw)?.[1]??"";
 return extUnq(/^controlMethod:[ \t]*(.*)$/m.exec(fm)?.[1]??"").replace(/^['"]|['"]$/g,"").trim();
}
/** Inline rendering is a presentation decision, not release designation.
 * Unknown/Review and specification are link-only; explicit exact CL1 and matching
 * drawing revision are needed. Legacy references are retained. */
export function documentPresentation(path:string,raw:string,ref:ExtRef,masterControl:string=""): "inline"|"link"{
 const t=extTargetOf(path,raw),own=noteDocumentControl(raw);
 const method=masterControl||own;
 const fm=/^---\r?\n([\s\S]*?)\r?\n---/.exec(raw)?.[1]??"";
 if(!/^partNumber:[ \t]*\S/m.test(fm)||! /^(?:revision|cl1):[ \t]*\S/m.test(fm))return "link";
 return ref.kind==="drawing"&&method==="revision"&&(!own||own==="revision")&&!!t.rev&&drawingRevisionMatches(t.rev,ref.rev)?"inline":"link";
}

/** What the viewer can say about a referenced file on this computer, before drawing it. */
export type ExtState = "no-root" | "missing" | "changed" | "ok" | "unchecked";
export function extCheck(ref: ExtRef, stat: { size: number; mtime: number } | null, hash?: string): ExtState {
  if (!stat) return "missing";
  if (hash !== undefined) return hash.toLowerCase() === ref.sha256 ? "ok" : "changed";
  return stat.size === ref.size && Math.abs(stat.mtime - ref.mtime) < 2000 ? "ok" : "unchecked";
}

/* ---- WKB-086: the file cache each computer keeps ---- */
export interface ExtCacheItem { bytes: number; lastUsed: string; checkedAt: string }
export type ExtCacheIndex = Record<string, ExtCacheItem>;
/** Source metadata never establishes byte identity; legacy cache is not a source. */
export function extViewPlan(_ref:ExtRef,stat:{size:number;mtime:number}|null,_cached:ExtCacheItem|null):{from:"folder"|"none";state:"check"|"missing"}{
 return stat?{from:"folder",state:"check"}:{from:"none",state:"missing"};
}
/** Hashes to remove so the cache fits `limitBytes`: least recently viewed first; `keep` is never removed. */
export function extCacheEvict(index: ExtCacheIndex, limitBytes: number, keep: string[] = []): string[] {
  let total = Object.values(index).reduce((n, i) => n + i.bytes, 0);
  const out: string[] = [];
  for (const [sha, item] of Object.entries(index).sort((a, b) => (a[1].lastUsed < b[1].lastUsed ? -1 : a[1].lastUsed > b[1].lastUsed ? 1 : 0))) {
    if (total <= limitBytes) break;
    if (keep.includes(sha)) continue;
    out.push(sha); total -= item.bytes;
  }
  return out;
}

/* ---- WKB-088: full view, page links and comments as note lines ---- */
/** A Markdown link that opens the full view of the file with this hash at a page. */
export const extPageLink = (sha256: string, page: number, label = `p.${page}`): string => `[${label}](obsidian://mdse-file?sha=${sha256}&page=${page})`;
export const extScopedPageLink=(ref:Pick<ExtRef,"root"|"file"|"sha256">,page:number,label=`p.${page}`):string=>`[${label}](${externalDocumentHref(ref).replace("mdse-document","mdse-file")}&page=${page})`;
/** The hash and page of an `obsidian://mdse-file` link's parameters, or null. */
export function extLinkTarget(params: Record<string, string>): { sha256: string; page: number } | null {
  const sha = String(params.sha ?? "").toLowerCase(), page = Number(params.page ?? 1);
  return /^[0-9a-f]{64}$/.test(sha) ? { sha256: sha, page: Number.isInteger(page) && page >= 1 ? page : 1 } : null;
}
export interface PdfComment { page: number; kind: string; text: string; author: string; id: string }
const PDF_SKIP = new Set(["Link", "Widget", "Popup"]);
/** Comments and markups read from a PDF's annotations (pdf.js `getAnnotations` per page), in page order. */
export function pdfCommentsOf(pages: Array<{ page: number; annots: any[] }>): PdfComment[] {
  const out: PdfComment[] = [];
  for (const p of [...pages].sort((a, b) => a.page - b.page)) {
    let n = 0;
    for (const a of p.annots ?? []) {
      const kind = String(a?.subtype ?? "");
      if (!kind || PDF_SKIP.has(kind)) continue;
      const text = String(a?.contentsObj?.str ?? a?.contents ?? "").replace(/\s+/g, " ").trim(), author = String(a?.titleObj?.str ?? a?.title ?? "").trim();
      out.push({ page: p.page, kind, text, author, id: `c${p.page}n${++n}` });
    }
  }
  return out;
}
const EXT_COMMENTS_OPEN = (sha: string) => `<!-- mdse-comments:${sha} -->`, EXT_COMMENTS_CLOSE = "<!-- /mdse-comments -->";
/** The note lines for a file's comments: one line per comment with its page link and a block id that stays the same when
 * the same file is read again; markups without text are counted on one line. */
export function renderCommentSection(ref: ExtRef, comments: PdfComment[], at: string): string {
  const key = ref.sha256.slice(0, 8), withText = comments.filter((c) => c.text), bare = comments.filter((c) => !c.text);
  const lines = [EXT_COMMENTS_OPEN(ref.sha256), `#### Comments on ${ref.file.slice(ref.file.lastIndexOf("/") + 1)}`, "", `Read from the file on ${at.slice(0, 10)}; ${withText.length} comment(s)${bare.length ? `, ${bare.length} markup(s) without text` : ""}. Link to a comment with its block id.`, ""];
  for (const c of withText) lines.push(`- ${extScopedPageLink(ref, c.page)} · ${c.text.replace(/\^/g, "")}${c.author ? ` — ${c.author}` : ""} ^c-${key}-${c.id}`);
  if (bare.length) lines.push(`- Markups without text on ${[...new Set(bare.map((c) => c.page))].map((pg) => extScopedPageLink(ref, pg)).join(", ")}`);
  lines.push(EXT_COMMENTS_CLOSE);
  return lines.join("\n");
}
/** The note with the file's comment section placed after its block (and its readable line), replacing an earlier one. */
export function withCommentSection(text: string, ref: ExtRef, comments: PdfComment[], at: string): string {
  const nl = text.includes("\r\n") ? "\r\n" : "\n", t = text.replace(/\r\n/g, "\n"), open = EXT_COMMENTS_OPEN(ref.sha256);
  const section = renderCommentSection(ref, comments, at);
  const i = t.indexOf(open);
  if (i >= 0) { const j = t.indexOf(EXT_COMMENTS_CLOSE, i); if (j < 0) throw Error("The comment section of this file is not closed; fix the note first."); return (t.slice(0, i) + section + t.slice(j + EXT_COMMENTS_CLOSE.length)).replace(/\n/g, nl); }
  const blk = extRefsOf(t).find((x) => x.ref.sha256 === ref.sha256 && x.ref.root === ref.root && x.ref.file === ref.file);
  if (!blk) throw Error("The file's block is not on this note.");
  let end = blk.end; const line = /^\n[^\n]*The file stays in its folder; it is shown here, not copied\.[^\n]*/.exec(t.slice(end)); if (line) end += line[0].length;
  return (t.slice(0, end) + "\n\n" + section + "\n" + t.slice(end).replace(/^\n+/, "\n")).replace(/\n/g, nl);
}

/** The edit that writes a file's comments into a note (WKB-088). */
export function planCommentSection(files: Map<string, string>, path: string, ref: ExtRef, comments: PdfComment[], at: string): EditPlan {
  const before = files.get(path);
  if (before === undefined) return { summary: "", writes: [], problems: ["Note is missing."] };
  if (!comments.length) return { summary: "", writes: [], problems: ["The file has no comments or markups."] };
  let after: string; try { after = withCommentSection(before, ref, comments, at); } catch (e) { return { summary: "", writes: [], problems: [(e as Error).message] }; }
  const n = comments.filter((c) => c.text).length;
  return { summary: `Write ${n} comment(s) from ${ref.file.slice(ref.file.lastIndexOf("/") + 1)} into the note`, writes: after === before ? [] : [{ path, before, after }], problems: [] };
}

/** A conservative, filename-only association. A revision note never inherits an unrevisioned drawing.
 * The master accepts family and explicit revision names. MPNs are alternate identities, not replacement PNs. */
export function matchDocumentToPart(fileName: string, target: ReturnType<typeof extTargetOf>): { matched: boolean; revision: string; basis: string } {
  const stem = fileName.slice(fileName.lastIndexOf("/") + 1).replace(/\.[^.]+$/, "");
  for (const pn of [target.pn, ...target.manufacturerPn]) {
    if (!pn) continue;
    const direct = nameMatchesPn(fileName, pn);
    const appended = stem.toUpperCase().startsWith(pn.toUpperCase()) &&
      /^-?[A-Z]\d{0,3}(?:$|[\s._\-–()[\]])/i.test(stem.slice(pn.length));
    if (!direct && !appended) continue;
    const rev = appended ? (/^-?[A-Z]\d{0,3}/i.exec(stem.slice(pn.length))?.[0] ?? "").toUpperCase() : revFromName(fileName, pn);
    if (target.rev && !drawingRevisionMatches(target.rev,rev)) continue;
    return { matched: true, revision: rev, basis: pn === target.pn ? "part-number" : "manufacturer-part-number" };
  }
  return { matched: false, revision: "", basis: "" };
}

/** Plans all requested links for one note, without replacing unrelated links. */
export function planAddExtRefs(files: Map<string, string>, additions: Array<{ path: string; refs: ExtRef[] }>): EditPlan {
  const writes: Array<{ path: string; before: string; after: string }> = [], problems: string[] = [];
  for (const item of additions) {
    const before = files.get(item.path);
    if (before === undefined) { problems.push(item.path + " is not in the vault."); continue; }
    let after = before;
    for (const ref of item.refs) {
      const same = extRefsOf(after).find((x) => x.ref.kind === ref.kind && x.ref.root === ref.root && x.ref.file === ref.file)?.ref;
      const one=planAddExtRef(new Map([[item.path,after]]),item.path,ref);
      if (one.problems.length) { problems.push(...one.problems); continue; }
      if (one.writes.length) after=one.writes[0]!.after;
    }
    if (after !== before) writes.push({ path: item.path, before, after });
  }
  return { summary: "Linked documents to " + writes.length + " part notes.", writes, problems } as EditPlan;
}

/** Explicit current drawing designation; old references remain, and no file is moved.
 * A redline cannot become a current released drawing. */
export function planCurrentDrawing(files:Map<string,string>,path:string,ref:Pick<ExtRef,"root"|"file"|"kind">):EditPlan {
 const before=files.get(path), bad=(m:string):EditPlan=>({summary:"",writes:[],problems:[m]});
 if (before===undefined) return bad("Note is missing.");
 const hits=extRefsOf(before), chosen=hits.find(x=>x.ref.kind==="drawing"&&x.ref.root===ref.root&&x.ref.file===ref.file);
 if (!chosen || chosen.ref.drawingRole==="redline" || isRedlineName(chosen.ref.file)) return bad("Select a non-redline drawing.");
 const t=extTargetOf(path,before);
 if (t.rev && !drawingRevisionMatches(t.rev,chosen.ref.rev)) return bad("Drawing revision does not match the part revision.");
 let after=before;
 for(const x of [...hits].reverse()) {
   if(x.ref.kind!=="drawing")continue;
   const role=x===chosen?"current":x.ref.drawingRole==="current"?"historical":x.ref.drawingRole;
   if(role===undefined || role===x.ref.drawingRole)continue;
   const block=renderExtBlock({...x.ref,drawingRole:role});
   after=after.slice(0,x.start)+(before.includes("\r\n")?block.replace(/\n/g,"\r\n"):block)+after.slice(x.end);
 }
 return {summary:"Designate current drawing; previous references retained.",writes:after===before?[]:[{path,before,after}],problems:[]};
}
