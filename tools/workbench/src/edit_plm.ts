/* Part fields and the links a Part or a document writes in YAML (D-0128): level, makeBuy, sourcing and businessLine
 * (MOD-178, BOM-061, MOD-188) and the `implements` and `describes` links (MOD-185, MOD-184). Every function here only
 * PLANS a change; the Edit lens shows the diff and applies it with an Undo like any other edit.
 * The stored inverses (`implementedBy`, `describedBy`) are not written here: one command writes them after a merge (MOD-186, not built). */
import type { ModelIndex, Note } from "./index.ts";
import type { EditPlan } from "./edit.ts";
import { PROPERTY_ENUMS, propertyValidate, propertyCategoryError, propertyFrontmatterError, propertyOptions } from "../../core/src/property_fields.ts";
export const plmFieldOptions = propertyOptions;

/** The governed lists of governance/schemas/properties.json (D-0124). A test compares them with the file, so they cannot drift. */
export const PLM_LISTS = PROPERTY_ENUMS;
export const PLM_FIELDS = ["level", "sourcing", "makeBuy", "businessLine", "objectType", "partCategory"];
/** Fields only a Part has (a note with a part number); businessLine may also sit on an element a Part implements (MOD-188). */
const PART_ONLY = new Set(["level", "sourcing", "makeBuy", "objectType", "partCategory"]);
const MASTER_FIELDS = new Set(["objectType", "partCategory"]);
export const plmIsMaster = (n: Note): boolean => plmIsPart(n) && n.type === "Object" && !String(n.meta.revision ?? "").trim();
const AFTER_KEYS = ["bomCategory", "bomRole", ...PLM_FIELDS, "controlMethod"];
export const plmIsPart = (n: Note): boolean => !!String(n.meta.partNumber ?? "").trim();
/** Notes that can carry `describes` (relationships.yaml: from Info, Artifact, Document). */
export const plmIsDocLike = (n: Note): boolean => n.type === "Info" || n.type === "Artifact" || n.type === "Document";

const yamlScalar = (v: string): string => (/^[\s'"]|[:#]\s|\s$|^[-?!&*|>%@`]|[,\[\]{}]/.test(v) ? JSON.stringify(v) : v);

/** Set, add or remove one front-matter key. `null` removes it. A key that is not there is added after the nearest earlier key of the part group, else at the end. Line endings are kept. */
export function plmSetYaml(text: string, key: string, value: string | null): string {
  const crlf = text.includes("\r\n"), t = text.replace(/\r\n/g, "\n");
  const m = /^---\n([\s\S]*?)\n---(\n|$)/.exec(t); if (!m) return text;
  const lines = m[1]!.split("\n"), at = lines.findIndex((l) => l.startsWith(key + ":"));
  const line = value === null ? null : value === "" ? `${key}:` : `${key}: ${value}`;
  if (at >= 0) { if (line === null) lines.splice(at, 1); else lines[at] = line; }
  else if (line !== null) {
    const earlier = AFTER_KEYS.slice(0, Math.max(AFTER_KEYS.indexOf(key), 0)), pos = lines.reduce((p, l, i) => (earlier.some((k) => l.startsWith(k + ":")) ? i : p), -1);
    lines.splice(pos >= 0 ? pos + 1 : lines.length, 0, line);
  }
  const out = `---\n${lines.join("\n")}\n---${m[2]}` + t.slice(m[0].length);
  return crlf ? out.replace(/\n/g, "\r\n") : out;
}

/** `[[file name|name]]` (MOD-170). */
export const plmLink = (n: Note): string => `[[${n.name}|${String(n.meta.name ?? n.title).replace(/[|\[\]\n]/g, " ").replace(/\s+/g, " ").trim() || n.name}]]`;
const linkList = (ns: Note[]): string => `[${ns.map((n) => JSON.stringify(plmLink(n))).join(", ")}]`;

/** The targets a link field of a note names now, as index notes (a dangling link is left out here and kept by the planner). */
export function plmTargets(ix: ModelIndex, n: Note, field: string): Note[] {
  const out: Note[] = [];
  for (const l of n.links) if (l.field === field) { const p = ix.byName.get(l.target.toLowerCase()); const t = p ? ix.notes.get(p) : undefined; if (t && !out.includes(t)) out.push(t); }
  return out;
}
/** Notes that name this note in `field` (for `implementedBy`, read from the forward links, never from a stored inverse). */
export function plmSources(ix: ModelIndex, n: Note, field: string): Note[] {
  const out: Note[] = [];
  for (const e of ix.inn.get(n.path) ?? []) if (e.kind === field && e.via === "yaml") { const s = ix.notes.get(e.from); if (s && !out.includes(s)) out.push(s); }
  return out;
}

export interface PartFields { level?: string; makeBuy?: string; sourcing?: string; businessLine?: string; objectType?: string; partCategory?: string }
/** Set the part fields of one note. A value of "" removes the field. Values outside the governed lists are refused. */
export function planSetPartFields(ix: ModelIndex, files: Map<string, string>, path: string, vals: PartFields): EditPlan {
  const n = ix.notes.get(path), text = files.get(path), bad = (m: string): EditPlan => ({ summary: "", writes: [], problems: [m] });
  if (!n || text === undefined) return bad("That note is not in the vault.");
  let out = text; const said: string[] = [];
  for(const k of Object.keys(vals))if(!PLM_FIELDS.includes(k))return bad("Unsupported property: "+k);
  for (const k of PLM_FIELDS) {
    const v = (vals as Record<string, string | undefined>)[k]; if (v === undefined) continue;
    if (PART_ONLY.has(k) && !plmIsPart(n)) return bad(`${k} belongs to a part (a note with a part number).`);
    if (MASTER_FIELDS.has(k) && !plmIsMaster(n)) return bad(`${k} belongs to a part master, not a revision or document.`);
    const cur = String(n.meta[k] ?? ""); if (v === cur) continue;
    const invalid=propertyValidate(k,v)??propertyFrontmatterError(text,k);if(invalid)return bad(invalid);
    out = plmSetYaml(out, k, v === "" ? null : yamlScalar(v)); said.push(v === "" ? `remove ${k}` : `${k}: ${v}`);
  }
  if ((vals.objectType !== undefined && vals.objectType !== String(n.meta.objectType ?? "")) || (vals.partCategory !== undefined && vals.partCategory !== String(n.meta.partCategory ?? ""))) {
    const ot = vals.objectType ?? String(n.meta.objectType ?? ""), pc = vals.partCategory ?? String(n.meta.partCategory ?? "");
    const problem=propertyCategoryError(ot,pc);if(problem)return bad(problem);
  }
  if (out === text) return bad("Nothing changed.");
  return { summary: `${n.title}: ${said.join(", ")}.`, writes: [{ path, before: text, after: out }], problems: [] };
}

/** Explicit control policy change: a master-only metadata edit, never a rewrite of
 * a historic revision. A subsequent BOM reconciliation creates a new revision
 * note only from an actual source CL1; no revision is invented by this edit. */
export function planControlMethod(ix: ModelIndex, files: Map<string,string>, path: string, method: string, reason: string): EditPlan {
  const n=ix.notes.get(path), before=files.get(path), bad=(m:string):EditPlan=>({summary:"",writes:[],problems:[m]});
  if (!n || before===undefined || !plmIsMaster(n)) return bad("Select the part master, not a revision or document.");
  if (propertyValidate("controlMethod",method)) return bad("Select specification, revision or review.");
  const malformed=propertyFrontmatterError(before,"controlMethod");if(malformed)return bad(malformed);
  if (!reason.trim()) return bad("A reason is required for a control method change.");
  const previous=String(n.meta.controlMethod ?? "review");
  if (previous===method && n.meta.controlMethod) return bad("Nothing changed.");
  const history=reason.trim().replace(/\s+/g," ").replace(/[<>]/g,"");
  const after=plmSetYaml(before,"controlMethod",method);
  if (after===before) return bad("The master front matter could not be changed.");
  const marker="\n\n- Control method: " + previous + " → " + method + ". Reason: " + history + "\n";
  const source=after.search(/\n## (?:Source: EA|Source: BOM|SysML v2)/);
  const recorded=source<0 ? after+marker : after.slice(0,source)+marker+after.slice(source);
  return {summary:`${n.title}: ${previous} → ${method}. Existing revision notes and references are preserved. Future source CL1 observations follow the new method.`,writes:[{path,before,after:recorded}],problems:[]};
}

/** Set the targets of `implements` (on a part) or `describes` (on an Info, Artifact or Document note). An empty list removes the field. */
export function planSetLinks(ix: ModelIndex, files: Map<string, string>, path: string, field: "implements" | "describes", targetPaths: string[]): EditPlan {
  const n = ix.notes.get(path), text = files.get(path), bad = (m: string): EditPlan => ({ summary: "", writes: [], problems: [m] });
  if (!n || text === undefined) return bad("That note is not in the vault.");
  if (field === "implements" && !plmIsPart(n)) return bad("Only a part (a note with a part number) implements an element.");
  if (field === "describes" && !plmIsDocLike(n)) return bad("Only an Info, Artifact or Document note describes another note.");
  const ts: Note[] = [];
  for (const p of [...new Set(targetPaths)]) {
    const t = ix.notes.get(p); if (!t) return bad(`${p} is not in the vault.`);
    if (t.path === n.path) return bad("A note cannot link to itself.");
    if (field === "implements" && plmIsPart(t)) return bad(`${t.title} is a part. A part implements an MDSE element, not another part (MOD-185).`);
    ts.push(t);
  }
  ts.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const dangling = n.links.filter((l) => l.field === field && !ix.byName.has(l.target.toLowerCase()));
  if (dangling.length) return bad(`${field} holds ${dangling.length} link(s) that match no note (${dangling.map((d) => d.target).join(", ")}). Fix them in the note first so nothing is lost.`);
  const out = plmSetYaml(text, field, ts.length ? linkList(ts) : null);
  if (out === text) return bad("Nothing changed.");
  const was = plmTargets(ix, n, field).length;
  return { summary: `${n.title}: ${field} ${was} → ${ts.length} link(s). The stored inverse is written after the next merge (MOD-186).`, writes: [{ path, before: text, after: out }], problems: [] };
}

/** Notes that can be offered as a target. For `implements`: elements that are not parts. For `describes`: any note except itself. */
export function plmCandidates(ix: ModelIndex, from: Note, field: "implements" | "describes", query: string, limit = Infinity): Note[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean), out: Note[] = [];
  for (const n of ix.notes.values()) {
    if (n.path === from.path || n.meta.mergedInto || String(n.meta.status ?? "") === "Retired") continue;
    if (field === "implements" && (plmIsPart(n) || plmIsDocLike(n))) continue;
    if (words.length) { const hay = `${n.title} ${n.name} ${n.meta.description ?? ""} ${n.id} ${n.meta.partNumber ?? ""}`.toLowerCase(); if (!words.every((w) => hay.includes(w))) continue; }
    out.push(n); if (out.length >= limit) break;
  }
  return out;
}

// ---- Revision chain (D-0129, BOM-048): every note of one part number in revision order, and what changed from one to the next. Read only.
const REV = /^-?([A-Z])(\d{2})?$/;
/** BOM-018: letter then number; a placeholder or anything not letter+two digits ranks below every real revision (-1). */
export function plmRevRank(rev: string): number {
  const m = REV.exec(rev.trim()); if (!m) return -1;
  if (m[0] === "Z99") return -1;                                       // OD-36 item 3: Z99 is a placeholder until the owner says otherwise
  return (m[1]!.charCodeAt(0) - 65) * 100 + Number(m[2] ?? 0);
}
const isMfg = (k: string): boolean => /^(manufacturer|mfgPn)\d+$/.test(k);
/** The part number's note first (no `revision`), then each revision note from lowest to highest rank, ties by name. */
export function plmRevisionChain(ix: ModelIndex, n: Note): Note[] {
  const pn = String(n.meta.partNumber ?? "").trim(); if (!pn) return [];
  const all = [...ix.notes.values()].filter((x) => String(x.meta.partNumber ?? "").trim() === pn);
  const key = (x: Note): number => (x.meta.revision ? plmRevRank(String(x.meta.revision)) : -2);
  return all.sort((a, b) => key(a) - key(b) || a.name.localeCompare(b.name));
}
export interface PlmRevDiff { props: Array<[string, string, string]>; added: string[]; removed: string[]; changed: string[] }
const lines = (ix: ModelIndex, n: Note): Map<string, string> => {
  const m = new Map<string, string>();
  for (const e of ix.out.get(n.path) ?? []) if (e.kind === "hasPart") m.set(e.to ? (ix.notes.get(e.to)?.name ?? e.toSymbol) : e.toSymbol, `${e.label} ${e.detail}`.trim());
  return m;
};
/** What differs between two revision notes: description and manufacturer data, and the structure lines (added, removed, changed). */
export function plmRevDiff(ix: ModelIndex, prev: Note, cur: Note): PlmRevDiff {
  const keys = new Set([...Object.keys(prev.meta), ...Object.keys(cur.meta)].filter((k) => k === "description" || isMfg(k)));
  const props: Array<[string, string, string]> = [];
  for (const k of [...keys].sort()) { const a = String(prev.meta[k] ?? ""), b = String(cur.meta[k] ?? ""); if (a !== b) props.push([k, a, b]); }
  const p = lines(ix, prev), c = lines(ix, cur);
  return { props, added: [...c.keys()].filter((k) => !p.has(k)).sort(), removed: [...p.keys()].filter((k) => !c.has(k)).sort(), changed: [...c.keys()].filter((k) => p.has(k) && p.get(k) !== c.get(k)).sort() };
}
