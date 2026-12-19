/* Obsidian Canvas export (JSON Canvas 1.0). A canvas is a generated, disposable picture of one traversal: file cards for
 * notes in the vault, text cards for references whose note is not in the vault. It carries no model meaning (D-0003);
 * regenerate it any time. Layout is layered left to right by distance from the start note. */
import type { Edge, EdgeRef, ModelIndex } from "./index.ts";
import { outgoing } from "./index.ts";
import { d3dag } from "./dag_lib.ts";
import type { Profile, ViewSpec, InheritFrom, InheritedMember } from "./views.ts";
import { uniqueParts, type UniqueNode } from "./compare.ts";
import { RETIRED_COLOR, MISSING_COLOR, PORT_COLOR, typeColor, muted, edgeLook, edgeName } from "./views.ts";
import { traverse, isRequirement, requirementText, TYPE_COLOR, defaultSpec, specIsDefault, internalStructure, inheritedMembers, portsOfType } from "./views.ts";

/** A canvas edge id carries the relationship it draws, so a selected line can be edited (D-0031). */
export const EDGE_REF_SEP = "~r~";
export function edgeRefOfId(id: string): EdgeRef | null {
  const i = id.indexOf(EDGE_REF_SEP);
  if (i < 0) return null;
  try { const r = JSON.parse(decodeURIComponent(id.slice(i + EDGE_REF_SEP.length))); return r && typeof r.owner === "string" && typeof r.key === "string" && typeof r.kind === "string" ? r as EdgeRef : null; } catch { return null; }
}
export interface CanvasNode { id: string; type: "file" | "text" | "group"; x: number; y: number; width: number; height: number; color?: string | undefined; file?: string | undefined; text?: string | undefined; label?: string | undefined }
export interface CanvasEdge { id: string; fromNode: string; toNode: string; fromSide: "left" | "right" | "top" | "bottom"; toSide: "left" | "right" | "top" | "bottom"; toEnd: "arrow" | "none"; label?: string; color?: string }
export interface CanvasDoc { nodes: CanvasNode[]; edges: CanvasEdge[] }
export interface CanvasResult { doc: CanvasDoc; notes: number; unresolved: number; capped: boolean; fileName: string; groups: number; hidden: number; /** the folder a Save offers first: the folder of the note the canvas is about (D-0097) */ saveFolder?: string | undefined; /** ports drawn only because the definition has none (D-0097) */ placeholders?: number }

/** Temporary views: unique session-owned files, Git-ignored, never automatically swept across sessions. */
export const PREVIEW_DIR = "99_System/22_Views";
export const PREVIEW_PATH = `${PREVIEW_DIR}/Workbench Preview.canvas`;
export function canvasScratchPath(path:string):boolean{return path.normalize("NFKC").toLowerCase().startsWith(PREVIEW_DIR.toLowerCase()+"/");}
export function canvasSessionPath(session:string,seq:number):string{
 if(!/^[a-f0-9]{32}$/.test(session)||!Number.isSafeInteger(seq)||seq<1)throw Error("Invalid canvas session or sequence");
 return `${PREVIEW_DIR}/Workbench Preview ${session}-${seq}.canvas`;
}
/** Saved views: where Save canvas offers to put a canvas first (the person can pick any folder). Committed like any other file. */
export const SAVED_DIR = "99_System/23_Saved_Views";
/** Card size and the space between cards: three times the card width across and three times the card height down (D-0079). */
export const SPACING = 3;
/** D-0096: the gap, in card widths across and card heights down, between two cards whose notes are joined by a relationship (SPACING) and between two that are not (SPACING_UNRELATED). */
export const SPACING_UNRELATED = 1;
const W = 280, H = 90, GX = SPACING * W, GY = SPACING * H, GXU = SPACING_UNRELATED * W, GYU = SPACING_UNRELATED * H;
/** Every pair of notes joined by a resolved relationship, either way, as "a|b" and "b|a" (D-0096). */
function cvRelatedSet(ix: ModelIndex): Set<string> {
  const s = new Set<string>();
  for (const e of ix.edges) if (e.to && !e.reverse && e.from !== e.to) { s.add(`${e.from}|${e.to}`); s.add(`${e.to}|${e.from}`); }
  return s;
}
/** True when card `c` placed at x, y is far enough from card `n`: at least the gap across or the gap down, which is the related gap when the two notes are related and the unrelated gap when not (D-0096). */
const cvClear = (x: number, y: number, w: number, h: number, n: { x: number; y: number; width: number; height: number }, related: boolean): boolean => {
  const gx = related ? GX : GXU, gy = related ? GY : GYU;
  return x + w + gx <= n.x || n.x + n.width + gx <= x || y + h + gy <= n.y || n.y + n.height + gy <= y;
};
const safe = (s: string): string => s.replace(/[\\/:*?"<>|#^[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) || "Untitled";

const hash = (s: string): string => { let h = 5381; for (const c of s) h = ((h * 33) ^ c.charCodeAt(0)) >>> 0; return h.toString(16).slice(0, 4); };

/** What a card calls a note (D-0081): its name, else its description (the shown title), and under it, smaller, its part number, else its id. */
export function cardName(n: { title: string; id: string; meta: Record<string, unknown> }): { name: string; sub: string } {
  const name = n.title.replace(/[|\[\]\n]/g, " ").replace(/\s+/g, " ").trim(), pn = String(n.meta.partNumber ?? "").trim(), sub = pn || n.id || "";
  return { name, sub: sub && sub !== name ? sub : "" };
}
/** A retired note (merged into another, D-0091) is drawn red, with the note it went into beside the name. */
/** The cards and lines of an internal-structure canvas (D-0097) have ids that start `ic`, `ip` or `iw`. Refresh, Auto-layout, Collapse and Add to canvas leave them alone: their place and text are the picture. */
export const isInternalId = (id: string): boolean => /^i[cpw]\d+$/.test(id);
/** The card for one note: a text card whose first line is the note's link, shown by name or description with the part number or id small beneath; a requirement also carries its subtype and wording (IMP-097). Position is set by the caller. */
function noteCard(ix: ModelIndex, path: string, key: string): CanvasNode {
  const base = { id: key, x: 0, y: 0, width: W, height: H }, n = ix.notes.get(path)!, retired = !!n.meta.mergedInto, color = retired ? RETIRED_COLOR : typeColor(n.type, n.subtype), { name, sub } = cardName(n);
  const link = `**[[${n.path.replace(/\.md$/i, "")}|${name}]]**`, into = retired ? String(n.meta.mergedInto).match(/\[\[([^\]|#]+)/)?.[1]?.trim() ?? "" : "", small0 = retired ? `retired${into ? ` → ${into}` : ""}` : sub, small = small0 ? `<br><small>${small0.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</small>` : "";
  if (isRequirement(n)) {
    const txt = requirementText(n), clip = txt.length > 600 ? txt.slice(0, 600).trimEnd() + " …" : txt;
    return { ...base, type: "text", height: Math.min(520, 110 + Math.ceil(clip.length / 38) * 22), text: `${link}${n.subtype ? ` · ${n.subtype}` : ""}${small}\n\n${clip || "_no requirement text_"}`, ...(color ? { color } : {}) };
  }
  return { ...base, type: "text", height: Math.max(H, 34 + Math.ceil(name.length / 24) * 26 + (sub ? 24 : 0)), text: `${link}${small}`, ...(color ? { color } : {}) };
}
/** Which sides a line leaves and enters by (D-0088): a card that is lower than the other is joined top to bottom, so a parent's line leaves its bottom and enters the top of each child; cards in the same row are joined side to side. */
const sideOf = (a: CanvasNode, b: CanvasNode): { fromSide: CanvasEdge["fromSide"]; toSide: CanvasEdge["toSide"] } =>
  b.y - a.y >= H ? { fromSide: "bottom", toSide: "top" } : a.y - b.y >= H ? { fromSide: "top", toSide: "bottom" } : b.x >= a.x ? { fromSide: "right", toSide: "left" } : { fromSide: "left", toSide: "right" };

/** A canvas of one assembly's structure (D-0088). `direct`: the note, the assemblies it is directly in on a row above it, and its direct parts on a row below. `full`: every layer of parts under it, one row per layer, each assembly centred over its parts. A line leaves the bottom of the assembly and enters the top of the part. A part used in several assemblies has one card and a line from each. */
export function structureCanvas(ix: ModelIndex, root: string, mode: "direct" | "full"): CanvasResult {
  const rn = ix.notes.get(root);
  if (!rn) return { doc: { nodes: [], edges: [] }, notes: 0, unresolved: 0, capped: false, fileName: "Structure.canvas", groups: 0, hidden: 0 };
  const kids = new Map<string, Array<{ to: string; e: ModelIndex["edges"][number] }>>(), parentsOf: Array<{ from: string; e: ModelIndex["edges"][number] }> = [];
  for (const e of ix.edges) {
    if (e.kind !== "hasPart" || !e.to || e.reverse || e.from === e.to || !ix.notes.has(e.from) || !ix.notes.has(e.to)) continue;
    (kids.get(e.from) ?? kids.set(e.from, []).get(e.from)!).push({ to: e.to, e });
    if (e.to === root) parentsOf.push({ from: e.from, e });
  }
  const name = (p: string): string => ix.notes.get(p)!.title;
  const order = (a: { to: string }, b: { to: string }): number => name(a.to).localeCompare(name(b.to)) || a.to.localeCompare(b.to);
  for (const l of kids.values()) l.sort(order);
  /* the spanning tree: each part under the first assembly that reaches it, breadth first, to the depth asked for */
  const depth = new Map<string, number>([[root, 0]]), tree = new Map<string, string[]>(), queue = [root];
  let capped = false;
  while (queue.length) {
    const p = queue.shift()!, d = depth.get(p)!;
    if (mode === "direct" && d >= 1) continue;
    for (const k of kids.get(p) ?? []) {
      if (depth.has(k.to)) continue;
      if (depth.size >= canvasCapNow()) { capped = true; continue; }
      depth.set(k.to, d + 1); (tree.get(p) ?? tree.set(p, []).get(p)!).push(k.to); queue.push(k.to);
    }
  }
  const CX = W + GX, CXU = W + GXU, CY = H + GY, x = new Map<string, number>(), related = cvRelatedSet(ix); let cursor = 0, prevLeaf: string | null = null;
  const lay = (p: string): void => { const c = tree.get(p) ?? []; if (!c.length) { if (prevLeaf !== null) cursor += related.has(`${prevLeaf}|${p}`) ? CX : CXU; x.set(p, cursor); prevLeaf = p; return; } c.forEach(lay); x.set(p, (x.get(c[0]!)! + x.get(c[c.length - 1]!)!) / 2); };
  lay(root);
  const nodes: CanvasNode[] = [], at = new Map<string, CanvasNode>(); let n = 0;
  for (const [p, d] of depth) { const c = noteCard(ix, p, `n${n++}`); c.x = Math.round(x.get(p)!); c.y = d * CY; nodes.push(c); at.set(p, c); }
  const above = [...new Map(parentsOf.map((q) => [q.from, q])).values()].filter((q) => !at.has(q.from)).sort((a, b) => name(a.from).localeCompare(name(b.from)) || a.from.localeCompare(b.from));
  const mid = at.get(root)!.x, left = mid - ((above.length - 1) * CXU) / 2;
  above.forEach((q, i) => { const c = noteCard(ix, q.from, `n${n++}`); c.x = Math.round(left + i * CXU); c.y = -CY; nodes.push(c); at.set(q.from, c); });
  const edges: CanvasEdge[] = [], aboveSet = new Set(above.map((q) => q.from));
  for (const [from, list] of kids) {
    const f = at.get(from); if (!f) continue;
    for (const k of list) {
      const t = at.get(k.to); if (!t) continue;
      if (aboveSet.has(from) ? k.to !== root : (depth.get(k.to) ?? 0) <= (depth.get(from) ?? 0)) continue;       // above: only the line down to the note; below: only lines that go down a layer
      edges.push({ id: `e${edges.length}${k.e.ref ? EDGE_REF_SEP + encodeURIComponent(JSON.stringify(k.e.ref)) : ""}`, fromNode: f.id, toNode: t.id, fromSide: "bottom", toSide: "top", toEnd: "arrow", ...edgeLook(k.e.kind) });
    }
  }
  return { doc: { nodes, edges }, notes: nodes.length, unresolved: 0, capped, fileName: `Structure - ${safe(rn.title)} (${mode === "direct" ? "direct parts" : "complete BOM"}).canvas`, groups: 0, hidden: 0 };
}

/** Notes the person picked from a search, as a canvas (D-0078): the relationships between the picked notes drawn when asked.
 * Grouped (the default, D-0080): one labelled box per note type, the boxes stacked top to bottom, each a grid at most 4 across; the cards inside are in subtype then name order.
 * Not grouped: one grid, at most 6 across. At most the chosen canvas limit (D-0161); `capped` says some were left off. */
/** D-0161: no fixed card cap. A canvas with more than CANVAS_WARN_AT cards warns the person, who chooses a limit of up to CANVAS_LIMIT_MAX cards (the Obsidian plugin asks; the builders read the chosen limit here). With nothing chosen a builder places everything. */
export const CANVAS_WARN_AT = 50, CANVAS_LIMIT_MAX = 212;
let canvasCap = Infinity;
export const canvasCapNow = (): number => canvasCap;
export function withCanvasCap<T>(n: number, fn: () => T): T { const was = canvasCap; canvasCap = n; try { return fn(); } finally { canvasCap = was; } }
export const canvasLimitDefault = (count: number): number => Math.min(count, CANVAS_LIMIT_MAX);
export const canvasLimitMessage = (count: number): string => `This canvas would hold ${count} elements. More than ${CANVAS_WARN_AT} is slow to draw and hard to read. Choose a limit of up to ${CANVAS_LIMIT_MAX} elements.`;
/** The limit typed by the person: a whole number from 1 to CANVAS_LIMIT_MAX, else null. */
export function parseCanvasLimit(text: string): number | null { const t = text.trim(); if (!/^\d+$/.test(t)) return null; const n = Number(t); return n >= 1 && n <= CANVAS_LIMIT_MAX ? n : null; }
/** D-0161: builds the canvas with no limit; when it holds more than CANVAS_WARN_AT elements, asks for a limit (null = the person cancelled) and builds it again within that limit. */
export async function buildWithLimit<R extends { notes: number }>(build: () => R, ask: (count: number) => Promise<number | null>): Promise<R | null> {
  const r = build();
  if (r.notes <= CANVAS_WARN_AT) return r;
  const n = await ask(r.notes);
  if (n === null) return null;
  return n >= r.notes ? r : withCanvasCap(n, build);
}
const GROUP_PAD = 80, GROUP_COLS = 4;
export function pickCanvas(ix: ModelIndex, paths: string[], opts: { relations: boolean; label: string; group?: boolean }): CanvasResult {
  const chosen = paths.filter((p) => ix.notes.has(p)), use = chosen.slice(0, canvasCapNow());
  const nodes: CanvasNode[] = [], cards: CanvasNode[] = [], at = new Map<string, CanvasNode>();
  const related = cvRelatedSet(ix);
  const grid = (list: string[], cols: number, x0: number, y0: number, key: number): { bottom: number; right: number } => {      // lays one grid of cards: related neighbours a related gap apart, others the unrelated gap (D-0096); returns the y below it and the right edge
    let y = y0, right = x0, prev: string[] = [], prevH = 0;
    for (let i = 0; i < list.length; i += cols) {
      const names = list.slice(i, i + cols);
      if (prev.length) y += prevH + (names.some((a) => prev.some((b) => related.has(`${a}|${b}`))) ? GY : GYU);
      const row = names.map((p, j) => { const cn = noteCard(ix, p, `n${key + i + j}`); at.set(p, cn); return cn; }), rowH = Math.max(...row.map((c) => c.height));
      let x = x0;
      row.forEach((cn, j) => { if (j) x += W + (related.has(`${names[j - 1]}|${names[j]}`) ? GX : GXU); cn.x = x; cn.y = y; cards.push(cn); right = Math.max(right, x + W); });
      prev = names; prevH = rowH;
    }
    return { bottom: y + prevH, right };
  };
  let groups = 0;
  if (opts.group === false) grid(use, Math.min(6, Math.max(1, Math.ceil(Math.sqrt(use.length)))), 0, 0, 0);
  else {
    const byType = new Map<string, string[]>();
    for (const p of use) { const t = ix.notes.get(p)!.type || "(no type)"; (byType.get(t) ?? byType.set(t, []).get(t)!).push(p); }
    let y = 0, key = 0, before: string[] = [];
    for (const [t, list] of [...byType].sort((a, b) => (layoutTier(a[0], "") ?? 9) - (layoutTier(b[0], "") ?? 9) || a[0].localeCompare(b[0]))) {   // D-0102: boxes top to bottom in tier order
      list.sort((a, b) => ix.notes.get(a)!.subtype.localeCompare(ix.notes.get(b)!.subtype) || ix.notes.get(a)!.title.localeCompare(ix.notes.get(b)!.title) || a.localeCompare(b));
      if (before.length) y += list.some((a) => before.some((b) => related.has(`${a}|${b}`))) ? GY : GYU;   // boxes of notes that are related sit a related gap apart
      const cols = Math.min(GROUP_COLS, Math.max(1, Math.ceil(Math.sqrt(list.length)))), g = grid(list, cols, GROUP_PAD, y + GROUP_PAD, key), color = typeColor(t);
      nodes.push({ id: `g${groups++}`, type: "group", x: 0, y, width: g.right + GROUP_PAD, height: g.bottom + GROUP_PAD - y, label: `${t} (${list.length})`, ...(color ? { color } : {}) });
      y = g.bottom + GROUP_PAD; key += list.length; before = list;
    }
  }
  nodes.push(...cards);          // groups first, so the cards are drawn over them
  const edges: CanvasEdge[] = [];
  if (opts.relations) for (const e of ix.edges) {
    if (!e.to || e.reverse) continue;
    const a = at.get(e.from), b = at.get(e.to); if (!a || !b || a === b) continue;
    edges.push({ id: `e${edges.length}${e.ref ? EDGE_REF_SEP + encodeURIComponent(JSON.stringify(e.ref)) : ""}`, fromNode: a.id, toNode: b.id, ...sideOf(a, b), toEnd: "arrow", ...edgeLook(e.kind) });
  }
  return { doc: { nodes, edges }, notes: use.length, unresolved: 0, capped: chosen.length > use.length, fileName: `Search - ${safe(opts.label || "picked notes")} [${hash(use.join("|"))}]`, groups, hidden: 0 };
}

/** The note a card stands for: a file card, or a text card whose first line is the note's link. Group, "not in vault" and free text cards stand for none. */
export function cardNotePath(node: CanvasNode | undefined): string | null {
  if (!node) return null;
  if (node.type === "file") return node.file && /\.md$/i.test(node.file) ? node.file : null;
  const m = /^\*\*\[\[([^\]|]+)/.exec(node.text ?? "");
  return m ? (/\.md$/i.test(m[1]!) ? m[1]! : m[1] + ".md") : null;
}

/** Notes related to `path` (D-0082): every resolved relationship either way, as the other note's path with the kinds that join them. */
export function relatedNotes(ix: ModelIndex, path: string, kinds?: readonly string[]): Array<{ path: string; kinds: string[] }> {
  const by = new Map<string, Set<string>>(), allow = kinds ? new Set(kinds) : null;
  for (const e of ix.edges) {
    if (!e.to || e.reverse || (allow && !allow.has(e.kind))) continue;
    const other = e.from === path ? e.to : e.to === path ? e.from : null;
    if (other && other !== path && ix.notes.has(other) && !ix.notes.get(other)!.meta.mergedInto) (by.get(other) ?? by.set(other, new Set()).get(other)!).add(e.kind);
  }
  return [...by].map(([p, k]) => ({ path: p, kinds: [...k].sort() })).sort((a, b) => ix.notes.get(a.path)!.title.localeCompare(ix.notes.get(b.path)!.title) || a.path.localeCompare(b.path));
}

/** Notes related to selected notes (D-0084 / UX discovery). `all` touch every selected source; `some` touch 1..N-1 sources, ranked most to least common. Each source counts once regardless of how many edges join it to a candidate. Selected and retired notes are excluded. */
export function commonRelated(ix: ModelIndex, paths: string[], kinds?: readonly string[]): { all: Array<{ path: string; by: Array<{ from: string; kinds: string[] }> }>; some: Array<{ path: string; count: number; by: Array<{ from: string; kinds: string[] }> }> } {
  const given = [...new Set(paths)].filter((p) => ix.notes.has(p)), per = given.map((p) => [p, new Map(relatedNotes(ix, p, kinds).map((r) => [r.path, r.kinds] as const))] as const);
  const count = new Map<string, Array<{ from: string; kinds: string[] }>>();
  for (const [p, m] of per) for (const [q, kinds] of m) if (!given.includes(q)) (count.get(q) ?? count.set(q, []).get(q)!).push({ from: p, kinds });
  const rows = [...count].map(([path, by]) => ({ path, count: by.length, by })).sort((a, b) => b.count - a.count || ix.notes.get(a.path)!.title.localeCompare(ix.notes.get(b.path)!.title) || a.path.localeCompare(b.path));
  return { all: given.length >= 2 ? rows.filter((r) => r.count === given.length).map(({ path, by }) => ({ path, by })) : [], some: rows.filter((r) => r.count < given.length) };
}

/** Workbench-area discovery filters. These govern candidate discovery only, never model meaning.
 * Always provide an unrestricted option because a focused view is not a complete relationship audit. */
export type DiscoveryArea = "document" | "define" | "structure" | "verify";
export const DISCOVERY_KINDS: Record<DiscoveryArea, readonly string[]> = {
  document: ["describes", "trace", "dependsOn", "uses", "references", "supersedes"],
  define: ["hasRequirement", "hasAction", "hasState", "satisfies", "refines", "derivedFrom",
    "performs", "allocatedTo", "specializes", "includes", "extendedBy", "dependsOn", "has"],
  structure: ["hasPart", "hasPort", "hasFlow", "references", "specializes", "allocatedTo",
    "implements", "has", "connects", "binds", "hasState"],
  verify: ["verifies", "hasVerification", "satisfies", "derivedFrom", "refines",
    "trace", "allocatedTo", "hasRequirement", "dependsOn"],
};

/** Fixed boundary for a discovery session: original source(s) and their direct, resolved
 * neighbors under the chosen workflow filter. Re-centering the overlay on a neighbor must
 * not expand this boundary to unrelated second-hop items. */
export function discoveryBoundary(ix: ModelIndex, sources: string[], mode: { workflow?: DiscoveryArea; all?: boolean } = {}): Set<string> {
  const roots = [...new Set(sources)].filter((p) => ix.notes.has(p));
  const kinds = !mode.all && mode.workflow ? DISCOVERY_KINDS[mode.workflow] : undefined;
  const allowed = new Set(roots);
  for (const root of roots) for (const neighbor of relatedNotes(ix, root, kinds)) allowed.add(neighbor.path);
  return allowed;
}

/** Discovery cards exist only in scratch previews. They are not model elements or saved Canvas content. */
export const DISCOVERY_PREFIX = "mdse-discovery:";
const DISCOVERY_MARK = "\n\n*◇ Discovery candidate — select and Keep to retain*";
export const isDiscoveryNode = (n: CanvasNode): boolean => n.id.startsWith(DISCOVERY_PREFIX);

/** Remove all temporary candidates and every line touching one. Never moves kept cards. */
export function clearDiscovery(doc: CanvasDoc): CanvasDoc {
  const temporary = new Set(doc.nodes.filter(isDiscoveryNode).map((n) => n.id));
  return { nodes: doc.nodes.filter((n) => !temporary.has(n.id)).map((n) => ({ ...n })),
    edges: doc.edges.filter((e) => !temporary.has(e.fromNode) && !temporary.has(e.toNode)).map((e) => ({ ...e })) };
}

/** Overlay up to `limit` related notes on a copy of a kept view, preserving all prior card positions.
 * For multiple sources the N-of-N / ... / 1-of-N order comes from commonRelated.
 * Temporary status is encoded in card IDs, not in model notes or extra Canvas schema fields. */
export function discoveryOverlay(doc: CanvasDoc, ix: ModelIndex, sources: string[], limit = 24,
  mode: { workflow?: DiscoveryArea; all?: boolean } = {}): { doc: CanvasDoc; shown: number; available: number } {
  const kept = clearDiscovery(doc), given = [...new Set(sources)].filter((p) => ix.notes.has(p));
  if (!given.length) return { doc: kept, shown: 0, available: 0 };
  const kinds = !mode.all && mode.workflow ? DISCOVERY_KINDS[mode.workflow] : undefined;
  const related = given.length === 1
    ? relatedNotes(ix, given[0]!, kinds).map((r) => r.path)
    : ((r) => [...r.all, ...r.some].map((x) => x.path))(commonRelated(ix, given, kinds));
  const onCanvas = new Set(kept.nodes.map(cardNotePath).filter((p): p is string => !!p));
  const candidates = related.filter((p) => !onCanvas.has(p));
  const chosen = candidates.slice(0, Math.max(0, Math.floor(limit)));
  if (!chosen.length) return { doc: kept, shown: 0, available: candidates.length };
  const before = new Set(kept.nodes.map((n) => n.id));
  const placed = addToCanvas(kept, ix, given[0]!, chosen);
  const renamed = new Map(placed.doc.nodes.filter((n) => !before.has(n.id)).map((n) => [n.id, DISCOVERY_PREFIX + n.id] as const));
  const nodes = placed.doc.nodes.map((n) => renamed.has(n.id) ? { ...n, id: renamed.get(n.id)!, color: "5", text: (n.text ?? "") + DISCOVERY_MARK } : n);
  const edges = placed.doc.edges.map((e) => ({ ...e, fromNode: renamed.get(e.fromNode) ?? e.fromNode, toNode: renamed.get(e.toNode) ?? e.toNode }));
  return { doc: { nodes, edges }, shown: renamed.size, available: candidates.length };
}

/** Keep selected temporary cards, retaining their user-adjusted positions. Other candidates stay temporary. */
export function keepDiscoveryCandidates(doc: CanvasDoc, ix: ModelIndex, paths: string[]): { doc: CanvasDoc; kept: number } {
  const wanted = new Set(paths), renamed = new Map<string, string>();
  const nodes = doc.nodes.map((n) => {
    if (!isDiscoveryNode(n) || !wanted.has(cardNotePath(n) ?? "")) return { ...n };
    const id = n.id.slice(DISCOVERY_PREFIX.length), path = cardNotePath(n)!;
    renamed.set(n.id, id);
    const restored = noteCard(ix, path, id);
    return { ...n, id, color: restored.color, text: (n.text ?? "").replace(DISCOVERY_MARK, "") };
  });
  const edges = doc.edges.map((e) => ({ ...e, fromNode: renamed.get(e.fromNode) ?? e.fromNode, toNode: renamed.get(e.toNode) ?? e.toNode }));
  return { doc: { nodes, edges }, kept: renamed.size };
}

/** Dismiss only the requested temporary candidates, leaving kept cards and other candidates intact. */
export function dismissDiscoveryCandidates(doc: CanvasDoc, paths: string[]): { doc: CanvasDoc; dismissed: number } {
  const wanted = new Set(paths), removed = new Set(doc.nodes.filter((n) => isDiscoveryNode(n) && wanted.has(cardNotePath(n) ?? "")).map((n) => n.id));
  return { doc: { nodes: doc.nodes.filter((n) => !removed.has(n.id)).map((n) => ({ ...n })),
    edges: doc.edges.filter((e) => !removed.has(e.fromNode) && !removed.has(e.toNode)).map((e) => ({ ...e })) }, dismissed: removed.size };
}

/** The tier of a kind of note on a canvas, top first (D-0085): use cases, then requirements, then functions and test cases, then objects. */
// D-0102: layoutTier (below) says which row a note belongs in

/** Adds notes to a canvas that already holds cards (D-0082, D-0083). Cards already there are never moved. Each new note goes beside a note it relates to: next to that note's card when it is on the canvas, else next to the new note it relates to, so related notes sit together and a chain or tree spreads outward from where it joins. Direction counts (D-0085): a part goes under its assembly, a specialized element under the general one, an owned element (requirement, action, state, child) under its owner, and by kind of note a requirement goes under a use case, a function and a test case under a requirement, an object under a function. A new note related to nothing placed goes in the free space below the existing cards, one cluster of related notes after another. Cards are one card size plus a gap (D-0079) apart and overlap nothing. A note already on the canvas is not added twice. With `relations` (the default) lines are drawn between each new card and every note on the canvas it relates to. The input is not changed. */
export function addToCanvas(doc: CanvasDoc, ix: ModelIndex, anchor: string | null, paths: string[], opts: { relations?: boolean } = {}): { doc: CanvasDoc; added: number; present: number; lineIds: string[] } {
  const out: CanvasDoc = { nodes: doc.nodes.map((n) => ({ ...n })), edges: doc.edges.map((e) => ({ ...e })) };
  const onCanvas = new Map<string, CanvasNode>();
  for (const n of out.nodes) { if (isInternalId(n.id)) continue; const p = cardNotePath(n); if (p && !onCanvas.has(p)) onCanvas.set(p, n); }
  const fresh = [...new Set(paths)].filter((p) => ix.notes.has(p) && !onCanvas.has(p)), present = new Set(paths.filter((p) => onCanvas.has(p))).size;
  if (!fresh.length) return { doc: out, added: 0, present, lineIds: [] };
  const taken = new Set(out.nodes.map((n) => n.id)); let k = 0;
  const freshId = (pre: string): string => { while (taken.has(pre + k)) k++; taken.add(pre + k); return pre + k; };
  const cardOf = new Map(fresh.map((p) => [p, noteCard(ix, p, freshId("p"))] as const));
  const solids = out.nodes.filter((n) => n.type !== "group"), at = new Map<string, CanvasNode>(onCanvas), isFresh = new Set(fresh);
  const nb = new Map<string, Set<string>>();                                          // who relates to whom, among the new notes and those already on the canvas
  for (const e of ix.edges) {
    if (!e.to || e.reverse || e.from === e.to || !(isFresh.has(e.from) || isFresh.has(e.to)) || !(isFresh.has(e.from) || onCanvas.has(e.from)) || !(isFresh.has(e.to) || onCanvas.has(e.to))) continue;
    (nb.get(e.from) ?? nb.set(e.from, new Set()).get(e.from)!).add(e.to); (nb.get(e.to) ?? nb.set(e.to, new Set()).get(e.to)!).add(e.from);
  }
  const CX = W + GX, CY = H + GY, FX = W + GXU, FY = H + GYU, title = (p: string): string => ix.notes.get(p)!.title, related = cvRelatedSet(ix);   // FX, FY: the step of the grid new cards go on, the unrelated gap apart (D-0096)
  const rel2 = new Map<string, "below" | "above">();                                   // where `a` goes relative to `b`, from how they are joined
  const OWNS = new Set(["hasPart", "hasChild", "hasAction", "hasState", "hasRequirement"]);
  for (const e of ix.edges) {
    if (!e.to || e.reverse || e.from === e.to) continue;
    if (OWNS.has(e.kind)) { rel2.set(`${e.to}|${e.from}`, "below"); rel2.set(`${e.from}|${e.to}`, "above"); }
    else if (e.kind === "specializes") { rel2.set(`${e.from}|${e.to}`, "below"); rel2.set(`${e.to}|${e.from}`, "above"); }
  }
  const dirOf = (a: string, b: string): "below" | "above" | "side" => {
    const d = rel2.get(`${a}|${b}`); if (d) return d;
    const na = ix.notes.get(a)!, nb2 = ix.notes.get(b)!, ra = layoutTier(na.type, na.subtype), rb = layoutTier(nb2.type, nb2.subtype);   // D-0102
    return ra !== undefined && rb !== undefined && ra !== rb ? (ra > rb ? "below" : "above") : "side";
  };
  const aboveCount = (p: string): number => [...(nb.get(p) ?? [])].filter((q) => dirOf(p, q) === "below").length;   // how many notes must sit over this one
  const tier = (sign: 1 | -1): Array<[number, number]> => { const l: Array<[number, number]> = []; for (let dy = 1; dy <= 24; dy++) for (let dx = -24; dx <= 24; dx++) l.push([dx, sign * dy]); return l.sort((p, q) => Math.abs(p[1]) + 0.45 * Math.abs(p[0]) - Math.abs(q[1]) - 0.45 * Math.abs(q[0]) || (p[0] > 0 ? 0 : 1) - (q[0] > 0 ? 0 : 1) || p[0] - q[0]); };
  const tiers = { below: tier(1), above: tier(-1) };
  const pathOfId = new Map<string, string | null>(solids.map((n) => [n.id, cardNotePath(n)] as const));
  const free = (p: string, c: CanvasNode, x: number, y: number): boolean => solids.every((n) => { const q = pathOfId.get(n.id); return cvClear(x, y, c.width, c.height, n, !!q && related.has(`${p}|${q}`)); });   // far enough from every card: a related gap from a note it relates to, the unrelated gap from any other
  const put = (p: string, x: number, y: number): CanvasNode => { const c = cardOf.get(p)!; c.x = Math.round(x); c.y = Math.round(y); solids.push(c); pathOfId.set(c.id, p); out.nodes.push(c); at.set(p, c); return c; };
  const base = { x: solids.length ? Math.min(...solids.map((n) => n.x)) : 0, y: solids.length ? Math.max(...solids.map((n) => n.y + n.height)) + GYU : 0 };
  const rings: Array<Array<[number, number]>> = [];                                  // grid steps around a card, nearest first, right before left
  for (let r = 1; r <= 40; r++) { const ring: Array<[number, number]> = []; for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (Math.max(Math.abs(dx), Math.abs(dy)) === r) ring.push([dx, dy]); ring.sort((p, q) => Math.abs(p[0]) + Math.abs(p[1]) - Math.abs(q[0]) - Math.abs(q[1]) || (p[0] > 0 ? 0 : 1) - (q[0] > 0 ? 0 : 1) || Math.abs(p[1]) - Math.abs(q[1]) || p[1] - q[1]); rings.push(ring); }
  const placeNear = (p: string, ref: CanvasNode, refPath: string): void => {          // beside, under or over `refPath`'s card by how they are joined, and as close as it can be to every other placed note this one relates to
    const c = cardOf.get(p)!, others = [...(nb.get(p) ?? [])].map((q) => [q, at.get(q)] as const).filter((o): o is readonly [string, CanvasNode] => !!o[1]), d = dirOf(p, refPath);
    if (others.length > 1) {
      let best: { x: number; y: number; score: number } | null = null;
      for (const [, o] of others) for (const ring of rings.slice(0, 5)) for (const [dx, dy] of ring) {
        const x = o.x + dx * FX, y = o.y + dy * FY; if (!free(p, c, x, y)) continue;
        const score = others.reduce((sum, [q, n]) => { const w = dirOf(p, q), off = (w === "below" && y < n.y + n.height) || (w === "above" && y + c.height > n.y) ? 4 : 0; return sum + off + Math.abs(n.x - x) / CX + Math.abs(n.y - y) / CY; }, 0);
        if (!best || score < best.score - 1e-9) best = { x, y, score };
      }
      if (best) { put(p, best.x, best.y); return; }
    }
    if (d !== "side") for (const [dx, dy] of tiers[d]) {
      if (Math.abs(dy) * FY < (d === "below" ? ref.height : c.height) + GY - 1e-6) continue;           // under or over means a whole related gap under or over, not beside and a little lower
      if (free(p, c, ref.x + dx * FX, ref.y + dy * FY)) { put(p, ref.x + dx * FX, ref.y + dy * FY); return; }
    }
    for (const ring of rings) for (const [dx, dy] of ring) if (free(p, c, ref.x + dx * FX, ref.y + dy * FY)) { put(p, ref.x + dx * FX, ref.y + dy * FY); return; }
    put(p, ref.x + 61 * FX, ref.y);
  };
  const spread = (queue: string[]): void => {                                       // breadth first: each new note beside the one it relates to
    while (queue.length) {
      const from = queue.shift()!, ref = at.get(from)!;
      for (const q of [...(nb.get(from) ?? [])].filter((x) => isFresh.has(x) && !at.has(x) ).sort((x, y) => title(x).localeCompare(title(y)) || x.localeCompare(y))) { placeNear(q, ref, from); queue.push(q); }
    }
  };
  const around = [...onCanvas.keys()].filter((p) => [...(nb.get(p) ?? [])].some((q) => isFresh.has(q)));
  around.sort((x, y) => (x === anchor ? -1 : 0) - (y === anchor ? -1 : 0));
  spread(around);
  let cursor = 0;                                                                   // free space below the existing cards for notes related to nothing placed
  const seed = (p: string): void => { const c = cardOf.get(p)!; for (;; cursor++) { const x = base.x + (cursor % 6) * FX, y = base.y + Math.floor(cursor / 6) * FY; if (free(p, c, x, y)) { put(p, x, y); cursor++; return; } } };
  const left = fresh.filter((p) => !at.has(p)).sort((x, y) => aboveCount(x) - aboveCount(y) || (nb.get(y)?.size ?? 0) - (nb.get(x)?.size ?? 0) || title(x).localeCompare(title(y)) || x.localeCompare(y));
  for (const p of left) { if (at.has(p)) continue; seed(p); spread([p]); }
  const lineIds: string[] = [];
  if (opts.relations !== false) for (const e of ix.edges) {
    if (!e.to || e.reverse || !(isFresh.has(e.from) || isFresh.has(e.to))) continue;
    const f = at.get(e.from), t = at.get(e.to); if (!f || !t || f === t) continue;
    const id = freshId("a") + (e.ref ? EDGE_REF_SEP + encodeURIComponent(JSON.stringify(e.ref)) : "");
    out.edges.push({ id, fromNode: f.id, toNode: t.id, ...sideOf(f, t), toEnd: "arrow", ...edgeLook(e.kind) }); lineIds.push(id);
  }
  return { doc: out, added: fresh.length, present, lineIds };
}

/** Puts notes on a canvas as one row directly below a parent's card (D-0090), in the order of D-0166 (toward any other parent on the canvas), each joined by a line from the bottom of the parent to its top. A card that is already on the canvas stays where it is and only gets its line. A slot that another card holds is skipped along the same row. The parent is added first when it is not there. */
export function addChildren(doc: CanvasDoc, ix: ModelIndex, parent: string, paths: string[], opts: { relations?: boolean } = {}): { doc: CanvasDoc; added: number; present: number; lineIds: string[] } {
  let cur: CanvasDoc = { nodes: doc.nodes.map((n) => ({ ...n })), edges: doc.edges.map((e) => ({ ...e })) }, extra = 0;
  const find = (d: CanvasDoc, p: string): CanvasNode | undefined => d.nodes.find((n) => n.type !== "group" && !isInternalId(n.id) && cardNotePath(n) === p);
  if (!ix.notes.has(parent)) return { doc: cur, added: 0, present: 0, lineIds: [] };
  if (!find(cur, parent)) { const r = addToCanvas(cur, ix, null, [parent], { relations: false }); cur = r.doc; extra = r.added; }
  const pc = find(cur, parent)!, kids = [...new Set(paths)].filter((p) => p !== parent && ix.notes.has(p)).sort((a, b) => ix.notes.get(a)!.title.localeCompare(ix.notes.get(b)!.title) || a.localeCompare(b));
  const there = new Set(kids.filter((p) => find(cur, p))), fresh = kids.filter((p) => !there.has(p));
  /* D-0166: the new row is in the order of each child's parents on the canvas. A child of this parent alone sits under it; a child that another
     parent on the canvas also owns goes toward that parent, so shared children sit between their parents. Where the parents are stacked, the
     higher parent counts as the left one. Children with the same parents stay together, in name order. */
  const OWNS = new Set(["hasPart", "hasChild", "hasAction", "hasState", "hasRequirement"]), mid = (c: CanvasNode): number => c.x + c.width / 2;
  const owners = new Map<string, Set<string>>();
  for (const e of ix.edges) {
    if (!e.to || e.reverse || e.from === e.to) continue;
    const [kid, over] = OWNS.has(e.kind) ? [e.to, e.from] : e.kind === "specializes" ? [e.from, e.to] : [null, null];
    if (kid && over && over !== parent && fresh.includes(kid) && find(cur, over)) (owners.get(kid) ?? owners.set(kid, new Set()).get(kid)!).add(over);
  }
  const placeKey = new Map(fresh.map((p) => {
    const cs = [pc, ...[...(owners.get(p) ?? [])].map((q) => find(cur, q)!)];
    return [p, { at: Math.round(cs.reduce((s, c) => s + mid(c), 0) / cs.length), lean: cs.reduce((s, c) => s + c.y, 0) / cs.length, block: [...(owners.get(p) ?? [])].sort().join("\u0001") }] as const;
  }));
  fresh.sort((a, b) => { const ka = placeKey.get(a)!, kb = placeKey.get(b)!; return ka.at - kb.at || ka.lean - kb.lean || ka.block.localeCompare(kb.block) || ix.notes.get(a)!.title.localeCompare(ix.notes.get(b)!.title) || a.localeCompare(b); });
  const taken = new Set(cur.nodes.map((n) => n.id)); let k = 0; const nid = (pre: string): string => { while (taken.has(pre + k)) k++; taken.add(pre + k); return pre + k; };
  const CXU = W + GXU, CY = H + GY, solids = cur.nodes.filter((n) => n.type !== "group"), related = cvRelatedSet(ix), pathOfId = new Map(solids.map((n) => [n.id, cardNotePath(n)] as const));   // a row of parts is the unrelated gap apart (D-0096): parts of one assembly are not related to each other
  const free = (p: string, x: number, y: number, w: number, h: number): boolean => solids.every((n) => { const q = pathOfId.get(n.id); return cvClear(x, y, w, h, n, !!q && related.has(`${p}|${q}`)); });
  const y0 = pc.y + pc.height + GY, n = fresh.length;
  const cards = fresh.map((p) => noteCard(ix, p, nid("c")));
  /* the wanted slots are centred under the parent; a held slot moves to the nearest free one on the same row, and the row is pushed down only when the row cannot hold them */
  const cx0 = pc.x + pc.width / 2, slots: number[] = []; let y = y0;
  for (let tries = 0; tries < 20; tries++, y += CY) {
    slots.length = 0; const used = new Set<number>(), order = cards.map((_, i) => i);
    const want = (i: number): number => cx0 + (i - (n - 1) / 2) * CXU - cards[i]!.width / 2;
    let ok = true;
    for (const i of order) {
      let best: number | null = null;
      for (let d = 0; d <= 80 && best === null; d++) for (const sgn of d === 0 ? [0] : [1, -1]) { const x = Math.round(want(i) + sgn * d * CXU); if (!used.has(x) && free(fresh[i]!, x, y, cards[i]!.width, cards[i]!.height)) { best = x; break; } }
      if (best === null) { ok = false; break; }
      used.add(best); slots[i] = best;
    }
    if (ok) break;
  }
  cards.forEach((c, i) => { c.x = slots[i]!; c.y = Math.round(y); cur.nodes.push(c); solids.push(c); pathOfId.set(c.id, fresh[i]!); });
  const lineIds: string[] = [];
  if (opts.relations !== false) {
    const on = new Map(kids.map((p) => [p, find(cur, p)!] as const));
    for (const e of ix.edges) {
      if (e.kind !== "hasPart" || !e.to || e.reverse || e.from !== parent || !on.has(e.to)) continue;
      const c = on.get(e.to)!, label = edgeName(e.kind);
      if (cur.edges.some((x) => x.fromNode === pc.id && x.toNode === c.id && (x.label ?? "") === label)) continue;
      const id = nid("a") + (e.ref ? EDGE_REF_SEP + encodeURIComponent(JSON.stringify(e.ref)) : "");
      cur.edges.push({ id, fromNode: pc.id, toNode: c.id, fromSide: "bottom", toSide: "top", toEnd: "arrow", ...edgeLook(e.kind) }); lineIds.push(id);
    }
  }
  return { doc: cur, added: fresh.length + extra, present: there.size, lineIds };
}

/** Reconcile inclusion only for a list's displayed scope. Outside cards, free text,
 * groups and the coordinates of all retained cards are unchanged. Removing a card also
 * removes its incident Canvas lines, but never mutates the authoritative SysML model. */
export function updateIncludedCanvas(doc: CanvasDoc, ix: ModelIndex, scope: string[], checked: string[],
  anchor: string | null = null, directChildren: string[] = []):
  { doc: CanvasDoc; added: number; removed: number; unchanged: number } {
  const allowed = new Set(scope.filter((p) => ix.notes.has(p)));
  const desired = new Set(checked.filter((p) => allowed.has(p)));
  const existing = new Set(doc.nodes.filter((n) => !isDiscoveryNode(n)).map(cardNotePath).filter((p): p is string => !!p));
  const removedIds = new Set(doc.nodes.filter((n) => {
    if (n.type === "group" || isDiscoveryNode(n)) return false;
    const path = cardNotePath(n);
    return !!path && allowed.has(path) && !desired.has(path);
  }).map((n) => n.id));
  const original: CanvasDoc = {
    nodes: doc.nodes.filter((n) => !removedIds.has(n.id)).map((n) => ({ ...n })),
    edges: doc.edges.filter((e) => !removedIds.has(e.fromNode) && !removedIds.has(e.toNode)).map((e) => ({ ...e })),
  };
  const missing = [...desired].filter((p) => !existing.has(p));
  const child = anchor && (desired.has(anchor) || (!allowed.has(anchor) && existing.has(anchor)))
    ? missing.filter((p) => directChildren.includes(p)) : [];
  const rest = missing.filter((p) => !child.includes(p));
  const placed = child.length && anchor ? addChildren(original, ix, anchor, child) : { doc: original, added: 0 };
  const other = rest.length ? addToCanvas(placed.doc, ix, anchor, rest) : { doc: placed.doc, added: 0 };
  const refreshed = refreshCanvas(other.doc, ix, { completeRelationships: true });
  return { doc: refreshed.doc, added: placed.added + other.added, removed: removedIds.size,
    unchanged: [...desired].filter((p) => existing.has(p)).length };
}

/** Collapse and expand (D-0094). The collapsed state lives on the card itself, as a last line "▸ +N hidden" (N = direct parts not on the canvas), so it survives saving and needs no sidecar. A card with no marker is expanded. */
const CV_COLLAPSE_RE = /<br><small>▸ \+\d+ hidden<\/small>$/;
export const isCollapsed = (n: CanvasNode | undefined): boolean => !!n && n.type === "text" && CV_COLLAPSE_RE.test(n.text ?? "");
const cvMark = (n: CanvasNode, count: number): void => { n.text = (n.text ?? "").replace(CV_COLLAPSE_RE, ""); if (count > 0) { n.text += `<br><small>▸ +${count} hidden</small>`; n.height = Math.max(n.height, H + 24); } };
const cvParts = (ix: ModelIndex, p: string): string[] => [...new Set(ix.edges.filter((e) => e.kind === "hasPart" && e.to && !e.reverse && e.from === p && e.to !== p && ix.notes.has(e.to)).map((e) => e.to!))];
const cvFind = (d: CanvasDoc, p: string): CanvasNode | undefined => d.nodes.find((n) => n.type !== "group" && !isInternalId(n.id) && cardNotePath(n) === p);

/** Removes cards from a canvas with their lines (D-0095). A card in `gone` stays, with everything that hangs only below it, when a line joins it to a card that is neither in `gone` nor in `owners` (the cards whose part lines may go with it): another shown assembly, a line the person drew. Returns how many cards were removed. */
function cvPrune(out: CanvasDoc, gone: Set<string>, owners: Set<string>): number {
  for (let again = true; again;) {
    again = false;
    for (const e of out.edges) {
      const a = gone.has(e.fromNode), b = gone.has(e.toNode);
      if (a === b) continue;
      const inner = a ? e.fromNode : e.toNode, outer = a ? e.toNode : e.fromNode;
      if (owners.has(outer)) continue;
      if (gone.delete(inner)) again = true;
    }
  }
  const before = out.nodes.length;
  out.nodes = out.nodes.filter((n) => !gone.has(n.id)); out.edges = out.edges.filter((e) => !gone.has(e.fromNode) && !gone.has(e.toNode));
  return before - out.nodes.length;
}
const cvMissing = (doc: CanvasDoc, ix: ModelIndex, p: string): number => cvParts(ix, p).filter((q) => !cvFind(doc, q)).length;
/** The visible branch of a card (D-0095): the cards of its parts that are on the canvas, found through hasPart, by path with their depth below it (the card itself is 0). */
function cvBranch(doc: CanvasDoc, ix: ModelIndex, root: string): Map<string, number> {
  const depth = new Map<string, number>([[root, 0]]), q = [root];
  while (q.length) { const p = q.shift()!, d = depth.get(p)!; for (const k of cvParts(ix, p)) if (!depth.has(k) && cvFind(doc, k)) { depth.set(k, d + 1); q.push(k); } }
  return depth;
}
const cvClone = (doc: CanvasDoc): CanvasDoc => ({ nodes: doc.nodes.map((n) => ({ ...n })), edges: doc.edges.map((e) => ({ ...e })) });

/** Collapse a note card: the cards of its parts, and of their parts and so on, are removed from the canvas with their lines, and the card is marked "+N hidden". A part card stays when something outside the collapsing branch is joined to it (another assembly that is shown, a line the person drew), and so do the cards below it. Nothing in the vault changes. */
export function collapseCard(doc: CanvasDoc, ix: ModelIndex, parent: string): { doc: CanvasDoc; hidden: number; kept: number } {
  const out = cvClone(doc), pc = cvFind(out, parent); if (!pc || pc.type !== "text") return { doc: out, hidden: 0, kept: 0 };
  const branch = new Set<string>(), st = [parent];                                   // card ids of the parts below, found through hasPart
  while (st.length) { const x = st.pop()!; for (const q of cvParts(ix, x)) { const c = cvFind(out, q); if (c && c.id !== pc.id && !branch.has(c.id)) { branch.add(c.id); st.push(q); } } }
  const hidden = cvPrune(out, branch, new Set([pc.id])), n = cvMissing(out, ix, parent);
  cvMark(pc, n);
  return { doc: out, hidden, kept: cvParts(ix, parent).length - n };
}

/** Collapse one layer (D-0095): the deepest layer of cards under the card is removed with its lines, and each card that lost parts is marked "+N hidden". The same keep rule as collapseCard applies. A card with nothing shown below it is left alone. */
export function collapseLayer(doc: CanvasDoc, ix: ModelIndex, parent: string): { doc: CanvasDoc; hidden: number } {
  const out = cvClone(doc), pc = cvFind(out, parent); if (!pc || pc.type !== "text") return { doc: out, hidden: 0 };
  const depth = cvBranch(out, ix, parent), deepest = Math.max(...depth.values());
  if (deepest < 1) return { doc: out, hidden: 0 };
  const ids = (pick: (d: number) => boolean): Set<string> => new Set([...depth].filter(([, d]) => pick(d)).map(([p]) => cvFind(out, p)!.id));
  const hidden = cvPrune(out, ids((d) => d === deepest), ids((d) => d < deepest));
  for (const [p, d] of depth) if (d === deepest - 1) { const c = cvFind(out, p); const n = cvMissing(out, ix, p); if (c && c.type === "text" && n > 0) cvMark(c, n); }
  return { doc: out, hidden };
}

/** Expand a collapsed card: its direct parts are added as one row under it (as addChildren does, D-0090) and the marker is removed. A part that has parts of its own comes back collapsed, so a tree is opened one layer at a time. Cards that were moved before the collapse are placed again by the row rules. */
export function expandCard(doc: CanvasDoc, ix: ModelIndex, parent: string): { doc: CanvasDoc; added: number; present: number } {
  const pc0 = cvFind(doc, parent); if (!pc0 || pc0.type !== "text") return { doc, added: 0, present: 0 };
  const had = new Set(doc.nodes.map((n) => n.id)), r = addChildren(doc, ix, parent, cvParts(ix, parent));
  const out = r.doc, pc = cvFind(out, parent)!;
  cvMark(pc, 0);
  for (const n of out.nodes) if (!had.has(n.id) && n.type === "text") { const p = cardNotePath(n); if (p && cvParts(ix, p).length) cvMark(n, cvParts(ix, p).filter((q) => !cvFind(out, q)).length); }
  return { doc: out, added: r.added, present: r.present };
}

/** One call for a button or a click: collapse an expanded card, expand a collapsed one. A card with no parts is left alone. */
export function toggleCard(doc: CanvasDoc, ix: ModelIndex, parent: string): { doc: CanvasDoc; action: "collapsed" | "expanded" | "none"; changed: number } {
  const c = cvFind(doc, parent);
  if (!c || !cvParts(ix, parent).length) return { doc, action: "none", changed: 0 };
  if (isCollapsed(c)) { const r = expandCard(doc, ix, parent); return { doc: r.doc, action: "expanded", changed: r.added }; }
  const r = collapseCard(doc, ix, parent); return { doc: r.doc, action: r.hidden ? "collapsed" : "none", changed: r.hidden };
}

/** Expand one layer (D-0095): every card in the card's visible branch that has parts not on the canvas (the card itself, and the cards of parts already shown) gets its direct parts, so each branch grows by one layer. */
export function expandLayer(doc: CanvasDoc, ix: ModelIndex, parent: string): { doc: CanvasDoc; added: number } {
  if (!cvFind(doc, parent)) return { doc, added: 0 };
  let cur = doc, added = 0;
  for (const p of [...cvBranch(doc, ix, parent).keys()].filter((q) => cvMissing(doc, ix, q) > 0)) { const r = expandCard(cur, ix, p); cur = r.doc; added += r.added; }
  return { doc: cur, added };
}

/** Expand all layers (D-0095): expands layer after layer until every part below the card is on the canvas, or the canvas holds the chosen limit of cards (then `capped` is true). A part that is its own ancestor is added once. */
export function expandAll(doc: CanvasDoc, ix: ModelIndex, parent: string): { doc: CanvasDoc; added: number; capped: boolean } {
  let cur = doc, added = 0, capped = false;
  for (;;) {
    if (cur.nodes.length >= canvasCapNow()) { capped = [...cvBranch(cur, ix, parent).keys()].some((q) => cvMissing(cur, ix, q) > 0); break; }
    const r = expandLayer(cur, ix, parent); if (!r.added) break;
    cur = r.doc; added += r.added;
  }
  return { doc: cur, added, capped };
}

export type CardAction = "toggle" | "collapseLayer" | "expandLayer" | "collapseAll" | "expandAll";
/** One entry point for the panel and the commands (D-0094, D-0095). `changed` is the number of cards removed or added. */
export function cardAction(doc: CanvasDoc, ix: ModelIndex, parent: string, kind: CardAction): { doc: CanvasDoc; action: "collapsed" | "expanded" | "none"; changed: number; capped: boolean } {
  if (!cvFind(doc, parent) || !cvParts(ix, parent).length) return { doc, action: "none", changed: 0, capped: false };
  if (kind === "toggle") { const r = toggleCard(doc, ix, parent); return { ...r, capped: false }; }
  if (kind === "collapseLayer") { const r = collapseLayer(doc, ix, parent); return { doc: r.doc, action: r.hidden ? "collapsed" : "none", changed: r.hidden, capped: false }; }
  if (kind === "collapseAll") { const r = collapseCard(doc, ix, parent); return { doc: r.doc, action: r.hidden ? "collapsed" : "none", changed: r.hidden, capped: false }; }
  if (kind === "expandLayer") { const r = expandLayer(doc, ix, parent); return { doc: r.doc, action: r.added ? "expanded" : "none", changed: r.added, capped: false }; }
  const r = expandAll(doc, ix, parent); return { doc: r.doc, action: r.added ? "expanded" : "none", changed: r.added, capped: r.capped };
}

/** Canvas refresh (D-0091): brings the note cards of a canvas up to date with the vault. A card is redrawn from its note (name, part number or id, colour, size) where it is; a note that is retired shows red with the note it went into; a note that is not in the vault any more shows red as "not found". Where the canvas has lines the Workbench drew, lines whose relationship no longer exists are removed, labels are updated, and lines for relationships between cards that are now in the vault are added. Positions never change and the person's own lines and cards are left alone. When a Workbench add operation calls completeRelationships, all existing modeled connections between visible notes are rebuilt even if the canvas had no prior generated lines. */
export function refreshCanvas(doc: CanvasDoc, ix: ModelIndex, opts: { completeRelationships?: boolean } = {}): { doc: CanvasDoc; redrawn: number; missing: number; linesAdded: number; linesRemoved: number } {
  const out: CanvasDoc = { nodes: doc.nodes.map((n) => ({ ...n })), edges: doc.edges.map((e) => ({ ...e })) };
  let redrawn = 0, missing = 0;
  const cardOf = new Map<string, CanvasNode>();
  for (const n of out.nodes) {
    if (n.type === "group" || isInternalId(n.id)) continue;
    const p = cardNotePath(n); if (!p) continue;
    if (!ix.notes.has(p)) {
      if (n.type === "text" && n.color !== RETIRED_COLOR) { n.color = RETIRED_COLOR; redrawn++; }
      if (n.type === "text" && n.text && !/not found/.test(n.text)) n.text += "<br><small>note not found</small>";
      missing++; continue;
    }
    if (!cardOf.has(p)) cardOf.set(p, n);
    if (n.type === "text") {
      const fresh = noteCard(ix, p, n.id), before = JSON.stringify([n.text, n.color, n.height]);
      const was = isCollapsed(n);
      n.text = fresh.text; n.height = fresh.height; if (was) cvMark(n, cvParts(ix, p).filter((q) => !cvFind(out, q)).length); if (fresh.color) n.color = fresh.color; else delete n.color;
      if (JSON.stringify([n.text, n.color, n.height]) !== before) redrawn++;
    } else {
      const want = ix.notes.get(p)!.meta.mergedInto ? RETIRED_COLOR : typeColor(ix.notes.get(p)!.type, ix.notes.get(p)!.subtype);
      if (want && n.color !== want) { n.color = want; redrawn++; }
    }
  }
  const drawn = (e: CanvasEdge): boolean => new RegExp(`^[ea]\\d+(?:${EDGE_REF_SEP}.*)?$`).test(e.id);                          // ids the Workbench gives; a line the person drew has another id
  const pathOf = new Map(out.nodes.map((n) => [n.id, n.type === "group" ? null : cardNotePath(n)] as const));
  const labelOf = (e: { kind: string; label: string }): string => edgeName(e.kind);
  const real = ix.edges.filter((e) => e.to && !e.reverse && e.from !== e.to);
  let linesRemoved = 0, linesAdded = 0;
  const hadDrawn = out.edges.some(drawn);
  out.edges = out.edges.filter((e) => {
    if (!drawn(e)) return true;
    const a = pathOf.get(e.fromNode), b = pathOf.get(e.toNode); if (!a || !b || !ix.notes.has(a) || !ix.notes.has(b)) return true;
    const live = real.some((r) => r.from === a && r.to === b && labelOf(r) === (e.label ?? ""));
    if (!live) linesRemoved++;
    return live;
  });
  if (hadDrawn || opts.completeRelationships) {
    const taken = new Set(out.edges.map((e) => e.id)); let k = 0;
    for (const r of real) {
      const f = cardOf.get(r.from), t = cardOf.get(r.to!); if (!f || !t || f === t) continue;
      const label = labelOf(r);
      if (out.edges.some((e) => e.fromNode === f.id && e.toNode === t.id && (e.label ?? "") === label)) continue;
      while (taken.has("a" + k)) k++; taken.add("a" + k);
      out.edges.push({ id: "a" + k + (r.ref ? EDGE_REF_SEP + encodeURIComponent(JSON.stringify(r.ref)) : ""), fromNode: f.id, toNode: t.id, ...sideOf(f, t), toEnd: "arrow", ...edgeLook(r.kind) }); linesAdded++;
    }
  }
  return { doc: out, redrawn, missing, linesAdded, linesRemoved };
}

/** D-0102: the row a kind of note is placed in, top to bottom: 0 actors, 1 use cases, 2 requirements, 3 functions with states, flows and verification beside them, 4 interfaces, 5 objects. `undefined` is a side note (issues, info, documents, diagrams...), which goes in a column to the right of the note it relates to. */
export function layoutTier(type: string, subtype = ""): number | undefined {
  switch (type) {
    case "Actor": return 0;
    case "Use Case": return 1;
    case "Requirement": return 2;
    case "Behavior": case "Functional Flow": case "Condition": case "Verification": case "Procedure": case "Result": case "Setup": return 3;
    case "Object": return subtype === "interface" ? 4 : 5;
    default: return undefined;
  }
}
const TIER_SLOT: Record<string, number | undefined> = { Behavior: 0, "Functional Flow": 1, Condition: 2, Verification: 3, Procedure: 3, Result: 3, Setup: 3 };   // left to right inside the row of functions

/** D-0168: the left-to-right order d3-dag gives the cards of one connected group, its rows fixed to ours, with its crossing reduction (layer sweeps).
 * Used only where the placement rules leave a free choice: the order of cards with no parent on the canvas (usually the top row); everything
 * below follows from it by D-0166, and inside a block the order stays by name. Notes go in by name so the same notes always give the same order. Any failure of the library falls back to name order. */
function dagOrder(members: string[], row: Map<string, number>, down: Map<string, Set<string>>, title: (p: string) => string): Map<string, number> {
  const out = new Map<string, number>(), inSet = new Set(members);
  if (members.length < 3) return out;
  try {
    const g = d3dag.graph(), node = new Map<string, any>();
    for (const p of [...members].sort((a, b) => title(a).localeCompare(title(b)) || a.localeCompare(b))) node.set(p, g.node(p));
    let links = 0;
    for (const p of members) for (const c of down.get(p) ?? []) if (inSet.has(c) && row.get(c)! > row.get(p)!) { g.link(node.get(p), node.get(c)); links++; }
    if (!links) return out;
    d3dag.sugiyama().layering(d3dag.layeringSimplex().rank((n: any) => row.get(n.data)).group((n: any) => String(row.get(n.data))))
      .decross(d3dag.decrossTwoLayer()).coord(d3dag.coordGreedy()).nodeSize([1, 1])(g);
    for (const p of members) out.set(p, node.get(p).x);
  } catch { out.clear(); }
  return out;
}

/** Lines that cross between the rows of one connected group, each line straight from the middle of the upper card to the middle of the lower one
 * (D-0168). Used only to choose between two orders of the same cards; Obsidian draws curves, so it is a measure, not the picture. */
function rowCrossings(members: string[], rel: Map<string, Set<string>>, row: Map<string, number>, px: Map<string, number>): number {
  const seg: Array<[string, string, number, number, number, number]> = [];
  for (const a of members) for (const b of rel.get(a) ?? []) { if (!px.has(b) || a >= b || row.get(a) === row.get(b)) continue; const [u, l] = row.get(a)! < row.get(b)! ? [a, b] : [b, a]; seg.push([u, l, px.get(u)!, row.get(u)! + 0.5, px.get(l)!, row.get(l)!]); }
  const side = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
  let n = 0;
  for (let i = 0; i < seg.length; i++) for (let j = i + 1; j < seg.length; j++) {
    const [a1, b1, x1, y1, x2, y2] = seg[i]!, [a2, b2, x3, y3, x4, y4] = seg[j]!;
    if (a1 === a2 || a1 === b2 || b1 === a2 || b1 === b2) continue;
    if (side(x3, y3, x4, y4, x1, y1) * side(x3, y3, x4, y4, x2, y2) < 0 && side(x1, y1, x2, y2, x3, y3) * side(x1, y1, x2, y2, x4, y4) < 0) n++;
  }
  return n;
}

/** The rows of D-0089 and D-0102 for these notes: where each goes, given its height, from the origin down and to the right. Nothing is drawn here. */
export function layoutRows(ix: ModelIndex, paths: string[], hOf: (p: string) => number, ox: number, oy: number): Map<string, { x: number; y: number }> {
  const inSet = new Set(paths), CX = W + GX, CU = W + GXU, rset = cvRelatedSet(ix);
  if (!paths.length) return new Map();
  const title = (p: string): string => ix.notes.get(p)?.title ?? p, typeOf = (p: string): string => ix.notes.get(p)?.type ?? "";   // a group card stands for several notes and may have no note of its own
  const tierOf = (p: string): number | undefined => layoutTier(typeOf(p), ix.notes.get(p)?.subtype ?? ""), slot = (p: string): number => TIER_SLOT[typeOf(p)] ?? 9;
  const OWNS = new Set(["hasPart", "hasChild", "hasAction", "hasState", "hasRequirement"]);
  const rel = new Map<string, Set<string>>(), down = new Map<string, Set<string>>(), up = new Map<string, Set<string>>();
  const link = (m: Map<string, Set<string>>, a: string, b: string): void => { (m.get(a) ?? m.set(a, new Set()).get(a)!).add(b); };
  const reaches = (a: string, b: string): boolean => { const seen = new Set<string>(), st = [a]; while (st.length) { const x = st.pop()!; if (x === b) return true; if (seen.has(x)) continue; seen.add(x); for (const y of down.get(x) ?? []) st.push(y); } return false; };
  const above = (a: string, b: string): void => { if (a === b || down.get(a)?.has(b) || reaches(b, a)) return; link(down, a, b); link(up, b, a); };
  const edges = ix.edges.filter((e) => e.to && !e.reverse && e.from !== e.to && inSet.has(e.from) && inSet.has(e.to));
  for (const e of edges) { link(rel, e.from, e.to!); link(rel, e.to!, e.from); }
  for (const e of edges) { if (OWNS.has(e.kind)) above(e.from, e.to!); else if (e.kind === "specializes") above(e.to!, e.from); }
  for (const e of edges) { if (OWNS.has(e.kind) || e.kind === "specializes") continue; const ta = tierOf(e.from), tb = tierOf(e.to!); if (ta !== undefined && tb !== undefined && ta !== tb) ta < tb ? above(e.from, e.to!) : above(e.to!, e.from); }
  const row = new Map<string, number>(), rowOf = (p: string): number => { const k = row.get(p); if (k !== undefined) return k; const r = Math.max(-1, ...[...(up.get(p) ?? [])].map(rowOf)) + 1; row.set(p, r); return r; };
  for (const p of paths) rowOf(p);
  /* connected groups of notes; a note with no relationship to any other on the canvas goes to the grid */
  const comp = new Map<string, number>(); let nc = 0;
  const sideSet = new Set<string>(), anchorOf = new Map<string, string>();            // D-0102: a side note (issue, info, document...) goes in a column to the right of the note it relates to
  for (const p of paths) if (tierOf(p) === undefined) { const a = [...(rel.get(p) ?? [])].filter((q) => tierOf(q) !== undefined).sort((x, y) => title(x).localeCompare(title(y)) || x.localeCompare(y))[0]; if (a) { sideSet.add(p); anchorOf.set(p, a); } }
  for (const p of paths) { if (comp.has(p) || sideSet.has(p) || !rel.get(p)?.size) continue; const st = [p]; comp.set(p, nc); while (st.length) for (const q of rel.get(st.pop()!) ?? []) if (!comp.has(q) && !sideSet.has(q)) { comp.set(q, nc); st.push(q); } nc++; }
  const pos = new Map<string, { x: number; y: number }>();
  let cursorX = ox, bottom = oy;
  const comps = [...Array(nc).keys()].map((c) => paths.filter((p) => comp.get(p) === c)).sort((a, b) => b.length - a.length || title(a[0]!).localeCompare(title(b[0]!)));
  for (const members of comps) {
    const rows = new Map<number, string[]>(); for (const p of members) (rows.get(row.get(p)!) ?? rows.set(row.get(p)!, []).get(row.get(p)!)!).push(p);
    const keys = [...rows.keys()].sort((a, b) => a - b), px = new Map<string, number>();
    let dOrder = dagOrder(members, row, down, title);
    const sweep = (list: string[], want: Map<string, number>): void => { let prev = -Infinity, before = ""; for (const p of list) { const step = before && rset.has(`${before}|${p}`) ? CX : CU, x = prev === -Infinity ? (want.get(p) ?? 0) : Math.max(prev + step, want.get(p) ?? prev + step); px.set(p, x); prev = x; before = p; } };   // neighbours in a row: a related gap if the notes are related, else the unrelated gap (D-0096)
    const bary = (p: string, side: Map<string, Set<string>>): number | undefined => { const xs = [...(side.get(p) ?? [])].filter((q) => px.has(q)).map((q) => px.get(q)!); return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined; };
    const arrange = (): void => {
      px.clear();
      for (const r of keys) {                                                  // D-0166: children with the same parents are one block, the blocks in the order of their parents
        const list = rows.get(r)!, want = new Map<string, number>(), lean = new Map<string, number>(), block = new Map<string, string>();
        for (const p of list) {
          const b = bary(p, up); if (b !== undefined) want.set(p, Math.round(b));
          const ps = [...(up.get(p) ?? [])].filter((q) => px.has(q));
          lean.set(p, ps.length ? ps.reduce((s, q) => s + row.get(q)!, 0) / ps.length : 0);   // parents stacked over one another: the higher parent counts as the left one
          block.set(p, ps.map((q) => `${title(q)}\u0000${q}`).sort().join("\u0001"));
        }
        const sharesUp = (p: string): number => Number([...(down.get(p) ?? [])].some((c) => [...(up.get(c) ?? [])].some((q) => q !== p && up.get(p)?.has(q))));   // a subassembly that shares parts with its own parent goes right of the parent's other children, so those stay left (D-0166)
        list.sort((a, b) => (want.has(a) && want.has(b) ? want.get(a)! - want.get(b)! : Number(want.has(b)) - Number(want.has(a))) || lean.get(a)! - lean.get(b)! || block.get(a)!.localeCompare(block.get(b)!) || sharesUp(a) - sharesUp(b) || slot(a) - slot(b) || (!want.has(a) && !want.has(b) ? (dOrder.get(a) ?? 0) - (dOrder.get(b) ?? 0) : 0) || title(a).localeCompare(title(b)) || a.localeCompare(b));
        sweep(list, want);
      }
      for (const r of [...keys].reverse()) {                                   // centre each assembly over its parts
        const list = rows.get(r)!, want = new Map<string, number>();
        for (const p of list) { const b = bary(p, down); if (b !== undefined) want.set(p, b); }
        sweep(list, new Map([...list].map((p) => [p, want.get(p) ?? px.get(p)!] as const)));
      }
    };
    arrange();
    if (dOrder.size) {                                                       // D-0168: keep the d3-dag order of the top cards only where it gives fewer crossing lines than name order
      const withDag = rowCrossings(members, rel, row, px), keep = new Map(px);
      dOrder = new Map(); arrange();
      if (withDag < rowCrossings(members, rel, row, px)) { px.clear(); for (const [q, x] of keep) px.set(q, x); }
    }
    const minX = Math.min(...members.map((p) => px.get(p)!)), maxX = Math.max(...members.map((p) => px.get(p)!));
    let y = oy;
    for (const r of keys) { for (const p of rows.get(r)!) pos.set(p, { x: cursorX + px.get(p)! - minX, y }); y += Math.max(...rows.get(r)!.map((p) => hOf(p))) + GY; }
    bottom = Math.max(bottom, y - GY);
    const mine = [...sideSet].filter((q) => members.includes(anchorOf.get(q)!)).sort((a, b) => pos.get(anchorOf.get(a)!)!.y - pos.get(anchorOf.get(b)!)!.y || title(a).localeCompare(title(b)) || a.localeCompare(b));
    const sx = cursorX + maxX - minX + CX; let colBottom = -Infinity;
    let prevSide = "";
    for (const q of mine) { const yy = Math.max(pos.get(anchorOf.get(q)!)!.y, colBottom + (prevSide && rset.has(`${prevSide}|${q}`) ? GY - GYU : 0)); pos.set(q, { x: sx, y: yy }); colBottom = yy + hOf(q) + GYU; prevSide = q; }
    if (mine.length) bottom = Math.max(bottom, colBottom - GYU);
    cursorX += maxX - minX + (mine.length ? CX : 0) + CU;
  }
  const alone = paths.filter((p) => !comp.has(p) && !sideSet.has(p)).sort((a, b) => (tierOf(a) ?? 9) - (tierOf(b) ?? 9) || typeOf(a).localeCompare(typeOf(b)) || title(a).localeCompare(title(b)) || a.localeCompare(b));
  if (alone.length) { const y0 = comps.length ? bottom + GYU : oy; for (let i = 0; i < alone.length; i += 6) { const rowP = alone.slice(i, i + 6); rowP.forEach((p, j) => pos.set(p, { x: ox + j * CU, y: y0 + (i / 6) * (Math.max(...alone.map((q) => hOf(q))) + GYU) })); } }
  return pos;
}

/** Auto-layout (D-0089): moves the cards that stand for notes into rows by the layout rules and leaves every other card (text notes, groups, images) where it is. Rules: an assembly is above its parts and a general element above the specialized one; a requirement and use case share a row with the use case to the left; a function and a test case are below the requirement they relate to; an object is below the function. Where rules would contradict each other, ownership and specialization win. Each assembly is centred over its parts; related notes are kept together and notes with no relationship are in a grid beneath. In a row, cards with the same parents are one block, blocks in the order of their parents, shared cards between them; stacked parents count the higher one as left (D-0166). Lines between moved cards are re-attached bottom to top. */
export function autoLayout(doc: CanvasDoc, ix: ModelIndex): { doc: CanvasDoc; moved: number; kept: number } {
  const out: CanvasDoc = { nodes: doc.nodes.map((n) => ({ ...n })), edges: doc.edges.map((e) => ({ ...e })) };
  const node = new Map<string, CanvasNode>();
  for (const n of out.nodes) { if (n.type === "group" || isInternalId(n.id)) continue; const p = cardNotePath(n); if (p && ix.notes.has(p) && !node.has(p)) node.set(p, n); }
  const paths = [...node.keys()];
  if (!paths.length) return { doc: out, moved: 0, kept: out.nodes.length };
  const box = paths.map((p) => node.get(p)!), ox = Math.min(...box.map((n) => n.x)), oy = Math.min(...box.map((n) => n.y));
  const pos = layoutRows(ix, paths, (p) => node.get(p)!.height, ox, oy);
  let moved = 0;
  for (const [p, at] of pos) { const n = node.get(p)!; if (n.x !== Math.round(at.x) || n.y !== Math.round(at.y)) moved++; n.x = Math.round(at.x); n.y = Math.round(at.y); }
  const byId = new Map(out.nodes.map((n) => [n.id, n])), done = new Set([...node.values()].map((n) => n.id));
  for (const e of out.edges) { const a = byId.get(e.fromNode), b = byId.get(e.toNode); if (a && b && done.has(a.id) && done.has(b.id)) Object.assign(e, sideOf(a, b)); }
  return { doc: out, moved, kept: out.nodes.length - node.size };
}

/** The internal structure of one definition as a canvas (D-0097). The note is one large card; each part is a card inside it; each port is a small card on the edge of the card that owns it, half in and half out. Every object has at least one port: where a definition or a part's type has none, a placeholder "no port" card is drawn so there is always an edge to connect to, and nothing is written to the vault. Wires (connect, bind, flow) are lines between port cards. Parts that a wire joins sit a related gap apart, others the unrelated gap (D-0096). Cards are laid out once; the person moves them by hand afterwards, and Refresh, Auto-layout and Collapse leave them where they are. At most MAX_PARTS parts. */
export function internalCanvas(ix: ModelIndex, path: string, inherit: readonly InheritFrom[] = []): CanvasResult {
  const note = ix.notes.get(path);
  if (!note) return { doc: { nodes: [], edges: [] }, notes: 0, unresolved: 0, capped: false, fileName: "Internal structure.canvas", groups: 0, hidden: 0 };
  const r = internalStructure(ix, path), PW = 360, PORT_W = 260, PORT_H = 56, STEP = PORT_H + 16, TOP = 72, PAD_X = 300, PAD_TOP = 120, PAD_BOTTOM = 80;
  const clip = (t: string): string => t.replace(/[|[\]\n]/g, " ").replace(/\s+/g, " ").trim();
  const link = (p: string | null, label: string): string => (p ? `[[${p.replace(/\.md$/i, "")}|${clip(label)}]]` : clip(label));
  // D-0101: ports and parts the note takes from other notes are drawn too, marked with the direction and the note they come from
  const FROM_TXT: Record<InheritFrom, string> = { general: "from general", specific: "from specific", parent: "from parent assembly", child: "from child part" };
  const inh = inherit.length ? inheritedMembers(ix, path, inherit) : [], tagOf = (m: InheritedMember): string => `↑ ${FROM_TXT[m.from]} · ${link(m.source, ix.notes.get(m.source)?.title ?? m.source)}`;
  type PartCard = (typeof r.parts)[number] & { key: string; tag?: string };
  const ownParts: PartCard[] = r.parts.map((x) => ({ ...x, key: x.name })), inhParts: PartCard[] = inh.filter((m) => m.kind === "part").map((m, i) => ({ name: m.route ? `${m.route}.${m.name}` : m.name, type: m.type, path: m.path, mult: m.mult, ref: false, ports: portsOfType(ix, m.path), key: `inh${i}`, tag: tagOf(m) }));
  const allParts = [...ownParts, ...inhParts], parts = allParts.slice(0, canvasCapNow()), inhPorts = inh.filter((m) => m.kind === "port").slice(0, canvasCapNow()), capped = allParts.length > canvasCapNow() || inh.filter((m) => m.kind === "port").length > canvasCapNow();
  type PortSpec = { label: string; path: string | null; none: boolean; tag?: string };
  const portText = (q: { name: string; type: string; path: string | null; conj: boolean }): PortSpec => ({ label: `${q.name}${q.type ? " : " + (q.conj ? "~" : "") + (ix.notes.get(q.path ?? "")?.title ?? q.type) : ""}`, path: q.path, none: false });
  const placeholder: PortSpec = { label: "no port", path: null, none: true };
  let placeholders = 0, unresolved = 0;
  const specsOf = (list: Array<{ name: string; type: string; path: string | null; conj: boolean }>): PortSpec[] => { if (list.length) return list.map(portText); placeholders++; return [placeholder]; };
  const sideCount = (n: number): number => Math.ceil(n / 2);
  const heightFor = (ports: number, min: number): number => Math.max(min, TOP + sideCount(ports) * STEP + 10);
  // parts: size, and which parts a wire joins
  const partNames = new Set(ownParts.map((x) => x.name)), joined = new Set<string>();
  const partOfEnd = (e: string): string => e.split(".")[0]!;
  for (const l of r.links) { const a = partOfEnd(l.a.text), b = partOfEnd(l.b.text); if (a !== b && partNames.has(a) && partNames.has(b)) { joined.add(`${a}|${b}`); joined.add(`${b}|${a}`); } }
  const partPorts = parts.map((x) => specsOf(x.ports)), partH = parts.map((_, i) => heightFor(partPorts[i]!.length, 120));
  const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(parts.length)))), at: Array<{ x: number; y: number }> = [];
  let y = PAD_TOP, right = 0, prevNames: string[] = [], prevH = 0;
  for (let i = 0; i < parts.length; i += cols) {
    const idx = parts.slice(i, i + cols).map((_, j) => i + j), names = idx.map((k) => parts[k]!.name), rowH = Math.max(...idx.map((k) => partH[k]!));
    if (prevNames.length) y += prevH + (names.some((a) => prevNames.some((b) => joined.has(`${a}|${b}`))) ? GY : GYU);
    let x = PAD_X;
    idx.forEach((k, j) => { if (j) x += PW + (joined.has(`${parts[k - 1]!.name}|${parts[k]!.name}`) ? GX : GXU); at[k] = { x, y }; right = Math.max(right, x + PW); });
    prevNames = names; prevH = rowH;
  }
  const bports = [...(r.boundary.length || inhPorts.length ? r.boundary.map(portText) : specsOf([])), ...inhPorts.map((m): PortSpec => ({ ...portText({ name: m.route ? `${m.route}.${m.name}` : m.name, type: m.type, path: m.path, conj: m.conj }), tag: tagOf(m) }))], cw = Math.max(parts.length ? right + PAD_X : 0, 2 * PAD_X + 360), ch = Math.max(parts.length ? y + prevH + PAD_BOTTOM : 0, PAD_TOP + sideCount(bports.length) * STEP + PAD_BOTTOM);
  const nodes: CanvasNode[] = [], edges: CanvasEdge[] = [], portAt = new Map<string, CanvasNode>(), partAt = new Map<string, CanvasNode>();
  const noteColor = typeColor(note.type, note.subtype);
  nodes.push({ id: "ic0", type: "text", x: 0, y: 0, width: cw, height: ch, text: `**[[${note.path.replace(/\.md$/i, "")}|${clip(note.title)}]]**<br><small>internal structure · ${r.parts.length} part${r.parts.length === 1 ? "" : "s"}${inh.length ? ` · ${inh.length} inherited` : ""}</small>`, ...(noteColor ? { color: noteColor } : {}) });
  let k = 1;
  parts.forEach((x, i) => {
    const tn = ix.notes.get(x.path ?? ""), color = tn ? typeColor(tn.type, tn.subtype) : undefined, small = `: ${tn?.title ?? (x.type || "untyped")}${x.mult ? ` [${x.mult}]` : ""}${x.ref ? " · ref" : ""}${x.path ? "" : x.type ? " · not in vault" : ""}`.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const c: CanvasNode = { id: `ic${k++}`, type: "text", x: at[i]!.x, y: at[i]!.y, width: PW, height: partH[i]!, text: `**${x.path ? `[[${x.path.replace(/\.md$/i, "")}|${clip(x.name)}]]` : clip(x.name)}**<br><small>${small}</small>${x.tag ? `<br><small>${x.tag}</small>` : ""}`, ...(x.tag ? { color: muted(color ?? PORT_COLOR) } : color ? { color } : {}) };
    nodes.push(c); partAt.set(x.key, c);
  });
  let pk = 1;
  const putPorts = (owner: CanvasNode, specs: PortSpec[], keyOf: (s: PortSpec) => string, top: number): void => {
    const used = [0, 0];                                                                             // ports alternate left and right, each down its own edge
    specs.forEach((sp, i) => {
      const side = i % 2, row = used[side]!++, px = side === 0 ? owner.x - PORT_W / 2 : owner.x + owner.width - PORT_W / 2;
      const c: CanvasNode = { id: `ip${pk++}`, type: "text", x: Math.round(px), y: owner.y + top + row * STEP, width: PORT_W, height: PORT_H, text: sp.none ? "_no port_" : link(sp.path, sp.label) + (sp.tag ? `<br><small>${sp.tag}</small>` : ""), ...(sp.none ? {} : { color: sp.tag ? muted(PORT_COLOR) : PORT_COLOR }) };
      nodes.push(c); if (!sp.none && !sp.tag) portAt.set(keyOf(sp), c); else portAt.set(`${keyOf(sp)}`, c);
    });
  };
  parts.forEach((x, i) => putPorts(partAt.get(x.key)!, partPorts[i]!, (s) => `${x.key}.${s.none ? "" : s.label.split(" :")[0]}`, TOP));
  putPorts(nodes[0]!, bports, (s) => (s.none ? "" : s.label.split(" :")[0]!), PAD_TOP - 20);
  const cardOfEnd = (e: string): CanvasNode | undefined => {
    const segs = e.split(".");
    if (segs.length === 1) return portAt.get(segs[0]!) ?? partAt.get(segs[0]!);
    return segs.length === 2 ? portAt.get(`${segs[0]}.${segs[1]}`) : undefined;
  };
  let w = 0;
  for (const l of r.links) {
    const a = cardOfEnd(l.a.text), b = cardOfEnd(l.b.text);
    if (!a || !b || a === b) { unresolved++; continue; }
    edges.push({ id: `iw${w++}`, fromNode: a.id, toNode: b.id, ...sideOf(a, b), toEnd: l.kind === "flow" ? "arrow" : "none", label: [l.kind === "connect" ? "" : l.kind, l.name || (l.viaPath ? ix.notes.get(l.viaPath)?.title ?? l.via : l.via)].filter(Boolean).join(" ").slice(0, 60) });
  }
  const folder = note.path.includes("/") ? note.path.slice(0, note.path.lastIndexOf("/")) : "";
  return { doc: { nodes, edges }, notes: 1 + parts.length, unresolved, capped, fileName: `Internal - ${safe(note.title)}.canvas`, groups: 0, hidden: 0, saveFolder: folder, placeholders };
}

/** `spec` is the person's view settings (filters, hops, relationship kinds, grouping); omitted means the profile's defaults. */
export function toCanvas(ix: ModelIndex, start: string, profile: Profile, spec?: Partial<ViewSpec>): CanvasResult {
  const sp = { ...defaultSpec(profile), ...spec }, depth = sp.depth;
  const note = ix.notes.get(start);
  if (!note) throw new Error(`Note not in index: ${start}`);
  const g = traverse(ix, start, profile, depth, canvasCapNow(), sp);
  const id = new Map<string, string>(g.nodes.map((n, i) => [n.path, `n${i}`]));
  const allow = (e: Edge, dir: "out" | "in"): boolean => sp.kinds.length ? sp.kinds.includes(e.kind) : !profile.steps.length || profile.steps.some((s) => s.kind === e.kind && s.dir === dir);

  // text cards for references whose note is not in the vault (partial vaults, dangling links)
  const ghosts: Array<{ key: string; text: string; anchor: string; edge: Edge }> = [];
  let unresolved = 0;
  for (const n of sp.ghosts ? g.nodes : []) {
    if (n.depth >= depth || g.groups.has(n.path)) continue;
    for (const e of outgoing(ix, n.path)) {
      if (e.to || !allow(e, e.reverse ? "in" : "out")) continue;
      unresolved++;
      if (true) ghosts.push({ key: `g${ghosts.length}`, text: e.toSymbol, anchor: n.path, edge: e });
    }
  }

  // D-0102: rows by what a note is (actors, use cases, requirements, functions, interfaces, objects), assemblies over their parts; side notes in a column to the right; references not in the vault beside the note that names them
  const nodes: CanvasNode[] = [], at = new Map<string, CanvasNode>(), related = cvRelatedSet(ix);
  const make = (it: { key: string; path?: string; text?: string }): CanvasNode => {
    const base = { id: it.key, x: 0, y: 0, width: W, height: H };
    const grp = it.path ? g.groups.get(it.path) : undefined;
    if (grp) {
      const shown = grp.members.slice(0, 12).map((m) => `- [[${m.replace(/\.md$/i, "")}|${ix.notes.get(m)!.title.replace(/[|\]]/g, " ")}]]`), color = typeColor(grp.type);
      return { ...base, type: "text", height: 70 + shown.length * 26 + (grp.members.length > 12 ? 26 : 0), text: `**${grp.label} ×${grp.members.length}**\n\n${shown.join("\n")}${grp.members.length > 12 ? `\n- … ${grp.members.length - 12} more` : ""}`, ...(color ? { color } : {}) };
    }
    if (it.path) return noteCard(ix, it.path, it.key);
    return { ...base, type: "text", text: `${it.text}\n\n_not in vault_`, color: MISSING_COLOR };
  };
  const cardOf = new Map<string, CanvasNode>(g.nodes.map((n) => [n.path, make({ key: id.get(n.path)!, path: n.path })] as const));
  const pos = layoutRows(ix, g.nodes.map((n) => n.path), (p) => cardOf.get(p)!.height, 0, 0);
  for (const n of g.nodes) { const cn = cardOf.get(n.path)!, to = pos.get(n.path) ?? { x: 0, y: 0 }; cn.x = Math.round(to.x); cn.y = Math.round(to.y); nodes.push(cn); at.set(id.get(n.path)!, cn); }
  const right = Math.max(0, ...nodes.map((n) => n.x + n.width)); let ghostBottom = -Infinity;
  for (const x of [...ghosts].sort((p, q) => (at.get(id.get(p.anchor)!)?.y ?? 0) - (at.get(id.get(q.anchor)!)?.y ?? 0))) {
    const cn = make({ key: x.key, text: x.text }), a = at.get(id.get(x.anchor)!);
    cn.x = right + GX; cn.y = Math.round(Math.max(a?.y ?? 0, ghostBottom)); ghostBottom = cn.y + cn.height + GYU; nodes.push(cn); at.set(x.key, cn);
  }

  const edges: CanvasEdge[] = [];
  const push = (from: string, to: string, e: Edge): void => {
    const a = at.get(from), b = at.get(to); if (!a || !b) return;
    edges.push({ id: `e${edges.length}${e.ref ? EDGE_REF_SEP + encodeURIComponent(JSON.stringify(e.ref)) : ""}`, fromNode: from, toNode: to, ...sideOf(a, b), toEnd: "arrow", ...edgeLook(e.kind) });
  };
  for (const e of g.edges) push(id.get(e.from)!, id.get(e.to!)!, e);
  for (const x of ghosts) { const anchor = id.get(x.anchor)!; if (x.edge.reverse) push(x.key, anchor, x.edge); else push(anchor, x.key, x.edge); }

  return { doc: { nodes, edges }, notes: g.nodes.length, unresolved, capped: g.capped || unresolved > ghosts.length, fileName: `${safe(note.title)} - ${safe(profile.name)}${specIsDefault(spec, profile) ? "" : " [" + hash(JSON.stringify(sp)) + "]"}.canvas`, groups: g.groups.size, hidden: g.hidden };
}

/** A canvas of two assemblies side by side, each with only the path down to the parts the other does not have (D-0104). Unique parts keep their type color; a shared assembly kept for the path is plain with "shared · path" under it. Cards and lines use the internal ids, so Refresh and Auto-layout leave the picture as drawn. */
export function uniqueCanvas(ix: ModelIndex, pa: string, pb: string): CanvasResult {
  const r = uniqueParts(ix, pa, pb), empty = { doc: { nodes: [], edges: [] }, notes: 0, unresolved: 0, capped: false, fileName: "Unique parts.canvas", groups: 0, hidden: 0 };
  if (!r) return empty;
  const nodes: CanvasNode[] = [], edges: CanvasEdge[] = [];
  let k = 0, w = 0, left = 0;
  const place = (t: UniqueNode, depth: number, parent: CanvasNode | null): CanvasNode => {
    const card = noteCard(ix, t.path, `ic${k++}`), tag = depth === 0 ? "assembly" : t.unique ? "unique" : "shared · path";
    const n = ix.notes.get(t.path)!;
    card.text += `<br><small>${tag}${t.qty && depth ? " · qty " + t.qty : ""}</small>`; card.height += 22;
    if (depth > 0 && !t.unique) delete card.color; else if (depth === 0) card.color = typeColor(n.type, n.subtype) ?? card.color;
    card.y = depth * (H + 22 + 3 * 40);
    const kids = t.children.map((c) => place(c, depth + 1, card));
    if (kids.length) { const a = kids[0]!, z = kids[kids.length - 1]!; card.x = Math.round((a.x + z.x) / 2); }
    else { card.x = left; left += W + 40; }
    nodes.push(card);
    if (parent) edges.push({ id: `iw${w++}`, fromNode: parent.id, toNode: card.id, fromSide: "bottom", toSide: "top", toEnd: "none" });
    return card;
  };
  const edgeFix = (): void => { for (const e of edges) { const a = nodes.find((x) => x.id === e.fromNode)!, b = nodes.find((x) => x.id === e.toNode)!; Object.assign(e, sideOf(a, b)); } };
  place(r.a, 0, null);
  left += W;                                                                                           // a card-wide gap between the two assemblies
  place(r.b, 0, null);
  edgeFix();
  const a = ix.notes.get(pa)!, b = ix.notes.get(pb)!;
  return { doc: { nodes, edges }, notes: nodes.length, unresolved: 0, capped: false, fileName: `Unique - ${safe(a.title)} vs ${safe(b.title)}.canvas`, groups: 0, hidden: 0, saveFolder: undefined };
}
