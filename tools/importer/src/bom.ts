/* BOM import (BOM-001..014, ADR-V2-08). Input: a grid read from .xlsx, .csv or .tsv. Two layouts are understood:
 *   flat    one row per usage, parent and child both named (Parent Part Number ... Child Part Number ... Linenumber, Amount, Unit)
 *   redline one row per line with level columns 0..7 and red strike-through for the old value (a change set; .xlsx only)
 * Output: one `Object` note per part number (latest revision only), a `Document` note per drawing line, a findings note.
 * Parent-owned usages carry line, pinned child revision, quantity and unit. Nothing is guessed: a part number whose latest revision
 * cannot be told is reported and left out, and so are the usages that point at it (BOM-009).
 * The redline layout is INFERRED from a described sample, not from a real file; headers are matched by name, so a renamed column is
 * reported rather than misread. */
import MDSE from "../../core/src/mdse_core.js";
import { allocateIds, allocateUids } from "./identity.ts";
import { safeName, NameRegistry, IdentScope, usageIdent } from "./naming.ts";
import { renderNote, flagCallout, yamlScalar } from "./notes.ts";
import { bomOwnedHash } from "../../core/src/bom_own.ts";
import { bomMasterClassification, bomClassify, bomTypeOfCategory, bomFolderName, bomProductLine, DEFAULT_PRODUCT_LINES, bomCategoryOf, bomRoleOf, bomLevelOf, bomMakeBuyOf, bomNamedCategory, bomCategoryInTable, bomPartFolder, NO_CATEGORY, CATEGORY_RULES_PATH, parseCategoryRules, renderCategoryRules, DEFAULT_CATEGORY_RULES } from "./bom_category.ts";
import type { SalesTotals, SalesItem } from "./sales.ts";
import { salesKeys, salesProps } from "./sales.ts";
import { salesRoleOf, salesCategoryOf } from "./sales_role.ts";
import { companyTermsOf, COMPANY_TERMS_PATH, DEFAULT_COMPANY_TERMS_TEXT } from "./company_terms.ts";
import type { OutFile, ExistingVault } from "./merge.ts";
import { bomDocType, bomNumberText, bomNameText, bomMpnText, bomMfrKey, bomMfrSpellings, bomEcoNumbers } from "./bom_docs.ts";

export interface Cell { v: string; runs?: Array<{ t: string; strike: boolean }> | null; struck?: boolean; kind?: string }
export type Grid = Array<Array<Cell | null | undefined>>;
export interface Finding { level: "error" | "warn" | "info"; code: string; message: string }

/** Cells of a .csv or .tsv text. The delimiter is the more frequent of tab and comma in the first line; quotes follow RFC 4180. */
export function parseDelimited(text: string): Grid {
  const t = text.replace(/^﻿/, ""), first = t.split(/\r?\n/, 1)[0] ?? "", delim = (first.match(/\t/g)?.length ?? 0) >= (first.match(/,/g)?.length ?? 0) ? "\t" : ",";
  const rows: Grid = []; let row: Cell[] = [], cur = "", q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; continue; }
    if (c === '"' && cur === "") q = true;
    else if (c === delim) { row.push({ v: cur }); cur = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push({ v: cur }); cur = ""; rows.push(row); row = []; }
    else cur += c;
  }
  if (cur !== "" || row.length) { row.push({ v: cur }); rows.push(row); }
  return rows;
}

const bomNorm = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const bomTxt = (c: Cell | null | undefined): string => (c?.v ?? "").replace(/\s+$/g, "").replace(/^\s+/, "");
/** Redline cell: the unstruck text is current, the struck text is the previous value. A cell struck throughout has no current value. */
function bomCurPrev(c: Cell | null | undefined): { cur: string; prev: string } {
  if (!c) return { cur: "", prev: "" };
  if (c.runs && c.runs.some((r) => r.strike)) return { cur: c.runs.filter((r) => !r.strike).map((r) => r.t).join("").trim(), prev: c.runs.filter((r) => r.strike).map((r) => r.t).join("").trim() };
  if (c.struck) return { cur: "", prev: bomTxt(c) };
  return { cur: bomTxt(c), prev: "" };
}

export interface Src { mfr: string; mpn: string; /** D-0172 (BOM-070): the BOM said "OR EQUIVALENT" after the part number */ equivalent?: boolean }
/** An alternate that has its own part number (no longer produced; line 1xx is an ordinary line, D-0138). */
export interface AltPart { pn: string; rev: string; name: string; line: string; amount: string; unit: string; mfr: string; mpn: string; row: number }
export interface Usage {
  parent: string; parentRev: string; line: string; child: string; childRev: string; childName: string; childSource: string; childCategory: string; childType?: string; childState: string;
  amount: string; unit: string; refDes: string; from: string; to: string; ssc: string; notes: string; row: number; alternates: Src[]; /** D-0064: rows numbered 100 above this line that carry a part number of their own: alternates, not usages */ altParts: AltPart[]; ownSrc: Src | null; drawingLocation: string; prevChild: string;
  /** The CL1 and CL2 columns of the parent and the child as exported (BOM-047). `parentRev` and `childRev` are the two joined. */
  parentCl1?: string | undefined; parentCl2?: string | undefined; childCl1?: string | undefined; childCl2?: string | undefined;
  /** D-0172: unit was ZST; document type (BOM-069); a document suffix on a part; revision mark (BOM-071); ECO numbers (BOM-072); a Drawing Location cell that held an ECO number */
  zst?: boolean; docType?: string; suffixCheck?: boolean; mark?: string; eco?: string[]; dlText?: string;
}
export interface ParentObs { pn: string; rev: string; name: string; source: string; category: string; state: string; drawingLocation: string; cl1?: string | undefined; cl2?: string | undefined; mark?: string; eco?: string[]; dlText?: string; row?: number }
/** D-0059: a row the reader could not turn into a line is kept as its cell text (never just a count), so its content stays available to the person. */
export interface SkippedRow { row: number; code: string; cells: string }
export type BomRowDisposition = "header" | "preamble" | "blank" | "marker" | "alternate" | "root" | "rejected" | "removed" | "duplicate" | "revision-history" | "historical-structure" | "held" | "existing-review" | "generated-part" | "generated-document" | "review";
export interface BomRowAudit { row:number; disposition:BomRowDisposition; reason:string; parent?:string; parentRevision?:string; line?:string; child?:string; childRevision?:string; relatedRow?:number; target?:string; evidence?:string; memberName?:string; childTarget?:string; childMasterTarget?:string; parentMasterTarget?:string }
export interface Parsed { rowAudit: BomRowAudit[]; layout: "flat" | "redline"; usages: Usage[]; parents: ParentObs[]; findings: Finding[]; skipped: SkippedRow[]; /** D-0172 (BOM-070): how many values were written another way and read as standard */ std?: { numbers: number; names: number } }

function bomColMap(header: Array<Cell | null | undefined>): Map<string, number> {
  const m = new Map<string, number>(); header.forEach((c, i) => { const k = bomNorm(bomTxt(c)); if (k && !m.has(k)) m.set(k, i); }); return m;
}
const BOM_FLAT_REQ = ["parentpartnumber", "childpartnumber", "linenumber", "amount", "unit"];

/** The part-number column of a redline: `Number` (PLM export) or `Part Number` (the three-row preamble sheet). */
const bomNumKey = (m: Map<string, number>): string => (m.has("number") ? "number" : m.has("partnumber") ? "partnumber" : "");
/** Where a redline row's structure level is read from: the Structure/Structure Level/Level column, else the column just left of the part number when it holds only digits
 *  in the rows below the header (the real redlines have an unlabelled level column there), else the 0..7 level columns. */
function bomLevelSource(grid: Grid, header: number, m: Map<string, number>): { col: number; byDigits: boolean } {
  const named = m.get("structure") ?? m.get("structurelevel") ?? m.get("level");
  if (named !== undefined) return { col: named, byDigits: false };
  const nk = bomNumKey(m), left = nk ? (m.get(nk) ?? 0) - 1 : -1;
  if (left >= 0) {
    let seen = 0, bad = 0;
    for (let r = header + 1; r < Math.min(grid.length, header + 40); r++) { const v = bomTxt(grid[r]?.[left]); if (!v) continue; seen++; if (!/^\d$/.test(v)) bad++; }
    if (seen && !bad) return { col: left, byDigits: false };
  }
  return { col: -1, byDigits: [...m.keys()].some((k) => /^[0-7]$/.test(k)) };
}

export function detectLayout(grid: Grid): { layout: "flat" | "redline" | null; headerRow: number; missing: string[] } {
  for (let r = 0; r < Math.min(grid.length, 15); r++) {
    const m = bomColMap(grid[r] ?? []);
    if (m.has("parentpartnumber") && m.has("childpartnumber")) return { layout: "flat", headerRow: r, missing: BOM_FLAT_REQ.filter((k) => !m.has(k)) };
    if (bomNumKey(m) && m.has("cl1") && m.has("cl2")) {
      const lv = bomLevelSource(grid, r, m);
      if (lv.col >= 0 || lv.byDigits) return { layout: "redline", headerRow: r, missing: ["linenumber", "quantity", "unit"].filter((k) => !(k === "quantity" ? m.has("quantity") || m.has("amount") || (m.has("unit") && (m.has("unitofmeasure") || m.has("uom"))) : k === "unit" ? m.has("unit") || m.has("unitofmeasure") || m.has("uom") : m.has(k))) };
    }
  }
  return { layout: null, headerRow: -1, missing: [] };
}

const bomGet = (row: Array<Cell | null | undefined>, m: Map<string, number>, ...keys: string[]): string => { for (const k of keys) { const i = m.get(k); if (i !== undefined) { const v = bomTxt(row[i]); if (v) return v; } } return ""; };

/** D-0172: ECO numbers in the current text of a row's cells (BOM-072). */
const bomRowEcos = (row: Array<Cell | null | undefined>): string[] => [...new Set(row.flatMap((c) => bomEcoNumbers(bomCurPrev(c).cur)))];
export function parseBom(grid: Grid): Parsed {
  const d = detectLayout(grid), findings: Finding[] = [];
  const rowAudit:BomRowAudit[]=Array.from({length:grid.length},(_,i)=>({row:i+1,disposition:i===d.headerRow?"header":d.headerRow>=0&&i<d.headerRow?"preamble":"blank",reason:i===d.headerRow?"Recognized header":d.headerRow>=0&&i<d.headerRow?"Before recognized header":"No data"}));
  const audit=(r:number,disposition:BomRowDisposition,reason:string,extra:Partial<BomRowAudit>={})=>{Object.assign(rowAudit[r]!,{disposition,reason},extra);};
  if (!d.layout) { for(let r=0;r<grid.length;r++) if ((grid[r]??[]).some(c=>{const v=bomCurPrev(c);return !!(v.cur||v.prev);})) audit(r,"rejected","No recognized header"); return { rowAudit, layout: "flat", usages: [], parents: [], skipped: [], findings: [{ level: "error", code: "BOM_LAYOUT", message: "No header row found. A flat BOM needs Parent Part Number and Child Part Number columns; a redline needs Number, CL1, CL2 and level columns 0..7 or Structure." }] }; }
  const skipped: SkippedRow[] = [], hdr = grid[d.headerRow] ?? [];
  const skip = (r: number, code: string): void => { const row = grid[r] ?? [], cells: string[] = []; row.forEach((c, i) => { const x = bomCurPrev(c); if (!x.cur && !x.prev) return; cells.push(`${bomTxt(hdr[i]) || "column " + (i + 1)}: ${x.cur}${x.prev ? (x.cur ? ` (was ${x.prev})` : `(struck: ${x.prev})`) : ""}`); }); skipped.push({ row: r + 1, code, cells: cells.join("; ") }); audit(r,code==="LINE_REMOVED"||code==="ALT_REMOVED"?"removed":"rejected",code,{evidence:cells.join("; ")}); };
  if (d.missing.length) findings.push({ level: "error", code: "BOM_COLUMNS", message: `Missing column(s): ${d.missing.join(", ")}.` });
  const m = bomColMap(grid[d.headerRow]!), usages: Usage[] = [], parents: ParentObs[] = [];
  const std = { numbers: 0, names: 0 };
  const stdNum = (s: string): string => { const x = bomNumberText(s); if (x !== s) std.numbers++; return x; };   // BOM-070
  const nm = (s: string): string => { const x = bomNameText(s); if (x !== s.trim()) std.names++; return x; };
  const blank = (u: Partial<Usage>): Usage => ({ parent: "", parentRev: "", line: "", child: "", childRev: "", childName: "", childSource: "", childCategory: "", childState: "", amount: "", unit: "", refDes: "", from: "", to: "", ssc: "", notes: "", row: 0, alternates: [], altParts: [], ownSrc: null, drawingLocation: "", prevChild: "", ...u });
  if (d.layout === "flat") {
    let last: Usage | null = null;
    for (let r = d.headerRow + 1; r < grid.length; r++) {
      const row = grid[r] ?? []; if (!row.some((c) => bomTxt(c))) continue;
      { const cells = row.map(bomTxt).filter(Boolean); if (cells.length > 4 && cells.every((t) => t === "x")) { audit(r,"marker","End-of-data marker"); findings.push({ level: "info", code: "END_MARKER", message: `Row ${r + 1}: every cell is "x", an end-of-data marker in the export; skipped.` }); continue; } }
      const parent = bomGet(row, m, "parentpartnumber"), child = bomGet(row, m, "childpartnumber"), mfr = bomGet(row, m, "manufacturer", "childmanufacturer"), mpn = bomGet(row, m, "manufacturerpartnumber", "childmanufacturerpartnumber");
      if (!child) {   // BOM-003 / BOM-013: blank PN + manufacturer part number = alternate of the line above
        if (mpn && last && last.parent === parent && last.parentRev === bomGet(row, m, "parentcl1") + bomGet(row, m, "parentcl2")) { last.alternates.push({ mfr, mpn }); audit(r,"alternate","Manufacturer observation attached to preceding primary",{relatedRow:last.row,parent:last.parent,child:last.child}); continue; }
        findings.push({ level: "warn", code: mpn ? "ALT_NO_PRIMARY" : "ROW_NO_CHILD", message: `Row ${r + 1}: no child part number${mpn ? " and no unambiguous primary line above; review only" : ""}.` }); skip(r, mpn ? "ALT_NO_PRIMARY" : "ROW_NO_CHILD"); continue;
      }
      const u = blank({ parent, parentRev: bomGet(row, m, "parentcl1") + bomGet(row, m, "parentcl2"), parentCl1: bomGet(row, m, "parentcl1"), parentCl2: bomGet(row, m, "parentcl2"), childCl1: bomGet(row, m, "childcl1"), childCl2: bomGet(row, m, "childcl2"), line: stdNum(bomGet(row, m, "linenumber")), child, childRev: bomGet(row, m, "childcl1") + bomGet(row, m, "childcl2"), childName: nm(bomGet(row, m, "childname")),
        childSource: bomGet(row, m, "childsource"), childCategory: bomGet(row, m, "childcategory", "category", "childsubtype", "subtype"), childType: bomGet(row, m, "childtype", "type"), childState: bomGet(row, m, "childstate"), amount: stdNum(bomGet(row, m, "amount", "quantity")), unit: bomGet(row, m, "unit"), refDes: bomGet(row, m, "referencedesignator"), from: bomGet(row, m, "from"), to: bomGet(row, m, "to"),
        ssc: bomGet(row, m, "ssc"), notes: bomGet(row, m, "cildnotes", "childnotes"), row: r + 1, ownSrc: mpn || mfr ? { mfr, mpn } : null });
      { const e = bomRowEcos(row); if (e.length) u.eco = e; }
      if (!parent) { findings.push({ level: "warn", code: "ROW_NO_PARENT", message: `Row ${r + 1}: no parent part number; skipped.` }); skip(r, "ROW_NO_PARENT"); continue; }
      parents.push({ pn: parent, rev: u.parentRev, cl1: u.parentCl1, cl2: u.parentCl2, name: nm(bomGet(row, m, "parentpartname")), source: bomGet(row, m, "parentsource"), category: bomGet(row, m, "parentcategory"), state: bomGet(row, m, "parentstate"), drawingLocation: "" });
      usages.push(u); last = u; audit(r,"review","Parsed usage awaiting disposition",{parent:u.parent,parentRevision:u.parentRev,line:u.line,child:u.child,childRevision:u.childRev});
    }
    return { rowAudit, layout: "flat", usages, parents, findings, skipped, std };
  }
  // redline: the parent of a row is the nearest row above it one level up (the 0..7 columns match Structure)
  const levelCols = [...m.entries()].filter(([k]) => /^[0-7]$/.test(k)).map(([k, i]) => [+k, i] as const).sort((a, b) => a[0] - b[0]), lvl = bomLevelSource(grid, d.headerRow, m);
  const stack: Array<{ pn: string; rev: string; cl1: string; cl2: string } | undefined> = []; let last: Usage | null = null;
  // D-0172 (BOM-015): struck text is never current, in any column
  const cur = (row: Array<Cell | null | undefined>, ...keys: string[]): string => { for (const k of keys) { const i = m.get(k); if (i !== undefined) { const v = bomCurPrev(row[i]).cur; if (v) return v; } } return ""; };
  const prevOf = (row: Array<Cell | null | undefined>, ...keys: string[]): string => { for (const k of keys) { const i = m.get(k); if (i !== undefined) { const v = bomCurPrev(row[i]).prev; if (v) return v; } } return ""; };
  for (let r = d.headerRow + 1; r < grid.length; r++) {
    const row = grid[r] ?? []; if (!row.some((c) => bomTxt(c))) continue;
    let level = levelCols.find(([, i]) => bomTxt(row[i]))?.[0] ?? -1;
    if (level < 0 && lvl.col >= 0) { const s = bomTxt(row[lvl.col]); if (/^\d+$/.test(s)) level = +s; }
    const num = bomCurPrev(row[m.get(bomNumKey(m)) ?? -1]), mfr = cur(row, "manufacturer"), mpn = cur(row, "manufacturerpartnumber", "manufacturerpartnubmer");
    if (!num.cur && !num.prev) {   // blank number: an alternate source of the line above (BOM-013)
      if ((mfr || mpn) && last) { last.alternates.push({ mfr, mpn }); audit(r,"alternate","Manufacturer observation attached to preceding primary",{relatedRow:last.row,parent:last.parent,child:last.child}); continue; }
      if (prevOf(row, "manufacturer", "manufacturerpartnumber", "manufacturerpartnubmer")) { findings.push({ level: "info", code: "ALT_REMOVED", message: `Row ${r + 1}: an alternate source struck out with no replacement; it is removed in this release and was not imported.` }); skip(r, "ALT_REMOVED"); continue; }
      const filled = row.map((c, i) => [i, bomTxt(c)] as const).filter(([, v]) => v);
      if (filled.every(([i, v]) => /^\d$/.test(v) && (i === lvl.col || levelCols.some(([, li]) => li === i) || [...m.entries()].some(([k, ci]) => ci === i && /^(structure|structurelevel|level)$/.test(k))))) { findings.push({ level: "info", code: "EMPTY_ROW", message: `Row ${r + 1}: only a level number, no other data.` }); skip(r, "EMPTY_ROW"); continue; }
      findings.push({ level: "warn", code: "ALT_NO_PRIMARY", message: `Row ${r + 1}: blank part number and nothing above it to attach to; review only.` }); skip(r, "ALT_NO_PRIMARY"); continue;
    }
    if (level < 0) { findings.push({ level: "warn", code: "ROW_NO_LEVEL", message: `Row ${r + 1}: no level; skipped.` }); skip(r, "ROW_NO_LEVEL"); continue; }
    if (!num.cur) { findings.push({ level: "info", code: "LINE_REMOVED", message: `Row ${r + 1}: part number ${num.prev} is struck out with no replacement; the line is removed in this release and was not imported.` }); skip(r, "LINE_REMOVED"); stack[level] = undefined; continue; }
    const name = nm(bomCurPrev(row[(m.get("name") ?? m.get("partname")) ?? -1]).cur), cl1 = bomCurPrev(row[m.get("cl1") ?? -1]).cur, cl2 = bomCurPrev(row[m.get("cl2") ?? -1]).cur, rev = cl1 + cl2;
    stack.length = level + 1; stack[level] = { pn: num.cur, rev, cl1, cl2 };
    // D-0172: a Drawing Location that holds an ECO number is the ECO reference (BOM-072), not a location; the revision mark columns mark the line for review (BOM-071)
    const dlRaw = cur(row, "drawinglocation"), eco = bomRowEcos(row), dlIsEco = bomEcoNumbers(dlRaw).length > 0, dl = dlIsEco ? "" : dlRaw, mark = cur(row, "newrev", "updatedrawing");
    const extra = { ...(mark ? { mark } : {}), ...(eco.length ? { eco } : {}), ...(dlIsEco ? { dlText: dlRaw } : {}) };
    const category = cur(row, "category", "subtype");   // D-0204: a Subtype column is the category column
    if (level === 0) { audit(r,"root","Redline root observation",{parent:num.cur,parentRevision:rev}); parents.push({ pn: num.cur, rev, cl1, cl2, name, source: "", category, state: "", drawingLocation: dl, row: r + 1, ...extra }); last = null; continue; }
    const p = stack[level - 1];
    if (!p) { findings.push({ level: "warn", code: "ROW_NO_PARENT", message: `Row ${r + 1}: level ${level} with no row above at level ${level - 1}; skipped.` }); skip(r, "ROW_NO_PARENT"); continue; }
    const unitCol = m.get("unitofmeasure") ?? m.get("uom") ?? m.get("unit"), qtyCol = m.get("quantity") ?? m.get("amount") ?? (m.has("unitofmeasure") || m.has("uom") ? m.get("unit") : undefined);   // the three-row preamble sheet calls the quantity "Unit" and the unit "Unit Of Measure"
    const q = bomCurPrev(row[qtyCol ?? -1]), un = bomCurPrev(row[unitCol ?? -1]);
    const u = blank({ parent: p.pn, parentRev: p.rev, parentCl1: p.cl1, parentCl2: p.cl2, childCl1: cl1, childCl2: cl2, line: stdNum(bomCurPrev(row[m.get("linenumber") ?? -1]).cur), child: num.cur, childRev: rev, childName: name, childCategory: category, amount: stdNum(q.cur), unit: un.cur, row: r + 1, ownSrc: mpn || mfr ? { mfr, mpn } : null, drawingLocation: dl, prevChild: num.prev, ...extra });
    usages.push(u); last = u; audit(r,"review","Parsed usage awaiting disposition",{parent:u.parent,parentRevision:u.parentRev,line:u.line,child:u.child,childRevision:u.childRev});
    // a child that has lines below it is a parent of those; its own attributes are the ones just read
    parents.push({ pn: num.cur, rev, cl1, cl2, name, source: "", category, state: "", drawingLocation: dl });
  }
  // keep a parent observation only for part numbers that really have lines below them
  const hasKids = new Set(usages.map((u) => u.parent + "\0" + u.parentRev));
  return { rowAudit, layout: "redline", usages, parents: parents.filter((p) => hasKids.has(p.pn + "\0" + p.rev)), findings, skipped, std };
}

// ---- resolve and render ---------------------------------------------------------------------------------------------------
/** D-0059: every row the reader skipped, with its content, not capped (D-0161: the table above lists every finding too). */
const skippedSection = (s: SkippedRow[]): string => s.length ? `\n## Skipped rows\n\nThese rows were not turned into lines. Their content is kept here (D-0059), so nothing in the file is lost.\n\n| Row | Code | Content |\n|---|---|---|\n${s.map((x) => `| ${x.row} | ${x.code} | ${x.cells.replace(/\|/g, "\\|") || "(blank)"} |`).join("\n")}\n` : "";

/** Appended to the findings that say an earlier BOM's note was left as it is: the way to change it is the update scan, not another import. */
const HINT_UPDATE = ` To bring this file's changes in, use "Update an existing vault from a BOM" (D-0051).`;
const BOM_DISCRETE = new Set(["", "ea", "each", "piece", "pieces", "pc", "pcs"]);
/** D-0172 (BOM-069): a document line of any type (it was a name starting DWG). */
const bomIsDrawing = (u: Usage): boolean => !!u.docType;
const bomIsNum = (s: string): boolean => /^-?\d+(\.\d+)?$/.test(s);
/** Revisions are labels, never numbers: "-199" is revision "-1" at level 99, so it is always text. Quantities and line numbers stay numbers. */
const BOM_TEXT_ATTRS = new Set(["revision", "childRevision", "partNumber", "source", "drawingLocation", "refDes", "ssc", "notes", "effectiveFrom", "effectiveTo", "unit"]);
const bomAttr = (name: string, v: string): string => `attribute ${name} = ${!BOM_TEXT_ATTRS.has(name) && bomIsNum(v) && !/^-?0\d/.test(v) ? v : JSON.stringify(v)};`;
/** BOM-048: the SysML name of a CL1 revision note, `P_<PN>_<CL1>`. */
const bomRevDefOf = (pn: string, cl1: string): string => `P_${pn.replace(/[^A-Za-z0-9]/g, "_")}_${cl1 === BOM_PROTO_CL1 ? "PROTO" : cl1.replace(/[^A-Za-z0-9]/g, "_")}`;
/** D-0172 (BOM-064): CL1 `#` is a prototype revision; its note is `<PN> PROTO`. (BOM-073): CL1 `-0` is not a revision. */
export const BOM_PROTO_CL1 = "#", BOM_DASH0_CL1 = "-0";
const bomRevNoteName = (pn: string, cl1: string): string => `${pn} ${cl1 === BOM_PROTO_CL1 ? "PROTO" : cl1}`;
/** camelCase usage name from a part name. ALL-CAPS words are lowered first (CONNECTOR HOUSING -> connectorHousing); at most 40 characters. */
export function bomIdent(name: string, pn: string): string {
  const words = name.normalize("NFKD").replace(/[^A-Za-z0-9]+/g, " ").trim().split(" ").filter(Boolean).map((w) => (w === w.toUpperCase() ? w.toLowerCase() : w));
  let s = words.map((w, i) => (i ? w[0]!.toUpperCase() + w.slice(1) : w)).join("").slice(0, 40);
  if (!s) s = "p" + pn.replace(/[^A-Za-z0-9]/g, "");
  return usageIdent(/^[0-9]/.test(s) ? "p" + s : s, "part");
}
/** Revision order (D-0047). A placeholder revision (`-099`, `_99`, `Z99`: a part nobody revises) ranks below every real one. Otherwise the letters compare first and the trailing number second, so `A02` < `B01` < `B02` and `-V01` < `-V02`. */
const bomPlaceholder = (rev: string): boolean => /^(?:-0|_|Z)99$/.test(rev) || /_$/.test(rev);   // D-0172: a CL2 written as underscores is a placeholder too
export function bomRevCompare(a: string, b: string): number {
  const pa = bomPlaceholder(a), pb = bomPlaceholder(b);
  if (pa !== pb) return pa ? -1 : 1;
  const ma = /^(.*?)(\d+)$/.exec(a), mb = /^(.*?)(\d+)$/.exec(b);
  if (ma && mb) { if (ma[1] !== mb[1]) return ma[1]! < mb[1]! ? -1 : 1; if (+ma[2]! !== +mb[2]!) return +ma[2]! < +mb[2]! ? -1 : 1; }
  return a === b ? 0 : a < b ? -1 : 1;
}

/** BOM-018 (D-0123): the problems in the revisions of one part, given in ascending order. A released revision is a letter and two digits; the number is one running sequence, so it must rise with every step; there is no rollover, so a revision past Z or 99 needs a new part number. Placeholders are not checked. Empty when the revisions follow the scheme. */
export function bomRevSchemeProblems(revsAscending: string[]): string[] {
  const out: string[] = []; let prev: string | null = null;
  for (const r of revsAscending) {
    if (!r || bomPlaceholder(r)) continue;
    if (/^[A-Z]{2,}\d+$|^[A-Z]\d{3,}$/.test(r)) { out.push(`${r} is past Z or 99, so the part needs a new part number`); continue; }
    if (!/^[A-Z]\d{2}$/.test(r)) { out.push(`${r} is not a letter and two digits`); continue; }
    if (prev !== null && +r.slice(1) <= +prev.slice(1)) out.push(`${r} follows ${prev} but its number is not higher`);
    prev = r;
  }
  return out;
}

/** BOM-047 (D-0123): a released revision such as `B03` is CL1 `B` and CL2 `03`. Anything else (a placeholder like `-099`, or an old free-form label) is kept whole as one CL1 value with no CL2, so nothing is invented. */
export function bomSplitRev(rev: string): { cl1: string; cl2: string } {
  const m = /^([A-Z])(\d{2})$/.exec(rev.trim());
  return m ? { cl1: m[1]!, cl2: m[2]! } : { cl1: rev.trim(), cl2: "" };
}
export interface BomRevision { /** the CL1 value as exported (BOM-010) */ cl1: string; /** CL2 values seen under it, lowest first; none for a revision that has no CL2 */ cl2: string[]; /** every joined revision label seen, as exported, lowest first */ labels: string[]; /** each label with its CL2 value */ parts: Array<{ label: string; cl2: string }> }
type RevSide = { pn: string; rev: string; cl1?: string | undefined; cl2?: string | undefined };
/** BOM-048, D-0129: the revisions each part number has as far as the BOM defines them: every CL1 value that appears as a parent's revision or as a pinned child revision, lowest first (BOM-018 order). CL1 and CL2 are the two columns as exported; when a caller gives only the joined label, `bomSplitRev` splits it. A revision no row names is not in the list, so a gap stays a gap. A blank revision is not a revision (BOM-053). */
export function bomRevisionInventory(parsed: { usages: Array<{ parent: string; parentRev: string; parentCl1?: string | undefined; parentCl2?: string | undefined; child: string; childRev: string; childCl1?: string | undefined; childCl2?: string | undefined }>; parents: Array<{ pn: string; rev: string; cl1?: string | undefined; cl2?: string | undefined }> }): Map<string, BomRevision[]> {
  const seen = new Map<string, Map<string, { cl1: string; cl2: string }>>();
  const add = (x: RevSide): void => {
    const label = x.rev.trim(); if (!x.pn || !label) return;
    const part = x.cl1 !== undefined || x.cl2 !== undefined ? { cl1: (x.cl1 ?? "").trim(), cl2: (x.cl2 ?? "").trim() } : bomSplitRev(label);
    if (!part.cl1 || part.cl1 === BOM_DASH0_CL1) return;   // BOM-053: no CL1, no revision; BOM-073 (D-0172): -0 is not a revision
    (seen.get(x.pn) ?? seen.set(x.pn, new Map()).get(x.pn)!).set(label, part);
  };
  for (const p of parsed.parents) add(p);
  for (const u of parsed.usages) { add({ pn: u.parent, rev: u.parentRev, cl1: u.parentCl1, cl2: u.parentCl2 }); add({ pn: u.child, rev: u.childRev, cl1: u.childCl1, cl2: u.childCl2 }); }
  const out = new Map<string, BomRevision[]>();
  for (const [pn, labels] of [...seen].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const by = new Map<string, BomRevision>();
    for (const [label, { cl1, cl2 }] of [...labels].sort((a, b) => bomRevCompare(a[0], b[0]))) {
      const r = by.get(cl1) ?? by.set(cl1, { cl1, cl2: [], labels: [], parts: [] }).get(cl1)!;
      if (cl2 && !r.cl2.includes(cl2)) r.cl2.push(cl2); r.labels.push(label); r.parts.push({ label, cl2 });
    }
    out.set(pn, [...by.values()].sort((a, b) => bomRevCompare(a.labels[0]!, b.labels[0]!)));
  }
  return out;
}

/** One spelling per unit (D-0047): ea for a count, SI and common abbreviations otherwise. `ZST`, `Null` and `x` are not units and are dropped; null in the result means "no unit". */
const BOM_UNITS: Record<string, string> = { ea: "ea", each: "ea", piece: "ea", pieces: "ea", pc: "ea", pcs: "ea", m: "m", meter: "m", meters: "m", metre: "m", metres: "m", mm: "mm", millimeter: "mm", millimeters: "mm", cm: "cm", centimeter: "cm", in: "in", inch: "in", inches: "in", ft: "ft", foot: "ft", feet: "ft", yd: "yd", yard: "yd", yards: "yd",
  ml: "mL", milliliter: "mL", milliliters: "mL", l: "L", liter: "L", liters: "L", litre: "L", g: "g", gram: "g", grams: "g", kg: "kg", kilogram: "kg", kilograms: "kg", oz: "oz", ounce: "oz", ounces: "oz", lb: "lb", lbs: "lb", pound: "lb", pounds: "lb", m2: "m2", m3: "m3" };
export function bomUnit(raw: string): { unit: string; known: boolean } {
  const t = raw.replace(/\(\s*zst\s*\)/gi, "").trim().toLowerCase();
  if (!t || t === "zst" || t === "null" || t === "x") return { unit: "", known: true };
  const u = BOM_UNITS[t];
  return u ? { unit: u, known: true } : { unit: raw.replace(/\(\s*zst\s*\)/gi, "").trim(), known: false };
}

/** A BOM date as `YYYY-MM-dd` text (D-0047). Reads `2/Jan/19` with English or German month abbreviations and a two-digit year; anything else is returned as exported. */
const BOM_MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", mrz: "03", apr: "04", may: "05", mai: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", okt: "10", nov: "11", dec: "12", dez: "12" };
export function bomDate(raw: string): string {
  const m = /^(\d{1,2})\/([A-Za-z]{3})\/(\d{2}|\d{4})$/.exec(raw.trim()), mo = m ? BOM_MONTHS[m[2]!.toLowerCase()] : undefined;
  if (m && mo) return `${m[3]!.length === 4 ? m[3] : (+m[3]! <= 69 ? "20" : "19") + m[3]}-${mo}-${m[1]!.padStart(2, "0")}`;
  return raw;
}
const bomStampOf = (iso: string): string => iso.replace(/[-:T]/g, "").slice(0, 14) + "000";

export interface BomOptions {
  sourceName: string; fingerprint: string; runDate: string; authorCode: string;
  classes: Record<string, { prefix: string; subtype: string[] }>;
  /** What is already in the vault, plus the files an EA run is about to write in the same pass. */
  existing: ExistingVault | null; pending: Array<[string, string]>;
  /** EA note titles for the part-number join, from the EA run. Optional. */
  eaTitles?: string[];
  dir?: string;
  /** Update scan (D-0051): every part is generated again, including those already in the vault, keeping their id, uid and path. The caller compares and decides what to write. */
  update?: boolean;
  /** D-0056: what to do with the lines a file gives for an assembly at a revision older than its latest. "keep" (the default) writes them into the note body; "drop" skips them and says how many. */
  earlierRevisions?: "keep" | "drop";
  /** D-0127, D-0129, D-0135 (transitional): write the part number's note without structure and one note per CL1 revision that holds the structure, typed by the pinned revision (BOM-048, BOM-056). Off by default until the update scan (BOM-032) reads the new shape; ignored in an update scan. */
  revisionNotes?: boolean;
  /** Qualification-only PN storage writer. No UI or deployed schema enables
   * this until the exact paired toolset and legacy migration are qualified. */
  identityEncoding?: "pn-v1";
  /** D-0098: effectivity dates (from, to) are not imported unless asked for; they play no part in comparing repeated lines. */
  dates?: boolean;
  /** NetSuite sales totals (NS-01, draft). When given, each part gets `salesRole`, and a sold part gets `avgSalePrice` and `annualVolume`; a sold top-level part takes its product family as category. */
  sales?: SalesTotals | null;
  /** File name of the sales ledger, for the flag on a note made from it. */
  salesSource?: string;
}
export interface BomResult {
  status: "WRITE_READY" | "FAILED"; files: OutFile[]; findings: Finding[]; problems: string[];
  rowAudit?: BomRowAudit[];
  /** Part numbers whose category came from the description words, not from the file or the sales family (D-0204). */
  categoryFromWords?: Set<string>;
  summary: { layout: string; rows: number; parts: number; usages: number; drawings: number; alternates: number; skippedParts: number; existing: number; conflicts: number; eaMatched: number; bomOnly: number };
}

/** Adds the three stamp properties at the end of the frontmatter of a freshly rendered BOM note. */
function bomStamp(noteText: string, source: string, on: string): string {
  const stamp = [`importSource: ${yamlScalar(source)}`, `importedOn: ${on}`, `importHash: ${bomOwnedHash(noteText)}`].join("\n");
  return noteText.replace(/\n---\n/, `\n${stamp}\n---\n`);
}
/** What an earlier BOM note says about its lines: line -> "child revision|count or quantity unit". Used to tell a second BOM that agrees from one that does not. */
function bomLinesOfNote(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const m of text.matchAll(/^\s*part\s+\w+\s*:\s*[\w:]+(?:\s*\[(\d+)\])?\s*(?:\{([^}]*)\}|;)/gm)) {
    const body = m[2] ?? "", at = (k: string): string => { const x = new RegExp(`attribute ${k} = (?:"([^"]*)"|([^;]+));`).exec(body); return x ? (x[1] ?? x[2] ?? "").trim() : ""; };
    out.set(at("line"), `${at("childRevision")}|${m[1] ?? (at("quantity") ? at("quantity") + " " + at("unit") : "1")}`.trim());
  }
  return out;
}
/** What differs between two rows for the same line of the same assembly, in words; "" when they agree. */
function bomUsageDiffs(a: Usage, b: Usage, dates: boolean): Array<[string, string, string]> {
  const f: Array<[string, string, string]> = [["child", a.child, b.child], ["child revision", a.childRev, b.childRev], ["quantity", a.amount, b.amount], ["unit", a.unit, b.unit], ["reference designator", a.refDes, b.refDes], ...(dates ? [["from", a.from, b.from], ["to", a.to, b.to]] as Array<[string, string, string]> : [])];
  return f.filter(([, x, y]) => x !== y);
}
const bomUsageDiff = (a: Usage, b: Usage, dates: boolean): string => bomUsageDiffs(a, b, dates).map(([n, x, y]) => `${n} ${JSON.stringify(x)} kept, ${JSON.stringify(y)} other`).join("; ");
const bomUsageSig = (u: Usage): string => `${u.childRev}|${BOM_DISCRETE.has(u.unit.toLowerCase()) && /^\d+$/.test(u.amount) && +u.amount > 0 ? (+u.amount === 1 ? "1" : u.amount) : u.amount ? u.amount + " " + u.unit : "1"}`.trim();

const STOP = new Set(["the","and","for","with","assy","asm","cec","pwr"]);
export function buildBom(grid: Grid, o: BomOptions): BomResult {
  const parsed = parseBom(grid), findings = [...parsed.findings], problems: string[] = [];
  const revMode = o.revisionNotes === true, pnEncoding = o.identityEncoding === "pn-v1", inventory = bomRevisionInventory(parsed);
  const rowAudit=parsed.rowAudit;
  const disposition=(u:Usage,d:BomRowDisposition,reason:string,extra:Partial<BomRowAudit>={})=>Object.assign(rowAudit[u.row-1]!,{disposition:d,reason},extra);
  const evidence=()=>{ for(const a of rowAudit) if (!["blank","header","marker","generated-part","generated-document"].includes(a.disposition) && !a.evidence) a.evidence=(grid[a.row-1]??[]).map((c,i)=>{const v=bomCurPrev(c);return v.cur||v.prev?`${i+1}: ${v.cur}${v.prev?" [previous: "+v.prev+"]":""}`:"";}).filter(Boolean).join("; "); };
  const cl1Of = (cl1: string | undefined, rev: string): string => (cl1 !== undefined ? cl1.trim() : bomSplitRev(rev).cl1);
  // D-0076: the vault's own category list when it has one (a pending file of the same run counts), else the built-in table.
  const rulesText = [...(o.existing?.files ?? []), ...o.pending].find(([p]) => p === CATEGORY_RULES_PATH)?.[1];
  const parsedRules = rulesText === undefined ? null : parseCategoryRules(rulesText), catRules = parsedRules?.rules ?? DEFAULT_CATEGORY_RULES, productLines = parsedRules?.productLines ?? DEFAULT_PRODUCT_LINES;
  const termsOf = companyTermsOf([...(o.existing?.files ?? []), ...o.pending]), terms = termsOf.terms;   // D-0174
  const familyWords = new Set(terms.chargerWords.map((w) => w.toLowerCase()));   // product family names say nothing about a part's type
  if (termsOf.problems.length) findings.push({ level: "warn", code: "COMPANY_TERMS_LINES", message: `${COMPANY_TERMS_PATH}: ${termsOf.problems.slice(0, 3).join("; ")}${termsOf.problems.length > 3 ? `; and ${termsOf.problems.length - 3} more` : ""}. Those lines were ignored.` });
  if (parsedRules && !parsedRules.rules) findings.push({ level: "warn", code: "CATEGORY_RULES_BAD", message: `${CATEGORY_RULES_PATH} was not used, so the built-in categories apply: ${parsedRules.problems.slice(0, 3).join("; ")}${parsedRules.problems.length > 3 ? `; and ${parsedRules.problems.length - 3} more` : ""}.` });
  const catOf = (d: string): string => bomCategoryOf(d, catRules);
  // BOM-062: the file's `category` column wins when it names a category of the table; otherwise the words decide.
  const seenCat = new Map<string, string>();
  const catFor = (l: { name: string; category?: string }): string => bomNamedCategory(l.category ?? "", catRules, seenCat) ?? catOf(l.name);
  const unknownUnits = new Map<string, number>();
  for (const u of parsed.usages) {
    const un = bomUnit(u.unit); if (!un.known) unknownUnits.set(un.unit, (unknownUnits.get(un.unit) ?? 0) + 1);
    if (/\bzst\b/i.test(u.unit)) u.zst = true;   // D-0172 (BOM-069): ZST marks a document line
    u.unit = un.unit; u.from = bomDate(u.from); u.to = bomDate(u.to);
  }
  for (const [x, n] of [...unknownUnits].sort()) findings.push({ level: "warn", code: "UNIT_UNKNOWN", message: `Unit ${JSON.stringify(x)} (${n} line${n === 1 ? "" : "s"}) is not in the unit list; kept as exported. Add it to the list.` });
  // ---- D-0172: documents (BOM-069), standard values (BOM-070), the active pin of a date-effective line (BOM-045) ----------
  const withDates = o.dates !== false;
  const suffixChecks = new Map<string, Usage>(), docCount = new Map<string, number>();
  for (const u of parsed.usages) {
    const dt = bomDocType(u.childName, u.child, u.amount, !!u.zst);
    if (dt.type) { u.docType = dt.type; docCount.set(dt.type, (docCount.get(dt.type) ?? 0) + 1); }
    else if (dt.suffixCheck) { u.suffixCheck = true; if (!suffixChecks.has(u.child)) suffixChecks.set(u.child, u); }
  }
  // a part number keeps the document type of its first document line, so every line of it is read the same way
  { const firstType = new Map<string, string>(); for (const u of parsed.usages) if (u.docType && !firstType.has(u.child)) firstType.set(u.child, u.docType); for (const u of parsed.usages) if (!u.docType && firstType.has(u.child)) { u.docType = firstType.get(u.child)!; suffixChecks.delete(u.child); } }
  if (docCount.size) findings.push({ level: "info", code: "DOCUMENTS", message: `Document lines by type (BOM-069): ${[...docCount].sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k} ${n}`).join("; ")}. They are document references, not part usages.` });
  if (suffixChecks.size) findings.push({ level: "warn", code: "DOC_SUFFIX_CHECK", message: `${suffixChecks.size} part number(s) end in a document suffix but their lines are not documents by name, quantity or unit, so they are kept as parts (BOM-069). Check each: ${[...suffixChecks.values()].map((u) => `${u.child}${u.childName ? " (" + u.childName + ")" : ""}, row ${u.row}`).join("; ")}.` });
  {   // BOM-070: manufacturer spellings, "or equivalent" part numbers, numbers and names
    const srcs = parsed.usages.flatMap((u) => [...(u.ownSrc ? [u.ownSrc] : []), ...u.alternates]);
    let equivalents = 0;
    for (const s of srcs) { const x = bomMpnText(s.mpn); if (x.equivalent) { s.mpn = x.mpn; s.equivalent = true; equivalents++; } }
    const spell = bomMfrSpellings(srcs.map((s) => s.mfr)), changed: string[] = [];
    for (const s of srcs) { const k = bomMfrKey(s.mfr), sp = k ? spell.get(k) : undefined; if (sp && s.mfr.trim() !== sp.use) s.mfr = sp.use; }
    for (const sp of [...spell.values()].sort((a, b) => (a.use < b.use ? -1 : 1))) if (sp.others.length) changed.push(`${JSON.stringify(sp.use)} (also written ${sp.others.map(([n, c]) => `${JSON.stringify(n)} ${c}`).join(", ")})`);
    if (changed.length) findings.push({ level: "info", code: "MFR_SPELLING", message: `${changed.length} manufacturer name(s) were written more than one way; the spelling used most is written (BOM-070): ${changed.join("; ")}.` });
    const std = parsed.std ?? { numbers: 0, names: 0 };
    if (std.numbers || std.names || equivalents) findings.push({ level: "info", code: "STANDARD_VALUES", message: `Read as standard values (BOM-070): ${std.numbers} number(s) with thousands separators, ${std.names} name(s) with extra spaces, ${equivalents} manufacturer part number(s) ending in "or equivalent" (written without the phrase; the note says an equivalent is accepted).` });
  }
  // BOM-045: in a flat BOM a line repeated once per child revision has one active pin, the row in effect (a From and no To); it is moved first, so it is the row the structure keeps
  let pinSeveral = 0, pinNone = 0, revPending = 0;
  if (parsed.layout === "flat") {
    const groups = new Map<string, number[]>();
    parsed.usages.forEach((u, i) => { if (!u.line) return; const k = [u.parent, u.parentRev, u.line, u.child].join("\0"); (groups.get(k) ?? groups.set(k, []).get(k)!).push(i); });
    const order = parsed.usages.map((_, i) => i as number);
    for (const ix of groups.values()) {
      if (ix.length < 2) continue;
      const rows = ix.map((i) => parsed.usages[i]!); if (new Set(rows.map((u) => u.childRev)).size < 2) continue;
      const byRev = (a: Usage, b: Usage): number => bomRevCompare(a.childRev, b.childRev);
      const open = rows.filter((u) => u.from && !u.to), dated = rows.some((u) => u.from || u.to);
      const pick = open.length ? open.slice().sort(byRev).pop()! : rows.slice().sort(byRev).pop()!, pi = ix[rows.indexOf(pick)]!;
      if (open.length > 1) pinSeveral++; else if (!open.length && dated) pinNone++;
      if (rows.some((u) => !u.from && !u.to && bomRevCompare(u.childRev, pick.childRev) > 0)) revPending++;
      order[pi] = ix[0]! - 0.5;
    }
    const sorted = parsed.usages.map((u, i) => [order[i]!, i, u] as const).sort((a, b) => a[0] - b[0] || a[1] - b[1]).map((x) => x[2]);
    sorted.forEach((u, i) => { parsed.usages[i] = u; });   // no spread: a flat export can have far more rows than a call can take
  }
  if (pinSeveral) findings.push({ level: "warn", code: "PIN_SEVERAL_OPEN", message: `${pinSeveral} line(s) have more than one child revision in effect (a From and no To); the highest revision in effect is the pin (BOM-045). The others are listed in the note as the line's revision history.` });
  if (pinNone) findings.push({ level: "warn", code: "PIN_NONE_OPEN", message: `${pinNone} line(s) have no child revision in effect; the highest revision is the pin (BOM-045).` });
  if (revPending) findings.push({ level: "info", code: "REV_PENDING", message: `${revPending} line(s) list a child revision above the pin that has no dates, so it is not yet in effect; it keeps its revision note and is not the pin (BOM-045).` });
  const blocking = findings.some((f) => f.level === "error");
  const empty = { layout: parsed.layout, rows: parsed.usages.length, parts: 0, usages: 0, drawings: 0, alternates: 0, skippedParts: 0, existing: 0, conflicts: 0, eaMatched: 0, bomOnly: 0 };
  if (blocking || !parsed.usages.length) { if (!blocking) findings.push({ level: "error", code: "BOM_EMPTY", message: "The sheet has a header but no usable lines." }); for(const a of rowAudit) if(a.disposition==="review"||a.disposition==="alternate"||a.disposition==="root"){a.disposition="held";a.reason="Import blocked: "+a.reason;} evidence(); return { rowAudit, status: "FAILED", files: [], findings, problems: findings.filter((f) => f.level === "error").map((f) => f.message), summary: empty }; }

  // observations per part number
  type Obs = { rev: string; name: string; source: string; category: string; type?: string; state: string; drawingLocation: string };
  const asParent = new Map<string, Map<string, Obs>>(), asChild = new Map<string, Map<string, Obs>>();
  // BOM-037: one part number at one revision that is named two ways on the same side (as a child, or as a parent) keeps the first name and says so.
  // A difference of case or spacing only is not a conflict. The key is side, part number and revision.
  const nameKey = (s: string): string => s.toLowerCase().replace(/\s+/g, " ").trim();
  const nameSeen = new Map<string, { side: string; pn: string; rev: string; first: string; firstRow: number | null; others: Map<string, number> }>();
  const put = (m: Map<string, Map<string, Obs>>, pn: string, rev: string, ob: Obs, side: string, row: number | null): void => {
    const r = m.get(pn) ?? m.set(pn, new Map()).get(pn)!; const cur = r.get(rev), k0 = `${side}\0${pn}\0${rev}`;
    if (!cur) { r.set(rev, ob); if (ob.name) nameSeen.set(k0, { side, pn, rev, first: ob.name, firstRow: row, others: new Map() }); return; }
    if (ob.name) { const seen = nameSeen.get(k0); if (!seen) nameSeen.set(k0, { side, pn, rev, first: ob.name, firstRow: row, others: new Map() }); else if (nameKey(seen.first) !== nameKey(ob.name)) seen.others.set(ob.name, (seen.others.get(ob.name) ?? 0) + 1); }
    for (const k of Object.keys(ob) as Array<keyof Obs>) if (!cur[k] && ob[k]) cur[k] = ob[k];
  };
  for (const p of parsed.parents) put(asParent, p.pn, p.rev, { rev: p.rev, name: p.name, source: p.source, category: p.category, state: p.state, drawingLocation: p.drawingLocation }, "parent", null);
  for (const u of parsed.usages) put(asChild, u.child, u.childRev, { rev: u.childRev, name: u.childName, source: u.childSource, category: u.childCategory, type: u.childType ?? "", state: u.childState, drawingLocation: u.drawingLocation }, "child", u.row);
  const nameConflicts = [...nameSeen.values()].filter((x) => x.others.size).sort((a, b) => (a.pn < b.pn ? -1 : a.pn > b.pn ? 1 : a.rev < b.rev ? -1 : a.rev > b.rev ? 1 : a.side < b.side ? -1 : 1));
  const allPns = new Set([...asParent.keys(), ...asChild.keys()]);

  // Revision authority: an explicit CURRENT lifecycle designation outranks revision order. If multiple revisions have no unique CURRENT marker, do not classify any pin as known historical.
  const latest = new Map<string, Obs>(), undetermined = new Set<string>(), revsSeen = new Map<string, string[]>(), protoOnly = new Set<string>();
  const revisionAuthority = new Set<string>();
  for (const pn of [...allPns].sort()) {
    const pr = asParent.get(pn), cr = asChild.get(pn);
    const revs = (pr ? [...pr.keys()] : cr ? [...cr.keys()] : []).sort(bomRevCompare);
    const observed = new Map([...(cr ?? new Map<string, Obs>()), ...(pr ?? new Map<string, Obs>())]);
    const designated = [...observed.values()].filter((v) => /^current$/i.test(v.state.trim())).map((v) => v.rev);
    const uniqueDesignated = [...new Set(designated)];
    const top = uniqueDesignated.length === 1 ? uniqueDesignated[0]! : revs[revs.length - 1]!;
    if (uniqueDesignated.length <= 1) revisionAuthority.add(pn);   // D-0098: the latest revision (CURRENT if one is marked, else by BOM-018 order) is always the one the property shows; only two CURRENT marks leave it open
    if (uniqueDesignated.length > 1) findings.push({ level: "warn", code: "REV_CURRENT_CONFLICT", message: `${pn}: multiple revisions explicitly designated CURRENT; no revision-pin conflicts suppressed.` });
    else if (!uniqueDesignated.length && observed.size > 1) findings.push({ level: "warn", code: "REV_CURRENT_UNKNOWN", message: `${pn}: multiple revisions without an explicit CURRENT designation; ordering is provisional and pinned-revision differences require review.` });
    const base = (pr ?? cr)!.get(top)!, name = base.name || cr?.get(top)?.name || pr?.get(top)?.name || "";
    latest.set(pn, { ...base, name, source: base.source || cr?.get(top)?.source || "", category: base.category || cr?.get(top)?.category || "", type: base.type || cr?.get(top)?.type || "", state: "" });
    const all = [...new Set([...(pr?.keys() ?? []), ...(cr?.keys() ?? [])])].sort(bomRevCompare);
    if (all.length > 1) revsSeen.set(pn, all);
    { const bad = bomRevSchemeProblems(all.filter((x) => !/^-0(?:\d\d)?$/.test(x) && !x.startsWith(BOM_PROTO_CL1))); if (bad.length) findings.push({ level: "warn", code: "REV_SCHEME", message: `${pn}: revisions ${all.map((x) => JSON.stringify(x)).join(", ")} do not follow the revision scheme (BOM-018): ${bad.join("; ")}.` }); }
    if (revs.length > 1) findings.push({ level: "info", code: "REV_SELECTION", message: `${pn}: revisions ${revs.map((x) => JSON.stringify(x)).join(", ")}; ${JSON.stringify(top)} selected ${uniqueDesignated.length === 1 ? "from explicit CURRENT source designation" : "provisionally by ordering (not verified current)"}.` });
  }
  {   // D-0172: -0 is not a revision (BOM-073); Z99 is a migrated part, other Z revisions are checked (BOM-018); labels that differ only by a leading "-" (BOM-070); prototypes (BOM-064)
    const labelCl1 = new Map<string, Map<string, string>>();
    const note = (pn: string, label: string, cl1: string | undefined): void => { if (!pn || !label.trim()) return; const m2 = labelCl1.get(pn) ?? labelCl1.set(pn, new Map()).get(pn)!; if (!m2.has(label)) m2.set(label, cl1Of(cl1, label)); };
    for (const p of parsed.parents) note(p.pn, p.rev, p.cl1);
    for (const u of parsed.usages) { note(u.parent, u.parentRev, u.parentCl1); note(u.child, u.childRev, u.childCl1); }
    const dash0: string[] = [], dash0Other: string[] = [], zCheck: string[] = [], labelVar: string[] = [];
    for (const [pn, labs] of [...labelCl1].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
      const cl1s = new Set(labs.values()), all = [...labs.keys()].sort(bomRevCompare);
      if (cl1s.has(BOM_DASH0_CL1)) { dash0.push(pn); const other = all.filter((x) => labs.get(x) !== BOM_DASH0_CL1); if (other.length) dash0Other.push(`${pn} (-0 as ${all.filter((x) => labs.get(x) === BOM_DASH0_CL1).map((x) => JSON.stringify(x)).join(", ")}; also ${other.map((x) => JSON.stringify(x)).join(", ")})`); }
      const z = all.filter((x) => labs.get(x) === "Z" && x !== "Z99");
      if (z.length) zCheck.push(`${pn}: ${z.map((x) => JSON.stringify(x)).join(", ")}${all.length > z.length ? `; other revisions ${all.filter((x) => !z.includes(x)).map((x) => JSON.stringify(x)).join(", ")}` : ""}`);
      for (const a of all) if (a.startsWith("-") && labs.has(a.slice(1))) labelVar.push(`${pn}: ${JSON.stringify(a)} and ${JSON.stringify(a.slice(1))}`);
      if (cl1s.size && [...cl1s].every((c) => c === BOM_PROTO_CL1)) protoOnly.add(pn);
    }
    if (dash0.length) findings.push({ level: "info", code: "REV_DASH0", message: `${dash0.length} part number(s) are at CL1 -0, which is not a revision (BOM-073): no revision note, and a usage pins the part number only. ${dash0Other.length} of them also have another revision${dash0Other.length ? ": " + dash0Other.join("; ") : ""}.` });
    if (zCheck.length) findings.push({ level: "warn", code: "REV_Z_CHECK", message: `${zCheck.length} part number(s) have a Z revision other than Z99 (Z99 marks a part migrated from the previous system); check them for errors (BOM-018): ${zCheck.join("; ")}.` });
    if (labelVar.length) findings.push({ level: "warn", code: "REV_LABEL_VARIANT", message: `${labelVar.length} part number(s) have two revision labels that differ only by a leading "-"; both are kept as exported (BOM-010, BOM-070). Check which is right: ${labelVar.join("; ")}.` });
  }
  // A part number a redline struck out and replaced is named by the BOM, so it gets a note too (BOM-022); without one the supersedes dependency would point at nothing.
  const stubs = new Map<string, string[]>();
  for (const u of parsed.usages) if (u.prevChild && u.prevChild !== u.child && !allPns.has(u.prevChild)) (stubs.get(u.prevChild) ?? stubs.set(u.prevChild, []).get(u.prevChild)!).push(u.child);
  for (const pn of [...stubs.keys()].sort()) { allPns.add(pn); latest.set(pn, { rev: "", name: "", source: "", category: "", state: "", drawingLocation: "" }); }
  const drawingPns = new Set(parsed.usages.filter(bomIsDrawing).map((u) => u.child));
  const docTypeOf = new Map<string, string>(); for (const u of parsed.usages) if (u.docType && !docTypeOf.has(u.child)) docTypeOf.set(u.child, u.docType);   // BOM-069
  // Resolve physical identities from governed frontmatter and the scoped EA
  // source section; never choose the last duplicate or a matching body example.
  const existingBy = new Map<string, { id: string; base: string; text: string; path: string; uid: string }>();
  const existingRev = new Map<string, { id: string; base: string; path: string; uid: string }>(), existingRevText = new Map<string, string>();
  const seenPN = new Map<string,string>(), observedFiles = new Map([...(o.existing?.files ?? []), ...o.pending]);
  const identityIssues: string[] = [];
  for (const [p,t] of observedFiles) {
    if (!/\.md$/i.test(p) || p.startsWith("99_System/")) continue;
    const r = MDSE.noteIdentity(t);
    if (!r) continue;
    let pn = r.partNumber, cl1 = r.revision;
    if (r.kind === "model") {
      const n = MDSE.parse(t);
      if (n.meta.type !== "Document" || n.meta.eaType !== "BOM") continue;
      const source = n.h2.find((h: [number,string]) => h[1] === MDSE.SOURCE_HEADING);
      const next = source && n.h2.find((h: [number,string]) => h[0] > source[0]);
      pn = n.meta.partNumber || (source && /^- BOM Part Number: (.+)$/m.exec(n.text.slice(source[0],next?.[0]))?.[1]?.trim()) || "";
      if (!pn) continue;
      cl1 = "";
    }
    const key = pn + "\0" + cl1;
    if (r.ambiguous || seenPN.has(key)) {
      identityIssues.push("Ambiguous or duplicate BOM identity at " + p + (seenPN.has(key) ? " and " + seenPN.get(key) : ""));
      continue;
    }
    seenPN.set(key,p);
    const entry = {id:r.modelId,base:p.split("/").pop()!.replace(/\.md$/i,""),text:t,path:p,uid:r.uid};
    if (cl1) { existingRev.set(key,entry); existingRevText.set(key,t); }
    else existingBy.set(pn,entry);
  }
  if (identityIssues.length) {
    for (const message of identityIssues) findings.push({level:"error",code:"BOM_IDENTITY_CONFLICT",message});
    for (const a of rowAudit) if (a.disposition === "review" || a.disposition === "alternate" || a.disposition === "root") { a.disposition="held"; a.reason="Existing BOM identity conflict"; }
    evidence(); return {rowAudit,status:"FAILED",files:[],findings,problems:identityIssues,summary:empty};
  }
  // BOM-037, reported after the vault is read: a part number that already has a note is left as it is (BOM-026) and raises nothing here, except in an update scan.
  for (const s of nameConflicts) {
    if (!o.update && existingBy.has(s.pn)) continue;
    findings.push({ level: "warn", code: "NAME_CONFLICT", message: `${s.pn} revision ${JSON.stringify(s.rev)} is named ${JSON.stringify(s.first)}${s.firstRow ? ` (row ${s.firstRow})` : ""} and also ${[...s.others].map(([n, c]) => `${JSON.stringify(n)} (${c} more row${c === 1 ? "" : "s"})`).join(", ")} as a ${s.side}; the first name was used. Review which is right.` });
  }
  const childObservations = new Map<string, Usage[]>();
  for (const u of parsed.usages) (childObservations.get(u.child) ?? childObservations.set(u.child, []).get(u.child)!).push(u);
  const otherPins = new Map<Usage, Array<{ rev: string; row: number; from: string; to: string }>>(); let sameRows = 0, revRows = 0, refRows = 0;   // D-0098; dates since D-0172
  const earlierOf = new Map<string, Usage[]>();   // D-0056 (BOM-038): lines of an assembly at a revision older than its latest
  // usages that can be written: parent and child both determined, no duplicate (parent, line)
  const okUsage: Usage[] = [], seenLine = new Set<string>(), firstOf = new Map<string, Usage>(), existingUsages = new Map<string, Usage[]>(), otherRev = new Set<string>(), dupes = new Map<string, Array<{ kept: Usage; other: Usage; diff: string }>>(); let alternates = 0;
  for (const u of parsed.usages) {
    if (undetermined.has(u.parent) || (undetermined.has(u.child) && !bomIsDrawing(u))) { disposition(u,"held","Parent or child revision cannot be determined"); continue; }
    const lp = latest.get(u.parent)!;
    if (!revMode && lp.rev !== u.parentRev) { disposition(u,"historical-structure","Earlier parent revision; source history, not current structure"); (earlierOf.get(u.parent) ?? earlierOf.set(u.parent, []).get(u.parent)!).push(u); continue; }   // D-0056: kept in the note body, never dropped without a decision
    const k = u.parent + "\0" + (revMode ? u.parentRev + "\0" : "") + u.line;
    const exP = existingBy.get(u.parent);
    if (exP && !o.update && revMode) {disposition(u,"existing-review","Existing master preserved; use reconciliation scan");continue;}   // BOM-026: a part number already in the vault is left as it is
    if (exP && !o.update) { disposition(u,"existing-review","Existing master preserved; use reconciliation scan");  // BOM-026: an assembly already in the vault is not re-read line by line; only its lines are kept to say where this file disagrees
      const vr = /attribute revision = (?:"([^"]*)"|([^;]+));/.exec(exP.text), vaultRev = vr ? (vr[1] ?? vr[2] ?? "").trim() : "";
      if (vaultRev !== lp.rev) { otherRev.add(u.parent); continue; }
      if (!bomIsDrawing(u) && !(u.line && seenLine.has(k))) { seenLine.add(k); (existingUsages.get(u.parent) ?? existingUsages.set(u.parent, []).get(u.parent)!).push(u); }
      continue;
    }
    if (u.line && seenLine.has(k)) {
      const first = firstOf.get(k)!, ds = bomUsageDiffs(first, u, false);
      if (!ds.length) { disposition(u,"duplicate","Repeated structure values; other source facts may still contribute",{relatedRow:first.row}); sameRows++; continue; }                                            // D-0098: an exact repeat is dropped and counted, whatever its dates
      // D-0206: one line listed on several rows only to carry more reference designators (C2 on one row, C3 on the next) is one line
      if (ds.every(([n]) => n === "reference designator")) { const have = first.refDes.split(/[,\s]+/).filter(Boolean); for (const r of u.refDes.split(/[,\s]+/).filter(Boolean)) if (!have.includes(r)) have.push(r); first.refDes = have.join(", "); disposition(u,"duplicate","Reference designators continued on another row; merged into the line",{relatedRow:first.row}); refRows++; continue; }
      if (ds.every(([n]) => n === "child revision" || n === "reference designator") && ds.some(([n]) => n === "child revision")) { disposition(u,"revision-history","Alternate child revision; not selected structure pin",{relatedRow:first.row}); (otherPins.get(first) ?? otherPins.set(first, []).get(first)!).push({ rev: u.childRev, row: u.row, from: u.from, to: u.to }); revRows++; continue; }   // D-0098, D-0172 (BOM-024): the same child at another revision, with its dates, is revision history, not a conflict
      disposition(u,"held","Conflicting duplicate line; review retained row",{relatedRow:first.row});
      const diff = bomUsageDiff(first, u, withDates);
      (dupes.get(u.parent) ?? dupes.set(u.parent, []).get(u.parent)!).push({ kept: first, other: u, diff });
      findings.push({ level: "warn", code: "DUP_LINE", message: `Row ${u.row}: parent ${u.parent} line ${u.line} appears again in the same BOM with a different part or quantity (${diff}); the first (row ${first.row}) was kept and the other flagged in the note (D-0047, D-0206).` });
      continue;
    }
    seenLine.add(k); firstOf.set(k, u); okUsage.push(u); alternates += u.alternates.length + u.altParts.length;
    if (!u.line) findings.push({ level: "warn", code: "NO_LINE", message: `Row ${u.row}: no line number for ${u.child} under ${u.parent}; the usage cannot be identified by line (BOM-008).` });
  }

  if (sameRows) findings.push({ level: "info", code: "DUP_LINE_IDENTICAL", message: `${sameRows} repeated line${sameRows === 1 ? "" : "s"} identical to one already read (child, revision, quantity, unit, reference designator) ${sameRows === 1 ? "was" : "were"} dropped (D-0098).` });
  if (refRows) findings.push({ level: "info", code: "DUP_LINE_REFDES", message: `${refRows} repeated line${refRows === 1 ? "" : "s"} differed only in reference designators; they were merged into one line (D-0206).` });
  if (revRows) findings.push({ level: "info", code: "DUP_LINE_REVISIONS", message: `${revRows} repeated line${revRows === 1 ? "" : "s"} differed only in the child's revision. They are not conflicts: the property takes the child's latest revision and the older ones are listed in the assembly note (D-0098).` });
  {   // D-0172 (BOM-064): no element in a production system should be a prototype
    const prod = okUsage.filter((u) => !bomIsDrawing(u) && cl1Of(u.childCl1, u.childRev) === BOM_PROTO_CL1 && (parsed.layout === "redline" || latest.get(u.parent)?.rev === u.parentRev));
    if (prod.length) findings.push({ level: "warn", code: "PROTO_IN_PRODUCTION", message: `${prod.length} production line(s) pin a prototype revision (CL1 #); no element in a production system should be a prototype (BOM-064): ${prod.map((u) => `${u.parent} ${JSON.stringify(u.parentRev)} line ${u.line || "?"}: ${u.child} ${JSON.stringify(u.childRev)}${protoOnly.has(u.child) ? " (no released revision)" : ""} (row ${u.row})`).join("; ")}.` });
    const onProd = new Set(prod.map((u) => u.child));
    if (protoOnly.size) findings.push({ level: "warn", code: "PROTO_ONLY", message: `${protoOnly.size} part number(s) have no revision other than prototypes, so they may be poorly documented (BOM-064)${onProd.size ? `; ${[...protoOnly].filter((p) => onProd.has(p)).length} of them are on a production line` : ""}: ${[...protoOnly].sort().join(", ")}.` });
  }
  // identity: ids continue after the highest in the vault and in the pending EA files; uids avoid every uid there
  const { highest, uids: taken } = MDSE.identityInventory([...(o.existing?.files ?? []), ...o.pending]) as {highest: Map<string, number>; uids: Set<string>};
  const partPns = [...latest.keys()].filter((pn) => !drawingPns.has(pn) || okUsage.some((u) => u.child === pn && !bomIsDrawing(u))).sort();
  const newParts = partPns.filter((pn) => !existingBy.has(pn)), newDrawings = [...drawingPns].filter((pn) => (o.update || !existingBy.has(pn)) && latest.has(pn)).sort();
  // NS-01 (draft): each ledger item joins the part number its name (less a CL1) names, and is totalled per part number. An item that names no part number in the BOMs read, and none in the vault, becomes a spare note of its own.
  const soldBy = new Map<string, SalesItem>(), salesOnly = new Map<string, SalesItem & { names: string[] }>(), partSet = new Set(partPns), inVaultAlready: string[] = [];
  const addSale = (a: SalesItem, it: SalesItem): void => { a.netUnits += it.netUnits; a.netRevenueUsd += it.netRevenueUsd; a.netUnitsUsd += it.netUnitsUsd; a.lines += it.lines; a.intercompanyLines += it.intercompanyLines; };
  if (o.sales) for (const it of o.sales.items.values()) {
    const keys = salesKeys(it.name), hit = keys.find((k) => partSet.has(k));
    if (hit) { addSale(soldBy.get(hit) ?? soldBy.set(hit, { name: hit, netUnits: 0, netRevenueUsd: 0, netUnitsUsd: 0, lines: 0, intercompanyLines: 0 }).get(hit)!, it); continue; }
    const pn = keys[keys.length - 1]!;
    if (keys.some((k) => existingBy.has(k))) { inVaultAlready.push(it.name); continue; }
    const a = salesOnly.get(pn) ?? salesOnly.set(pn, { name: pn, netUnits: 0, netRevenueUsd: 0, netUnitsUsd: 0, lines: 0, intercompanyLines: 0, names: [] }).get(pn)!;
    addSale(a, it); a.names.push(it.name);
  }
  const salesNew = [...salesOnly.keys()].sort();
  if (salesNew.length) findings.push({ level: "info", code: "SALES_NO_BOM", message: `${salesNew.length} sold part number(s) are in no BOM read and not in the vault; each got a spare note flagged for review: ${salesNew.slice(0, 20).join(", ")}${salesNew.length > 20 ? ", ..." : ""}.` });
  if (inVaultAlready.length) findings.push({ level: "info", code: "SALES_IN_VAULT", message: `${inVaultAlready.length} sold item name(s) are in no BOM read but already have a note in the vault, which was left as it is (run the BOM update scan to refresh its sales values).` });
  // D-0137: revision notes the vault already has (found by the part number and CL1 they name) keep their id, path and uid; a CL1 the vault lacks gets a new note
  // D-0181: an explicit specification master does not acquire new revision notes.
  // Retain historical identities, and never use a later revision as a substitute.
  const specification = (pn: string): boolean => /^---\n[\s\S]*?\n---/.exec((existingBy.get(pn)?.text ?? "").replace(/\r\n/g,"\n"))?.[0].split("\n").some(line => /^controlMethod:\s*["']?specification["']?\s*$/.test(line)) ?? false;
  const revPns = (o.update ? partPns : newParts).filter(pn => !specification(pn));
  const revReq = revMode ? revPns.flatMap((pn) => (inventory.get(pn) ?? []).filter((r) => !existingRev.has(pn + "\0" + r.cl1)).map((r) => ({ key: "r:" + pn + "\0" + r.cl1, prefix: o.classes["Object"]!.prefix, created: "", guid: pn + " " + r.cl1 }))) : [];
  const idReq = [...newParts.map((pn) => ({ key: "p:" + pn, prefix: o.classes["Object"]!.prefix, created: "", guid: pn })), ...salesNew.map((pn) => ({ key: "p:" + pn, prefix: o.classes["Object"]!.prefix, created: "", guid: pn })), ...revReq, ...newDrawings.filter((pn) => !existingBy.has(pn)).map((pn) => ({ key: "d:" + pn, prefix: o.classes["Document"]!.prefix, created: "", guid: pn }))];
  const ids = allocateIds(pnEncoding ? idReq.filter(r => r.key.startsWith("d:")) : idReq, highest);
  if (pnEncoding) {
    if (!revMode) throw Error("PN storage qualification requires separate CL1 revision definitions");
    for (const r of idReq) if (r.key.startsWith("p:")) ids.set(r.key, MDSE.partStorageId(r.key.slice(2)));
    else if (r.key.startsWith("r:")) { const [pn,cl1] = r.key.slice(2).split("\0"); ids.set(r.key, MDSE.partStorageId(pn!,cl1!)); }
  }
  const uids = allocateUids(idReq.map((r) => ({ key: r.key, created: "", guid: r.guid, author: "" })), { authorMap: {}, fallbackCode: o.authorCode, unmappedNames: [""] }, taken, bomStampOf(o.runDate));
  const names = new NameRegistry([...(o.existing?.allPaths ?? []), ...(o.existing?.files.keys() ?? []), ...o.pending.map(([p]) => p)]);
  const dir = o.dir ?? "BOM";
  // D-0072: which parts have child lines and which are a child somewhere in the file, for the folder and for bomRole
  const childrenOf = new Map<string, number>(), parentOf = new Set<string>();
  for (const u of okUsage) { childrenOf.set(u.parent, (childrenOf.get(u.parent) ?? 0) + 1); parentOf.add(u.child); }
  // Source classification must include valid physical observations across revisions,
  // including a parent whose existing definition is preserved rather than generated.
  // Document references are not physical child structure.
  const physicalChildren=new Set<string>(), physicalParents=new Set<string>();
  for(const u of parsed.usages) if(!bomIsDrawing(u)&&!undetermined.has(u.parent)&&!undetermined.has(u.child)){
    physicalChildren.add(u.parent);physicalParents.add(u.child);
  }
  const salesIn = (pn: string, l: { name: string }): { sold: boolean; inBom: boolean; hasParent: boolean; description: string } => ({ sold: (soldBy.get(pn)?.netUnits??0)>0, inBom: true, hasParent: physicalParents.has(pn), description: l.name });
  const productEvidence=(pn:string,l:{name:string}):boolean=>!!o.sales&&salesRoleOf(salesIn(pn,l),terms)==="product"&&(physicalChildren.has(pn)||/^\s*KIT\b/i.test(l.name));
  // D-0206: Product is decided by the product lines, not by sales evidence; only an assembly can be one
  const productLineOf=(pn:string,l:{name:string}):string|null=>physicalChildren.has(pn)?bomProductLine(l.name,productLines):null;
  const levelForPn=(pn:string,l:{name:string})=>bomLevelOf(bomRoleOf(physicalChildren.has(pn),physicalParents.has(pn)),!!productLineOf(pn,l));
  const topAssembly=(pn:string,l:{name:string}):boolean=>physicalChildren.has(pn)&&!physicalParents.has(pn)&&!productLineOf(pn,l);
  void productEvidence;   // sales evidence no longer sets the level (D-0206); salesRole is still written
  { const prods=partPns.filter(pn=>!!productLineOf(pn,latest.get(pn)!)), tops=partPns.filter(pn=>topAssembly(pn,latest.get(pn)!));
    if(prods.length||tops.length)findings.push({level:"info",code:"PRODUCT_LINES",message:`${prods.length} assembl${prods.length===1?"y":"ies"} start with a product line (${productLines.join(", ")}) and are Products; ${tops.length} top assembl${tops.length===1?"y is":"ies are"} no product and go in BOM/Parts/Assembly (D-0206).`}); }
  // NS-01 (draft): the product family of a sold top-level part comes first, even over a category the BOM file names (the owner's own BOM calls the shipped product "Product Shipped"); then BOM-062, then the words of the description (BOM-041)
  const categoryFromWords = new Set<string>();
  /** D-0208: the part's type (its folder): the file's Type column, else the type of its subtype, else the description words. */
  const typeForPn = (pn: string, l: { name: string; category?: string; type?: string }): string => {
    if (l.type) return bomFolderName(l.type);
    const sub = catForPn(pn, l);
    return (sub ? bomTypeOfCategory(sub, catRules) : "") || bomClassify(l.name, catRules).type;
  };
  const folderForPn = (pn: string, l: { name: string; category?: string; type?: string }): string => productLineOf(pn, l) ?? (topAssembly(pn, l) ? "" : (typeForPn(pn, l) || (catRules.some((r) => r.type) ? NO_CATEGORY : catForPn(pn, l))));   // a vault table without types keeps the subtype folder
  const catForPn = (pn: string, l: { name: string; category?: string }): string => productLineOf(pn, l) ?? (topAssembly(pn, l) ? "" : null) ?? (o.sales ? salesCategoryOf(salesIn(pn, l), terms) : null) ?? bomNamedCategory(l.category ?? "", catRules, seenCat) ?? (categoryFromWords.add(pn), catOf(l.name));
  const symbolFor = (id: string, pn: string, uid: string, cl1 = "", doc = false, text = ""): string => {
    if (text) {
      const stored = MDSE.parse(text).meta.primarySymbol;
      if (stored) {
        if (!/^\w+::\w+$/.test(stored) || !MDSE.qualifiedNames(MDSE.extractSysml(text) ?? "").has(stored)) throw Error("Existing BOM note has an unsupported primary symbol: " + id);
        return stored;
      }
      if (id.startsWith("PN:")) throw Error("PN-identified BOM note is missing its native symbol");
    }
    const pkg = id.startsWith("PN:") ? MDSE.partNativePackage(uid) : id.replace("-", "_");
    const def = doc ? "D_" + pn.replace(/[^A-Za-z0-9]/g, "_") : cl1 ? bomRevDefOf(pn,cl1) : "P_" + pn.replace(/[^A-Za-z0-9]/g, "_");
    return pkg + "::" + def;
  };
  const info = new Map<string, { id: string; base: string; path: string; fresh: boolean; symbol: string }>();
  for (const pn of [...partPns, ...newDrawings.filter((x) => !partPns.includes(x))]) {
    const ex = existingBy.get(pn);
    if (ex) { info.set(pn, { id: ex.id, base: ex.base, path: ex.path, fresh: !!o.update, symbol: symbolFor(ex.id,pn,ex.uid,"",!partPns.includes(pn),ex.text) }); continue; }
    const l = latest.get(pn)!, key = (drawingPns.has(pn) && !partPns.includes(pn) ? "d:" : "p:") + pn;
    const isD = key.startsWith("d:");
    const path = names.claim(isD ? (docTypeOf.get(pn) ?? "DWG") === "DWG" ? `${dir}/Drawings` : `${dir}/Documents/${docTypeOf.get(pn)}` : bomPartFolder(dir, levelForPn(pn,l), folderForPn(pn, l)), safeName(pn, pn), ".md");
    info.set(pn, { id: ids.get(key)!, base: path.split("/").pop()!.replace(/\.md$/i, ""), path, fresh: true, symbol: symbolFor(ids.get(key)!,pn,uids.get(key)!.uid,"",isD) });
  }

  // D-0127, D-0135: one note per CL1 revision a BOM names, in the folder of the part number's note
  const revInfo = new Map([...existingRev].map(([key,r]) => {
    const [pn,cl1] = key.split("\0");
    return [key, {...r, symbol: symbolFor(r.id,pn!,r.uid,cl1,false,existingRevText.get(key))}] as const;
  }));
  if (revMode) for (const pn of revPns) for (const r of inventory.get(pn) ?? []) {
    const had = existingRev.get(pn + "\0" + r.cl1); if (had) continue;
    const key = "r:" + pn + "\0" + r.cl1, pnPath = info.get(pn)!.path, path = names.claim(pnPath.slice(0, pnPath.lastIndexOf("/")), safeName(bomRevNoteName(pn, r.cl1), bomRevNoteName(pn, r.cl1)), ".md");
    revInfo.set(pn + "\0" + r.cl1, { id: ids.get(key)!, base: path.split("/").pop()!.replace(/\.md$/i, ""), path, uid: uids.get(key)!.uid, symbol: symbolFor(ids.get(key)!,pn,uids.get(key)!.uid,r.cl1) });
  }
  const keptDates = (parent: string, line: string, text?: string): { from: string; to: string } => {
    const t = text ?? existingBy.get(parent)?.text ?? ""; if (!line || !t) return { from: "", to: "" };
    for (const m of t.matchAll(/^ {8}part \w+ : [^\n]*\{\n([\s\S]*?)\n {8}\}/gm)) {
      const b = m[1]!, ln = /attribute line = "?([^";\n]*)"?;/.exec(b)?.[1];
      if (ln === line) return { from: /attribute effectiveFrom = "([^"]*)";/.exec(b)?.[1] ?? "", to: /attribute effectiveTo = "([^"]*)";/.exec(b)?.[1] ?? "" };
    }
    return { from: "", to: "" };
  };
  // children per parent, usage names, conflicts, older-revision users
  const link = `\`${o.sourceName}\``, files: OutFile[] = [];
  const revisionReview: Array<{ parent: string; line: string; child: string; pinned: string; selected: string; row: number }> = [];
  const byParent = new Map<string, Usage[]>(); for (const u of okUsage) (byParent.get(u.parent) ?? byParent.set(u.parent, []).get(u.parent)!).push(u);
  // A part number that an earlier BOM already put in the vault is kept as it is; say so when this file does not agree with it (same part number and revision, different lines).
  for (const pn of partPns) {
    const ex = existingBy.get(pn), kids = existingUsages.get(pn); if (o.update || !ex || !kids?.length) continue;
    const old = bomLinesOfNote(ex.text), diffs: string[] = [];
    for (const u of kids) { if (bomIsDrawing(u)) continue; const was = old.get(u.line); const now = bomUsageSig(u); if (was === undefined) diffs.push(`line ${u.line || "?"} (${u.child}) is new`); else if (was !== now) diffs.push(`line ${u.line} (${u.child}): ${was.replace("|", " pinned, qty ")} in the vault, ${now.replace("|", " pinned, qty ")} here`); }
    if (diffs.length) findings.push({ level: "warn", code: "EXISTING_DIFFERS", message: `${pn} is already in the vault from an earlier BOM and was left as it is, but this file disagrees on ${diffs.length} line(s): ${diffs.join("; ")}.${HINT_UPDATE}` });
  }
  const lineKey = (u: Usage): number => (bomIsNum(u.line) ? +u.line : 1e12);
  let conflicts = 0;
  for (const u of okUsage) { const l = latest.get(u.child); if (l && !bomIsDrawing(u) && l.rev !== u.childRev && !revisionAuthority.has(u.child)) conflicts++; }
  const replaces = new Map<string, Set<string>>();
  for (const u of okUsage) if (u.prevChild && u.prevChild !== u.child) (replaces.get(u.child) ?? replaces.set(u.child, new Set()).get(u.child)!).add(u.prevChild);
  // D-0056 (BOM-038): the lines of earlier revisions are data and are kept by default. Dropping them is a choice made at import and is counted.
  const earlierKeep = (o.earlierRevisions ?? "drop") === "keep";   // D-0107: the latest revision is what the vault holds; earlier revisions of an assembly are kept only when asked for
  const earlierRows = (pn: string): Usage[] => { const seen = new Set<string>(), out: Usage[] = []; for (const u of (earlierOf.get(pn) ?? []).slice().sort((a, b) => bomRevCompare(b.parentRev, a.parentRev) || lineKey(a) - lineKey(b) || a.row - b.row)) { const k = [u.parentRev, u.line, u.child, u.childRev, u.amount, u.unit, u.refDes, u.from, u.to].join("\0"); if (!seen.has(k)) { seen.add(k); out.push(u); } } return out; };
  const earlierText = (pn: string): string[] => earlierRows(pn).map((u) => `- Revision ${JSON.stringify(u.parentRev)}, line ${u.line || "?"}: ${u.child}${u.childName ? " (" + u.childName + ")" : ""}${u.childRev ? " at revision " + JSON.stringify(u.childRev) : ""}${u.amount ? ", quantity " + u.amount + (u.unit ? " " + u.unit : "") : ""}${u.refDes ? ", reference " + u.refDes : ""}${u.from ? ", from " + u.from : ""}${u.to ? ", to " + u.to : ""} (row ${u.row})`);
  for (const pn of [...earlierOf.keys()].sort()) {
    const n = earlierRows(pn).length, revs = [...new Set(earlierRows(pn).map((u) => u.parentRev))].map((r) => JSON.stringify(r)).join(", "), ex = existingBy.has(pn) && !o.update;
    if (!n) continue;
    if (!earlierKeep) findings.push({ level: "warn", code: "EARLIER_REV_DROPPED", message: `${pn}: ${n} line(s) of earlier revision(s) ${revs} were skipped, as chosen for this import.` });
    else if (ex) findings.push({ level: "warn", code: "EARLIER_REV_NOT_ADDED", message: `${pn}: the file has ${n} line(s) of earlier revision(s) ${revs}, but the note is already in the vault and was left as it is (BOM-026), so they were not added. Nothing was dropped from the file: \"Update an existing vault from a BOM\" lists them as an addition to the note body.` });
    else findings.push({ level: "info", code: "EARLIER_REV_KEPT", message: `${pn}: ${n} line(s) of earlier revision(s) ${revs} are kept in the note under "Earlier revisions of this assembly" (D-0056).` });
  }
  let usageCount = 0, drawingCount = 0;
  // ---- D-0172: revision marks (BOM-071), ECO per part (BOM-072), "or equivalent" (BOM-070), and the line writer shared by revision notes and by a -0 assembly's part number note (BOM-073)
  const MARKS_NOTE = "BOM Revision Marks";
  const hasRevNote = (pn: string, cl1: string): boolean => revMode && !!cl1 && cl1 !== BOM_DASH0_CL1 && revInfo.has(pn + "\0" + cl1);
  /** marks and ECO numbers belong to the revision note of (pn, CL1); those no revision note takes go to the part number's note (cl1 "") */
  const atNote = (pn: string, cl1: string, x: { pn: string; cl1: string }): boolean => x.pn === pn && (hasRevNote(pn, x.cl1) ? x.cl1 === cl1 : cl1 === "");
  type MarkObs = { pn: string; cl1: string; rev: string; mark: string; row: number };
  type EcoObs = { pn: string; cl1: string; eco: string[]; dlText: string; row: number };
  const marks: MarkObs[] = [], ecos: EcoObs[] = [];
  for (const p of parsed.parents) { const c = cl1Of(p.cl1, p.rev); if (p.mark) marks.push({ pn: p.pn, cl1: c, rev: p.rev, mark: p.mark, row: p.row ?? 0 }); if (p.eco?.length) ecos.push({ pn: p.pn, cl1: c, eco: p.eco, dlText: p.dlText ?? "", row: p.row ?? 0 }); }
  for (const u of parsed.usages) { const c = cl1Of(u.childCl1, u.childRev); if (u.mark) marks.push({ pn: u.child, cl1: c, rev: u.childRev, mark: u.mark, row: u.row }); if (u.eco?.length) ecos.push({ pn: u.child, cl1: c, eco: u.eco, dlText: u.dlText ?? "", row: u.row }); }
  const marksAt = (pn: string, cl1: string): MarkObs[] => marks.filter((x) => atNote(pn, cl1, x));
  const ecoAt = (pn: string, cl1: string): string[] => [...new Set(ecos.filter((x) => atNote(pn, cl1, x)).flatMap((x) => x.eco))];
  const ecoSource = (pn: string, cl1: string): string[] => [...new Set(ecos.filter((x) => atNote(pn, cl1, x) && x.dlText).map((x) => `- Drawing Location (row ${x.row}): ${x.dlText}`))];
  const equivSource = (srcs: Src[]): string[] => srcs.filter((s) => s.equivalent).map((s) => `- An equivalent is accepted for ${[s.mfr, s.mpn].filter(Boolean).join(" ")} (the BOM says "or equivalent").`);
  const linesOf = (pn: string, label: string): Usage[] => (byParent.get(pn) ?? []).filter((u) => u.parentRev === label).sort((a, b) => lineKey(a) - lineKey(b) || a.row - b.row);
  const pinnedSym = (u: Usage): string => { const cl = cl1Of(u.childCl1, u.childRev), rv = u.childRev ? revInfo.get(u.child + "\0" + cl) : undefined, ci = info.get(u.child); return rv ? rv.symbol : ci ? ci.symbol : "P_" + u.child.replace(/[^A-Za-z0-9]/g, "_"); };   // BOM-056
  const dateText = (f: string, tt: string): string => (f || tt ? ` (${[f ? "from " + f : "", tt ? "to " + tt : ""].filter(Boolean).join(" ")})` : "");
  const revLine = (u: Usage, scope: IdentScope, decl: string[], src: string[], hist: string[]): void => {
    disposition(u,bomIsDrawing(u)?"generated-document":"generated-part","Structure generated; not yet applied");
    if (bomIsDrawing(u)) { drawingCount++; const dn = info.get(u.child); if (dn) { const name=scope.take(bomIdent(u.childName,u.child)); rowAudit[u.row-1]!.memberName=name; decl.push(`        ref item ${name} : ${dn.symbol};`); } else disposition(u,"held","Document definition is unresolved"); return; }
    usageCount++;
    const name = scope.take(bomIdent(u.childName, u.child)), discrete = BOM_DISCRETE.has(u.unit.toLowerCase()) && /^\d+$/.test(u.amount) && +u.amount > 0, props: string[] = [];
    rowAudit[u.row-1]!.memberName=name;
    if (u.line) props.push(bomAttr("line", u.line)); props.push(bomAttr("childRevision", u.childRev));
    const pinCl1 = cl1Of(u.childCl1, u.childRev);
    if (specification(u.child) && pinCl1 && pinCl1 !== BOM_DASH0_CL1 && !hasRevNote(u.child, pinCl1)) {
      const recorded = (existingBy.get(u.child)?.text ?? "").split("\n").some(line => line.startsWith("Specification revision " + JSON.stringify(u.childRev) + ":"));
      if (!recorded) findings.push({level:"warn",code:"SPEC_PIN_REVIEW",message:`Row ${u.row}: ${u.child} pin ${JSON.stringify(u.childRev)} has no historical revision note or previously recorded specification observation. Usage refers to the master with the source pin retained; review required.`});
    }
    if (!discrete && u.amount) { props.push(bomAttr("quantity", u.amount)); if (u.unit) props.push(bomAttr("unit", u.unit)); else if (!/^\d+$/.test(u.amount)) findings.push({ level: "warn", code: "QTY_NO_UNIT", message: `Row ${u.row}: quantity ${u.amount} for ${u.child} has no unit; none was assumed.` }); }
    if (!discrete && u.amount === "0") findings.push({ level: "warn", code: "QTY_ZERO", message: `Row ${u.row}: ${u.child} under ${u.parent} has quantity 0 and is not a document line.` });
    // D-0074 in revision notes too (D-0205): a redline has no effectivity columns, so the dates the vault's note holds for this line stay
    const rcl1 = cl1Of(u.parentCl1, u.parentRev), rtext = rcl1 && rcl1 !== BOM_DASH0_CL1 ? existingRevText.get(u.parent + "\0" + rcl1) ?? "" : undefined;
    const rkept = o.update && !withDates ? keptDates(u.parent, u.line, rtext) : parsed.layout === "redline" && o.update && !u.from && !u.to ? keptDates(u.parent, u.line, rtext) : { from: "", to: "" };
    const rFrom = withDates ? u.from || rkept.from : rkept.from, rTo = withDates ? u.to || rkept.to : rkept.to;
    if (u.refDes) props.push(bomAttr("refDes", u.refDes)); if (rFrom) props.push(bomAttr("effectiveFrom", rFrom)); if (rTo) props.push(bomAttr("effectiveTo", rTo));
    if (u.ssc) props.push(bomAttr("ssc", u.ssc)); if (u.notes) props.push(bomAttr("notes", u.notes));
    decl.push(`        part ${name} : ${pinnedSym(u)}${discrete && u.amount !== "1" ? ` [${u.amount}]` : ""} {`, ...props.map((x) => `            ${x}`), "        }");
    if (u.alternates.length || u.altParts.length) src.push(`- Alternates for line ${u.line || "?"} (${u.child}): ${[...u.alternates.map((a) => [a.mfr, a.mpn].filter(Boolean).join(" ")), ...u.altParts.map((a) => `part ${a.pn}${a.rev ? " revision " + JSON.stringify(a.rev) : ""}${a.name ? " (" + a.name + ")" : ""}`)].join("; ")}`);
    if (u.prevChild) src.push(`- Line ${u.line || "?"}: part number was ${u.prevChild} before this release (struck out in the redline); now ${u.child}.`);
    const ops = otherPins.get(u);   // BOM-045: every revision stays recorded
    if (ops?.length) hist.push(`- line ${u.line || "?"} (${u.child}): pin ${JSON.stringify(u.childRev)}${withDates ? dateText(u.from, u.to) : ""}; also ${ops.map((p) => JSON.stringify(p.rev) + (withDates ? dateText(p.from, p.to) : "") + ` (row ${p.row})`).join(", ")}`);
  };
  const HIST_HEAD = ["**Child revision history**", "", "Other child revisions the BOM lists on these lines, with their effectivity dates. The structure above holds the pin: the revision in effect (BOM-045).", ""];
  for (const pn of [...partPns, ...newDrawings.filter((x) => !partPns.includes(x))]) {
    const inf = info.get(pn)!; if (!inf.fresh) continue;
    const l = latest.get(pn)!, isDoc = !partPns.includes(pn), cls = isDoc ? "Document" : "Object";
    const kids = (byParent.get(pn) ?? []).slice().sort((a, b) => lineKey(a) - lineKey(b) || a.row - b.row), scope = new IdentScope();
    const body: string[] = [], flags: string[] = [], srcLines: string[] = [];
    const decl: string[] = [];
    if (!isDoc) {
      decl.push(`        attribute partNumber = ${JSON.stringify(pn)};`); if (l.rev && !revMode) decl.push(`        ${bomAttr("revision", l.rev)}`);
      if (l.source) decl.push(`        ${bomAttr("source", l.source)}`);
      if (l.drawingLocation) decl.push(`        ${bomAttr("drawingLocation", l.drawingLocation)}`);
      if (revMode) {   // D-0172 (BOM-073): an assembly at CL1 -0 has no revision note, so its lines are the part number note's structure
        const d0 = [...new Set((byParent.get(pn) ?? []).filter((u) => cl1Of(u.parentCl1, u.parentRev) === BOM_DASH0_CL1).map((u) => u.parentRev))].sort(bomRevCompare);
        if (d0.length) {
          const top = d0[d0.length - 1]!, hist0: string[] = [];
          for (const u of linesOf(pn, top)) revLine(u, scope, decl, srcLines, hist0);
          body.push(`CL1 -0 is not a revision (BOM-073). The structure is the lines the BOM gives at ${JSON.stringify(top)}.`, "");
          for (const lb of d0.slice(0, -1)) { const ls = linesOf(pn, lb); if (ls.length) body.push(`Lines the BOM gives at ${JSON.stringify(lb)} (data):`, "", ...ls.map((u) => `- line ${u.line || "?"}: ${u.child}${u.childName ? " (" + u.childName + ")" : ""}${u.childRev ? " at revision " + JSON.stringify(u.childRev) : ""}${u.amount ? ", quantity " + u.amount + (u.unit ? " " + u.unit : "") : ""}${u.refDes ? ", reference " + u.refDes : ""} (row ${u.row})`), ""); }
          if (hist0.length) body.push(...HIST_HEAD, ...hist0, "");
        }
      }
      for (const u of (revMode ? [] : kids)) {
        disposition(u,bomIsDrawing(u)?"generated-document":"generated-part","Structure generated; not yet applied");
        if (bomIsDrawing(u)) { drawingCount++; const dn = info.get(u.child); if (dn) { const name=scope.take(bomIdent(u.childName,u.child)); rowAudit[u.row-1]!.memberName=name; decl.push(`        ref item ${name} : ${dn.symbol};`); } else disposition(u,"held","Document definition is unresolved"); continue; }
        usageCount++;
        const cinf = info.get(u.child), name = scope.take(bomIdent(u.childName, u.child)), discrete = BOM_DISCRETE.has(u.unit.toLowerCase()) && /^\d+$/.test(u.amount) && +u.amount > 0;
        const props: string[] = [];
        const lcv = latest.get(u.child), shownRev = lcv && lcv.rev && revisionAuthority.has(u.child) && !bomIsDrawing(u) ? lcv.rev : u.childRev;   // D-0098: the property always says the latest revision; the older ones are listed in the body
        rowAudit[u.row-1]!.memberName=name;
        if (u.line) props.push(bomAttr("line", u.line)); props.push(bomAttr("childRevision", shownRev));
        if (!discrete && u.amount) { props.push(bomAttr("quantity", u.amount)); if (u.unit) props.push(bomAttr("unit", u.unit)); else if (!/^\d+$/.test(u.amount)) findings.push({ level: "warn", code: "QTY_NO_UNIT", message: `Row ${u.row}: quantity ${u.amount} for ${u.child} has no unit; none was assumed.` }); }
        if (!discrete && u.amount === "0") findings.push({ level: "warn", code: "QTY_ZERO", message: `Row ${u.row}: ${u.child} under ${u.parent} has quantity 0 and is not a drawing line.` });
        // D-0074: the redline layout has no effectivity columns, so a blank there is not a removal: the dates the vault already holds for this line stay
        const kept = o.update && !withDates ? keptDates(pn, u.line) : parsed.layout === "redline" && o.update && !u.from && !u.to ? keptDates(pn, u.line) : { from: "", to: "" };   // D-0098: no dates unless asked for; an update keeps the ones a note already has
        if (u.refDes) props.push(bomAttr("refDes", u.refDes)); const dFrom = withDates ? u.from || kept.from : kept.from, dTo = withDates ? u.to || kept.to : kept.to; if (dFrom) props.push(bomAttr("effectiveFrom", dFrom)); if (dTo) props.push(bomAttr("effectiveTo", dTo));
        if (u.ssc) props.push(bomAttr("ssc", u.ssc)); if (u.notes) props.push(bomAttr("notes", u.notes));
        const mult = discrete && u.amount !== "1" ? ` [${u.amount}]` : "";
        decl.push(`        part ${name} : ${cinf ? cinf.symbol : "P_" + u.child.replace(/[^A-Za-z0-9]/g, "_")}${mult} {`, ...props.map((p) => `            ${p}`), "        }");
        const lc = latest.get(u.child);
        if (lc && revisionAuthority.has(u.child)) {
          const seenPin = new Set<string>();
          for (const pin of [{ rev: u.childRev, row: u.row }, ...(otherPins.get(u) ?? [])]) if (pin.rev !== lc.rev && !seenPin.has(pin.rev)) { seenPin.add(pin.rev); revisionReview.push({ parent: pn, line: u.line, child: u.child, pinned: pin.rev, selected: lc.rev, row: pin.row }); }
        } else if (lc && lc.rev !== u.childRev) {
          flags.push(flagCallout("flagConflict", `Current revision of ${u.child} not established`, link, [`Line ${u.line || "?"} pins ${JSON.stringify(u.childRev)}; provisional comparison revision ${JSON.stringify(lc.rev)}. Source has no unambiguous CURRENT designation.`]));
        }
        if (u.alternates.length || u.altParts.length) srcLines.push(`- Alternates for line ${u.line || "?"} (${u.child}): ${[...u.alternates.map((a) => [a.mfr, a.mpn].filter(Boolean).join(" ")), ...u.altParts.map((a) => `part ${a.pn}${a.rev ? " revision " + JSON.stringify(a.rev) : ""}${a.name ? " (" + a.name + ")" : ""}${[a.mfr, a.mpn].some(Boolean) ? ", " + [a.mfr, a.mpn].filter(Boolean).join(" ") : ""}${a.amount ? ", quantity " + a.amount + (a.unit ? " " + a.unit : "") : ""}, line ${a.line}, row ${a.row}`)].join("; ")}`);
        if (u.prevChild) srcLines.push(`- Line ${u.line || "?"}: part number was ${u.prevChild} before this release (struck out in the redline); now ${u.child}.`);
      }
    }
    if (!isDoc) for (const old of [...(replaces.get(pn) ?? [])].sort()) decl.push(`        dependency from ${inf.symbol} to ${info.get(old) ? info.get(old)!.symbol : "P_" + old.replace(/[^A-Za-z0-9]/g, "_")}; // supersedes`);
    // D-0056 (BOM-028): manufacturer data is added from every line that uses the part, not only the first. Number 1 stays the first line's own manufacturer; an exact repeat of a pair is written once.
    const srcSeen = new Set<string>(), srcAll: Src[] = [];
    for (const u of childObservations.get(pn) ?? []) for (const s of [...(u.ownSrc ? [u.ownSrc] : []), ...u.alternates]) { if (!s.mfr && !s.mpn) continue; const k = `${s.mfr.toLowerCase()}\0${s.mpn.toLowerCase()}`; if (!srcSeen.has(k)) { srcSeen.add(k); srcAll.push(s); } }
    const sources = srcAll;
    const sysml = isDoc ? `package ${inf.symbol.split("::")[0]} {\n    item def ${inf.symbol.split("::")[1]};\n}\n` : `package ${inf.symbol.split("::")[0]} {\n    part def ${inf.symbol.split("::")[1]} {\n${decl.join("\n")}\n    }\n}\n`;
    const head = [`- BOM Part Number: ${pn}`, ...(l.name ? [`- Name: ${l.name}`] : []), `- BOM source: ${o.sourceName} (SHA-256 ${o.fingerprint})`, ...(l.rev ? [`- Revision: ${JSON.stringify(l.rev)} (as exported)`] : [`- No BOM lists this part number; it is named as the previous number of ${[...new Set(stubs.get(pn) ?? [])].join(", ")}.`])];
    if (l.source) head.push(`- Source: ${l.source}`);
    const rs = revsSeen.get(pn); if (rs) head.push(`- Revisions in the BOM: ${rs.map((x) => JSON.stringify(x)).join(", ")}; the latest is ${JSON.stringify(l.rev)}`);
    if (l.drawingLocation) head.push(`- Drawing location: ${l.drawingLocation}`);
    const role = bomRoleOf((childrenOf.get(pn) ?? 0) > 0, parentOf.has(pn));
    const extra: Array<[string, string]> = isDoc ? [["docType", docTypeOf.get(pn) ?? "DOC"]] : [...(catForPn(pn, l) ? [["bomCategory", catForPn(pn, l)] as [string, string]] : []), ["bomRole", role], ["level", levelForPn(pn,l)], ...(typeForPn(pn, l) && !productLineOf(pn, l) && !topAssembly(pn, l) ? [["bomType", typeForPn(pn, l)] as [string, string]] : []), ...(bomMakeBuyOf(l.source ?? "") ? [["makeBuy", bomMakeBuyOf(l.source ?? "")!] as [string, string]] : [])];   // D-0072, BOM-061 (D-0172: none when the file gives no value)
    if (revMode && !isDoc) {
      extra.push(...bomMasterClassification(levelForPn(pn,l), catForPn(pn, l)));
      if (specification(pn)) {
        const method = extra.find(x=>x[0]==="controlMethod")!; method[1]="specification";
        for (const r of inventory.get(pn) ?? []) for (const label of r.labels) {
          const dates = [...new Set((childObservations.get(pn) ?? []).filter(u=>u.childRev===label && (u.from || u.to)).map(u=>dateText(u.from,u.to).trim()))].sort();
          body.push(`Specification revision ${JSON.stringify(label)}: CL1 ${JSON.stringify(r.cl1)}; source observation in ${JSON.stringify(o.sourceName)}${dates.length ? "; " + dates.join("; ") : ""}.`);
        }
      }
    }
    if (o.sales && !isDoc) {   // NS-01 (draft)
      const sr = salesRoleOf(salesIn(pn, l), terms); if (sr) extra.push(["salesRole", sr]);
      const sold = soldBy.get(pn); if (sold) { const sp = salesProps(sold, o.sales.months); if (sp.avgSalePrice !== null) extra.push(["avgSalePrice", String(sp.avgSalePrice)]); extra.push(["annualVolume", String(sp.annualVolume)]); }
    }
    const factsHere = !revMode || specification(pn) || !(inventory.get(pn) ?? []).length;   // D-0172: a part with no revision note (all -0, or no CL1) keeps its BOM facts on the part number's note
    if (!isDoc) srcLines.push(...ecoSource(pn, ""), ...(factsHere ? equivSource(sources) : []));
    if (factsHere) sources.forEach((src, i) => { if (src.mfr) extra.push([`manufacturer${i + 1}`, src.mfr]); if (src.mpn) extra.push([`mfgPn${i + 1}`, src.mpn]); });
    const older = revisionReview.filter((r) => r.parent === pn);
    // D-0107: a part an assembly calls at a revision older than the latest gets one line saying which revision the assembly calls; the vault uses the latest.
    if (older.length) {
      const byChild = new Map<string, { pins: string[]; selected: string; lines: string[] }>();
      for (const r of older) { const c = byChild.get(r.child) ?? byChild.set(r.child, { pins: [], selected: r.selected, lines: [] }).get(r.child)!; if (!c.pins.includes(r.pinned)) c.pins.push(r.pinned); if (r.line && !c.lines.includes(r.line)) c.lines.push(r.line); }
      body.push("**Older revision usages**", "", ...[...byChild].map(([child, c]) => `- ${child}: called at revision ${c.pins.map((x) => JSON.stringify(x)).join(", ")}${c.lines.length ? ` (line ${c.lines.join(", ")})` : ""}; this vault uses the latest, ${JSON.stringify(c.selected)}.`), "", "See [[Old Revision Usage]].", "");
    }
    if (!isDoc && earlierKeep) { const e = earlierText(pn); if (e.length) body.push("**Earlier revisions of this assembly**", "", "Lines the BOM gives for revisions older than the latest one above. They are kept as data from the file and are not part of the SysML structure.", "", ...e, ""); }
    for (const d of dupes.get(pn) ?? []) flags.push(flagCallout("flagValue", `Line ${d.kept.line} has two sets of values`, link, [`Kept (row ${d.kept.row}): ${d.kept.child} revision ${JSON.stringify(d.kept.childRev)}, quantity ${d.kept.amount || "-"} ${d.kept.unit}${d.kept.refDes ? ", reference " + d.kept.refDes : ""}${withDates ? `, from ${d.kept.from || "-"}, to ${d.kept.to || "-"}` : ""}.`, `Other (row ${d.other.row}): ${d.other.child} revision ${JSON.stringify(d.other.childRev)}, quantity ${d.other.amount || "-"} ${d.other.unit}${d.other.refDes ? ", reference " + d.other.refDes : ""}${withDates ? `, from ${d.other.from || "-"}, to ${d.other.to || "-"}` : ""}.`, `Review which applies.`]));
    files.push({ path: inf.path, content: bomStamp(renderNote({ type: cls, subtype: isDoc ? "" : "part", id: inf.id, uid: (o.update && existingBy.get(pn)?.uid) || uids.get((isDoc ? "d:" : "p:") + pn)!.uid, eaType: "BOM", title: pn,
      relFields: older.length || marksAt(pn, "").length ? [["noteReview", [...(older.length ? ["Old Revision Usage"] : []), ...(marksAt(pn, "").length ? [MARKS_NOTE] : [])]]] : [], extraFields: extra, extraLists: !isDoc && ecoAt(pn, "").length ? [["bomEco", ecoAt(pn, "")]] : [], partNumber: pn, ...(!isDoc && replaces.get(pn)?.size ? { aliases: [...replaces.get(pn)!].sort() } : {}), bodyText: body.join("\n"), ...(l.name && (factsHere || isDoc) ? { description: l.name } : {}), flags, sourceLines: [...head, ...srcLines], sysml,
      sourceRole: "authoritative-model", primarySymbol: inf.symbol }), o.sourceName, o.runDate.slice(0, 10)) });
    if (revMode && !isDoc && !specification(pn)) for (const r of inventory.get(pn) ?? []) {
      // BOM-048, BOM-049, D-0127, D-0135: the revision note holds the BOM facts that change with a revision: description, manufacturers, revision, structure and the CL2 values
      const ri = revInfo.get(pn + "\0" + r.cl1)!, rscope = new IdentScope(), latestLabel = r.labels[r.labels.length - 1]!;
      const linesAt = (label: string): Usage[] => linesOf(pn, label);
      const rdecl: string[] = [`        attribute partNumber = ${JSON.stringify(pn)};`, `        ${bomAttr("revision", r.cl1)}`], rflags: string[] = [], rsrc: string[] = [];
      const rhist: string[] = [];
      for (const u of linesAt(latestLabel)) revLine(u, rscope, rdecl, rsrc, rhist);
      for (const d of dupes.get(pn) ?? []) if (cl1Of(d.kept.parentCl1, d.kept.parentRev) === r.cl1) rflags.push(flagCallout("flagValue", `Line ${d.kept.line} has two sets of values`, link, [`Kept (row ${d.kept.row}): ${d.kept.child} revision ${JSON.stringify(d.kept.childRev)}, quantity ${d.kept.amount || "-"} ${d.kept.unit}.`, `Other (row ${d.other.row}): ${d.diff}.`]));
      const rsrcSeen = new Set<string>(), rsrcAll: Src[] = [];
      for (const u of childObservations.get(pn) ?? []) if (cl1Of(u.childCl1, u.childRev) === r.cl1) for (const sx of [...(u.ownSrc ? [u.ownSrc] : []), ...u.alternates]) { if (!sx.mfr && !sx.mpn) continue; const k = `${sx.mfr.toLowerCase()}\0${sx.mpn.toLowerCase()}`; if (!rsrcSeen.has(k)) { rsrcSeen.add(k); rsrcAll.push(sx); } }
      const rname = [...r.labels].reverse().map((lb) => asParent.get(pn)?.get(lb)?.name || asChild.get(pn)?.get(lb)?.name || "").find(Boolean) || l.name;
      const rextra: Array<[string, string]> = [["revision", r.cl1]];
      rsrcAll.forEach((sx, i) => { if (sx.mfr) rextra.push([`manufacturer${i + 1}`, sx.mfr]); if (sx.mpn) rextra.push([`mfgPn${i + 1}`, sx.mpn]); });
      const rbody: string[] = [];
      if (rhist.length) rbody.push(...HIST_HEAD, ...rhist, "");
      rsrc.push(...ecoSource(pn, r.cl1), ...equivSource(rsrcAll));
      if (r.cl1 === BOM_PROTO_CL1) rbody.push("Prototype revisions (CL1 #, BOM-064): not released revisions and outside the ECO process. Each prototype number is a CL2 value.", "");
      // CL2 is a compact inventory. Keep dated source observations, not full historical BOM copies.
      for (const v of r.cl2) rbody.push(`CL2 value ${v}: seen in \`${o.sourceName}\`, imported ${o.runDate.slice(0, 10)}.`, "");
      const observations = new Set<string>();
      for (const u of childObservations.get(pn) ?? []) {
        if (cl1Of(u.childCl1, u.childRev) !== r.cl1) continue;
        const context = `revision ${JSON.stringify(u.childRev)}, used by ${u.parent} ${JSON.stringify(u.parentRev)}, line ${u.line || "?"}`;
        if (withDates && (u.from || u.to)) observations.add(`- BOM effectivity: ${context}${dateText(u.from, u.to)}.`);
        for (const sx of [...(u.ownSrc ? [u.ownSrc] : []), ...u.alternates]) {
          if (!sx.mfr && !sx.mpn) continue;
          observations.add(`- BOM manufacturer: revision ${JSON.stringify(u.childRev)}: ${[sx.mfr, sx.mpn].filter(Boolean).join(" ")}${sx.equivalent ? " (or equivalent)" : ""}.`);
        }
      }
      // Keep dated earlier assembly lines, with their original parent revision context.
      if (withDates) for (const part of r.parts) if (part.label !== latestLabel) {
        for (const u of linesAt(part.label)) if (u.from || u.to) observations.add(`- BOM effectivity: assembly revision ${JSON.stringify(part.label)}, line ${u.line || "?"}: ${u.child} ${JSON.stringify(u.childRev)}, quantity ${u.amount || "?"} ${u.unit}${dateText(u.from, u.to)}.`);
      }
      if (observations.size) rbody.push("**Revision-specific source observations**", "", ...observations, "");
      const rhead = [`- BOM revision of: ${pn}`, `- CL1: ${r.cl1}`, `- BOM source: ${o.sourceName} (SHA-256 ${o.fingerprint})`, `- Revisions in the BOM under this CL1: ${r.labels.map((x) => JSON.stringify(x)).join(", ")}`];
      files.push({ path: ri.path, content: bomStamp(renderNote({ type: "Object", subtype: "part", id: ri.id, uid: ri.uid, eaType: "BOM", title: bomRevNoteName(pn, r.cl1), relFields: marksAt(pn, r.cl1).length ? [["noteReview", [MARKS_NOTE]]] : [], extraFields: rextra, extraLists: ecoAt(pn, r.cl1).length ? [["bomEco", ecoAt(pn, r.cl1)]] : [], partNumber: pn, bodyText: rbody.join("\n"), ...(rname ? { description: rname } : {}), flags: rflags, sourceLines: [...rhead, ...rsrc],
        sysml: `package ${ri.symbol.split("::")[0]} {\n    part def ${ri.symbol.split("::")[1]} :> ${inf.symbol} {\n${rdecl.join("\n")}\n    }\n}\n`, sourceRole: "authoritative-model", primarySymbol: ri.symbol }), o.sourceName, o.runDate.slice(0, 10)) });
    }
  }

  if (revisionReview.length) {
    const reviewPath = "99_System/11_Import/Old Revision Usage.md";
    const prior = [...(o.existing?.files ?? []), ...o.pending].find(([p]) => p === reviewPath)?.[1] ?? "# Old Revision Usage\n\nHistorical BOM revision pins retained on assembly usages.\n";
    const recognized = (x: string): boolean => x.startsWith("- [[") && x.includes("; source ");
    const oldLines = prior.split("\n");
    const entries = new Set(oldLines.filter(recognized));
    for (const v of revisionReview) entries.add(`- [[${info.get(v.parent)?.base ?? v.parent}]] line ${v.line || "?"}: ${v.child} pinned ${JSON.stringify(v.pinned)}, selected definition ${JSON.stringify(v.selected)}; source ${o.sourceName}, row ${v.row}.`);
    const header = oldLines.filter((x) => !recognized(x)).join("\n").trimEnd();
    files.push({ path: reviewPath, content: header + "\n\n" + [...entries].sort().join("\n") + "\n" });
    findings.push({ level: "info", code: "REV_REVIEW_INDEX", message: `${revisionReview.length} historical revision usage(s) retained and indexed without individual flagConflict entries.` });
  }
  if (marks.length) {   // D-0172 (BOM-071): lines marked in the BOM's New Rev or Update Drawing column are listed for review
    const marksPath = `99_System/11_Import/${MARKS_NOTE}.md`;
    const prior = [...(o.existing?.files ?? []), ...o.pending].find(([p]) => p === marksPath)?.[1] ?? `# ${MARKS_NOTE}\n\nLines a BOM marked in its New Rev or Update Drawing column, for review (BOM-071). Each entry names the part's note, the mark and the revision read from CL1 and CL2.\n`;
    const recognized = (x: string): boolean => x.startsWith("- [[") && x.includes("; source ");
    const oldLines = prior.split("\n"), entries = new Set(oldLines.filter(recognized)); let differ = 0;
    for (const x of marks) {
      const target = (hasRevNote(x.pn, x.cl1) ? revInfo.get(x.pn + "\0" + x.cl1)?.base : undefined) ?? info.get(x.pn)?.base ?? x.pn;
      const mm = /REV\s*([A-Z#_-]*\d*)/i.exec(x.mark), agree = mm && mm[1] ? mm[1].toUpperCase() === x.rev.toUpperCase() : null; if (agree === false) differ++;
      entries.add(`- [[${target}]] row ${x.row}: marked ${JSON.stringify(x.mark)}, revision read ${JSON.stringify(x.rev)}${agree === null ? "" : agree ? ", agrees" : ", differs"}; source ${o.sourceName}.`);
    }
    files.push({ path: marksPath, content: oldLines.filter((x) => !recognized(x)).join("\n").trimEnd() + "\n\n" + [...entries].sort().join("\n") + "\n" });
    findings.push({ level: differ ? "warn" : "info", code: "REV_MARKS", message: `${marks.length} line(s) are marked for review in the New Rev or Update Drawing column and listed in [[${MARKS_NOTE}]]${differ ? `; for ${differ} of them the mark and the revision read differ` : ""} (BOM-071).` });
  }
  // EA <-> BOM join on part number: a report only, nothing is corrected on either side (BOM-004). The EA key is not settled, so
  // a title that contains the part number as a whole token counts as a match.
  let eaMatched = 0;
  if (o.eaTitles && o.eaTitles.length) {
    const lower = o.eaTitles.map((t) => t.toLowerCase());
    const esc = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    for (const pn of partPns) { const re = new RegExp(`(^|[^a-z0-9])${esc(pn.toLowerCase())}($|[^a-z0-9])`); const hit = lower.filter((t) => re.test(t)).length; if (hit === 1) eaMatched++; else if (hit > 1) findings.push({ level: "warn", code: "EA_AMBIGUOUS", message: `${pn} appears in ${hit} EA element names; no join was made.` }); }
    findings.push({ level: "info", code: "EA_JOIN", message: `EA to BOM: ${eaMatched} of ${partPns.length} BOM part numbers appear in exactly one EA element name, alias or PN tag; ${partPns.length - eaMatched} are BOM-only by that test. The EA-side key for a part number is not decided, so this is a report, not a link.` });
  }
  {   // D-0072: how the new parts were sorted, so the rules can be improved from the unmatched count
    const cc = new Map<string, number>(), badCat = new Map<string, number>(), catWords = new Map<string, Map<string, number>>(), otherMb = new Map<string, number>(); let nParts = 0;
    for (const pn of partPns) {
      if (existingBy.has(pn) && !o.update) continue;
      const l = latest.get(pn) ?? { name: "", category: "", source: "" }, c = (latest.has(pn) ? catForPn(pn, l) : catFor(l)) || "Top assembly (Assembly folder)", named = (l.category ?? "").trim(), src = (l.source ?? "").trim(); cc.set(c, (cc.get(c) ?? 0) + 1); nParts++;
      if (named && !bomCategoryInTable(named, catRules)) { badCat.set(c, (badCat.get(c) ?? 0) + 1); const w = catWords.get(c) ?? new Map<string, number>(); for (const x of new Set(l.name.toLowerCase().split(/[^a-z]+/).filter((y) => y.length > 2 && !STOP.has(y) && !familyWords.has(y)))) w.set(x, (w.get(x) ?? 0) + 1); catWords.set(c, w); }
      if (bomMakeBuyOf(src) === "other") { const k = src || "(blank)"; otherMb.set(k, (otherMb.get(k) ?? 0) + 1); }   // BOM-061
    }
    // D-0149: one part number carries one category (the latest line's); say where the lines disagree so the BOM can be fixed at its source
    const catLines = new Map<string, Map<string, number>>();
    for (const u of okUsage) { const c = (u.childCategory ?? "").trim(); if (!c) continue; const m = catLines.get(u.child) ?? catLines.set(u.child, new Map()).get(u.child)!; m.set(c, (m.get(c) ?? 0) + 1); }
    const clash = [...catLines].filter(([, m]) => new Set([...m.keys()].map((k) => k.toLowerCase())).size > 1).sort((a, b) => a[0] < b[0] ? -1 : 1);
    if (clash.length) findings.push({ level: "warn", code: "CATEGORY_CONFLICT", message: `${clash.length} part number(s) have different categories on different BOM lines; each is filed under one category (the latest line's, BOM-062). Fix the BOM or choose one: ${clash.slice(0, 15).map(([pn, m]) => `${pn} (filed ${catFor(latest.get(pn) ?? { name: "" })}): ${[...m].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1)).map(([k, v]) => `${k} on ${v} line${v > 1 ? "s" : ""}`).join(", ")}`).join("; ")}${clash.length > 15 ? "; …" : ""}.` });
    if (badCat.size) findings.push({ level: "info", code: "CATEGORY_NEW", message: `${[...badCat.values()].reduce((a, b) => a + b, 0)} part(s) are sorted by a category the BOM names that is not in the category list; it is used as written (BOM-062, D-0141): ${[...badCat].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${JSON.stringify(k)} ${v}`).join("; ")}.` });
    if (catWords.size) findings.push({ level: "info", code: "CATEGORY_WORDS", message: `Description words common in each new category, to help choose keywords for placing parts without a category (BOM-063): ${[...catWords].map(([k, w]) => `${k}: ${[...w].filter(([, n]) => n > 1).sort((x, y) => y[1] - x[1]).slice(0, 5).map(([x, n]) => `${x} ${n}`).join(", ") || "none repeated"}`).join("; ")}.` });
    if (otherMb.size) findings.push({ level: "info", code: "MAKEBUY_OTHER", message: `makeBuy is "other" for ${[...otherMb.values()].reduce((a, b) => a + b, 0)} part(s); the source values read were: ${[...otherMb].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${JSON.stringify(k)} ${v}`).join("; ")} (BOM-061).` });
    if (nParts) findings.push({ level: "info", code: "CATEGORIES", message: `${nParts} part note(s) by category: ${[...cc].sort((x, y) => y[1] - x[1]).map(([k, v]) => `${k} ${v}`).join("; ")}. "${NO_CATEGORY}" are the parts with no category and no matching word rule (BOM-041).` });
  }
  const existingN = new Set([...partPns, ...[...drawingPns].filter((x) => latest.has(x))].filter((pn) => existingBy.has(pn))).size;
  if (otherRev.size && !o.update) findings.push({ level: "info", code: "EXISTING_OTHER_REV", message: `${otherRev.size} assembl${otherRev.size === 1 ? "y is" : "ies are"} already in the vault at a different revision than this file's latest; their lines were not compared.${HINT_UPDATE}` });
  if (existingN && !o.update) findings.push({ level: "info", code: "EXISTING", message: `${existingN} part number(s) already have a note in the vault and were left as they are.` });
  const label = o.runDate.slice(0, 16).replace("T", " ").replace(":", ".");
  const order = { error: 0, warn: 1, info: 2 } as const;
  if (!o.update && o.existing?.hasVault && rulesText === undefined) { findings.push({ level: "info", code: "CATEGORY_RULES_WRITTEN", message: `${CATEGORY_RULES_PATH} was missing, so the built-in category list is written there; edit it to change how later imports sort parts (BOM-044).` }); }   // D-0145
  const sorted = findings.slice().sort((a, b) => order[a.level] - order[b.level]);
  // BOM-027 (D-0161): the findings note lists every finding; there is no per-code row cap
  // NS-01 (draft): a sold part number that no BOM read lists becomes a spare note (owner decision: a spare until more kinds of element are identified). Level part, no category, flagged for review.
  for (const pn of salesNew) {
    const so = salesOnly.get(pn)!, id = ids.get("p:" + pn)!, sp = salesProps(so, o.sales!.months), itemNames = [...new Set(so.names)].sort();
    const path = names.claim(bomPartFolder(dir, "part", NO_CATEGORY), safeName(pn, pn), ".md");
    const extra: Array<[string, string]> = [["bomCategory", NO_CATEGORY], ["bomRole", "unused"], ["level", "part"], ["salesRole", "spare"], ...(revMode ? bomMasterClassification("part", NO_CATEGORY) : [])];   // D-0172 (BOM-061): no makeBuy without a source value
    if (sp.avgSalePrice !== null) extra.push(["avgSalePrice", String(sp.avgSalePrice)]); extra.push(["annualVolume", String(sp.annualVolume)]);
    const symbol = symbolFor(id,pn,uids.get("p:" + pn)!.uid);
    const sysml = `package ${symbol.split("::")[0]} {\n    part def ${symbol.split("::")[1]} {\n        attribute partNumber = ${JSON.stringify(pn)};\n    }\n}\n`;
    const flags = [flagCallout("flagImport", `Part number ${pn} is in no BOM read`, `\`${o.salesSource ?? "sales ledger"}\``, [`Made from the sales ledger as a spare (NS-01). The part number is the ledger item name${itemNames.length > 1 ? "s" : ""} ${itemNames.map((n) => JSON.stringify(n)).join(", ")} with any trailing CL1 removed: confirm it. Description, source and structure are unknown until a BOM lists the part.`])];
    files.push({ path, content: bomStamp(renderNote({ type: "Object", subtype: "part", id, uid: uids.get("p:" + pn)!.uid, eaType: "BOM", title: pn, relFields: [], extraFields: extra, partNumber: pn, bodyText: "", flags, sourceLines: [`- BOM Part Number: ${pn}`, `- Sales ledger item names: ${itemNames.join(", ")}`, "- No BOM lists this part number; it is named by the sales ledger only."], sysml, sourceRole: "authoritative-model", primarySymbol: symbol }), o.salesSource ?? o.sourceName, o.runDate.slice(0, 10)) });
  }
  // Classify every parsed row not used in the selected generated structure.
  for(const u of parsed.usages) {
    const a=rowAudit[u.row-1]!;
    if (a.disposition==="review") disposition(u,specification(u.parent)?"held":"historical-structure",specification(u.parent)?"Specification-controlled assembly requires review":"Not selected for generated CL1 structure; source row retained here");
    const master=info.get(u.parent), cl=cl1Of(u.parentCl1,u.parentRev), revision=revInfo.get(u.parent+"\0"+cl);
    if(master) { a.target=(revMode&&revision?revision:master).path; a.parentMasterTarget=master.path; }
    const child=info.get(u.child), childRev=revInfo.get(u.child+"\0"+cl1Of(u.childCl1,u.childRev));
    if(child){a.childMasterTarget=child.path; a.childTarget=(revMode&&!bomIsDrawing(u)&&childRev?childRev:child).path;}
  }
  for(const a of rowAudit) if(a.disposition==="alternate"&&a.relatedRow){const primary=rowAudit[a.relatedRow-1]; if(primary?.target)a.target=primary.target; a.reason+="; primary disposition: "+(primary?.disposition??"review");}
  evidence();
  const grouped: Finding[] = [];
  for (const f of sorted) grouped.push(f);
  if (!o.update && o.existing?.hasVault && rulesText === undefined) files.push({ path: CATEGORY_RULES_PATH, content: renderCategoryRules() });
  if (!o.update && o.existing?.hasVault && !termsOf.fromVault) { files.push({ path: COMPANY_TERMS_PATH, content: DEFAULT_COMPANY_TERMS_TEXT }); findings.push({ level: "info", code: "COMPANY_TERMS_WRITTEN", message: `${COMPANY_TERMS_PATH} was missing, so a note with made-up company terms is written there. Replace them with the company's product family words and EA profile names before the next import (D-0174).` }); }
  files.push({ path: `99_System/11_Import/BOM Findings ${label}.md`, content: `# BOM Findings ${label}\n\nSource \`${o.sourceName}\` (${parsed.layout} layout), SHA-256 \`${o.fingerprint}\`.\n\n| Level | Code | Finding |\n|---|---|---|\n${grouped.map((f) => `| ${f.level} | ${f.code} | ${f.message.replace(/\|/g, "\\|")} |`).join("\n") || "| | | none |"}\n${skippedSection(parsed.skipped)}${bomRowAuditSection(rowAudit)}` });
  const freshParts = newParts.length;
  return { rowAudit, categoryFromWords, status: "WRITE_READY", files, findings: sorted, problems,
    summary: { layout: parsed.layout, rows: parsed.usages.length, parts: freshParts, usages: usageCount, drawings: drawingCount, alternates, skippedParts: undetermined.size, existing: existingN, conflicts, eaMatched, bomOnly: eaMatched ? partPns.length - eaMatched : 0 } };
}

/** One mutually exclusive primary disposition per physical row in the selected grid.
 * These are generation outcomes, never a claim of a successful vault write. */
export function bomRowAuditCounts(rows:readonly BomRowAudit[]):Record<string,number> {
 const counts:Record<string,number>={};for(const r of rows)counts[r.disposition]=(counts[r.disposition]??0)+1;return counts;
}
export function bomRowAuditSection(rows:readonly BomRowAudit[]):string {
 const cell=(v:unknown)=>String(v??"").replace(/\|/g,"&#124;").replace(/\r?\n/g," ");
 return "\n## Source row accounting\n\n"+rows.length+" rows in the selected worksheet grid (including header, preamble and blank rows). Generation outcomes only; not a vault write receipt. "+Object.entries(bomRowAuditCounts(rows)).map(([k,n])=>k+": "+n).join("; ")+".\n\n| Row | Disposition | Parent / revision | Line | Child / revision | Related row | Target | Reason | Source evidence (column numbers) |\n|---|---|---|---|---|---|---|---|---|\n"+rows.map(r=>"| "+[r.row,r.disposition,[r.parent,r.parentRevision].filter(Boolean).join(" "),r.line,[r.child,r.childRevision].filter(Boolean).join(" "),r.relatedRow,r.target,r.reason,r.evidence].map(cell).join(" | ")+" |").join("\n")+"\n";
}
