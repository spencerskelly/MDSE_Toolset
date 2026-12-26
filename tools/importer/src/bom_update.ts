import {importMemberBody,validateImportRowEvidence} from "../../core/src/import_reconciliation.ts";
import type {ImportRowEvidence,ImportRowWitness,ImportRowIdentity} from "../../core/src/import_reconciliation.ts";
/* BOM update scan and apply (D-0051). A later BOM import is read against the vault, the differences are listed by category, and only what the owner approves is written.
 * The scan never writes. A note that no longer matches its import stamp (BOM-031) was edited by a person: it is still compared, and its items are marked as edits (D-0054). A note with no stamp is reported and left alone. */
import MDSE from "../../core/src/mdse_core.js";
import { buildBom, bomRevCompare, parseBom, bomRowAuditSection, detectLayout } from "./bom.ts";
import { sha256Text } from "./sha256.ts";
import { bomOwnedHash, bomSplitSysml, bomAttrOf, bomOwnsOf } from "../../core/src/bom_own.ts";
import type { BomArea } from "../../core/src/bom_own.ts";
import type { BomOptions, BomResult, Grid } from "./bom.ts";
import type { OutFile } from "./merge.ts";
import { BOM_SCOPE_STATEMENT } from "../../core/src/import_package.ts";
import type { BomScopeConfirmation } from "../../core/src/import_package.ts";
import { yamlScalar } from "./notes.ts";

export type UpdateCategory = "REVISION_METADATA" | "NEW_CL2" | "SOURCE_LINES" | "NEW_PART" | "NEW_REVISION" | "DESCRIPTION" | "MANUFACTURER" | "PART_ATTRIBUTES" | "LINE_ADDED" | "LINE_REMOVED" | "LINE_CHANGED" | "DRAWING" | "SUPERSEDES" | "EARLIER_REVISIONS" | "PART_NUMBER" | "CATEGORY";
export type HoldCode = "CONFLICT" | "NO_BASELINE" | "OLDER_IN_FILE" | "NOT_OWNED" | "SPEC_REVIEW" | "CLASSIFICATION_REVIEW";
export const UPDATE_CATEGORY_TEXT: Record<UpdateCategory, string> = {
  REVISION_METADATA: "Normalize existing revision metadata to CL1 (explicit approval)",
  NEW_CL2: "New CL2 value for a revision the vault has (added to its note)", SOURCE_LINES: "BOM source observations added to a note",
  NEW_PART: "New part (a note is created)", NEW_REVISION: "New CL1 revision note (effectivity is not inferred)", DESCRIPTION: "Part description changed", MANUFACTURER: "Manufacturer data changed",
  PART_ATTRIBUTES: "Part source or drawing location changed", LINE_ADDED: "Assembly line added", LINE_REMOVED: "Assembly line no longer listed", LINE_CHANGED: "Assembly line changed (quantity, unit, revision, dates ...)",
  DRAWING: "Drawing reference added or removed", SUPERSEDES: "New part number replaces an old one", EARLIER_REVISIONS: "Lines of earlier assembly revisions added to the note body", PART_NUMBER: "partNumber property added (D-0065)", CATEGORY: "Category and role of the part (D-0072)",
};
export const HOLD_TEXT: Record<HoldCode, string> = {
  SPEC_REVIEW: "Specification-controlled facts differ: engineering review required",
  CLASSIFICATION_REVIEW: "Existing classification or folder differs from source candidate; preserve and review separately",
  CONFLICT: "SysML block not in the layout the importer writes: left alone", NO_BASELINE: "No import stamp: left alone", OLDER_IN_FILE: "File has an older revision than the vault: left alone", NOT_OWNED: "BOM ownership is absent or invalid for the proposed area: left alone",
};
export type UpdateKind = "add" | "change" | "remove";
export interface UpdateItem { id: string; /** D-0057: an addition puts data in the note that it lacks; a change replaces a value; a removal takes a line out. Additions are ticked by default in the page. */ kind: UpdateKind; /** Historical plan metadata; never grants automatic write permission. */ latest?: boolean; category: UpdateCategory; path: string; pn: string; summary: string; before: string; after: string; /** the SysML entry the item concerns, "" for a whole-note item */ key: string; /** BOM-033: the note's BOM-owned content was edited after the last import; applying this item replaces that edit */ edited: boolean; /** D-0199: the note has no import stamp, so where its value came from is unknown */ baseUnknown?: boolean }
export interface UpdateHold { code: HoldCode; path: string; pn: string; message: string }
export interface UpdateScan {
  items: UpdateItem[]; holds: UpdateHold[]; unchanged: number; result: BomResult;
  /** Notes of the file as generated against the vault: path -> text. Used by apply. */
  generated: Map<string, string>;
  /** Existing notes the scan compared: path -> text. */
  current: Map<string, string>;
  /** NEW_REVISION: path -> the lines of the revision being replaced, as earlier-revision body lines (D-0058), so applying the new revision keeps them. */
  replaced: Map<string, string[]>;
  /** D-0137: "revision" when the scan read and writes the revision-note shape (bom_merge.ts) */
  shape?: "revision";
  rowChecks?: BomRowCheck[];
}

/* ---- reading the SysML declaration of a part note (members come from bom.ts; only the importer's own are compared or changed) ---- */
export type Decl = { key: string; kind: "attr" | "usage" | "ref" | "dep" | "other"; owned: boolean; lines: string[]; /** BOM-owned area of the member (from bom_own) */ area?: string };
export interface Parts { head: string[]; decl: Decl[]; tail: string[] }
const ATTR = bomAttrOf;
export function sysmlOf(note: string): string | null { return MDSE.extractSysml(note) as string | null; }
export function splitSysml(sysml: string): Parts | null { const r = bomSplitSysml(sysml); return r ? { head: r.head, decl: r.members, tail: r.tail } : null; }
/** The text of an entry with its own name blanked, so a renamed usage with the same content does not count as a change. */
const bodyOf = (d: Decl): string => d.lines.map((l, i) => (i === 0 ? l.replace(/^( {8}(?:part|ref item) )\w+/, "$1_") : l)).join("\n");
const attrsOf = (d: Decl): Array<[string, string]> => [...d.lines.join("\n").matchAll(/attribute (\w+) = (?:"((?:[^"\\]|\\.)*)"|([^;]+));/g)].map((m) => [m[1]!, (m[2] ?? m[3] ?? "").trim()]);
export function yamlOwned(note: string): { description: string; mfr: Array<[string, string]> } {
  const fm = /^---\n([\s\S]*?)\n---\n/.exec(note.replace(/\r\n?/g, "\n"))?.[1] ?? "", mfr: Array<[string, string]> = []; let description = "";
  for (const l of fm.split("\n")) { const m = /^(description|manufacturer\d+|mfgPn\d+):\s*(.*)$/.exec(l); if (!m) continue; const v = m[2]!.startsWith('"') ? (() => { try { return JSON.parse(m[2]!); } catch { return m[2]!; } })() : m[2]!; if (m[1] === "description") description = v; else mfr.push([m[1]!, v]); }
  return { description, mfr };
}
export const importHashOf = (note: string): string | null => /^importHash: ([0-9a-f]{16})$/m.exec(note)?.[1] ?? null;
const revOf = (p: Parts): string => ATTR(p.decl.filter((d) => d.key === "attr:revision").flatMap((d) => d.lines), "revision");
export const ownedOf = (p: Parts, owns: Set<BomArea>): Decl[] => p.decl.filter((d) => d.owned && owns.has(d.area as BomArea));
const lineWord = (d: Decl): string => { const l = ATTR(d.lines, "line"); const m = /^ {8}(?:part \w+ : (\S+)|ref item \w+ : (\S+))/.exec(d.lines[0]!); return `${l ? "line " + l + " " : ""}${(m?.[1] ?? m?.[2] ?? "").replace(/^.*::[PD]_/, "")}`; };
/** What differs between two versions of a line, for example `quantity "2" → "3"`. */
function lineDiff(was: Decl, now: Decl): string {
  const type = (d: Decl): string => /^ {8}(?:part|ref item) \w+ : (\S+?)(?=[;\s]|$)/.exec(d.lines[0]!)?.[1] ?? "";
  const values = (d: Decl): Map<string, string> => { const m = /^ {8}part \w+ : \S+ \[(\d+)\]/.exec(d.lines[0]!); return new Map([...attrsOf(d), ...(m ? [["quantity", m[1]!] as [string, string]] : [])]); };
  const a = values(was), b = values(now), out = type(was) !== type(now) ? ["part or part revision"] : [];
  for (const k of new Set([...a.keys(), ...b.keys()])) if ((a.get(k) ?? "") !== (b.get(k) ?? "")) out.push(`${k} ${JSON.stringify(a.get(k) ?? "")} → ${JSON.stringify(b.get(k) ?? "")}`);
  return out.join("; ") || "other line content";
}
/** True when every manufacturer / part number pair of the vault note is still in the file, so applying only adds pairs (the numbering may shift). */
const mfrPairs = (m: Array<[string, string]>): string[] => { const num = (k: string): string => k.replace(/^\D+/, ""), by = new Map<string, { m: string; p: string }>(); for (const [k, v] of m) { const e = by.get(num(k)) ?? by.set(num(k), { m: "", p: "" }).get(num(k))!; if (/^manufacturer/.test(k)) e.m = v; else e.p = v; } return [...by.values()].map((e) => `${e.m.toLowerCase()}\0${e.p.toLowerCase()}`); };
const mfrAdds = (was: Array<[string, string]>, now: Array<[string, string]>): boolean => { const n = new Set(mfrPairs(now)); return mfrPairs(was).every((x) => n.has(x)); };
/* ---- earlier-revision lines in the note body (D-0056, D-0058) ---- */
const EARLIER_HEAD = "**Earlier revisions of this assembly**";
const EARLIER_INTRO = "Lines the BOM gives for revisions older than the latest one above. They are kept as data from the file and are not part of the SysML structure.";
/** The bullet lines of the "Earlier revisions of this assembly" block of a note. */
function earlierLines(note: string): string[] { const ls = note.replace(/\r\n?/g, "\n").split("\n"), at = ls.indexOf(EARLIER_HEAD); if (at < 0) return []; const out: string[] = []; for (let i = at + 1; i < ls.length; i++) { if (/^- Revision /.test(ls[i]!)) out.push(ls[i]!); else if (ls[i]!.trim() === "" || i === at + 2 || /^Lines the BOM gives/.test(ls[i]!)) continue; else break; } return out; }
/** Revision, line and child identify a line; the row number and the wording after the child differ between files. */
const earlierKey = (l: string): string => { const m = /^- Revision ("(?:[^"\\]|\\.)*"), line (.*?): (\S+)/.exec(l); return m ? `${m[1]}\0${m[2]}\0${m[3]!.replace(/[^A-Za-z0-9]/g, "_").toLowerCase()}` : l; };
/** Puts lines into the block, which is created before the Source section when the note has none. */
function addEarlierLines(note: string, lines: string[]): string {
  if (!lines.length) return note;
  const ls = note.split("\n"), at = ls.indexOf(EARLIER_HEAD);
  if (at >= 0) { let last = at; for (let i = at + 1; i < ls.length; i++) { if (/^- Revision /.test(ls[i]!)) last = i; else if (ls[i]!.trim() === "" || /^Lines the BOM gives/.test(ls[i]!)) continue; else break; } ls.splice(last + 1, 0, ...lines); return ls.join("\n"); }
  const block = `\n${EARLIER_HEAD}\n\n${EARLIER_INTRO}\n\n${lines.join("\n")}\n`;
  const i = note.indexOf("\n\n\n\n## Source: EA"), j = i >= 0 ? i : note.indexOf("\n## Source: EA");
  return j >= 0 ? note.slice(0, j) + "\n" + block + note.slice(j) : note + "\n" + block;
}
/** The lines of the revision a new one replaces, written as earlier-revision lines, so they stay in the note as data. */
function replacedLines(po: Parts, owns: Set<BomArea>, rev: string, nameOfId: (id: string) => string): string[] {
  return ownedOf(po, owns).filter((d) => d.kind === "usage" || d.kind === "ref").map((d) => {
    const head = d.lines[0]!, ty = /^ {8}(?:part|ref item) \w+ : (\S+?)(?: \[\d+\])?(?: \{|;)/.exec(head)?.[1] ?? "", id = /^(\w+)::/.exec(ty)?.[1] ?? "", a = new Map(attrsOf(d)), mult = /\[(\d+)\]/.exec(head)?.[1];
    const child = (id && nameOfId(id)) || ty.replace(/^.*::[PD]_/, "");
    const q = a.get("quantity") ?? mult ?? (d.kind === "usage" ? "1" : ""), u = a.get("unit") ?? "";
    return `- Revision ${JSON.stringify(rev)}, line ${a.get("line") || "?"}: ${child}${a.get("childRevision") ? " at revision " + JSON.stringify(a.get("childRevision")) : ""}${q ? ", quantity " + q + (u ? " " + u : "") : ""}${a.get("refDes") ? ", reference " + a.get("refDes") : ""}${a.get("effectiveFrom") ? ", from " + a.get("effectiveFrom") : ""}${a.get("effectiveTo") ? ", to " + a.get("effectiveTo") : ""}`;
  });
}
const mfrText = (m: Array<[string, string]>): string => m.map(([k, v]) => `${k}: ${v}`).join("; ") || "(none)";

/* The builder has already resolved exact existing identity and path. Hybrid
 * folder containment is navigation only; accept its generated authoritative
 * BOM Object notes as well as the historical BOM root, never unrelated files. */
function bomUpdateModelFile(f:OutFile,dir:string):boolean{
 if(f.path.startsWith(dir+"/"))return true;
 if(!f.path.startsWith("1_Structures/")||!/\.md$/i.test(f.path))return false;
 try{const m=MDSE.parse(f.content).meta;return m.type==="Object"&&m.subtype==="part"&&m.eaType==="BOM"&&m.sourceRole==="authoritative-model"&&!!m.uid&&!!m.id&&!!m.partNumber;}
 catch{return false;}
}
/* ---- the scan ---- */
export function scanBomUpdate(grid: Grid, o: BomOptions): UpdateScan {
  if (o.revisionNotes) return scanRevisionUpdate(grid, o);   // D-0137
  const result = buildBom(grid, { ...o, update: true }), dir = o.dir ?? "BOM";
  const out: UpdateScan = { items: [], holds: [], unchanged: 0, result, generated: new Map(), current: new Map(), replaced: new Map() };
  if (result.status !== "WRITE_READY") return out;
  const vault = new Map<string, string>(o.existing?.files ?? []);
  const parsed = parseBom(grid), asParent = new Set(parsed.usages.map((u) => u.parent));
  const pnOf = (t: string): string => /^- BOM Part Number: (.+)$/m.exec(t)?.[1]?.trim() ?? "";
  let idPn: Map<string, string> | null = null;   // note id -> part number, read from the vault only when a revision is replaced
  const nameOfId = (id: string): string => {
    if (!idPn) {
      idPn = new Map();
      for (const t of [...vault.values(), ...result.files.map(f=>f.content)]) {
        try {
          const m = MDSE.parse(t).meta, pkg = m.primarySymbol?.split("::")[0] || m.id?.replace("-","_");
          if (pkg && !idPn.has(pkg)) idPn.set(pkg,pnOf(t));
        } catch { /* non-governed Markdown */ }
      }
    }
    return idPn.get(id) ?? "";
  };
  let n = 0, curEdited = false, curNoBase = false; const add = (category: UpdateCategory, path: string, pn: string, summary: string, before: string, after: string, key = "", kind: UpdateKind = "change"): void => { out.items.push({ id: `u${++n}`, kind, category, path, pn, summary: curEdited ? `${summary} [edited since last import]` : summary, before, after, key, edited: curEdited, baseUnknown: curNoBase }); };
  for (const f of result.files) {
    if (!bomUpdateModelFile(f,dir)) continue;
    curEdited = false; curNoBase = false;
    out.generated.set(f.path, f.content);
    const old = vault.get(f.path), pn = pnOf(f.content);
    if (old === undefined) { add("NEW_PART", f.path, pn, `${pn}: new note`, "", f.content, "", "add"); continue; }
    out.current.set(f.path, old);
    const stamp = importHashOf(old);
    curNoBase = !stamp;   // D-0199: an unstamped note is compared like an edited one; its items carry an unknown previous source
    const owns = bomOwnsOf(old);
    // D-0058: lines of earlier assembly revisions the file gives and the note lacks are offered as additions to the note body (not part of the hash, so a body edit is not an "edit")
    const earlierItem = (): boolean => {
      if (!owns.has("structure")) return false;
      const have = new Set(earlierLines(old).map(earlierKey)), miss = earlierLines(f.content).filter((l) => !have.has(earlierKey(l)));
      if (!miss.length) return false;
      const revs = [...new Set(miss.map((l) => /^- Revision ("(?:[^"\\]|\\.)*")/.exec(l)?.[1] ?? ""))].join(", "), was = curEdited; curEdited = false;
      add("EARLIER_REVISIONS", f.path, pn, `${pn}: ${miss.length} line(s) of earlier revision(s) ${revs} added to the note body`, "", miss.join("\n"), "", "add"); curEdited = was; return true;
    };
    const pnItem = (): boolean => {   // D-0065: notes written before the partNumber property get it as an addition; it is identity, not BOM-owned content, so the hash is unaffected
      const want = /^partNumber: (.+)$/m.exec(f.content)?.[1]; if (!want || /^partNumber:/m.test(old)) return false;
      const was = curEdited; curEdited = false; add("PART_NUMBER", f.path, pn, `${pn}: partNumber property added`, "", `partNumber: ${want}`, "", "add"); curEdited = was; return true;
    };
    const catItem = (): boolean => {   // D-0072: bomCategory follows the description in the file; bomRole depends on every BOM read, so a single file only adds it when the note has none and never changes it. Neither is in the hash.
      const g = (t: string, k: string): string => new RegExp(`^${k}: (.*)$`, "m").exec(t)?.[1] ?? "", wc = g(f.content, "bomCategory"), wr = g(f.content, "bomRole"), hc = g(old, "bomCategory"), hr = g(old, "bomRole");
      if (!wc || !/^description: /m.test(f.content) || (wc === hc && hr)) return false;   // a file that gives no name for the part says nothing about its category
      if (hc && wc !== hc && hr && result.categoryFromWords?.has(pn)) return false;   // D-0204: a guess from the description words never contests a category the note already has
      const was = curEdited; curEdited = false; add("CATEGORY", f.path, pn, `${pn}: ${hc ? (wc === hc ? `role ${wr} added` : `category ${hc} becomes ${wc}`) : `category ${wc}, role ${wr} added`}`, hc ? `bomCategory: ${hc}` : "", `bomCategory: ${wc}${hr ? "" : `\nbomRole: ${wr}`}`, "", hc && wc !== hc ? "change" : "add"); curEdited = was; return true;
    };
    if (!owns.size) { out.holds.push({ code: "NOT_OWNED", path: f.path, pn, message: `${pn}: at the merge the model was given every area of this note (bomOwns is empty), so BOM changes are not applied.` }); continue; }
    // BOM-033: a hand edit to BOM-owned content no longer parks the note. The note is compared with the file as usual, so the file's value is offered
    // back (nothing is ticked by default) and every item carries the marker. The shortcut below is skipped for an edited note: an unchanged file still differs from the edit.
    curEdited = bomOwnedHash(old) !== stamp;
    if (!curEdited && bomOwnedHash(f.content) === stamp) { const e1 = earlierItem(), e2 = pnItem(), e3 = catItem(); if (!e1 && !e2 && !e3) out.unchanged++; continue; }
    const so = sysmlOf(old), sn = sysmlOf(f.content), po = so ? splitSysml(so) : null, pnw = sn ? splitSysml(sn) : null;
    if (!po || !pnw) { out.holds.push({ code: "CONFLICT", path: f.path, pn, message: `${pn}: the SysML block is not in the layout the importer writes, so it is not compared.` }); continue; }
    const yo = yamlOwned(old), yn = yamlOwned(f.content);
    if (owns.has("facts") && yn.description && yn.description !== yo.description) add("DESCRIPTION", f.path, pn, `${pn}: description`, yo.description || "(none)", yn.description, "", yo.description ? "change" : "add");
    if (owns.has("facts") && yn.mfr.length && mfrText(yn.mfr) !== mfrText(yo.mfr)) add("MANUFACTURER", f.path, pn, `${pn}: manufacturer data`, mfrText(yo.mfr), mfrText(yn.mfr), "", mfrAdds(yo.mfr, yn.mfr) ? "add" : "change");
    const ro = revOf(po), rn = revOf(pnw), isAssembly = asParent.has(pn);
    if (owns.has("facts") && rn !== ro && !(rn === "" && ro !== "")) {
      if (ro && rn && bomRevCompare(rn, ro) < 0) { out.holds.push({ code: "OLDER_IN_FILE", path: f.path, pn, message: `${pn}: the vault has revision ${JSON.stringify(ro)}, this file's latest is ${JSON.stringify(rn)}.` }); continue; }
      const uo = ownedOf(po, owns).filter((d) => d.kind === "usage" || d.kind === "ref").length, un = ownedOf(pnw, owns).filter((d) => d.kind === "usage" || d.kind === "ref").length;
      add("NEW_REVISION", f.path, pn, `${pn}: revision ${ro ? JSON.stringify(ro) : "(none)"} → ${JSON.stringify(rn)} (${uo} → ${un} lines)`, `revision ${ro || "(none)"}, ${uo} lines`, `revision ${rn}, ${un} lines`);
      if (o.earlierRevisions === "keep") out.replaced.set(f.path, replacedLines(po, owns, ro, nameOfId));   // D-0107: only when earlier revisions are asked for
      earlierItem(); pnItem(); catItem();
      continue;
    }
    const mo = new Map(ownedOf(po, owns).map((d) => [d.key, d])), mn = new Map(ownedOf(pnw, owns).map((d) => [d.key, d]));
    for (const d of ownedOf(pnw, owns)) {
      const was = mo.get(d.key);
      if (d.kind === "attr") { if (d.key === "attr:revision") continue; if (!was) add("PART_ATTRIBUTES", f.path, pn, `${pn}: ${d.key.slice(5)} added`, "(none)", ATTR(d.lines, d.key.slice(5)), d.key, "add"); else if (bodyOf(was) !== bodyOf(d)) add("PART_ATTRIBUTES", f.path, pn, `${pn}: ${d.key.slice(5)}`, ATTR(was.lines, d.key.slice(5)), ATTR(d.lines, d.key.slice(5)), d.key); continue; }
      if (d.kind === "dep") { if (!was) add("SUPERSEDES", f.path, pn, `${pn}: replaces ${d.key.slice(4).replace(/^.*::P_/, "")}`, "", d.lines[0]!.trim(), d.key, "add"); continue; }
      if (d.kind === "ref") { if (!was) add("DRAWING", f.path, pn, `${pn}: drawing ${lineWord(d)} added`, "", d.lines[0]!.trim(), d.key, "add"); continue; }
      if (!was) { add("LINE_ADDED", f.path, pn, `${pn}: ${lineWord(d)} added`, "", d.lines.join("\n"), d.key, "add"); continue; }
      if (bodyOf(was) !== bodyOf(d)) {
        const mult = (x: Decl): Array<[string, string]> => { const m = /^ {8}part \w+ : \S+ \[(\d+)\]/.exec(x.lines[0]!); return m ? [["quantity", m[1]!]] : []; }, a = new Map([...attrsOf(was), ...mult(was)]), b = [...attrsOf(d), ...mult(d)], diffs = [...new Set([...a.keys(), ...b.map(([k]) => k)])].filter((k) => (a.get(k) ?? "") !== (b.find(([x]) => x === k)?.[1] ?? "")).map((k) => `${k} ${JSON.stringify(a.get(k) ?? "")} → ${JSON.stringify(b.find(([x]) => x === k)?.[1] ?? "")}`);
        const typeChanged = /^ {8}part \w+ : (\S+)/.exec(was.lines[0]!)?.[1] !== /^ {8}part \w+ : (\S+)/.exec(d.lines[0]!)?.[1];
        add("LINE_CHANGED", f.path, pn, `${pn}: ${lineWord(d)}: ${[typeChanged ? "part changed" : "", ...diffs].filter(Boolean).join("; ") || "multiplicity"}`, was.lines.join("\n"), d.lines.join("\n"), d.key);
      }
    }
    earlierItem(); pnItem(); catItem();
    if (isAssembly) for (const d of ownedOf(po, owns)) if (!mn.has(d.key) && (d.kind === "usage" || d.kind === "ref")) add(d.kind === "ref" ? "DRAWING" : "LINE_REMOVED", f.path, pn, `${pn}: ${lineWord(d)} no longer listed`, d.lines.join("\n"), "", d.key, "remove");
    if (!out.items.some((x) => x.path === f.path) && !out.holds.some((x) => x.path === f.path)) out.unchanged++;
  }
  return out;
}

/* ---- apply ---- */
export interface ApplyOptions { approved: Set<string>; denied?: Set<string>; sourceName: string; runDate: string; /** DEC-043: revisions for which a person confirmed that the file is complete. */ scopes?: readonly BomScopeConfirmation[] }
export interface ApplyResult { writes: OutFile[]; applied: UpdateItem[]; alsoAdded: UpdateItem[]; report: string }

/** The approved items plus the new-part notes they point to, so an approved line never names a part that has no note. */
export function closeApproval(scan: UpdateScan, approved: Set<string>, denied: ReadonlySet<string> = new Set()): { all: Set<string>; extra: UpdateItem[] } {
  const known = new Set(scan.items.map((it) => it.id));
  for (const id of [...approved, ...denied]) if (!known.has(id)) throw new Error("Unknown BOM decision: " + id);
  for (const id of approved) if (denied.has(id)) throw new Error("Conflicting BOM decision: " + id);
  const all = new Set(approved), idToItem = new Map<string, UpdateItem>();
  for (const it of scan.items) if (it.category === "NEW_PART" || it.category === "NEW_REVISION") { const full = it.category === "NEW_PART" ? it.after : scan.generated.get(it.path); if (!full) continue; const m = MDSE.parse(full).meta, pkg = m.primarySymbol?.split("::")[0] || m.id?.replace("-","_"); if (pkg) idToItem.set(pkg,it); }
  const extra: UpdateItem[] = []; let grew = true;
  while (grew) {
    grew = false;
    for (const it of scan.items) {
      if (!all.has(it.id)) continue;
      const text = it.category === "NEW_PART" ? it.after : it.category === "NEW_REVISION" ? (scan.generated.get(it.path) ?? "") : it.after;
      for (const m of text.matchAll(/\b(\w+)::[PD]_/g)) { const dep = idToItem.get(m[1]!); if (dep && denied.has(dep.id)) throw new Error("Cannot apply " + it.summary + ": required note was denied (" + dep.summary + "). Change the decision or leave the dependent change pending.");
        if (dep && !all.has(dep.id)) { all.add(dep.id); extra.push(dep); grew = true; } }
    }
  }
  return { all, extra };
}

/** Explicit denials are recorded separately from proposals not yet reviewed. */
function bomDecisionReport(scan: UpdateScan, all: ReadonlySet<string>, denied: ReadonlySet<string> = new Set()): string {
  const lines = scan.items.filter((it) => !all.has(it.id)).map((it) => [denied.has(it.id) ? "Denied" : "Pending", it.category, it.path, it.summary].map((v) => v.replace(/\|/g, "&#124;").replace(/\r?\n/g, " ")).join(" | "));
  return "\n## Unapplied proposals\n\n| Decision | Category | Note | Proposal |\n| --- | --- | --- | --- |\n" + (lines.length ? lines.map((line) => "| " + line + " |").join("\n") : "| None | | | |") + "\n";
}

const FOREIGN_NAME = /^ {8}(?:#\w+ )?(?:(?:in|out|inout|ref|abstract|readonly|derived|conjugated)\s+)*(?:port|part|attribute|item|action|state|constraint|requirement|calc|connection|interface|allocation|flow|perform|exhibit|occurrence|individual|snapshot|timeslice|enum|metadata|view|viewpoint|concern|verification|analysis|use case|satisfy|connect|bind|succession|transition|then|first|doc)\s+~?(\w+)/;
export function renameClashes(decl: Decl[]): void {
  const seen = new Set<string>(decl.filter((d) => !d.owned).map((d) => FOREIGN_NAME.exec(d.lines[0]!)?.[1] ?? "").filter(Boolean));   // a usage must not take a name the model already uses in the same definition
  for (const d of decl) {
    if (d.kind !== "usage" && d.kind !== "ref") continue;
    const m = /^( {8}(?:part|ref item) )(\w+)/.exec(d.lines[0]!)!; let name = m[2]!, k = 2;
    while (seen.has(name)) name = `${m[2]}_${k++}`;
    seen.add(name); if (name !== m[2]) d.lines[0] = d.lines[0]!.replace(/^( {8}(?:part|ref item) )\w+/, `$1${name}`);
  }
}
export function setYamlOwned(note: string, desc: string | null, mfr: Array<[string, string]> | null): string {
  let lines = note.split("\n"); const close = lines.indexOf("---", 1);
  let fm = lines.slice(1, close);
  if (mfr) fm = fm.filter((l) => !/^(manufacturer\d+|mfgPn\d+):/.test(l));
  if (desc !== null) { const at = fm.findIndex((l) => l.startsWith("description:")); const line = `description: ${yamlScalar(desc)}`; if (at >= 0) fm[at] = line; else { const t = fm.findIndex((l) => l.startsWith("tags:")); fm.splice(t >= 0 ? t + 1 : fm.length, 0, line); } }
  if (mfr) { let at = fm.findIndex((l) => /^(sourceRole|primarySymbol|importSource):/.test(l)); if (at < 0) at = fm.length; fm.splice(at, 0, ...mfr.map(([k, v]) => `${k}: ${yamlScalar(v)}`)); }
  lines = [lines[0]!, ...fm, ...lines.slice(close)]; return lines.join("\n");
}
export function sourceSection(note: string): string { const m = /\n## Source: EA\n([\s\S]*?)(?=\n## SysML v2|\s*$)/.exec(note); return m ? m[1]!.replace(/^\n+|\n+$/g, "") : ""; }
function callouts(note: string): string[] { return [...note.matchAll(/^> \[!(?:flag\w+)\][^\n]*(?:\n> [^\n]*)*/gm)].map((m) => m[0]); }

export function applyBomUpdate(scan: UpdateScan, o: ApplyOptions): ApplyResult {
  if (scan.shape === "revision") return applyRevisionUpdate(scan, o);
  const { all, extra } = closeApproval(scan, o.approved, o.denied), on = o.runDate.slice(0, 10), writes: OutFile[] = [], applied: UpdateItem[] = [];
  const byPath = new Map<string, UpdateItem[]>();
  for (const it of scan.items) if (all.has(it.id)) { applied.push(it); (byPath.get(it.path) ?? byPath.set(it.path, []).get(it.path)!).push(it); }
  for (const [path, items] of byPath) {
    const gen = scan.generated.get(path)!;
    if (items.some((i) => i.category === "NEW_PART")) { writes.push({ path, content: gen }); continue; }
    const old = scan.current.get(path)!, owns = bomOwnsOf(old), cats = new Set(items.map((i) => i.category)), po = splitSysml(sysmlOf(old)!)!, pnw = splitSysml(sysmlOf(gen)!)!;
    let note = old, decl: Decl[];
    if (cats.has("NEW_REVISION")) {   // the importer's members are replaced as a set, at the place of the first one; the model's members stay where they are
      const fresh = ownedOf(pnw, owns).map((d) => ({ ...d, lines: [...d.lines] })), firstOwned = po.decl.findIndex((d) => d.owned && owns.has(d.area as BomArea)); decl = [];
      po.decl.forEach((d, i) => { if (i === firstOwned || (firstOwned < 0 && i === 0)) decl.push(...fresh); if (!(d.owned && owns.has(d.area as BomArea))) decl.push({ ...d, lines: [...d.lines] }); });
      if (!decl.length || po.decl.length === 0) decl.push(...fresh);
    }
    else {
      decl = po.decl.map((d) => ({ ...d, lines: [...d.lines] }));
      const newKeys = ownedOf(pnw, owns).map((d) => d.key), keyed = new Map(items.filter((i) => i.key).map((i) => [i.key, i]));
      for (const d of ownedOf(pnw, owns)) {
        const it = keyed.get(d.key); if (!it || it.category === "LINE_REMOVED") continue;
        const at = decl.findIndex((x) => x.key === d.key);
        if (at >= 0) {   // changed in place: the new text, under the name the note already uses
          const name = /^ {8}(?:part|ref item) (\w+)/.exec(decl[at]!.lines[0]!)?.[1];
          decl[at] = { ...d, lines: [name ? d.lines[0]!.replace(/^( {8}(?:part|ref item) )\w+/, `$1${name}`) : d.lines[0]!, ...d.lines.slice(1)] };
        } else {          // added: after the entry that precedes it in the new note
          let before = -1; for (let i = newKeys.indexOf(d.key) - 1; i >= 0 && before < 0; i--) before = decl.findIndex((x) => x.key === newKeys[i]);
          decl.splice(before + 1, 0, { ...d, lines: [...d.lines] });
        }
      }
      for (const it of items) if (it.key && (it.category === "LINE_REMOVED" || (it.category === "DRAWING" && !ownedOf(pnw, owns).some((x) => x.key === it.key)))) decl = decl.filter((x) => x.key !== it.key);
    }
    renameClashes(decl);
    const sysml = [...(po.head), ...decl.flatMap((d) => d.lines), ...po.tail].join("\n") + "\n";
    note = MDSE.replaceSysmlBlock(note, sysml);
    // D-0058: the lines of a replaced revision stay in the note as data, then the approved earlier-revision lines from the file; a line already in the block is not repeated
    const haveE = new Set(earlierLines(note).map(earlierKey)), addE: string[] = [];
    const takeE = (l: string): void => { const k = earlierKey(l); if (!haveE.has(k)) { haveE.add(k); addE.push(l); } };
    if (cats.has("NEW_REVISION")) for (const l of scan.replaced.get(path) ?? []) takeE(`${l} (replaced on ${on} by \`${o.sourceName}\`)`);
    for (const it of items) if (it.category === "EARLIER_REVISIONS") for (const l of it.after.split("\n")) takeE(l);
    note = addEarlierLines(note, addE);
    const yo = yamlOwned(gen);
    if (cats.has("PART_NUMBER")) { const line = /^partNumber: .+$/m.exec(gen)![0]; if (!/^partNumber:/m.test(note)) { const ls = note.split("\n"), close = ls.indexOf("---", 1); let at = ls.findIndex((l, i) => i < close && /^tags:/.test(l)); at = at < 0 ? close : at + 1; while (at < close && /^(name|aliases):/.test(ls[at]!)) at++; ls.splice(at, 0, line); note = ls.join("\n"); } }
    // D-0068: a part number this one replaces is an alias; names already in the note's aliases stay
    if (cats.has("SUPERSEDES")) { const ga = /^aliases: \[(.*)\]$/m.exec(gen); if (ga) { const parse = (t: string): string[] => [...t.matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => JSON.parse(`"${m[1]}"`) as string); const ls = note.split("\n"), close = ls.indexOf("---", 1), ai = ls.findIndex((l, i) => i < close && /^aliases:/.test(l)); const have = ai >= 0 ? parse(ls[ai]!) : [], all = [...have]; for (const a of parse(ga[1]!)) if (!all.includes(a)) all.push(a); const line = `aliases: [${all.map((a) => JSON.stringify(a)).join(", ")}]`; if (ai >= 0) ls[ai] = line; else { let at = ls.findIndex((l, i) => i < close && /^name:/.test(l)); if (at < 0) at = ls.findIndex((l, i) => i < close && /^tags:/.test(l)); ls.splice(at < 0 ? close : at + 1, 0, line); } note = ls.join("\n"); } }
    if (cats.has("CATEGORY")) { const wc = /^bomCategory: .+$/m.exec(gen)?.[0], wr = /^bomRole: .+$/m.exec(gen)?.[0]; if (wc) { const ls = note.split("\n"), close = ls.indexOf("---", 1), keepRole = ls.slice(1, close).find((l) => /^bomRole:/.test(l)), fm = ls.slice(1, close).filter((l) => !/^(bomCategory|bomRole):/.test(l)); let at = fm.findIndex((l) => /^description:/.test(l)); if (at < 0) at = fm.findIndex((l) => /^partNumber:/.test(l)); if (at < 0) at = fm.findIndex((l) => /^tags:/.test(l)); fm.splice(at < 0 ? fm.length : at + 1, 0, wc, ...((keepRole ?? wr) ? [(keepRole ?? wr)!] : [])); note = [ls[0], ...fm, ...ls.slice(close)].join("\n"); } }
    if (cats.has("DESCRIPTION")) note = setYamlOwned(note, yo.description, null);
    if (cats.has("MANUFACTURER")) note = setYamlOwned(note, null, yo.mfr);
    // the Source section is the importer's own: refresh it, keeping a line about a replaced revision
    const gs = sourceSection(gen), prev = cats.has("NEW_REVISION") ? `- Replaced revision ${JSON.stringify(ATTR(po.decl.filter((d) => d.key === "attr:revision").flatMap((d) => d.lines), "revision"))} on ${on} by \`${o.sourceName}\`` : "";
    const keep = sourceSection(old).split("\n").filter((l) => /^- Replaced revision /.test(l));
    // D-0060: a Source line the importer does not write (a line from an EA merge, a note a person added) stays; only the importer's own lines are refreshed
    const mine = /^- (BOM Part Number:|Name:|BOM source:|Revision:|No BOM lists this part|Source:|Revisions in the BOM:|Drawing location:|Alternates for line |Line \S+: part number was |On part |Replaced revision )/;
    const others = sourceSection(old).split("\n").filter((l) => !mine.test(l)).join("\n").replace(/\n{3,}/g, "\n\n").replace(/^\n+|\n+$/g, "");
    note = note.replace(/(\n## Source: EA\n)[\s\S]*?(?=\n## SysML v2)/, `$1\n${[gs, ...keep, prev].filter(Boolean).join("\n")}${others ? "\n" + others : ""}\n`);
    // callouts the new BOM raises that the note does not have yet
    const have = new Set(callouts(note).map((c) => c.split("\n")[0]));
    for (const c of callouts(gen)) if (!have.has(c.split("\n")[0])) { const at = note.indexOf("\n\n\n\n## Source: EA"); note = at >= 0 ? note.slice(0, at) + "\n\n" + c + note.slice(at) : note + "\n\n" + c + "\n"; }
    // the stamp now describes the merged content, so anything not approved shows up again on the next scan
    note = note.replace(/^importSource: .*$/m, `importSource: ${yamlScalar(o.sourceName)}`).replace(/^importedOn: .*$/m, `importedOn: ${on}`).replace(/^importHash: .*$/m, `importHash: ${bomOwnedHash(note)}`);
    writes.push({ path, content: note });
  }
  const label = o.runDate.slice(0, 16).replace("T", " ").replace(":", ".");
  const rows = applied.map((i) => `| ${i.category} | [[${i.path.split("/").pop()!.replace(/\.md$/i, "")}]] | ${i.summary.replace(/\|/g, "\\|")} |`);
  const report = `# BOM Update ${label}\n\nSource \`${o.sourceName}\`. ${applied.length} change(s) applied to ${byPath.size} note(s)${extra.length ? `, of which ${extra.length} new part note(s) were added because an approved change refers to them` : ""}.\n\n| Category | Note | Change |\n|---|---|---|\n${rows.join("\n") || "| | | none |"}\n`;
  const decisionReport = report + bomDecisionReport(scan, all, o.denied) + (scan.result.rowAudit ? bomRowAuditSection(scan.result.rowAudit) : "");
  return { writes: [...writes, { path: `99_System/11_Import/BOM Update ${label}.md`, content: decisionReport }], applied, alsoAdded: extra, report: decisionReport };
}

/* ======================================================================================================================================
 * D-0137, BOM-066: the update scan on the revision-note shape. Each BOM adds every piece of data it can place and removes none.
 * The notes a first import would write are generated against the vault (existing notes keep their id and path); each is compared with the
 * vault note at the same path. Additions are ticked in the page; a value that differs, or a line the file no longer lists, is offered unticked.
 * ====================================================================================================================================== */
const isRevNote = (t: string): boolean => /^- BOM revision of: /m.test(t);
const mfrList = (m: Array<[string, string]>): Array<{ k: number; m: string; p: string }> => {
  const by = new Map<number, { k: number; m: string; p: string }>();
  for (const [key, v] of m) { const n = +key.replace(/^\D+/, ""), e = by.get(n) ?? { k: n, m: "", p: "" }; if (/^manufacturer/.test(key)) e.m = v; else e.p = v; by.set(n, e); }
  return [...by.values()].sort((a, b) => a.k - b.k);
};
const pairKey = (x: { m: string; p: string }): string => `${x.m.toLowerCase()}|${x.p.toLowerCase()}`;
/** CL2 values a revision note records: `### CL2 x` headings, else the single `CL2 value x:` line. */
const cl2Of = (t: string): string[] => [...new Set([...t.matchAll(/^### CL2 (.+)$/gm)].map((m) => m[1]!.trim()).concat([...t.matchAll(/^CL2 value (\S+?):/gm)].map((m) => m[1]!)))];
/** The body block of one CL2 value in a generated note: its section, or the single line as a section. */
function cl2Block(gen: string, v: string): string {
  return gen.split("\n").find((l) => l.startsWith(`CL2 value ${v}:`)) ?? `CL2 value ${v}: seen in the BOM.`;
}
const labelsOf = (t: string): string[] => [...(/^- Revisions in the BOM under this CL1: (.*)$/m.exec(t)?.[1] ?? "").matchAll(/"((?:[^"\\]|\\.)*)"/g)].map((m) => m[1]!);
const altLines = (t: string): string[] => [...new Set(t.split("\n").filter((l) => /^- (?:Alternates for line |BOM effectivity: |BOM manufacturer: )/.test(l)))];
const lineNo = (d: Decl): string => ATTR(d.lines, "line") || "?";

const SALES_KEYS = ["salesRole", "avgSalePrice", "annualVolume"];
/** Existing revision-note changes require the corresponding explicitly retained BOM area. */
function revisionUpdateArea(category: UpdateCategory, key: string): BomArea {
  return category === "LINE_ADDED" || category === "LINE_CHANGED" || category === "LINE_REMOVED"
    || category === "DRAWING" || category === "SUPERSEDES" || category === "SOURCE_LINES"
    || (category === "EARLIER_REVISIONS" && key !== "specHistory") ? "structure" : "facts";
}
export function scanRevisionUpdate(grid: Grid, o: BomOptions): UpdateScan {
  const result = buildBom(grid, { ...o, update: true, revisionNotes: true }), dir = o.dir ?? "BOM";
  const out: UpdateScan = { items: [], holds: [], unchanged: 0, result, generated: new Map(), current: new Map(), replaced: new Map(), shape: "revision" };
  if (result.status !== "WRITE_READY") return out;
  const vault = new Map<string, string>(o.existing?.files ?? []);
  let n = 0, edited = false, noBase = false;
  const add = (category: UpdateCategory, path: string, pn: string, summary: string, before: string, after: string, key = "", kind: UpdateKind = "change"): void => {
    const existing = out.current.get(path), area = revisionUpdateArea(category,key);
    if (existing !== undefined && !bomOwnsOf(existing).has(area)) {
      out.holds.push({code:"NOT_OWNED",path,pn,message:summary+" — model-owned or invalid BOM ownership for "+area+"; no change proposed."});
      return;
    }
    out.items.push({ id: `u${++n}`, kind, category, path, pn, summary, before, after, key, edited, baseUnknown: noBase });
  };
  const nameOf = (t: string): string => /^# (.+)$/m.exec(t)?.[1]?.trim() ?? "";
  for (const f of result.files) {
    if (!bomUpdateModelFile(f,dir)) continue;
    const gen = f.content, old = vault.get(f.path), rev = isRevNote(gen), pn = rev ? /^- BOM revision of: (.+)$/m.exec(gen)![1]!.trim() : (/^- BOM Part Number: (.+)$/m.exec(gen)?.[1]?.trim() ?? nameOf(gen));
    out.generated.set(f.path, gen); noBase = false; edited = false;
    if (old === undefined) { add(rev ? "NEW_REVISION" : "NEW_PART", f.path, pn, rev ? `${nameOf(gen)}: new revision note` : `${pn}: new note`, "", gen, "", "add"); continue; }
    out.current.set(f.path, old);
    const stamp = importHashOf(old);
    noBase = !stamp;   // D-0199: compared like an edited note; previous source unknown
    edited = stamp !== bomOwnedHash(old);
    const before = out.items.length, beforeHolds = out.holds.length, title = nameOf(gen), yo = yamlOwned(old), yg = yamlOwned(gen);
    // Compare existing metadata and current folder to the newly inferred candidate.
    // Do not seed contradictory missing fields or relocate an existing identity.
    const classField=(t:string,k:string):string=>{
      const fm=/^---\n[\s\S]*?\n---/.exec(t.replace(/\r\n/g,"\n"))?.[0]??"";
      return (new RegExp("^"+k+":\\s*(.*)$","m").exec(fm)?.[1]??"").trim().replace(/^["']|["']$/g,"").toLowerCase();
    };
    const inferred=classField(gen,"level"),existingLevel=classField(old,"level"),existingType=classField(old,"objectType");
    const folderLevel=f.path.startsWith(dir+"/Parts/")?f.path.slice((dir+"/Parts/").length).split("/")[0]!.toLowerCase():"";
    const classHeld=!rev&&!!inferred&&[existingLevel,existingType,folderLevel].some(v=>!!v&&v!==inferred);
    if(classHeld)out.holds.push({code:"CLASSIFICATION_REVIEW",path:f.path,pn,message:`${title}: source classification candidate ${inferred}; existing type, level or path differs. No automatic reclassification or move.`});
    if (!rev && /^controlMethod:\s*["']?specification["']?\s*$/m.test(/^---\n[\s\S]*?\n---/.exec(old.replace(/\r\n/g,"\n"))?.[0] ?? "")) {
      const field = (t:string,k:string):string => new RegExp("^"+k+":\\s*(.*)$","m").exec(/^---\n[\s\S]*?\n---/.exec(t.replace(/\r\n/g,"\n"))?.[0] ?? "")?.[1]?.trim() ?? "";
      // Missing classification is metadata, not a change to qualified specification facts.
      for (const k of classHeld?[]:["objectType","partCategory"]) { const vG=field(gen,k); if (vG && !field(old,k)) add("PART_ATTRIBUTES",f.path,pn,`${title}: ${k} ${vG} (initial classification)`,"",vG,k,"add"); }
      const seen = new Set(old.split("\n")), observations = gen.split("\n").filter(line=>line.startsWith("Specification revision ") && !seen.has(line));
      if (observations.length) add("EARLIER_REVISIONS",f.path,pn,`${title}: ${observations.length} specification revision observation(s) added`,"",observations.join("\n"),"specHistory","add");
      // Specification qualification cannot be inferred from a new manufacturer or structure.
      const beforePairs = new Set(mfrList(yo.mfr).map(pairKey)), different = mfrList(yg.mfr).some(x=>!beforePairs.has(pairKey(x))) || (!!yg.description && yg.description!==yo.description);
      if (different || observations.length) out.holds.push({code:"SPEC_REVIEW",path:f.path,pn,message:`${title}: review source changes against the controlled specification. Incompatible replacements require a new PN; no facts were overwritten.`});
      if (out.items.length===before && out.holds.length===beforeHolds && !different) out.unchanged++;
      continue;
    }
    // description: a missing one is added; a different one is a change (unticked by the page, BOM-033)
    if (yg.description && !yo.description) add("DESCRIPTION", f.path, pn, `${title}: description added: ${yg.description}`, "", yg.description, "", "add");
    else if (yg.description && yg.description !== yo.description) add("DESCRIPTION", f.path, pn, `${title}: description differs: vault "${yo.description}", file "${yg.description}"`, yo.description, yg.description, "", "change");
    // manufacturers: pairs the vault lacks are added, none is removed
    const have = new Set(mfrList(yo.mfr).map(pairKey)), miss = mfrList(yg.mfr).filter((x) => !have.has(pairKey(x)));
    if (miss.length) add("MANUFACTURER", f.path, pn, `${title}: ${miss.length} manufacturer / part number pair(s) added: ${miss.map((x) => [x.m, x.p].filter(Boolean).join(" ")).join("; ")}`, mfrText(yo.mfr), miss.map((x) => `${x.m}\t${x.p}`).join("\n"), "", "add");
    {   // D-0172 (BOM-072): ECO numbers the note lacks are added; none is removed
      const listOf = (t: string): string[] => { const v = /^---\n([\s\S]*?)\n---/.exec(t.replace(/\r\n?/g, "\n"))?.[1]?.split("\n").find((l) => l.startsWith("bomEco:"))?.slice(7).trim() ?? ""; try { const a = JSON.parse(v || "[]"); return Array.isArray(a) ? a.map(String) : []; } catch { return []; } };
      const lo = listOf(old), miss = listOf(gen).filter((x) => !lo.includes(x));
      if (miss.length) add("PART_ATTRIBUTES", f.path, pn, `${title}: ECO ${miss.join(", ")} added`, lo.join(", "), JSON.stringify([...lo, ...miss]), "bomEco", "add");
    }
    if (!rev) {   // the part number note: category, level and make/buy are added where the vault lacks them
      const prop = (t: string, k: string): string => /^---\n([\s\S]*?)\n---/.exec(t.replace(/\r\n?/g, "\n"))?.[1]?.split("\n").find((l) => l.startsWith(k + ":"))?.slice(k.length + 1).trim() ?? "";
      const cO = prop(old, "bomCategory"), cG = prop(gen, "bomCategory");
      if (cG && cG !== cO && !(cO && cO !== "Uncategorized" && result.categoryFromWords?.has(pn))) { if (!cO || cO === "Uncategorized") add("CATEGORY", f.path, pn, `${pn}: category ${cG}${cO ? ` (the vault has ${cO})` : ""}`, cO, cG, "bomCategory", "add"); else add("CATEGORY", f.path, pn, `${pn}: category differs: vault ${cO}, file ${cG}`, cO, cG, "bomCategory", "change"); }
      for (const k of classHeld?["makeBuy"]:["level","makeBuy"]) {
        const vO = prop(old, k), vG = prop(gen, k);
        if (vG && (!vO || (k === "makeBuy" && vO === "other" && vG !== "other"))) add("PART_ATTRIBUTES", f.path, pn, `${pn}: ${k} ${vG}`, vO, vG, k, "add");
        else if (k === "makeBuy" && vG && vO && vO !== vG && vO !== "other") add("PART_ATTRIBUTES", f.path, pn, `${pn}: makeBuy differs: vault ${vO}, file ${vG}`, vO, vG, k, "change");   // D-0172 (BOM-061): the value follows the first source unless this change is applied
      }
      // D-0180: seed missing master metadata only; never overwrite a reviewed classification or control method.
      for (const k of classHeld?["controlMethod"]:["objectType","partCategory","controlMethod"]) { const vO = prop(old, k), vG = prop(gen, k); if (vG && !vO) add("PART_ATTRIBUTES", f.path, pn, `${pn}: ${k} ${vG} (initial classification)`, "", vG, k, "add"); }
      // NS-01: the sales ledger owns salesRole, avgSalePrice and annualVolume; a missing value is added and a different one is a change (the page leaves changes unticked, D-0057)
      if (o.sales) for (const k of SALES_KEYS) { const vO = prop(old, k), vG = prop(gen, k); if (vG && vG !== vO) add("PART_ATTRIBUTES", f.path, pn, `${pn}: ${k} ${vG}${vO ? ` (the vault has ${vO})` : ""}`, vO, vG, k, vO ? "change" : "add"); }
    }
    if (rev) {
      const pO = splitSysml(sysmlOf(old) ?? ""), pG = splitSysml(sysmlOf(gen) ?? "");
      if (!pO || !pG) { out.holds.push({ code: "CONFLICT", path: f.path, pn, message: `${title}: the SysML block is not in the layout the importer writes.` }); continue; }
      const cl1 = /^- CL1: (.*)$/m.exec(gen)?.[1]?.trim() ?? "";
      const oldCl1 = /^- CL1: (.*)$/m.exec(old)?.[1]?.trim() ?? "";
      const oldYaml = /^revision: (.*)$/m.exec(/^---\n[\s\S]*?\n---/.exec(old.replace(/\r\n/g,"\n"))?.[0] ?? "")?.[1]?.replace(/^["']|["']$/g,"") ?? "";
      const oldDecl = pO.decl.find(d=>d.key==="attr:revision");
      const oldSys = oldDecl ? ATTR(oldDecl.lines,"revision") : "";
      const known = new Set([cl1,...labelsOf(old)]);
      if (oldYaml !== cl1 || oldSys !== cl1) {
        if (cl1 && oldCl1===cl1 && oldYaml && oldSys && known.has(oldYaml) && known.has(oldSys) && bomOwnsOf(old).has("facts")) {
          add("REVISION_METADATA", f.path,pn,`${title}: normalize revision metadata to CL1 ${cl1}; retain source labels`,oldYaml+" / "+oldSys,cl1,"revisionMetadata","change");
        } else out.holds.push({code:"CONFLICT",path:f.path,pn,message:`${title}: revision metadata is missing, inconsistent with recorded CL1, or not BOM-owned; normalization requires manual review.`});
      }
      const vO = new Set(cl2Of(old)), newCl2 = cl2Of(gen).filter((v) => !vO.has(v)), lab = new Set(labelsOf(old)), newLab = labelsOf(gen).filter((l) => !lab.has(l));
      if (newCl2.length) add("NEW_CL2", f.path, pn, `${title}: CL2 value${newCl2.length > 1 ? "s" : ""} ${newCl2.join(", ")} added (the vault has ${[...vO].join(", ") || "none"})`, [...vO].join(", "), newCl2.map((v) => cl2Block(gen, v)).join("\n\n"), "", "add");
      else if (newLab.length) add("NEW_CL2", f.path, pn, `${title}: revision label${newLab.length > 1 ? "s" : ""} ${newLab.map((x) => JSON.stringify(x)).join(", ")} added to the list of revisions`, "", newLab.join(", "), "", "add");
      // Compare same-revision structure. The source layout alone does not prove completeness.
      const dO = ownedOf(pO, new Set<BomArea>(["structure"])).filter((d) => d.kind === "usage" || d.kind === "ref"), dG = ownedOf(pG, new Set<BomArea>(["structure"])).filter((d) => d.kind === "usage" || d.kind === "ref");
      const mO = new Map(dO.map((d) => [d.key, d])), mG = new Map(dG.map((d) => [d.key, d]));
      for (const d of dG) {
        const x = mO.get(d.key);
        if (!x) add("LINE_ADDED", f.path, pn, `${title}: line ${lineNo(d)} added: ${lineWord(d)}`, "", d.lines.join("\n"), d.key, "add");
        // D-0205: with a new CL2 value too, a differing line is offered (review only, D-0199); hidden here it surfaced only on the next scan
        else if (bodyOf(x) !== bodyOf(d)) { add("LINE_CHANGED", f.path, pn, `${title}: line ${lineNo(d)} differs: vault ${lineWord(x)}, file ${lineWord(d)} (${lineDiff(x, d)})`, x.lines.join("\n"), d.lines.join("\n"), d.key, "change"); }
      }
      // A missing line is a review observation, not proof of removal.
      for (const d of dO) if (!mG.has(d.key)) { add("LINE_REMOVED", f.path, pn, `${title}: line ${lineNo(d)} no longer listed: ${lineWord(d)}`, d.lines.join("\n"), "", d.key, "remove"); }
      const haveAlt = new Set(altLines(old)), missAlt = altLines(gen).filter((l) => !haveAlt.has(l));
      if (missAlt.length) add("SOURCE_LINES", f.path, pn, `${title}: ${missAlt.length} BOM source observation(s) added`, "", missAlt.join("\n"), "", "add");
    }
    if (out.items.length === before && out.holds.length === beforeHolds) out.unchanged++;
  }
  out.rowChecks = reconcileBomRows(out,vault);
  return out;
}

/** Puts a block of text at the end of the note body, before the Source section. */
function addToBody(note: string, block: string): string {
  const i = note.indexOf("\n## Source: EA"); if (i < 0) return note + "\n\n" + block + "\n";
  return note.slice(0, i).replace(/\n+$/, "") + "\n\n" + block + "\n\n\n" + note.slice(i);
}

export function applyRevisionUpdate(scan: UpdateScan, o: ApplyOptions): ApplyResult {
  const { all, extra } = closeApproval(scan, o.approved, o.denied), on = o.runDate.slice(0, 10), writes: OutFile[] = [], applied: UpdateItem[] = [];
  const byPath = new Map<string, UpdateItem[]>();
  for (const it of scan.items) if (all.has(it.id)) { applied.push(it); (byPath.get(it.path) ?? byPath.set(it.path, []).get(it.path)!).push(it); }
  for (const [path, items] of byPath) {
    const gen = scan.generated.get(path)!;
    if (items.some((i) => i.category === "NEW_PART" || i.category === "NEW_REVISION")) {
      if (scan.current.has(path)) throw Error("New revision/part proposal targets an existing note");
      writes.push({ path, content: gen }); continue;
    }
    const old = scan.current.get(path);
    if (old === undefined) throw Error("Existing revision update has no original baseline");
    if (items.some(i=>!bomOwnsOf(old).has(revisionUpdateArea(i.category,i.key)))) throw Error("BOM ownership does not authorize the approved revision update");
    // DEC-043: a changed or removed line of an existing revision needs the confirmation for this exact note
    const scope = items.some(isScopeLine) ? (o.scopes ?? []).find((c) => c.path === path) : undefined;
    if (items.some(isScopeLine)) checkBomScope(scan, path, scope);
    const cats = (c: UpdateCategory): UpdateItem[] => items.filter((i) => i.category === c);
    let note = old;
    const yo = yamlOwned(old), yg = yamlOwned(gen);
    if (cats("DESCRIPTION").length) note = setYamlOwned(note, yg.description, null);
    if (cats("MANUFACTURER").length) {
      const mine = mfrList(yo.mfr), have = new Set(mine.map(pairKey)); let next = Math.max(0, ...mine.map((x) => x.k)) + 1;
      const all2 = [...mine, ...mfrList(yg.mfr).filter((x) => !have.has(pairKey(x))).map((x) => ({ k: next++, m: x.m, p: x.p }))];
      note = setYamlOwned(note, null, all2.flatMap((x) => [...(x.m ? [[`manufacturer${x.k}`, x.m] as [string, string]] : []), ...(x.p ? [[`mfgPn${x.k}`, x.p] as [string, string]] : [])]));
    }
    for (const it of items) if (it.key && (it.category === "CATEGORY" || it.category === "PART_ATTRIBUTES") && /^(bomCategory|level|makeBuy|salesRole|avgSalePrice|annualVolume|bomEco|objectType|partCategory|controlMethod)$/.test(it.key)) {
      const ls = note.split("\n"), close = ls.indexOf("---", 1), at = ls.findIndex((l, i) => i < close && l.startsWith(it.key + ":")), line = it.key === "bomEco" ? `bomEco: ${it.after}` : `${it.key}: ${yamlScalar(it.after)}`;
      if (at >= 0) ls[at] = line; else { const t = ls.findIndex((l, i) => i < close && /^(sourceRole|primarySymbol):/.test(l)); ls.splice(t >= 0 ? t : close, 0, line); }
      note = ls.join("\n");
    }
    const structure = items.filter((i) => i.key && (i.category === "LINE_ADDED" || i.category === "LINE_CHANGED" || i.category === "LINE_REMOVED"));
    if (structure.length) {
      const owns = new Set<BomArea>(["structure"]), po = splitSysml(sysmlOf(note)!)!, pg = splitSysml(sysmlOf(gen)!)!, keyed = new Map(structure.map((i) => [i.key, i]));
      let decl = po.decl.map((d) => ({ ...d, lines: [...d.lines] })); const newKeys = ownedOf(pg, owns).map((d) => d.key);
      for (const d of ownedOf(pg, owns)) {
        const it = keyed.get(d.key); if (!it || it.category === "LINE_REMOVED") continue;
        const at = decl.findIndex((x) => x.key === d.key);
        if (at >= 0) { const name = /^ {8}(?:part|ref item) (\w+)/.exec(decl[at]!.lines[0]!)?.[1]; decl[at] = { ...d, lines: [name ? d.lines[0]!.replace(/^( {8}(?:part|ref item) )\w+/, `$1${name}`) : d.lines[0]!, ...d.lines.slice(1)] }; }
        else { let before = -1; for (let i = newKeys.indexOf(d.key) - 1; i >= 0 && before < 0; i--) before = decl.findIndex((x) => x.key === newKeys[i]); decl.splice(before + 1, 0, { ...d, lines: [...d.lines] }); }
      }
      for (const it of structure) if (it.category === "LINE_REMOVED") decl = decl.filter((x) => x.key !== it.key);
      renameClashes(decl);
      note = MDSE.replaceSysmlBlock(note, [...po.head, ...decl.flatMap((d) => d.lines), ...po.tail].join("\n") + "\n");
      // D-0207: what the latest BOM replaced stays readable in the note
      const replaced = structure.filter((i) => i.kind !== "add").map((i) => `- Reviewed structure change (${o.sourceName}, ${on}): ${i.summary.replace(/^[^:]*: /, "")} · previous member: ${JSON.stringify(i.before)} · file confirmed complete for ${scope!.pn} | ${scope!.revision} by ${scope!.actor} at ${scope!.at}`);
      if (replaced.length) { const have = new Set(note.split("\n")); const fresh = replaced.filter((l) => !have.has(l)); if (fresh.length) note = addToBody(note, fresh.join("\n")); }
      note = closeLineReviews(note, new Set(structure.filter(isScopeLine).map((i) => i.key)));
    }
    if (cats("EARLIER_REVISIONS").some(i=>i.key==="specHistory")) {
      const existing = new Set(note.split("\n")); const lines = cats("EARLIER_REVISIONS").filter(i=>i.key==="specHistory").flatMap(i=>i.after.split("\n")).filter(line=>!existing.has(line));
      if (lines.length) note = addToBody(note,lines.join("\n"));
    }
    if (cats("NEW_CL2").length) {
      const have = new Set(cl2Of(note));
      const fresh = cats("NEW_CL2").flatMap((i) => i.after.split("\n")).filter((l) => {
        const v = /^CL2 value (\S+?):/.exec(l)?.[1]; return !!v && !have.has(v);
      });
      if (fresh.length) note = addToBody(note, fresh.join("\n\n"));
    }
    if (cats("REVISION_METADATA").length) {
      const cl1=cats("REVISION_METADATA")[0]!.after;
      const fm=/^---\n[\s\S]*?\n---/.exec(note);
      if (!fm) throw new Error("Missing revision front matter");
      note=note.replace(fm[0],fm[0].replace(/^revision: .*$/m,`revision: ${yamlScalar(cl1)}`));
      const parts=splitSysml(sysmlOf(note)!);
      if (!parts) throw new Error("Missing revision SysML");
      note=MDSE.replaceSysmlBlock(note,[...parts.head,...parts.decl.flatMap(d=>d.key==="attr:revision"?d.lines.map(line=>line.replace(/(attribute revision = )"[^"]*";/,`$1${JSON.stringify(cl1)};`)):d.lines),...parts.tail].join("\n")+"\n");
    }
    if (cats("NEW_CL2").length) {
      const labels = [...new Set([...labelsOf(note), ...labelsOf(gen)])].sort(bomRevCompare);
      note = note.replace(/^- Revisions in the BOM under this CL1: .*$/m, `- Revisions in the BOM under this CL1: ${labels.map((x) => JSON.stringify(x)).join(", ")}`);
    }
    if (cats("SOURCE_LINES").length) {
      const add2 = cats("SOURCE_LINES").flatMap((i) => i.after.split("\n")).filter((l) => !note.includes(l));
      if (add2.length) note = addToBody(note, add2.join("\n"));
    }
    note = note.replace(/^importSource: .*$/m, `importSource: ${yamlScalar(o.sourceName)}`).replace(/^importedOn: .*$/m, `importedOn: ${on}`).replace(/^importHash: .*$/m, `importHash: ${bomOwnedHash(note)}`);
    writes.push({ path, content: note });
  }
  const label = o.runDate.slice(0, 16).replace("T", " ").replace(":", ".");
  const rows = applied.map((i) => `| ${i.category} | [[${i.path.split("/").pop()!.replace(/\.md$/i, "")}]] | ${i.summary.replace(/\|/g, "\\|")} |`);
  const report = `# BOM Update ${label}\n\nSource \`${o.sourceName}\`. ${applied.length} change(s) applied to ${byPath.size} note(s)${extra.length ? `, of which ${extra.length} new note(s) were added because an approved change refers to them` : ""}.\n\n| Type | Note | Change |\n| --- | --- | --- |\n${rows.join("\n")}\n`;
  const decisionReport = report + bomDecisionReport(scan, all, o.denied) + (scan.result.rowAudit ? bomRowAuditSection(scan.result.rowAudit) : "") + (scan.rowChecks ? bomRowReconciliationSection(scan.rowChecks) : "");
  return { writes: [...writes, { path: `99_System/11_Import/BOM Update ${label}.md`, content: decisionReport }], applied, alsoAdded: extra, report: decisionReport };
}

/** Row-level read-only verification of generated structure and definition identities.
 * A successful structural match does not certify every source cell or lifecycle state. */
export interface BomRowCheck { row:number; status:"present"|"missing"|"differs"|"held"|"by-rule"; target:string; reason:string; proposals:string[] }
export function reconcileBomRows(scan:UpdateScan,vault:Map<string,string>):BomRowCheck[] {
 const byPath=new Map<string,UpdateItem[]>(), holds=new Map<string,string[]>(), parsed=new Map<string,Parts|null>();
 for(const i of scan.items)(byPath.get(i.path)??byPath.set(i.path,[]).get(i.path)!).push(i);
 for(const h of scan.holds)(holds.get(h.path)??holds.set(h.path,[]).get(h.path)!).push(h.message);
 const parts=(path:string):Parts|null=>{if(!parsed.has(path))parsed.set(path,splitSysml(sysmlOf(vault.get(path)??"")??""));return parsed.get(path)??null;};
 const expected=new Map<string,Parts|null>();
 const identity=(path:string):boolean=>{const t=vault.get(path), g=scan.generated.get(path); if(!t)return false; if(!g)return true; const id=(s:string)=>/^id: (.*)$/m.exec(s)?.[1];const uid=(s:string)=>/^uid: (.*)$/m.exec(s)?.[1];return !!id(g)&&!!uid(g)&&id(t)===id(g)&&uid(t)===uid(g);};
 return (scan.result.rowAudit??[]).map(a=>{
  const target=a.target??"", relevant=[...new Set([target,a.parentMasterTarget??"",a.childMasterTarget??"",a.childTarget??""].filter(Boolean))], proposals=[...new Set(relevant.flatMap(p=>(byPath.get(p)??[]).map(i=>i.id)))];
  const row=(status:BomRowCheck["status"],reason:string):BomRowCheck=>({row:a.row,status,target,reason,proposals});
  if(["blank","header","preamble","marker","duplicate","removed"].includes(a.disposition))return row("by-rule",a.reason);
  // D-0205: a row kept on purpose as source history in its note is accounted for when that note exists
  if(["revision-history","historical-structure","alternate","root"].includes(a.disposition))return target&&!vault.has(target)?row("missing","Missing note holding the retained source row: "+target):row("by-rule",a.reason);
  if(a.disposition!=="generated-part"&&a.disposition!=="generated-document")return row("held",a.reason);
  if(!target||!a.memberName||!a.childTarget||!a.parentMasterTarget||!a.childMasterTarget)return row("held","Missing generated identity or relationship evidence");
  const absent=relevant.filter(p=>!vault.has(p));if(absent.length)return row("missing","Missing required note(s): "+absent.join("; "));
  if(relevant.some(p=>!identity(p)))return row("differs","Definition identity differs from generated identity");
  if(!expected.has(target))expected.set(target,splitSysml(sysmlOf(scan.generated.get(target)??"")??""));
  const d=expected.get(target)?.decl.find(x=>new RegExp("^ {8}(?:part|ref item) "+a.memberName+" : ").test(x.lines[0]??""));
  if(!d)return row("held","Generated relationship cannot be identified");
  const candidates=parts(target)?.decl.filter(x=>x.key===d.key)??[];
  if(!candidates.length)return row("missing","Source relationship absent: "+d.key);
  if(candidates.length!==1||bodyOf(candidates[0]!)!==bodyOf(d))return row("differs","Source relationship differs: "+d.key);
  if(relevant.some(p=>holds.has(p)))return row("held","Relationship matches; related note has unresolved scan holds");
  return row("present","Generated relationship and required note identities match; other fields are checked separately");
 });
}
export function bomRowReconciliationSection(rows:readonly BomRowCheck[]):string {
 const counts:Record<string,number>={};for(const r of rows)counts[r.status]=(counts[r.status]??0)+1;
 const cell=(s:unknown)=>String(s??"").replace(/\|/g,"&#124;").replace(/\r?\n/g," ");
 return "\n## Source row reconciliation (pre-write snapshot)\n\n"+Object.entries(counts).map(([k,v])=>k+": "+v).join("; ")+". Proposals are related-note references, not proof of approval or application.\n\n| Row | State | Target | Related proposals | Reason |\n|---|---|---|---|---|\n"+rows.map(r=>"| "+[r.row,r.status,r.target,r.proposals.join(", "),r.reason].map(cell).join(" | ")+" |").join("\n")+"\n";
}

/** Export the exact generated relationship and identities, not a claim that
 * the proposal was executed. Missing witness data stays held. */
export function bomPackageRowEvidence(scan:UpdateScan,approved:ReadonlySet<string>,denied:ReadonlySet<string>):ImportRowEvidence{
 const {all,extra}=closeApproval(scan,new Set(approved),denied),dependencies=new Set(extra.map(i=>i.id));
 const decisions=scan.items.map(i=>({id:i.id,path:i.path,category:i.category,decision:all.has(i.id)?dependencies.has(i.id)?"dependency" as const:"approved" as const:denied.has(i.id)?"denied" as const:"pending" as const}));
 const byPath=new Map<string,string[]>(),held=new Set(scan.holds.map(h=>h.path)), identities=new Map<string,ImportRowIdentity|null>(),members=new Map<string,Parts|null>();
 for(const d of decisions)(byPath.get(d.path)??byPath.set(d.path,[]).get(d.path)!).push(d.id);
 const identity=(path:string)=>{
  if(!identities.has(path)){
   const text=scan.generated.get(path)??scan.current.get(path);
   try{const n=text?MDSE.parse(text).meta:null;identities.set(path,n?.id&&/^\d{17}[a-z-]{13}$/.test(n.uid??"")?{path,id:n.id,uid:n.uid}:null);}catch{identities.set(path,null);}
  }return identities.get(path)??null;
 };
 const rows:ImportRowWitness[]=(scan.result.rowAudit??[]).map(a=>{
  const target=a.target??"",paths=[...new Set([target,a.parentMasterTarget??"",a.childMasterTarget??"",a.childTarget??""].filter(Boolean))];
  const required=paths.map(identity),generated=["generated-part","generated-document"].includes(a.disposition);
  if(generated&&target&&!members.has(target)){
   const text=scan.generated.get(target);let parsed:Parts|null=null;
   try{if(text)parsed=splitSysml(sysmlOf(text)??"");}catch{/* Missing or malformed witness remains held. */}
   members.set(target,parsed);
  }
  const member=generated&&a.memberName&&/^\w+$/.test(a.memberName)?members.get(target)?.decl.find(d=>new RegExp("^ {8}(?:part|ref item) "+a.memberName+" : ").test(d.lines[0]??"")):undefined;
  const complete=!!(generated&&target&&a.memberName&&a.parentMasterTarget&&a.childMasterTarget&&a.childTarget&&required.every(Boolean)&&member);
  return {row:a.row,disposition:a.disposition,reason:a.reason,target,proposals:[...new Set(paths.flatMap(p=>byPath.get(p)??[]))],evidence:a.evidence??"",required:complete?required as ImportRowIdentity[]:[],member:complete?{key:member!.key,body:importMemberBody(member!.lines)}:null,held:paths.some(p=>held.has(p))};
 });
 const facts:NonNullable<ImportRowEvidence["facts"]>=[];
 for(const [path,text] of scan.generated){
  if(!/\.md$/i.test(path)||/^99_System\//i.test(path))continue;
  try{const m=MDSE.parse(text).meta;for(const key of ["description","partNumber","revision"])if(typeof m[key]==="string"&&m[key])facts.push({path,key,expected:m[key]});}catch{/* no reliable scalar witness */}
 }
 const result={rows,decisions,facts};validateImportRowEvidence(result);return result;
}


/** Record-only private export. First slice: description proposals, including
 * denied/pending and no approved writes. Related rows are not proof of the
 * selected value's exact source. Does not cover all held or intra-file conflicts. */
export function bomDescriptionReviewExport(scan:UpdateScan,grid:Grid,context:{sourceName:string;sourceSha256:string;actor:string;at:string;vaultFingerprint:string;importerVersion:string},approved:ReadonlySet<string>,denied:ReadonlySet<string>){
 if(scan.result.status!=="WRITE_READY"||!context.sourceName||!/^[a-f0-9]{64}$/.test(context.sourceSha256)||!/^[a-f0-9]{64}$/.test(context.vaultFingerprint)||!/^[A-Za-z0-9_-]{3,80}$/.test(context.actor)||!Number.isFinite(Date.parse(context.at)))throw Error("Invalid description observation context");
 const layout=detectLayout(grid);
 if(!layout.layout||layout.missing.length)throw Error("Recognized BOM required");
 const header=grid[layout.headerRow]??[];
 const col=(key:string)=>{const hits=header.map((c,i)=>[(c?.v??"").toLowerCase().replace(/[^a-z0-9]/g,""),i] as const).filter(([k])=>k===key);return hits.length===1?hits[0]![1]:-1;};
 const parentCol=col(layout.layout==="flat"?"parentpartname":"name"),childCol=col(layout.layout==="flat"?"childname":"name");
 const rowsByPath=new Map<string,Array<{row:number;column:number;side:string;revision:string;disposition:string;cell:{v:string;struck:boolean;runs:Array<{t:string;strike:boolean}>|null}}>>();
 const relevant=new Set(scan.items.filter(i=>i.category==="DESCRIPTION").map(i=>i.path));
 function related(p:string|undefined,a:NonNullable<BomResult["rowAudit"]>[number],side:string,revision:string,column:number){
  if(!p||!relevant.has(p)||column<0)return;
  const cell=grid[a.row-1]?.[column];if(!cell)return;
  const rows=rowsByPath.get(p)??[];if(!rowsByPath.has(p))rowsByPath.set(p,rows);
  rows.push({row:a.row,column:column+1,side,revision,disposition:a.disposition,cell:{v:cell.v,struck:!!cell.struck,runs:cell.runs?cell.runs.map(r=>({t:r.t,strike:r.strike})):null}});
 }
 for(const a of scan.result.rowAudit??[]){
  if(["blank","header","marker","preamble","alternate"].includes(a.disposition))continue;
  if(layout.layout==="flat"||a.disposition==="root")for(const p of new Set([a.parentMasterTarget,a.target]))related(p,a,"parent",a.parentRevision??"",parentCol);
  for(const p of new Set([a.childMasterTarget,a.childTarget]))related(p,a,"child",a.childRevision??"",childCol);
 }
 const {all,extra}=closeApproval(scan,new Set(approved),denied),dependencies=new Set(extra.map(i=>i.id));
 const observations=scan.items.filter(i=>i.category==="DESCRIPTION").map(i=>{
  const old=scan.current.get(i.path),m=old?MDSE.parse(old).meta:null;
  const uid=m&&/^\d{17}[a-z-]{13}$/.test(m.uid??"")&&m.partNumber===i.pn?m.uid:"";
  const scope=uid?(m?.revision?"revision":"master"):"unresolved";
  const sourceRows=rowsByPath.get(i.path)??[];
  const decision=all.has(i.id)?dependencies.has(i.id)?"dependency":"approved":denied.has(i.id)?"denied":"pending";
  const identity=[context.vaultFingerprint,context.sourceSha256,uid||i.path,i.pn,m?.revision??"","description",i.after];
  return {observationId:sha256Text(JSON.stringify(identity)),proposalId:i.id,targetUid:uid||null,path:i.path,partNumber:i.pn,scope,revision:m?.revision??"",property:"description",baseline:i.before,observed:i.after,baselineNoteSha256:old===undefined?null:sha256Text(old),decision,sourceRows,sourceLocation:sourceRows.length?"related-row-candidates":"unresolved"};
 });
 const data={schema:1,kind:"bom-description-observation-export",readOnly:true,authorizesWrite:false,scope:"description proposals only; related source rows; not all held or within-file conflicts",...context,layout:layout.layout,observations};
 const raw=JSON.stringify(data);
 if(new TextEncoder().encode(raw).length>64*1024*1024)throw Error("Description observation export exceeds 64 MiB; retain original source and review smaller BOM groups");
 return {...data,fingerprint:sha256Text(raw)};
}


/** Read-only evidence for one existing revision's proposed structural changes.
 * A declared complete source is NOT authenticated approval or a proof of completeness.
 * No apply path consumes this record. Keep source and export private. */
/* DEC-043: a person confirms that the file is the complete, latest BOM for an existing revision. Only then may its changed
 * and removed lines be applied to that one note. The tool checks what it can see; completeness itself is the person's statement. */
export const isScopeLine = (i:UpdateItem):boolean => i.category==="LINE_CHANGED"||i.category==="LINE_REMOVED";
/** Reasons the file cannot be confirmed as complete for this revision; empty when it can. */
export function bomScopeBlocks(scan:UpdateScan,path:string):string[]{
 const target=bomScopeTargets(scan).find(t=>t.path===path);
 if(!target)return ["The revision note cannot be identified exactly"];
 const out:string[]=[],audit=scan.result.rowAudit??[];
 if(scan.result.summary.layout!=="flat")out.push("A redline or indented file shows changes, not the complete BOM");
 if(!audit.some(a=>a.target===path&&(a.disposition==="generated-part"||a.disposition==="generated-document")))out.push("The file has no usable lines for this revision");
 // a row that could not be used and may belong to this revision: the file is not fully read
 const open=audit.filter(a=>["rejected","held","review","existing-review"].includes(a.disposition)&&(a.target===path||!a.target&&(!a.parent||a.parent===target.pn&&(!a.parentRevision||a.parentRevision.startsWith(target.revision)))));
 if(open.length)out.push("Source row(s) "+open.slice(0,10).map(a=>a.row).join(", ")+(open.length>10?" and "+(open.length-10)+" more":"")+" could not be used and may belong to this revision");
 const holds=scan.holds.filter(h=>h.path===path&&h.code!=="NOT_OWNED");   // facts owned by the model do not affect the structure
 if(holds.length)out.push("The note has unresolved import holds: "+holds.map(h=>h.message).join(" "));
 const last=(t:string):string=>labelsOf(t).sort(bomRevCompare).at(-1)??"",had=last(scan.current.get(path)!),has=last(scan.generated.get(path)!);
 if(had&&has&&bomRevCompare(has,had)<0)out.push(`The file is older: its latest revision is ${has}, the vault has ${had}`);
 return out;
}
/** Records the confirmation for each selected revision. Throws when any of them cannot be confirmed. */
export function confirmBomScopes(scan:UpdateScan,paths:readonly string[],context:{actor:string;at:string;sourceSha256:string;gridSha256:string}):BomScopeConfirmation[]{
 return [...new Set(paths)].map(path=>{
  const target=bomScopeTargets(scan).find(t=>t.path===path),lines=scan.items.filter(i=>i.path===path&&isScopeLine(i)),blocks=bomScopeBlocks(scan,path);
  if(!target||blocks.length)throw Error("Cannot confirm "+(target?.label??path)+": "+blocks.join("; "));
  if(!lines.length)throw Error("No changed or removed lines for "+target.label);
  return {path,uid:target.uid,pn:target.pn,revision:target.revision,statement:BOM_SCOPE_STATEMENT,...context,baselineNoteSha256:sha256Text(scan.current.get(path)!),changed:lines.filter(i=>i.category==="LINE_CHANGED").length,removed:lines.filter(i=>i.category==="LINE_REMOVED").length};
 });
}
/** The confirmations that the approved items use, counted by what is approved. */
export function usedBomScopes(scan:UpdateScan,scopes:readonly BomScopeConfirmation[],approved:ReadonlySet<string>):BomScopeConfirmation[]{
 return scopes.map(c=>{const n=(category:UpdateCategory):number=>scan.items.filter(i=>i.path===c.path&&i.category===category&&approved.has(i.id)).length;return {...c,changed:n("LINE_CHANGED"),removed:n("LINE_REMOVED")};}).filter(c=>c.changed+c.removed>0);
}
function checkBomScope(scan:UpdateScan,path:string,c:BomScopeConfirmation|undefined):void{
 if(!c)throw Error("Changed or removed BOM lines need a confirmation that the file is complete for this revision: "+path);
 const target=bomScopeTargets(scan).find(t=>t.path===path),blocks=bomScopeBlocks(scan,path);
 if(!target||blocks.length||c.statement!==BOM_SCOPE_STATEMENT||c.uid!==target.uid||c.pn!==target.pn||c.revision!==target.revision||c.baselineNoteSha256!==sha256Text(scan.current.get(path)!))throw Error("The BOM completeness confirmation does not match "+path+(blocks.length?": "+blocks.join("; "):"")+". Scan again");
}
/** Takes the open review bullets of applied lines out of the note's import callouts; the import records keep them. */
function closeLineReviews(note:string,keys:ReadonlySet<string>):string{
 return note.replace(/^> \[!flagConflict\] Import IMP-[^\n]*(?:\n>[^\n]*)*\n*/gm,(block)=>{
  const body=block.replace(/\n+$/,""),lines=body.split("\n"),kept=lines.filter(l=>{const m=/^> - LINE_(?:CHANGED|REMOVED) (.+?): `/.exec(l);return !m||!keys.has(m[1]!);});
  if(kept.length===lines.length)return block;
  const left=kept.filter(l=>l.startsWith("> - ")).length;
  return left?[kept[0]!.replace(/: \d+ value\(s\) to review$/,": "+left+" value(s) to review"),...kept.slice(1)].join("\n")+block.slice(body.length):"";
 });
}
const scopeLine = (i:UpdateItem):boolean => ["LINE_ADDED","LINE_CHANGED","LINE_REMOVED"].includes(i.category);
export function bomScopeTargets(scan:UpdateScan){
 if(scan.shape!=="revision"||scan.result.status!=="WRITE_READY")return [];
 const targets=[];
 for(const path of new Set(scan.items.filter(scopeLine).map(i=>i.path))){
  const old=scan.current.get(path),gen=scan.generated.get(path);
  if(!old||!gen||!bomOwnsOf(old).has("structure"))continue;
  try{
   const m=MDSE.parse(old).meta,g=MDSE.parse(gen).meta;
   const pn=String(m.partNumber??""),revision=String(m.revision??""),uid=String(m.uid??"");
   if(!pn||!revision||!(/^\d{17}[a-z-]{13}$/).test(uid)||m.uid!==g.uid||m.partNumber!==g.partNumber||m.revision!==g.revision)continue;
   if(!isRevNote(old)||!isRevNote(gen))continue;
   targets.push({path,pn,revision,uid,label:pn+" | "+revision});
  }catch{/* ambiguous identity: no scope claim */}
 }
 return targets.sort((a,b)=>a.path.localeCompare(b.path));
}
export interface BomScopeContext {
 sourceName:string;sourceSha256:string;gridSha256:string;sheet:string|null;
 vaultFingerprint:string;actor:string;at:string;importerVersion:string;
}
export function bomScopeReviewExport(scan:UpdateScan,grid:Grid,context:BomScopeContext,path:string,claim:"complete"|"partial",confirmation:string,reason:string){
 const hash=(v:string)=>/^[a-f0-9]{64}$/.test(v);
 if(!context.sourceName||!hash(context.sourceSha256)||!hash(context.vaultFingerprint)||!hash(context.gridSha256)||
    context.gridSha256!==sha256Text(JSON.stringify(grid))||!context.importerVersion||!/^[A-Za-z0-9_-]{3,80}$/.test(context.actor)||!Number.isFinite(Date.parse(context.at)))throw Error("Invalid or changed scope source context; rescan");
 if(claim!=="complete"&&claim!=="partial")throw Error("Select complete or partial scope");
 const target=bomScopeTargets(scan).find(t=>t.path===path);
 if(!target||confirmation!==target.label||!reason.trim()||reason.length>2000)throw Error("Confirm the exact PN | revision and provide source-scope justification (1–2000 characters)");
 const audit=scan.result.rowAudit??[];
 if(audit.length!==grid.length||audit.some((a,i)=>a.row!==i+1))throw Error("Source row coverage is incomplete; rescan");
 const old=scan.current.get(path)!,gen=scan.generated.get(path)!;
 const before=splitSysml(sysmlOf(old)??""),after=splitSysml(sysmlOf(gen)??"");
 if(!before||!after||!before.tail.length||!after.tail.length)throw Error("Cannot identify exact revision member boundaries");
 const members=(parts:Parts)=>ownedOf(parts,new Set<BomArea>(["structure"])).filter(d=>d.kind==="usage"||d.kind==="ref").map(d=>({key:d.key,member:d.lines.join("\n"),sha256:sha256Text(d.lines.join("\n"))}));
 const related=audit.filter(a=>a.target===path);
 const sourceRows=related.map(a=>({...a,cells:grid[a.row-1]??[]}));
 const unresolved=audit.filter(a=>["rejected","held","review","existing-review"].includes(a.disposition)).map(a=>({row:a.row,disposition:a.disposition,reason:a.reason}));
 const holds:string[]=[];
 if(scan.result.summary.layout!=="flat")holds.push("Non-flat/redline source: completeness not qualified");
 if(!related.some(a=>a.disposition==="generated-part"||a.disposition==="generated-document"))holds.push("No generated structure rows for exact target");
 if(unresolved.length)holds.push("Unresolved source rows exist; scope cannot be assumed");
 if(scan.holds.some(h=>h.path===path))holds.push("Target has unresolved scan holds");
 const findings=scan.result.findings.filter(x=>x.level!=="info").map(x=>({level:x.level,code:x.code}));
 if(findings.length)holds.push("Source findings require review before completeness can be relied upon");
 const proposals=scan.items.filter(i=>i.path===path&&scopeLine(i)).map(i=>({id:i.id,kind:i.kind,category:i.category,key:i.key,before:i.before,after:i.after}));
 const data={schema:1,kind:"bom-revision-scope-review",readOnly:true,authorizesWrite:false,authenticatedApproval:false,
   ...context,layout:scan.result.summary.layout,target,baselineNoteSha256:sha256Text(old),generatedNoteSha256:sha256Text(gen),
   claim,reason:reason.trim(),assessment:claim==="partial"?"partial":holds.length?"held":"asserted-complete-unverified",
   holds,sourceRowCount:audit.length,sourceRows,unresolved,findings,existingMembers:members(before),proposedMembers:members(after),proposals,
   memberPreviews:proposals.map(p=>({proposalId:p.id,...previewBomQuantityChange(scan,path,p.id,old)}))};
 const raw=JSON.stringify(data);
 if(new TextEncoder().encode(raw).length>64*1024*1024)throw Error("Scope review export exceeds 64 MiB; review smaller source groups");
 return {...data,fingerprint:sha256Text(raw)};
}


/** Independent quantity-only preview. Never authorizes writes or returns a note
 * to an apply path. Other structural changes require engineering review. */
export function previewBomQuantityChange(scan:UpdateScan,path:string,id:string,live:string){
 const hold=(reason:string)=>({status:"held" as const,reason});
 const old=scan.current.get(path),gen=scan.generated.get(path);
 if(old===undefined||gen===undefined||live!==old)return hold("Target changed or missing; rescan");
 const target=bomScopeTargets(scan).find(t=>t.path===path);
 if(!target)return hold("Exact revision identity or structure ownership is not established");
 if(scan.holds.some(h=>h.path===path))return hold("Target has unresolved scan holds");
 const items=scan.items.filter(i=>i.path===path&&i.id===id);
 if(items.length!==1)return hold("Proposal is missing or ambiguous");
 const it=items[0]!;
 if(it.kind!=="change"||it.category!=="LINE_CHANGED")return hold("Only quantity-only changes are supported; additions and removals require separate review");
 if(!/^usage:[^#~\r\n]+$/.test(it.key))return hold("An unambiguous source line key is required");
 const before=splitSysml(sysmlOf(old)??""),after=splitSysml(sysmlOf(gen)??"");
 if(!before?.tail.length||!after?.tail.length)return hold("Unsupported member layout");
 const matches=(p:Parts)=>p.decl.filter(d=>d.key===it.key||d.key.startsWith(it.key+"#"));
 const bm=matches(before),am=matches(after);
 if(bm.length!==1||am.length!==1||!bm[0]!.owned||!am[0]!.owned||bm[0]!.kind!=="usage"||am[0]!.kind!=="usage")return hold("Ambiguous or non-BOM-owned member");
 const b=bm[0]!,a=am[0]!;
 if(b.lines.join("\n")!==it.before||a.lines.join("\n")!==it.after)return hold("Proposal member bytes differ from scanned members");
 const header=/^ {8}part (\w+) : (\w+(?:::\w+)*)(?: \[([1-9]\d*)\])? \{$/;
 const bh=header.exec(b.lines[0]??""),ah=header.exec(a.lines[0]??"");
 if(!bh||!ah||bh[2]!==ah[2]||b.lines.at(-1)!=="        }"||a.lines.at(-1)!=="        }")return hold("Member declaration or child type/pin changed; manual review required");
 const name=bh[1]!,sourceName=ah[1]!;
 const witnesses=(scan.result.rowAudit??[]).filter(r=>r.target===path&&r.memberName===sourceName&&r.disposition==="generated-part");
 if(witnesses.length!==1||!witnesses[0]!.childTarget||!witnesses[0]!.childMasterTarget)return hold("Exact generated source-row witness missing or ambiguous");
 const names=(p:Parts,n:string)=>p.decl.filter(d=>new RegExp("^ {8}part "+n+"(?:\\s|;)").test(d.lines[0]??""));
 if(names(before,name).length!==1||names(after,sourceName).length!==1)return hold("Duplicate member name");
 const bp=b.lines.slice(1,-1),ap=a.lines.slice(1,-1);
 const pin=(ls:string[])=>ls.filter(l=>/^ {12}attribute childRevision = "[^"\r\n]*";$/.test(l));
 const bpin=pin(bp),apin=pin(ap);
 if(bpin.length!==1||apin.length!==1||bpin[0]!==apin[0])return hold("Child revision pin missing or changed");
 const qty=/^ {12}attribute quantity = (0|[1-9]\d*)(?:\.\d+)?;$/;
 const unit=/^ {12}attribute unit = "[^"\r\n]+";$/;
 const same=(x:string[],y:string[])=>JSON.stringify(x)===JSON.stringify(y);
 let replacement:string[],mode:"count"|"measured",oldValue:string,newValue:string;
 const bq=bp.filter(l=>qty.test(l)),aq=ap.filter(l=>qty.test(l));
 if(bq.length===0&&aq.length===0&&!bp.some(l=>/\battribute (quantity|unit)\b/.test(l))&&!ap.some(l=>/\battribute (quantity|unit)\b/.test(l))){
   oldValue=bh[3]??"1";newValue=ah[3]??"1";
   if(oldValue===newValue||![oldValue,newValue].every(v=>Number.isSafeInteger(Number(v))&&Number(v)>0)||!same(bp,ap))return hold("Other member content changed or quantity is unsupported");
   mode="count";replacement=["        part "+name+" : "+bh[2]+(newValue==="1"?"":" ["+newValue+"]")+" {",...b.lines.slice(1)];
 }else{
   if(bh[3]||ah[3]||bq.length!==1||aq.length!==1||bp.filter(l=>/\battribute quantity\b/.test(l)).length!==1||ap.filter(l=>/\battribute quantity\b/.test(l)).length!==1)return hold("Ambiguous measured quantity");
   const bu=bp.filter(l=>unit.test(l)),au=ap.filter(l=>unit.test(l));
   if(bu.length!==1||au.length!==1||bu[0]!==au[0]||bp.filter(l=>/\battribute unit\b/.test(l)).length!==1||ap.filter(l=>/\battribute unit\b/.test(l)).length!==1||!same(bp.map(l=>qty.test(l)?"<quantity>":l),ap.map(l=>qty.test(l)?"<quantity>":l)))return hold("Unit or other member content changed");
   oldValue=bq[0]!.trim().slice("attribute quantity = ".length,-1);newValue=aq[0]!.trim().slice("attribute quantity = ".length,-1);
   if(oldValue===newValue||![oldValue,newValue].every(v=>Number.isFinite(Number(v))&&Number(v)>0))return hold("Unsupported measured quantity");
   mode="measured";replacement=b.lines.map(l=>qty.test(l)?aq[0]!:l);
 }
 if(old.includes("\r"))return hold("Non-LF note layout requires manual review");
 const headings=[...old.matchAll(/^## SysML v2[ \t]*$/gm)];
 if(headings.length!==1)return hold("Authoritative SysML section is ambiguous");
 const sectionStart=headings[0]!.index!+headings[0]![0].length;
 const section=old.slice(sectionStart),end=section.search(/\n## /),zone=end<0?section:section.slice(0,end);
 const fences=[...zone.matchAll(/^\x60{3}sysml[ \t]*\n([\s\S]*?)\n\x60{3}[ \t]*$/gm)];
 if(fences.length!==1)return hold("Authoritative SysML fence is ambiguous");
 const fence=fences[0]!,body=fence[1]!,member=it.before,next=replacement.join("\n");
 if(body.trimEnd()!==(sysmlOf(old)??"").trimEnd())return hold("Parsed SysML differs from exact fenced bytes");
 const at=body.indexOf(member);
 if(at<0||body.indexOf(member,at+1)>=0||(at>0&&body[at-1]!=="\n")||(at+member.length<body.length&&body[at+member.length]!=="\n"))return hold("Exact member range cannot be proven");
 const offset=sectionStart+fence.index!+fence[0].indexOf("\n")+1+at;
 if(old.slice(offset,offset+member.length)!==member)return hold("Member range verification failed");
 const candidate=old.slice(0,offset)+next+old.slice(offset+member.length);
 const check=splitSysml(sysmlOf(candidate)??"");
 if(!check||!same(check.decl.map(d=>d.key),before.decl.map(d=>d.key))||!same(check.head,before.head)||!same(check.tail,before.tail)||!same(check.decl.map(d=>d.lines.join("\n")),before.decl.map(d=>d.key===it.key?next:d.lines.join("\n"))))return hold("Preview would affect other parsed members");
 return {status:"preview" as const,mode,oldValue,newValue,sourceRow:witnesses[0]!.row,memberKey:it.key,memberName:name,
   before:member,after:next,baselineNoteSha256:sha256Text(old),candidateNoteSha256:sha256Text(candidate),
   authorizesWrite:false as const,independentPreview:true as const};
}

/** A private scan observation for a zero-selected-write run; not executable
 * import input. Caller verifies the pinned physical source and model snapshot. */
export function makeBomNoWriteReconciliation(scan:UpdateScan,approved:ReadonlySet<string>,denied:ReadonlySet<string>,context:{actor:string;scanAt:string;exportedAt:string;sources:readonly {kind:string;name:string;sha256:string}[];worksheet:string|null;gridSha256:string;vaultFingerprint:string;snapshotFingerprint:string}){
 if(approved.size)throw Error("Selected additions require the Workbench proposal workflow");
 const hashes=[context.gridSha256,context.vaultFingerprint,context.snapshotFingerprint,...context.sources.map(s=>s.sha256)];
 if(!context.sources.length||context.sources[0]?.kind!=="BOM"||hashes.some(h=>!/^[a-f0-9]{64}$/.test(h))||!context.actor||!Number.isFinite(Date.parse(context.scanAt))||!Number.isFinite(Date.parse(context.exportedAt)))throw Error("Exact scan source and snapshot fingerprints required");
 return {schema:"mdse-bom-no-write-reconciliation/1",authorizesWrite:false,actor:context.actor,scanAt:context.scanAt,exportedAt:context.exportedAt,sources:context.sources,worksheet:context.worksheet,gridSha256:context.gridSha256,vaultFingerprint:context.vaultFingerprint,snapshotFingerprint:context.snapshotFingerprint,rowEvidence:bomPackageRowEvidence(scan,new Set(),denied),holds:scan.holds,unchanged:scan.unchanged,limitations:["No note writes selected or applied. Outstanding, denied and held rows are observations, not resolution or release approval.","Snapshot covers the Importer planning view and any retained staged overlays. Retain privately with original source; not an import package or Workbench transaction receipt. Re-scan before further action."]};
}
