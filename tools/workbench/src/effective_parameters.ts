/** Disposable read model. A narrow scalar reader, not a SysML validator or an alternate model authority. */
import type { ModelIndex, Note } from "./index.ts";
import { extRefsOf } from "./ext_files.ts";
import { sha256Text } from "../../importer/src/sha256.ts";

export interface EPValue {
  name: string; type: string; unit: string; declaration: string; assignment: string;
  value: string | number | boolean | null; state: "assigned" | "unassigned" | "conflict" | "unsupported"; detail: string;
}
export interface EPRow { note: Note; values: Map<string, EPValue>; ancestors: Set<string>; issues: string[] }
interface EPMember { name: string; redef: boolean; type: string; unit: string; literal: string | undefined }
const epExcluded = new Set(["partNumber", "revision", "source", "drawingLocation"]);
const epName = "[A-Za-z_][A-Za-z0-9_]*";
const epType = epName + "(?:::" + epName + ")*";
const epMember = new RegExp("^attribute\\s+(:>>\\s+)?(" + epName + ")(?:\\s*:\\s*(" + epType + "))?(?:\\s*\\[0\\.\\.1\\]|\\s*\\[1\\])?(?:\\s*=\\s*(.+?))?\\s*;$");
function epLiteral(raw: string | undefined): EPValue["value"] {
  if (raw === undefined) return null;
  if (/^(?:true|false)$/.test(raw)) return raw === "true";
  if (/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw) && Number.isFinite(Number(raw)) && (!Number.isInteger(Number(raw)) || Number.isSafeInteger(Number(raw)))) return Number(raw);
  if (/^"(?:[^"\\]|\\.)*"$/.test(raw)) { try { return JSON.parse(raw); } catch { return null; } }
  return null;
}
function epDirect(n: Note): { members: EPMember[]; issues: string[] } {
  const members: EPMember[] = [], issues: string[] = [];
  if (!n.block || !n.def || n.def.keyword !== "part def" || n.warnings.length) return { members, issues: ["Unsupported or ambiguous definition"] };
  // Only the canonical single-package, single-part layout, allowing nested members.
  // The lexer masks quoted strings and comments before counting braces, so nested
  // usage attributes never masquerade as direct part features.
  const lines = n.block.trim().split(/\r?\n/);
  if (!/^package\s+[\w:]+\s*\{$/.test(lines[0]?.trim() ?? "") ||
      !/^(?:abstract\s+)?part def\s+\w+(?:\s*:>\s*[\w:, ]+)?\s*\{$/.test(lines[1]?.trim() ?? "") ||
      lines.at(-1)?.trim() !== "}" || lines.at(-2)?.trim() !== "}") return { members, issues: ["Noncanonical definition layout; review original source"] };
  let depth = 2;
  const seen = new Set<string>();
  for (const line of lines.slice(2,-2)) {
    const tokens = line.match(/"(?:[^"\\]|\\.)*"|\/\/.*$|[^"\/]+|\//g) ?? [];
    if (tokens.join("") !== line || /\/\*|\*\//.test(tokens.filter(t => !t.startsWith('"') && !t.startsWith("//")).join(""))) {
      return { members: [], issues: ["Unsupported comment or string syntax; review original source"] };
    }
    const comment = tokens.find(t => t.startsWith("//")) ?? "";
    const code = (comment ? line.slice(0, line.length-comment.length) : line).trim();
    if (depth === 2 && /(?:^|[;}])\s*attribute\b/.test(code) && !/^attribute\b/.test(code)) issues.push("Multiple members on one line; review original source");
    if (depth === 2 && /^attribute\b/.test(code)) {
      const m = epMember.exec(code);
      if (!m) { issues.push("Unsupported direct attribute: " + code.slice(0,160)); }
      else if (!epExcluded.has(m[2]!)) {
        const name = m[2]!;
        if (seen.has(name)) issues.push("Duplicate direct feature: " + name);
        seen.add(name);
        members.push({ name, redef: !!m[1], type: m[3] ?? "", unit: /^\/\/ review unit: (.+)$/.exec(comment)?.[1]?.trim() ?? "", literal: m[4] });
      }
    }
    const structural = tokens.filter(t => !t.startsWith('"') && !t.startsWith("//")).join("");
    for (const c of structural) { if (c === "{") depth++; if (c === "}") depth--; if (depth < 2) return {members: [], issues: ["Unexpected definition boundary"]}; }
  }
  if (depth !== 2) return { members: [], issues: ["Unbalanced nested members"] };
  return { members, issues };
}
export function epIsAbstract(n: Note): boolean { return /^true$/i.test(n.meta.abstract ?? "") || /^\s*abstract\s+part def\b/m.test(n.block ?? ""); }
export function buildEffectiveParameterIndex(ix: ModelIndex): { rows: EPRow[]; all: Map<string, EPRow> } {
  const all = new Map<string, EPRow>(), symbols = new Map<string, Note[]>(), uids = new Map<string, number>(), visiting = new Set<string>();
  for (const n of ix.notes.values()) {
    uids.set(n.uid,(uids.get(n.uid) ?? 0)+1);
    if (n.def) { const a = symbols.get(n.def.symbol) ?? []; a.push(n); symbols.set(n.def.symbol,a); }
  }
  const conflict = (v: EPValue, detail: string): EPValue => ({...v, value:null, state:"conflict", detail});
  const resolve = (n: Note): EPRow => {
    const cached = all.get(n.path); if (cached) return cached;
    const row: EPRow = {note:n, values:new Map(), ancestors:new Set(), issues:[]};
    if (visiting.has(n.path)) { row.issues.push("Specialization cycle at " + n.path); return row; }
    visiting.add(n.path);
    if ((uids.get(n.uid) ?? 0) !== 1 || (n.def && symbols.get(n.def.symbol)?.length !== 1)) row.issues.push("Ambiguous note identity");
    const direct = epDirect(n); row.issues.push(...direct.issues);
    for (const symbol of n.def?.specializes ?? []) {
      const candidates = symbols.get(symbol);
      if (candidates?.length !== 1) { row.issues.push("Unresolved or ambiguous parent: " + symbol); continue; }
      const p = candidates[0]!, parent = resolve(p);
      row.ancestors.add(p.path); for (const a of parent.ancestors) row.ancestors.add(a);
      if (parent.issues.length) row.issues.push("Incomplete parent: " + p.path + " (" + parent.issues[0]!.slice(0,200) + ")");
      for (const [name,v] of parent.values) {
        const old = row.values.get(name);
        if (!old) row.values.set(name,{...v});
        else if (old.declaration !== v.declaration || old.assignment !== v.assignment || old.type !== v.type || old.unit !== v.unit || old.state !== v.state || old.value !== v.value)
          row.values.set(name, conflict(old,"Competing inherited declarations or assignments"));
      }
    }
    for (const m of direct.members) {
      const old = row.values.get(m.name), value = epLiteral(m.literal);
      let v: EPValue = {name:m.name, type:m.type || old?.type || "", unit:m.unit || old?.unit || "", declaration:m.redef ? old?.declaration ?? "" : n.path,
        assignment:m.literal !== undefined ? n.path : "", value, state:m.literal === undefined ? "unassigned" : value === null ? "unsupported" : "assigned", detail:""};
      if (m.redef && (!old || old.state === "conflict" || (m.type && m.type !== old.type) || (m.unit && m.unit !== old.unit))) v = conflict(v,"Redefinition has no unique compatible inherited declaration");
      if (!m.redef && old) v = conflict(v,"Local declaration shadows an existing declaration without explicit redefinition");
      const kind = v.type.split("::").at(-1);
      if (v.state === "assigned" && ((kind === "Real" && typeof value !== "number") || (kind === "Integer" && (typeof value !== "number" || !Number.isSafeInteger(value))) || (kind === "Boolean" && typeof value !== "boolean") || (kind === "String" && typeof value !== "string"))) v = {...v,state:"unsupported",value:null,detail:"Literal does not match declared scalar type"};
      row.values.set(m.name,v);
    }
    if (row.issues.length) for (const [name,v] of row.values) if (v.state !== "conflict") row.values.set(name,{...v,state:"unsupported",value:null,detail:"Definition or inheritance incomplete; review source"});
    visiting.delete(n.path); all.set(n.path,row); return row;
  };
  const parts = [...ix.notes.values()].filter(n => n.def?.keyword === "part def" || (n.type === "Object" && !!n.meta.partNumber));
  for (const n of parts) resolve(n);
  return {rows:parts.filter(n => !epIsAbstract(n)).map(n => all.get(n.path)!).sort((a,b) => a.note.path.localeCompare(b.note.path)),all};
}
/** Range filtering is intentionally limited to one exact declaration, scalar type and explicit unit. */
export function epNumericKey(v: EPValue): string {
  return v.state !== "conflict" && !!v.declaration && !!v.unit && /^ScalarValues::(?:Real|Integer)$/.test(v.type) ? JSON.stringify([v.name,v.declaration,v.type,v.unit]) : "";
}
export function epRefreshPackage(rows: EPRow[], ix: ModelIndex, selectedDocuments: Set<string>): object {
  const noteRecord = (n: Note) => ({uid:n.uid,path:n.path,id:n.id,partNumber:n.meta.partNumber ?? "",revision:n.meta.revision ?? "",scope:n.meta.revision ? "revision" : "master-or-unrevisioned",status:n.status,description:n.meta.description ?? n.title,manufacturerFields:Object.fromEntries(Object.entries(n.meta).filter(([k])=>/^(?:manufacturer|mfgPn)\d+$/.test(k))),sourceLines:n.sourceLines,modelSha256:n.block ? sha256Text(n.block):null,sysml:n.block});
  return {schema:"mdse.parameter-refresh-request/1",purpose:"Private AI review proposal only. Do not infer unsupported values; provide evidence, units, document revision and exact target identity. No automatic writes.",
    parts:rows.map(r => ({...noteRecord(r.note),issues:r.issues,parameters:[...r.values.values()],ancestorPaths:[...r.ancestors],
      selectedDocumentReferences:extRefsOf(r.note.body).map(({ref},i)=>({ref,i})).filter(({i})=>selectedDocuments.has(JSON.stringify([r.note.path,i]))).map(({ref})=>ref)})),
    currentAncestors:[...new Set(rows.flatMap(r=>[...r.ancestors]))].map(p=>ix.notes.get(p)).filter((n):n is Note=>!!n).map(noteRecord),
    limitations:["Model hashes cover SysML blocks only.","References are not document bytes; retrieve selected files from authorized mapped folders and confirm hashes/revisions.","Review output is not an import/apply package."]};
}
