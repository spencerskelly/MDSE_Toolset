import { mountParameterExplorer } from "./parameter_explorer.ts";
/* The Workbench user interface. Plain DOM, no framework, no network. Every string from the vault goes in as text, never
 * as markup. Used unchanged by the standalone page and by the Obsidian plugin; the host supplies what differs. */
import { toCanvas, pickCanvas, buildWithLimit, canvasLimitMessage, canvasLimitDefault, parseCanvasLimit } from "./canvas.ts";
import type { CanvasResult } from "./canvas.ts";
import { buildIndexAsync } from "./index.ts";
import type { ModelIndex, Note } from "./index.ts";
import * as V from "./views.ts";
import * as BR from "./bom_report.ts";
import * as PL from "./edit_plm.ts";
import { GUIDE } from "./guide.ts";

export interface Host {
  /** Open the note in the host's own editor (Obsidian). Absent in the standalone page. */
  openNote?: (path: string) => void;
  /** Obsidian only: write the canvas into the vault and open it. Resolves to a short message. */
  makeCanvas?: (r: CanvasResult) => Promise<string>;
  /** Obsidian only: copy the current preview canvas to a folder the person picks. Resolves to a short message. */
  saveCanvas?: () => Promise<string>;
  classes?: Record<string, { prefix: string; subtype: string[] }>;
}
export interface App { setFiles(files: Map<string, string>): Promise<void>; select(path: string): void; index(): ModelIndex | null; destroy(): void }

export type Child = Node | string | null | undefined | false;
export function h(tag: string, attrs: Record<string, unknown> = {}, ...kids: Child[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = String(v);
    else if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const c of kids) if (c !== null && c !== undefined && c !== false) el.append(c);
  return el;
}
const svgNS = "http://www.w3.org/2000/svg";
function s(tag: string, attrs: Record<string, unknown> = {}, ...kids: Array<Node | string>): SVGElement {
  const el = document.createElementNS(svgNS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  for (const c of kids) el.append(c);
  return el;
}

export const STYLE = `
.mdw{--bg:var(--background-primary,#fff);--bg2:var(--background-secondary,#f4f5f7);--fg:var(--text-normal,#1d2330);--mut:var(--text-muted,#5b6475);--line:var(--background-modifier-border,#d7dbe3);--acc:var(--interactive-accent,#2557d6);--warn:#b25e00;--bad:#b3261e;--ok:#1b7a3a;
 font:14px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif;color:var(--fg);background:var(--bg);display:grid;grid-template-columns:300px 1fr;grid-template-rows:auto 1fr;height:100%;min-height:520px}
@media (prefers-color-scheme:dark){.mdw:not(.obs){--bg:#14171d;--bg2:#1c2028;--fg:#e6e9ef;--mut:#9aa3b2;--line:#323846;--acc:#7da4ff;--warn:#f0a050;--bad:#ff8a80;--ok:#6fd08c}}
.mdw *{box-sizing:border-box}.mdw header{grid-column:1/3;display:flex;gap:10px;align-items:center;flex-wrap:wrap;padding:8px 12px;border-bottom:1px solid var(--line);background:var(--bg2)}
.mdw header b{font-size:15px}.mdw .pill{border:1px solid var(--line);border-radius:999px;padding:1px 9px;font-size:12px;color:var(--mut)}.mdw .pill.warn{color:var(--warn);border-color:var(--warn)}.mdw .pill.ok{color:var(--ok);border-color:var(--ok)}.mdw .pill.bad{color:var(--bad);border-color:var(--bad)}
.mdw aside{border-right:1px solid var(--line);overflow:auto;padding:8px;background:var(--bg2)}.mdw main{overflow:auto;padding:0}
.mdw input,.mdw select,.mdw button{font:inherit;color:inherit;background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:4px 8px}.mdw button{cursor:pointer}.mdw button:hover{border-color:var(--acc)}
.mdw aside input{width:100%;margin-bottom:8px}.mdw nav.tabs{display:flex;gap:2px;flex-wrap:wrap;padding:6px 10px 0;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--bg);z-index:2}
.mdw nav.tabs button{border:0;border-bottom:3px solid transparent;border-radius:0;background:none;padding:6px 10px;color:var(--mut)}.mdw nav.tabs button[aria-selected=true]{color:var(--fg);border-color:var(--acc);font-weight:600}.mdw nav.tabs button:disabled{opacity:.4;cursor:default}
.mdw .pane{padding:14px 16px 40px}.mdw h2{margin:0 0 8px;font-size:17px}.mdw h3{margin:18px 0 6px;font-size:14px;color:var(--mut);text-transform:uppercase;letter-spacing:.04em}
.mdw .dn{display:block}.mdw .dn small{display:block;font-size:11px;font-weight:400;color:var(--mut)}.mdw a.lnk{color:var(--acc);cursor:pointer;text-decoration:none}.mdw a.lnk:hover{text-decoration:underline}.mdw .mut{color:var(--mut)}.mdw .row{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin:6px 0}
.mdw table{border-collapse:collapse;width:100%}.mdw th,.mdw td{text-align:left;padding:4px 8px;border-bottom:1px solid var(--line);vertical-align:top}.mdw th{font-weight:600;color:var(--mut);white-space:nowrap}.mdw th.sort{cursor:pointer}.mdw td.n,.mdw th.n{text-align:right}
.mdw .vsbox{border:1px solid var(--line);border-radius:8px;padding:6px 10px;margin:8px 0}.mdw .vsbox summary{cursor:pointer;font-weight:600}.mdw fieldset.vs{border:0;margin:6px 0;padding:0;display:flex;flex-wrap:wrap;gap:4px;align-items:center}.mdw fieldset.vs legend{font-size:12px;color:var(--mut);padding:0;float:left;margin-right:8px}.mdw .tree ul{list-style:none;margin:0;padding-left:16px;border-left:1px dotted var(--line)}.mdw .tree>ul{border:0;padding-left:0}.mdw .tree li{padding:1px 0}.mdw .tree summary{cursor:pointer}.mdw .tree .sel{background:color-mix(in srgb,var(--acc) 18%,transparent);border-radius:4px}
.mdw .tag{font-size:11px;border:1px solid var(--line);border-radius:4px;padding:0 5px;color:var(--mut);margin-left:6px}.mdw .tag.k{color:var(--acc);border-color:var(--acc)}
.mdw .callout{border-left:4px solid var(--warn);background:color-mix(in srgb,var(--warn) 10%,transparent);padding:6px 10px;margin:6px 0;border-radius:0 6px 6px 0}.mdw .callout.flagConflict{border-color:var(--bad);background:color-mix(in srgb,var(--bad) 10%,transparent)}.mdw .callout.flagNote{border-color:var(--acc);background:color-mix(in srgb,var(--acc) 8%,transparent)}.mdw .callout b{display:block}
.mdw pre{background:var(--bg2);border:1px solid var(--line);border-radius:6px;padding:10px;overflow:auto;font:12.5px/1.5 ui-monospace,Menlo,Consolas,monospace;margin:6px 0}.mdw pre .kw{color:var(--acc);font-weight:600}.mdw pre .sym{color:var(--ok)}.mdw pre .cm{color:var(--mut)}
.mdw .cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:10px}.mdw .card{border:1px solid var(--line);border-radius:8px;padding:10px;background:var(--bg2)}.mdw .card b{display:block;font-size:22px}
.mdw .bar{height:8px;background:var(--line);border-radius:4px;overflow:hidden;min-width:80px}.mdw .bar i{display:block;height:100%;background:var(--acc)}
.mdw svg.g{width:100%;height:560px;border:1px solid var(--line);border-radius:8px;background:var(--bg)}.mdw svg text{fill:var(--fg);font:12px system-ui,sans-serif}.mdw svg .box{fill:var(--bg2);stroke:var(--line)}.mdw svg .box.c{stroke:var(--acc);stroke-width:2}.mdw svg .box:hover{stroke:var(--acc)}.mdw svg .edge{stroke:var(--mut);fill:none;opacity:.7}.mdw svg .elabel{fill:var(--mut);font-size:10px}
.mdw .gap{color:var(--bad)}.mdw .okc{color:var(--ok)}.mdw .empty{color:var(--mut);padding:30px 0;text-align:center}.mdw .banner{padding:8px 12px;border-bottom:1px solid var(--warn);background:color-mix(in srgb,var(--warn) 10%,transparent);font-size:13px}
.mdw details.sec{margin:8px 0;border-top:1px solid var(--line)}.mdw details.sec>summary{cursor:pointer;padding:6px 0;font-size:13px;font-weight:600;color:var(--mut);text-transform:uppercase;letter-spacing:.04em;list-style:none}.mdw details.sec>summary::-webkit-details-marker{display:none}.mdw details.sec>summary::before{content:"\\25B8  "}.mdw details.sec[open]>summary::before{content:"\\25BE  "}.mdw details.sec>summary .mut{text-transform:none;letter-spacing:0;font-weight:400}.mdw .secbar{display:flex;gap:6px;justify-content:flex-end;margin:0 0 4px}.mdw .secbar button{font-size:12px;padding:1px 8px}
@media (max-width:760px){.mdw{grid-template-columns:1fr}.mdw aside{max-height:240px;border-right:0;border-bottom:1px solid var(--line)}.mdw header{grid-column:1}}
`;

const KW = /\b(package|part|port|action|state|item|attribute|requirement|use case|verification|constraint|occurrence|interface|connection|allocation|def|in|out|inout|satisfy|verify|allocate|perform|dependency|from|to|succession|transition|first|then|connect|include|objective|doc|fork|join|ref|abstract)\b/;
function highlight(code: string): HTMLElement {
  const pre = h("pre");
  const re = /(\/\/[^\n]*|\/\*[\s\S]*?\*\/)|([A-Za-z_]\w*::[A-Za-z_]\w*)|([A-Za-z_]\w*)/g;
  let last = 0, m: RegExpExecArray | null;
  while ((m = re.exec(code))) {
    if (m.index > last) pre.append(code.slice(last, m.index));
    const cls = m[1] ? "cm" : m[2] ? "sym" : KW.test(m[3]!) ? "kw" : "";
    pre.append(cls ? h("span", { class: cls }, m[0]) : m[0]);
    last = m.index + m[0].length;
  }
  pre.append(code.slice(last));
  return pre;
}
export const csvCell = (v: unknown): string => { const t = String(v ?? ""); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
export function download(name: string, text: string): void {
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" })); a.download = name; a.click();
}

const TABS: Array<[string, string, boolean]> = [
  ["dashboard", "Dashboard", false], ["parameters", "Technical parameters", false], ["table", "Notes", false], ["pick", "Pick for canvas", false], ["note", "Note", true], ["structure", "Structure", true], ["design", "Design types", true], ["internal", "Internal", true], ["function", "Function", true], ["states", "States", true], ["reqs", "Requirements", true],
  ["where", "Where used", true], ["trace", "Traceability", false], ["graph", "Graph", true], ["rels", "Relationships", false], ["review", "Review", false], ["guide", "Guide", false],
];

export function mountWorkbench(root: HTMLElement, host: Host = {}): App {
  const style = h("style"); style.textContent = STYLE;
  let ix: ModelIndex | null = null, sel = "", tab = "dashboard", sidebar: "folders" | "search" = "folders", query = "";
  let pickText = "", pickType = "", pickRel = true, pickGroup = true; const pickSel = new Set<string>(); let tableF: V.TableFilter = { sort: "id" }, relKinds: string[] = [], relText = "", profile = "Structure", gspec: Partial<V.ViewSpec> = {}, loading = "", hasPreview = false, canvasMsg = "", reviewCat = "", reviewSev = "";
  let tableGroup: "" | "type" | "folder" = ""; let catPick = "";
  const secs = new Map<string, boolean>();                       // which sections are open, kept across redraws
  const wrap = h("div", { class: "mdw" + (typeof (globalThis as { app?: unknown }).app !== "undefined" ? " obs" : "") });
  root.replaceChildren(style, wrap);

  const note = (p: string): Note | undefined => ix?.notes.get(p);
  const select = (p: string, to?: string): void => { sel = p; if (to) tab = to; else if (!TABS.find((t) => t[0] === tab)?.[2]) tab = "note"; draw(); };
  const lnk = (p: string | null, text?: string): Node => {
    if (!p || !note(p)) return h("span", { class: "mut" }, text ?? p ?? "(unresolved)");
    const n = note(p)!, d = String(n.meta.description ?? "").trim();
    // D-0139: a note that has a description is shown by it, with the name (the part number) in smaller type beneath
    const body: Node | string = d && (text === undefined || text === n.title) ? h("span", { class: "dn" }, d, h("small", {}, n.title)) : (text ?? n.title);
    return h("a", { class: "lnk", href: "#", onclick: (e: Event) => { e.preventDefault(); select(p); } }, body);
  };
  const heading = (n: Note): Node => { const d = String(n.meta.description ?? "").trim(); return d ? h("h2", { class: "dn" }, d, h("small", {}, n.title)) : h("h2", {}, n.title); };
  const typeTag = (n: Note): Node => h("span", { class: "tag" }, n.type + (n.subtype ? "/" + n.subtype : ""));

  /* ---- sidebar ---- */
  function sideTree(t: V.TreeNode, depth: number): HTMLElement {
    const ul = h("ul");
    for (const c of t.children) {
      if (c.kind === "folder") {
        const d = h("details", depth < 1 ? { open: true } : {}, h("summary", {}, c.label + " ", h("span", { class: "mut" }, `(${countNotes(c)})`)), sideTree(c, depth + 1));
        ul.append(h("li", {}, d));
      } else ul.append(h("li", { class: c.path === sel ? "sel" : "" }, lnk(c.path, c.label), h("span", { class: "tag" }, c.detail)));
    }
    return ul;
  }
  const countNotes = (t: V.TreeNode): number => t.children.reduce((a, c) => a + (c.kind === "folder" ? countNotes(c) : 1), 0);
  function drawSidebar(): HTMLElement {
    const box = h("aside");
    const q = h("input", { type: "search", placeholder: "Search file name, name, alias, id, symbol, text", value: query, "aria-label": "Search", oninput: (e: Event) => { query = (e.target as HTMLInputElement).value; sidebar = query ? "search" : "folders"; const pos = (e.target as HTMLInputElement).selectionStart; draw(); const el = wrap.querySelector("aside input") as HTMLInputElement; el.focus(); el.setSelectionRange(pos, pos); } });
    box.append(q);
    if (!ix) { box.append(h("div", { class: "mut" }, loading || "No vault loaded.")); return box; }
    if (sidebar === "search") {
      const hits = V.search(ix, query);
      box.append(hits.length ? h("ul", { style: "list-style:none;padding:0;margin:0" }, ...hits.map((n) => h("li", { style: "padding:2px 0" }, lnk(n.path), typeTag(n), h("div", { class: "mut", style: "font-size:12px" }, n.id)))) : h("div", { class: "mut" }, "No matches."));
    } else box.append(h("div", { class: "tree" }, sideTree(V.folderTree(ix), 0)));
    return box;
  }

  /* ---- shared pieces ---- */
  function treeView(t: V.TreeNode, withQty = true): HTMLElement {
    const li = (n: V.TreeNode): HTMLElement => {
      const label = h("span", {}, lnk(n.path, n.label), n.kind && n.kind !== "root" ? h("span", { class: "tag k" }, n.kind.replace(/^has/, "").toLowerCase()) : null,
        withQty && n.detail ? h("span", { class: "tag" }, n.detail) : null, n.cycle ? h("span", { class: "tag gap" }, "cycle") : null, n.path && note(n.path) ? h("span", { class: "mut", style: "margin-left:6px" }, note(n.path)!.id) : null);
      if (!n.children.length && !n.more) return h("li", {}, label);
      return h("li", {}, h("details", { open: true }, h("summary", {}, label), h("ul", {}, ...n.children.map(li), n.more ? h("li", { class: "mut" }, `… ${n.more} more`) : null)));
    };
    return h("div", { class: "tree" }, h("ul", {}, li(t)));
  }
  function tableOf(heads: Array<[string, string, boolean?]>, rows: Child[][], onSort?: (k: string) => void): HTMLElement {
    return h("table", {}, h("thead", {}, h("tr", {}, ...heads.map(([k, label, num]) => h("th", { class: (onSort ? "sort " : "") + (num ? "n" : ""), onclick: onSort ? () => onSort(k) : undefined }, label)))),
      h("tbody", {}, ...rows.map((r) => h("tr", {}, ...r.map((c, i) => h("td", { class: heads[i]?.[2] ? "n" : "" }, c))))));
  }
  const empty = (msg: string): HTMLElement => h("div", { class: "empty" }, msg);
  /* ---- collapsible sections ---- */
  function section(key: string, title: string, body: Child[], o: { count?: number | string; open?: boolean } = {}): HTMLElement {
    const k = tab + ":" + key, d = h("details", { class: "sec", open: secs.get(k) ?? o.open ?? true }, h("summary", {}, title, o.count !== undefined ? h("span", { class: "mut" }, ` (${o.count})`) : null), ...body);
    d.addEventListener("toggle", () => { secs.set(k, (d as HTMLDetailsElement).open); });
    return d;
  }
  const secBar = (): HTMLElement => h("div", { class: "secbar" },
    h("button", { title: "Fold every section on this page", onclick: () => wrap.querySelectorAll("main details.sec").forEach((d) => { (d as HTMLDetailsElement).open = false; }) }, "Collapse all"),
    h("button", { title: "Open every section on this page", onclick: () => wrap.querySelectorAll("main details.sec").forEach((d) => { (d as HTMLDetailsElement).open = true; }) }, "Expand all"));
  function dataTable(t: V.TableData): HTMLElement {
    if (!t.rows.length) return empty(t.empty);
    const cols = t.columns.filter((c) => c.label), one = (x: V.Cell): Node => (x.path ? lnk(x.path, x.text) : h("span", { class: x.cls ?? "" }, x.text));
    const cell = (c: V.TableCell | undefined): Child => (c === undefined ? "" : typeof c === "string" ? c : Array.isArray(c) ? h("span", {}, ...c.flatMap((x, i) => [i ? ", " : "", one(x)])) : one(c));
    return tableOf(cols.map((c) => [c.key, c.label]), t.rows.map((r) => cols.map((c) => cell(r[c.key]))));
  }
  const dataSections = (ts: V.TableData[], open = true): HTMLElement[] => ts.map((t) => section(t.id, t.title, [t.note ? h("div", { class: "mut", style: "margin-bottom:4px" }, t.note) : null, dataTable(t)], { count: t.rows.length, open }));

  const needNote = (): HTMLElement | null => (sel && note(sel) ? null : empty("Pick a note on the left."));

  /* ---- views ---- */
  function vDashboard(): HTMLElement {
    const d = V.dashboard(ix!), pane = h("div", { class: "pane" }, h("h2", {}, "Vault overview"));
    const card = (label: string, v: string | number, cls = ""): HTMLElement => h("div", { class: "card" }, h("b", { class: cls }, String(v)), h("span", { class: "mut" }, label));
    pane.append(h("div", { class: "cards" }, card("notes", d.notes), card("with SysML v2 block", d.blocks), card("relationships", ix!.edges.length), card("flags", d.flags.reduce((a, x) => a + x[1], 0), d.flags.length ? "gap" : ""),
      card("unresolved references", d.dangling, d.dangling ? "gap" : ""), card("not-recognized statements", d.warnings, d.warnings ? "gap" : ""), card("isolated notes", d.orphans), card("objects without a port", d.noPort), card("parser check", d.parser === "passed" ? "passed" : d.parser === "failed" ? "FAILED" : "not run", d.parser === "passed" ? "okc" : "gap")));
    const bars = (title: string, rows: Array<[string, number]>, click?: (k: string) => void): HTMLElement => {
      const max = Math.max(1, ...rows.map((r) => r[1]));
      return h("div", {}, h("h3", {}, title), tableOf([["k", ""], ["bar", ""], ["n", "", true]], rows.map(([k, n]) => [click ? h("a", { class: "lnk", href: "#", onclick: (e: Event) => { e.preventDefault(); click(k); } }, k) : k, h("div", { class: "bar" }, h("i", { style: `width:${(100 * n) / max}%` })), String(n)])));
    };
    pane.append(h("div", { class: "cards", style: "grid-template-columns:repeat(auto-fit,minmax(260px,1fr))" },
      bars("By type", d.byType, (k) => { tableF = { sort: "id", type: k }; tab = "table"; draw(); }), bars("By status", d.byStatus, (k) => { tableF = { sort: "id", status: k === "(none)" ? "" : k }; tab = "table"; draw(); }),
      bars("Flags", d.flags, () => { tab = "review"; draw(); }), bars("Relationships by kind", d.edgeKinds, (k) => { relKinds = [k]; tab = "rels"; draw(); })));
    pane.append(h("h3", {}, "Requirement coverage"), h("div", {}, `${d.requirements.satisfied} of ${d.requirements.total} satisfied · ${d.requirements.verified} of ${d.requirements.total} verified`));
    return pane;
  }

  /* D-0078: search by word or phrase in name or description, tick notes, place them on a canvas. */
  function vPick(): HTMLElement {
    const pane = h("div", { class: "pane" }, h("h2", {}, "Pick notes for a canvas"));
    const types = [...new Set([...ix!.notes.values()].map((n) => n.type))].sort();
    const found = V.pickRows(ix!, pickText, pickType), notes = found.notes;
    const count = h("span", { class: "mut" }), boxes = new Map<string, HTMLInputElement>();
    const upd = (): void => { count.textContent = `${pickSel.size} ticked`; };
    const tickAll = (on: boolean): void => { for (const n of notes) { if (on) pickSel.add(n.path); else pickSel.delete(n.path); const b = boxes.get(n.path); if (b) b.checked = on; } upd(); };
    pane.append(h("div", { class: "mut" }, "Words are matched in the name, description, id, part number and aliases. Every word must be there."));
    pane.append(h("div", { class: "row" },
      h("input", { type: "search", placeholder: "Word or phrase", value: pickText, "aria-label": "Search for notes to place on a canvas", onchange: (e: Event) => { pickText = (e.target as HTMLInputElement).value; draw(); } }),
      h("select", { "aria-label": "Type", onchange: (e: Event) => { pickType = (e.target as HTMLSelectElement).value; draw(); } }, h("option", { value: "" }, "all types"), ...types.map((t) => h("option", { value: t, selected: pickType === t }, t)))));
    pane.append(h("div", { class: "mut" }, `${found.total} match${found.total === 1 ? "" : "es"}${found.total > notes.length ? ` (first ${notes.length} listed; narrow the search to see the rest)` : ""}`));
    const bar = h("div", { class: "row" },
      h("button", { onclick: () => tickAll(true) }, "Tick all listed"), h("button", { onclick: () => tickAll(false) }, "Untick listed"), h("button", { onclick: () => { pickSel.clear(); for (const b of boxes.values()) b.checked = false; upd(); } }, "Clear all"),
      h("label", { title: "Draw the relationships that run between the ticked notes" }, h("input", { type: "checkbox", checked: pickRel, onchange: (e: Event) => { pickRel = (e.target as HTMLInputElement).checked; } }), " draw relationships between them"),
      h("label", { title: "One labelled box for each note type" }, h("input", { type: "checkbox", checked: pickGroup, onchange: (e: Event) => { pickGroup = (e.target as HTMLInputElement).checked; } }), " group by type"), count);
    if (host.makeCanvas) {
      const place = h("button", { title: "Preview the ticked notes as an Obsidian Canvas. Nothing is saved until you choose Save." }, "Place on canvas");
      place.addEventListener("click", () => {
        if (!pickSel.size) { canvasMsg = "Tick at least one note first."; draw(); return; }
        place.setAttribute("disabled", ""); place.textContent = "Creating…";
        const ask = async (count: number): Promise<number | null> => { for (let t = prompt(canvasLimitMessage(count), String(canvasLimitDefault(count))); t !== null; t = prompt(canvasLimitMessage(count), String(canvasLimitDefault(count)))) { const n = parseCanvasLimit(t); if (n !== null) return n; } return null; };   // D-0161
        buildWithLimit(() => pickCanvas(ix!, [...pickSel], { relations: pickRel, label: pickText, group: pickGroup }), ask).then((r) => r ? host.makeCanvas!(r).then((m) => { canvasMsg = r.capped ? `${m} Only part of the ${pickSel.size} ticked notes were placed (the limit you chose).` : m; hasPreview = true; }) : void (canvasMsg = "Canvas cancelled."), (e) => { canvasMsg = "Canvas failed: " + String((e as Error)?.message ?? e); }).finally(() => draw());
      });
      bar.append(place);
      if (hasPreview && host.saveCanvas) { const save = h("button", { title: "Copy the preview canvas into a folder of your choice" }, "Save canvas…"); save.addEventListener("click", () => { host.saveCanvas!().then((m) => { canvasMsg = m; }, (e) => { canvasMsg = "Canvas failed: " + String((e as Error)?.message ?? e); }).finally(() => draw()); }); bar.append(save); }
      if (canvasMsg) bar.append(h("span", { class: "mut" }, canvasMsg));
    } else bar.append(h("span", { class: "mut" }, "Placing on a canvas works inside Obsidian."));
    upd(); pane.append(bar);
    const heads: Array<[string, string, boolean?]> = [["", ""], ["type", "Type"], ["title", "Name"], ["desc", "Description"], ["id", "ID"]];
    const rowOf = (n: typeof notes[number]): Child[] => {
      const b = h("input", { type: "checkbox", "aria-label": "Tick " + n.title, checked: pickSel.has(n.path), onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) pickSel.add(n.path); else pickSel.delete(n.path); upd(); } }) as HTMLInputElement;
      boxes.set(n.path, b);
      const d = String(n.meta.description ?? ""), name = String(n.meta.name ?? "");
      return [b, n.type + (n.subtype ? "/" + n.subtype : ""), lnk(n.path, name || n.title), d.length > 140 ? d.slice(0, 140) + " …" : d, n.id];
    };
    pane.append(tableOf(heads, notes.map(rowOf)));
    return pane;
  }

  function vTable(): HTMLElement {
    const pane = h("div", { class: "pane" }, h("h2", {}, "Notes"));
    const types = [...new Set([...ix!.notes.values()].map((n) => n.type))].sort(), statuses = [...new Set([...ix!.notes.values()].map((n) => n.status))].sort();
    const redraw = (): void => { draw(); };
    pane.append(h("div", { class: "row" },
      h("input", { type: "search", placeholder: "Filter", value: tableF.text ?? "", onchange: (e: Event) => { tableF.text = (e.target as HTMLInputElement).value; redraw(); } }),
      h("select", { onchange: (e: Event) => { tableF.type = (e.target as HTMLSelectElement).value; redraw(); } }, h("option", { value: "" }, "all types"), ...types.map((t) => h("option", { value: t, selected: tableF.type === t }, t))),
      h("select", { onchange: (e: Event) => { tableF.status = (e.target as HTMLSelectElement).value; redraw(); } }, h("option", { value: "" }, "all statuses"), ...statuses.map((t) => h("option", { value: t, selected: tableF.status === t }, t || "(none)"))),
      h("select", { "aria-label": "Group notes", title: "Group the list into folding sections", onchange: (e: Event) => { tableGroup = (e.target as HTMLSelectElement).value as typeof tableGroup; redraw(); } }, ...([["", "no grouping"], ["type", "group by type"], ["folder", "group by folder"]] as const).map(([v, l]) => h("option", { value: v, selected: v === tableGroup }, l))),
      h("label", {}, h("input", { type: "checkbox", checked: !!tableF.flagged, onchange: (e: Event) => { tableF.flagged = (e.target as HTMLInputElement).checked; redraw(); } }), " flagged"),
      h("label", {}, h("input", { type: "checkbox", checked: !!tableF.unresolved, onchange: (e: Event) => { tableF.unresolved = (e.target as HTMLInputElement).checked; redraw(); } }), " unresolved"),
      h("button", { onclick: () => download("notes.csv", [["identifier", "id", "file", "type", "subtype", "title", "status", "folder", "flags", "path"].join(","), ...rows.map((r) => [r.identifier, r.id, r.file, r.type, r.subtype, r.title, r.status, r.folder, r.flags, r.path].map(csvCell).join(","))].join("\n")) }, "Export CSV")));
    const rows = V.tableRows(ix!, tableF), cap = rows;
    pane.append(h("div", { class: "mut" }, `${rows.length} notes${rows.length > cap.length ? " (first 1,000 shown)" : ""}`));
    const heads: Array<[string, string, boolean?]> = [["identifier", "Identifier"], ["id", "Stored ID"], ["file", "File"], ["type", "Type"], ["title", "Title"], ["status", "Status"], ["folder", "Folder"], ["flags", "Flags", true], ["out", "Out", true], ["inn", "In", true], ["block", "SysML"]];
    const toRow = (r: typeof cap[number]): Child[] => [r.identifier, r.id, r.file, r.type + (r.subtype ? "/" + r.subtype : ""), lnk(r.path, r.title), r.status, r.folder, r.flags ? String(r.flags) : "", String(r.out), String(r.inn), r.block ? "yes" : ""];
    const sort = (k: string): void => { tableF.desc = tableF.sort === k ? !tableF.desc : false; tableF.sort = k; redraw(); };
    if (!tableGroup) pane.append(tableOf(heads, cap.map(toRow), sort));
    else {
      const groups = new Map<string, typeof cap>();
      for (const r of cap) { const k = tableGroup === "type" ? r.type + (r.subtype ? "/" + r.subtype : "") : r.folder.split("/").slice(0, 2).join("/") || "(root)"; (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); }
      pane.append(secBar(), ...[...groups].sort((x, y) => x[0].localeCompare(y[0])).map(([k, list]) => section("g:" + k, k, [tableOf(heads, list.map(toRow), sort)], { count: list.length, open: false })));
    }
    return pane;
  }

  function relList(edges: Array<{ e: import("./index.ts").Edge; other: string | null; sym: string }>): HTMLElement {
    const by = new Map<string, typeof edges>();
    for (const x of edges) (by.get(x.e.kind) ?? by.set(x.e.kind, []).get(x.e.kind)!).push(x);
    if (!by.size) return h("div", { class: "mut" }, "None.");
    return h("div", {}, ...[...by].map(([k, list]) => h("div", {}, h("span", { class: "tag k" }, k), " ", ...list.flatMap((x, i) => [i ? ", " : "", x.other ? lnk(x.other) : h("span", { class: "gap" }, (x.e.reverse ? "← " : "") + x.sym + (x.e.reverse ? " (source not in vault)" : " (unresolved)")), x.e.label ? h("span", { class: "mut" }, ` ${x.e.label}`) : null]))));
  }

  const KIND_LABEL: Record<string, string> = { part: "Parts", port: "Ports", action: "Actions", state: "States", item: "Items and flows", attribute: "Attributes", fork: "Control nodes", join: "Control nodes" };
  function vNote(): HTMLElement {
    const miss = needNote(); if (miss) return miss;
    const n = note(sel)!, pane = h("div", { class: "pane" });
    pane.append(heading(n), h("div", { class: "row" }, h("span", { class: "pill" }, n.id), n.name !== n.title ? h("span", { class: "pill", title: "File name" }, n.name) : null, typeTag(n), h("span", { class: "pill" }, n.status || "no status"),
      n.block ? h("span", { class: "pill " + (ix!.parser === "passed" ? "ok" : ix!.parser === "failed" ? "bad" : "warn") }, ix!.parser === "passed" ? "SysML checked" : ix!.parser === "failed" ? "SysML check failed" : "SysML unchecked") : null,
      host.openNote ? h("button", { onclick: () => host.openNote!(n.path) }, "Open in editor") : null), secBar());
    if (n.flags.length) pane.append(section("flags", "Flags", n.flags.map((f) => h("div", { class: "callout " + f.type }, h("b", {}, f.type.replace("flag", "") + ": " + f.title), f.detail)), { count: n.flags.length }));
    if (n.def?.doc) pane.append(h("div", { class: "reqtext", style: "white-space:pre-wrap;margin:8px 0;padding:6px 10px;border-left:3px solid var(--text-accent,#b25e00)" }, n.def.doc));
    if (n.body) pane.append(section("body", "Description", [h("div", { style: "white-space:pre-wrap" }, n.body)]));
    const out = (ix!.out.get(n.path) ?? []).map((e) => ({ e, other: e.to, sym: e.toSymbol })), inn = (ix!.inn.get(n.path) ?? []).map((e) => ({ e, other: e.from, sym: e.from }));
    pane.append(section("rel-out", "Relates to", [relList(out)], { count: out.length }), section("rel-in", "Related from", [relList(inn)], { count: inn.length }));
    const byKind = new Map<string, NonNullable<Note["def"]>["usages"]>();
    for (const u of n.def?.usages ?? []) { const k = KIND_LABEL[u.kind] ?? "Other"; (byKind.get(k) ?? byKind.set(k, []).get(k)!).push(u); }
    for (const [k, list] of byKind) pane.append(section("use-" + k, k, [tableOf([["k", "Kind"], ["name", "Name"], ["type", "Type"], ["mult", "Multiplicity"]], list.map((u) => [(u.dir ? u.dir + " " : "") + (u.ref ? "ref " : "") + u.kind, u.name, u.type ? lnk(ix!.bySymbol.get(u.type) ?? null, u.type) : h("span", { class: "gap" }, "untyped"), u.mult ?? ""]))], { count: list.length }));
    if (n.block) pane.append(section("sysml", "SysML v2", [highlight(n.block), n.warnings.length ? h("div", { class: "gap" }, n.warnings.join("; ")) : null], { open: false }));
    if (n.sourceLines.length) pane.append(section("prov", "Provenance (Source: EA)", [h("ul", {}, ...n.sourceLines.map((l) => h("li", {}, l.slice(2))))], { count: n.sourceLines.length, open: false }));
    {   // D-0128: the part fields and the implements links, in one place for a part; the implementers for an element
      const pn = String(n.meta.partNumber ?? "").trim(), rows: Child[][] = [];
      if (pn) for (const [k, label] of [["partNumber", "Part number"], ["level", "Level"], ["makeBuy", "Make or buy"], ["sourcing", "Sourcing"], ["businessLine", "Business line"], ["bomCategory", "Category"], ["bomRole", "Role in the BOM"]] as Array<[string, string]>) { const v = String(n.meta[k] ?? "").trim(); if (v) rows.push([label, v]); }
      const impl = ix!.edges.filter((e) => e.kind === "implements" && e.via === "yaml");
      const mine = impl.filter((e) => e.from === n.path), by = impl.filter((e) => e.to === n.path);
      if (rows.length) pane.append(section("part", "Part", [tableOf([["k", "Field"], ["v", "Value"]], rows)], { open: true }));
      if (mine.length) pane.append(section("implements", "Implements", [h("ul", {}, ...mine.map((e) => h("li", {}, lnk(e.to, e.to ? ix!.notes.get(e.to)?.title : e.toSymbol))))], { count: mine.length, open: true }));
      if (by.length) pane.append(section("implementedBy", "Implemented by", [h("ul", {}, ...by.map((e) => h("li", {}, lnk(e.from, ix!.notes.get(e.from)?.title), " ", h("span", { class: "mut" }, String(ix!.notes.get(e.from)?.meta.partNumber ?? "")))))], { count: by.length, open: true }));
    }
    {   // D-0129: every note of this part number in revision order, with what changed from one to the next (computed, not stored)
      const chain = PL.plmRevisionChain(ix!, n);
      if (chain.length > 1 && chain.some((x) => x.meta.revision)) {
        const rows: Child[][] = [], note: Child[] = [];
        chain.forEach((x, i) => {
          const rev = String(x.meta.revision ?? ""), prev = i > 0 && chain[i - 1]!.meta.revision && rev ? chain[i - 1]! : null;
          const d = prev ? PL.plmRevDiff(ix!, prev, x) : null;
          const what = !d ? "" : [...d.props.map(([k, a, b]) => `${k}: ${a || "—"} → ${b || "—"}`), ...d.added.map((c) => "+ " + c), ...d.removed.map((c) => "− " + c), ...d.changed.map((c) => "~ " + c)].join("; ") || "no difference";
          rows.push([x.path === n.path ? h("b", {}, rev || "part number") : (rev || "part number"), lnk(x.path, x.title), String(x.meta.status ?? ""), what]);
        });
        if (chain.some((x) => x.meta.revision && PL.plmRevRank(String(x.meta.revision)) < 0)) note.push(h("div", { class: "mut" }, "A revision that is not a letter and two digits (BOM-018) ranks below every real one."));
        pane.append(section("revisions", "Revisions", [tableOf([["r", "Revision"], ["n", "Note"], ["s", "Status"], ["c", "Changed from the one before"]], rows), ...note], { count: chain.length, open: true }));
      }
    }
    pane.append(section("props", "Properties", [tableOf([["k", "Field"], ["v", "Value"]], Object.entries(n.meta).map(([k, v]) => [k, v])), h("div", { class: "mut" }, n.path)], { open: false }));
    return pane;
  }

  /** "Open as Canvas" makes a transient preview; "Save canvas…" appears once a preview exists and keeps it. */
  function canvasButton(profileName: string, spec?: Partial<V.ViewSpec>): HTMLElement | null {
    if (!host.makeCanvas || !sel) return null;
    const busy = (btn: HTMLElement, label: string, job: () => Promise<string>, after?: () => void): void => {
      btn.setAttribute("disabled", ""); btn.textContent = label;
      job().then((m) => { canvasMsg = m; after?.(); }, (e) => { canvasMsg = "Canvas failed: " + String((e as Error)?.message ?? e); }).finally(() => draw());
    };
    const open = h("button", { title: "Preview this view as an Obsidian Canvas. Nothing is saved until you choose Save." }, "Open as Canvas");
    open.addEventListener("click", () => busy(open, "Creating…", () => host.makeCanvas!(toCanvas(ix!, sel, V.PROFILES.find((p) => p.name === profileName)!, spec)), () => { hasPreview = true; }));
    const kids: HTMLElement[] = [open];
    if (hasPreview && host.saveCanvas) { const save = h("button", { title: "Copy the preview canvas into a folder of your choice" }, "Save canvas…"); save.addEventListener("click", () => busy(save, "Saving…", () => host.saveCanvas!())); kids.push(save); }
    return h("span", { class: "row", style: "display:inline-flex;margin:0" }, ...kids, canvasMsg ? h("span", { class: "mut" }, canvasMsg) : null);
  }

  function vStructure(): HTMLElement {
    const miss = needNote(); if (miss) return miss;
    const r = V.structure(ix!, sel, V.LIMIT_LEVELS, V.LIMIT_PER_PARENT, ["hasPart"]), pane = h("div", { class: "pane" }, h("h2", {}, "Structure of " + note(sel)!.title), h("div", { class: "mut" }, "What this definition is made of: its parts, down through the assembly. Ports are under Internal, actions under Function, states under States, specialization under Design types."), canvasButton("Structure"), secBar());
    pane.append(section("tree", "Parts tree", [r.tree.children.length ? treeView(r.tree) : empty("This definition owns no parts."), r.untyped.length ? h("div", { class: "gap" }, "Untyped: " + r.untyped.join(", ")) : null], { count: r.tree.children.length }));
    if (note(sel)!.meta.partNumber || (ix!.out.get(sel) ?? []).some((e) => e.kind === "hasPart")) {
      const rbtn = h("button", { title: "An indented bill of materials for this product, as a CSV file that opens in Excel" }, "Export Product BOM report (CSV)"), rmsg = h("span", { class: "mut" }, "");
      rbtn.addEventListener("click", () => {
        const rep = BR.bomReport(ix!, sel), n = note(sel)!;
        if (rep.rows.length < 2) { rmsg.textContent = " This note has no part lines to report."; return; }
        download(`${(String(n.meta.partNumber ?? "") || n.name).replace(/[\\/:*?"<>|]/g, "_")} BOM.csv`, BR.bomReportCsv(rep));
        rmsg.textContent = ` ${rep.rows.length - 1} lines${rep.truncated ? " (cut off at the row or depth limit)" : ""}${rep.rows.some((x) => x.problem) ? "; some lines are marked in the Note column" : ""}.`;
      });
      pane.append(section("bomreport", "Product BOM report", [h("div", { class: "mut" }, "Indented BOM in BOM order with quantity per parent, revision, category, make/buy and sources. Built from the notes in this vault."), h("div", { class: "row" }, rbtn, rmsg)], { open: true }));
    }
    const b = V.bom(ix!, sel);
    if (b.length) pane.append(section("bom", "Parts list (rolled up)", [tableOf([["t", "Part"], ["q", "Quantity", true], ["u", "Unit"], ["d", "Depth", true]], b.map((x) => [lnk(x.path, x.title), String(Math.round(x.qty * 1000) / 1000), x.unit, String(x.depth)])),
      h("button", { onclick: () => download("parts-list.csv", ["part,quantity,unit,depth", ...b.map((x) => [x.title, x.qty, x.unit, x.depth].map(csvCell).join(","))].join("\n")) }, "Export CSV")], { count: b.length, open: b.length < 60 }));
    const bc = V.bomByCategory(ix!, sel);
    if (bc.categories.length > 1 || (bc.categories[0] && bc.categories[0].name !== "(no category)")) {
      const pick = bc.categories.some((c) => c.name === catPick) ? catPick : "", rows = pick ? bc.rows.filter((x) => x.category === pick) : [];
      const dd = h("select", { "aria-label": "Category", onchange: (e: Event) => { catPick = (e.target as HTMLSelectElement).value; draw(); } }, h("option", { value: "" }, "Choose a category…"), ...bc.categories.map((c) => h("option", { value: c.name, selected: c.name === pick }, `${c.name} (${c.count})`)));
      const body: Child[] = [h("div", { class: "mut" }, "Every part under this note that carries the category, rolled up. Categories come from the BOM (BOM-062)."), dd];
      if (pick) {
        body.push(tableOf([["t", "Part"], ["q", "Quantity", true], ["u", "Unit"], ["d", "Depth", true]], rows.map((x) => [lnk(x.path, x.title), String(Math.round(x.qty * 1000) / 1000), x.unit, String(x.depth)])));
        const bar = h("div", { class: "row" }, h("button", { onclick: () => download("parts-" + pick + ".csv", ["part,quantity,unit,depth", ...rows.map((x) => [x.title, x.qty, x.unit, x.depth].map(csvCell).join(","))].join("\n")) }, "Export CSV"));
        if (host.makeCanvas) { const b = h("button", { title: "A new canvas of these parts" }, "Open as new canvas"); b.addEventListener("click", () => { b.setAttribute("disabled", ""); b.textContent = "Creating…"; host.makeCanvas!(pickCanvas(ix!, rows.map((x) => x.path), { relations: false, label: `${pick} in ${note(sel)!.title}`, group: false })).then((m) => { canvasMsg = m; hasPreview = true; }, (e) => { canvasMsg = "Canvas failed: " + String((e as Error)?.message ?? e); }).finally(() => draw()); }); bar.append(b); }
        pane.append(section("bycat", "Parts by category", [...body, bar, canvasMsg ? h("span", { class: "mut" }, canvasMsg) : null], { count: rows.length, open: true }));
      } else pane.append(section("bycat", "Parts by category", body, { count: bc.categories.length, open: true }));
    }
    return pane;
  }

  function vDesign(): HTMLElement {
    const miss = needNote(); if (miss) return miss;
    const r = V.designTypes(ix!, sel), pane = h("div", { class: "pane" }, h("h2", {}, "Design types of " + note(sel)!.title), h("div", { class: "mut" }, "The specialization hierarchy only: what this definition specializes and the designs that specialize it. No parts, ports or behavior."), secBar());
    if (!r.chain.length && !r.tree.children.length) return (pane.append(empty("This definition neither specializes nor is specialized.")), pane);
    if (r.chain.length) pane.append(section("chain", "Specializes", [h("div", {}, ...r.chain.flatMap((p, i) => [i ? " → " : "", lnk(p)]), " → ", h("b", {}, note(sel)!.title))], { count: r.chain.length }));
    pane.append(section("subs", "Specialized by", [r.tree.children.length ? treeView(r.tree) : empty("No design specializes this definition.")], { count: r.total }));
    if (r.siblings.length) pane.append(section("sib", "Sibling designs", [h("div", {}, ...r.siblings.flatMap((p, i) => [i ? ", " : "", lnk(p)]))], { count: r.siblings.length, open: false }));
    return pane;
  }

  function vReqs(): HTMLElement {
    const miss = needNote(); if (miss) return miss;
    const n = note(sel)!, pane = h("div", { class: "pane" }, h("h2", {}, "Requirements around " + n.title), secBar());
    if (V.isRequirement(n)) pane.append(h("div", { class: "reqtext", style: "white-space:pre-wrap;margin:8px 0;padding:6px 10px;border-left:3px solid var(--text-accent,#b25e00)" }, V.requirementText(n)));
    pane.append(...dataSections(V.lensTables(ix!, "requirements", sel, { scope: "selected" })));
    return pane;
  }

  function vWhere(): HTMLElement {
    const miss = needNote(); if (miss) return miss;
    const r = V.whereUsed(ix!, sel), pane = h("div", { class: "pane" }, h("h2", {}, "Where " + note(sel)!.title + " is used"), canvasButton("Where used"), secBar());
    pane.append(section("tree", "Used in", [r.tree.children.length ? treeView(r.tree) : empty("Nothing owns, specializes or performs this note.")], { count: r.tree.children.length }));
    if (r.roots.length) pane.append(section("roots", "Top-level assemblies", [h("div", {}, ...r.roots.flatMap((p, i) => [i ? ", " : "", lnk(p)]))], { count: r.roots.length }));
    if (r.references.length) pane.append(section("refs", "Other references", [tableOf([["k", "Kind"], ["f", "From"], ["l", "Label"]], r.references.map((x) => [x.kind, lnk(x.path), x.label]))], { count: r.references.length, open: false }));
    return pane;
  }

  function vTrace(): HTMLElement {
    const t = V.traceMatrix(ix!), pane = h("div", { class: "pane" }, h("h2", {}, "Requirement traceability"));
    if (!t.total) return h("div", { class: "pane" }, empty("No requirements in this vault."));
    const pct = (a: number): string => `${Math.round((100 * a) / t.total)}%`;
    pane.append(h("div", { class: "row" }, h("span", { class: "pill" }, `${t.total} requirements`), h("span", { class: "pill " + (t.satisfied === t.total ? "ok" : "warn") }, `satisfied ${pct(t.satisfied)}`), h("span", { class: "pill " + (t.verified === t.total ? "ok" : "warn") }, `verified ${pct(t.verified)}`),
      h("button", { onclick: () => download("traceability.csv", ["id,title,status,satisfied by,verified by,derived from,derives,gaps", ...t.rows.map((r) => [r.id, r.title, r.status, r.satisfiedBy.map((p) => note(p)?.title).join("; "), r.verifiedBy.map((p) => note(p)?.title).join("; "), r.derivedFrom.map((p) => note(p)?.title).join("; "), r.derives.map((p) => note(p)?.title).join("; "), r.gaps.join("; ")].map(csvCell).join(","))].join("\n")) }, "Export CSV")));
    const cell = (l: string[]): Node => h("span", {}, ...l.flatMap((p, i) => [i ? ", " : "", lnk(p)]));
    pane.append(tableOf([["i", "ID"], ["t", "Requirement"], ["s", "Subtype"], ["x", "Text"], ["sat", "Satisfied by"], ["ver", "Verified by"], ["d", "Derived from"], ["dd", "Derives"], ["g", "Gaps"]],
      t.rows.map((r) => [r.id, lnk(r.path, r.title), r.subtype, r.text, cell(r.satisfiedBy), cell(r.verifiedBy), cell(r.derivedFrom), cell(r.derives), h("span", { class: "gap" }, r.gaps.join(", "))])));
    return pane;
  }

  function flowSvg(f: V.FlowResult): SVGElement {
    const layers = new Map<number, V.FlowNode[]>();
    for (const n of f.nodes) (layers.get(n.layer) ?? layers.set(n.layer, []).get(n.layer)!).push(n);
    const W = 170, H = 38, GX = 70, GY = 22, pos = new Map<string, { x: number; y: number }>();
    let maxY = 0;
    for (const [l, list] of layers) list.forEach((n, i) => { const p = { x: 20 + l * (W + GX), y: 20 + i * (H + GY) }; pos.set(n.name, p); maxY = Math.max(maxY, p.y + H); });
    const width = 40 + (layers.size) * (W + GX), svg = s("svg", { class: "g", viewBox: `0 0 ${Math.max(width, 400)} ${maxY + 30}`, role: "img", "aria-label": "Flow" });
    svg.append(s("defs", {}, s("marker", { id: "ar", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: "auto" }, s("path", { d: "M0 0L10 5L0 10z", fill: "currentColor" }))));
    for (const e of f.edges) { const a = pos.get(e.from)!, b = pos.get(e.to)!; svg.append(s("path", { class: "edge", d: `M${a.x + W} ${a.y + H / 2} C${a.x + W + 40} ${a.y + H / 2} ${b.x - 40} ${b.y + H / 2} ${b.x} ${b.y + H / 2}`, "marker-end": "url(#ar)", style: "color:var(--mut)" })); }
    for (const n of f.nodes) {
      const p = pos.get(n.name)!, ctrl = n.kind === "fork" || n.kind === "join";
      const g = s("g", { style: n.path ? "cursor:pointer" : "" }, s("rect", { class: "box", x: p.x, y: p.y, width: W, height: H, rx: ctrl ? 4 : 10 }), s("text", { x: p.x + 10, y: p.y + 16 }, n.name), s("text", { class: "elabel", x: p.x + 10, y: p.y + 30 }, ctrl ? n.kind : n.type || n.kind));
      if (n.path) g.addEventListener("click", () => select(n.path!));
      svg.append(g);
    }
    return svg;
  }
  function vFlow(only: "actions" | "states"): HTMLElement {
    const miss = needNote(); if (miss) return miss;
    const word = only === "states" ? "States" : "Function", f = V.behavior(ix!, sel, only), n = note(sel)!;
    const pane = h("div", { class: "pane" }, h("h2", {}, (only === "states" ? "State machine of " : "Function of ") + n.title), secBar());
    if (only === "actions") pane.append(...dataSections(V.lensTables(ix!, "functional", sel, { scope: "selected" }).slice(0, 1), true));
    if (f.kind === "none") { pane.append(empty(only === "states" ? "This definition has no states. Its design types and parts are under their own tabs." : "This definition has no actions.")); return pane; }
    pane.append(section("flow", only === "states" ? "State diagram" : "Action flow", [flowSvg(f)], { count: f.nodes.length }));
    if (f.triggers.length) pane.append(section("trig", "Triggers", [h("ul", {}, ...f.triggers.map((t) => h("li", {}, t)))], { count: f.triggers.length }));
    if (f.guards.length) pane.append(section("guards", only === "states" ? "Transitions: triggers, guards and effects" : "Triggers, guards and effects", [tableOf([["a", "From"], ["b", "To"], ["t", "Trigger (accept)"], ["g", "Guard (if)"], ["e", "Effect (do)"]], f.guards.map((x) => [x.from, x.to, x.trigger, x.guard, x.effect]))], { count: f.guards.length }));
    if (f.unresolved.length) pane.append(section("undrawn", "Not drawn", [h("ul", {}, ...f.unresolved.map((t) => h("li", { class: "gap" }, t)))], { count: f.unresolved.length, open: false }));
    void word;
    return pane;
  }
  const vFunction = (): HTMLElement => vFlow("actions"), vStates = (): HTMLElement => vFlow("states");

  function vInternal(): HTMLElement {
    const miss = needNote(); if (miss) return miss;
    const n = note(sel)!, pane = h("div", { class: "pane" }, h("h2", {}, "Internal structure of " + n.title), h("div", { class: "mut" }, "Parts and the ports they offer, this definition's own boundary ports, and how they are wired. A wire to a part or port that does not exist is marked (not found)."), secBar());
    pane.append(...dataSections(V.lensTables(ix!, "internal", sel, {})));
    const r = V.interfaces(ix!, sel);
    const typeCell = (path: string | null, type: string): Node | string => (path ? lnk(path) : h("span", { class: "gap" }, type || "untyped"));
    const rich: HTMLElement[] = [];
    if (r.ports.some((p) => p.features.length)) rich.push(section("pfeat", "Directed features of each port", [tableOf([["n", "Port"], ["t", "Type"], ["f", "Seen from this port"]], r.ports.filter((p) => p.features.length).map((p) => [(p.ref ? "ref " : "") + p.name, typeCell(p.path, p.type), p.features.map((f) => `${f.dir ? f.dir + " " : ""}${f.name}`).join(", ")]))], { count: r.ports.filter((p) => p.features.length).length, open: false }));
    if (r.features.length) rich.push(section("features", "Features of this definition", [tableOf([["d", "Direction"], ["k", "Kind"], ["n", "Name"], ["t", "Type"], ["m", "Quantity"]], r.features.map((f) => [f.dir, f.kind, f.name, typeCell(f.path, f.type), f.mult]))], { count: r.features.length }));
    else if (r.flows.length) rich.push(section("flows", "Flows", [tableOf([["d", "Direction"], ["n", "Name"], ["t", "Carries"]], r.flows.map((p) => [p.dir, p.name, typeCell(p.path, p.type)]))], { count: r.flows.length }));
    if (r.ends.length) rich.push(section("ends", "Ends", [tableOf([["n", "End"], ["t", "Port type"], ["c", "Conjugated"], ["m", "Quantity"]], r.ends.map((e) => [e.name, typeCell(e.path, e.type), e.conj ? "~ yes" : "", e.mult]))], { count: r.ends.length }));
    if (r.transfers.length) rich.push(section("xfer", "Flows across connections", [tableOf([["t", "Carries"], ["a", "From"], ["b", "To"]], r.transfers.map((x) => [x.type ? typeCell(x.typePath, x.type) : "(unspecified)", x.from, x.to]))], { count: r.transfers.length }));
    if (r.users.length) rich.push(section("users", "Used by (as a port type)", [h("div", {}, ...r.users.flatMap((p, i) => [i ? ", " : "", lnk(p)]))], { count: r.users.length, open: false }));
    pane.append(...rich);
    if (!pane.querySelector("table") && !rich.length) pane.append(empty("No parts, ports, flows or connections."));
    return pane;
  }

  /* Graph and canvas share one set of view settings (filters, hops, relationship kinds, grouping). Presentation only. */
  function checkGroup(title: string, options: Array<[string, string]>, on: (v: string) => boolean, toggle: (v: string, checked: boolean) => void): HTMLElement {
    const all = (c: boolean): void => { for (const [v] of options) if (on(v) !== c) toggle(v, c); draw(); };   // D-0143: every list can be set all-on or all-off
    return h("fieldset", { class: "vs" }, h("legend", {}, title), h("button", { class: "sm", title: "Select all", onclick: () => all(true) }, "All"), h("button", { class: "sm", title: "Select none", onclick: () => all(false) }, "None"), ...options.map(([v, label]) => h("label", { class: "pill" }, h("input", { type: "checkbox", checked: on(v), onchange: (e: Event) => { toggle(v, (e.target as HTMLInputElement).checked); draw(); } }), " " + label)));
  }
  const num = (v: string, d: number): number => { const n = parseInt(v, 10); return Number.isFinite(n) && n > 0 ? n : d; };

  function viewSettings(prof: V.Profile, spec: V.ViewSpec, g: V.GraphResult): HTMLElement {
    const kinds = V.edgeKinds(ix!), types = new Map<string, number>(), statuses = new Map<string, number>();
    for (const n of ix!.notes.values()) { types.set(n.type, (types.get(n.type) ?? 0) + 1); const st = n.status || "no status"; statuses.set(st, (statuses.get(st) ?? 0) + 1); }
    const set = (patch: Partial<V.ViewSpec>): void => { gspec = { ...gspec, ...patch }; };
    const flip = (list: string[], v: string, on: boolean): string[] => (on ? list.filter((x) => x !== v) : list.includes(v) ? list : [...list, v]);
    return h("details", { class: "vsbox", open: true }, h("summary", {}, "View settings ", h("span", { class: "mut" }, `${g.nodes.length} notes, ${g.edges.length} links${g.capped ? " (capped: raise max notes or filter)" : ""}${g.hidden ? `, ${g.hidden} hidden by filters` : ""}${g.groups.size ? `, ${g.groups.size} groups` : ""}`)),
      h("div", { class: "row" },
        h("label", {}, "connections away ", h("input", { type: "number", min: 1, value: spec.depth, style: "width:56px", title: "How many relationship hops from the selected note", onchange: (e: Event) => { set({ depth: num((e.target as HTMLInputElement).value, prof.depth) }); draw(); } })),
        h("label", {}, "folder ", h("input", { type: "search", value: spec.folder, placeholder: "limit to folder", style: "width:170px", onchange: (e: Event) => { set({ folder: (e.target as HTMLInputElement).value.trim() }); draw(); } })),
        h("label", { class: "pill" }, h("input", { type: "checkbox", checked: spec.ghosts, onchange: (e: Event) => { set({ ghosts: (e.target as HTMLInputElement).checked }); } }), " canvas: show references to notes not in the vault"),
        h("button", { onclick: () => { gspec = {}; draw(); } }, "Reset view")),
      checkGroup("Note types shown", [...types].sort().map(([k, n]) => [k, `${k} ${n}`]), (v) => !spec.hideTypes.includes(v), (v, on) => set({ hideTypes: flip(spec.hideTypes, v, on) })),
      checkGroup("Status shown", [...statuses].sort().map(([k, n]) => [k, `${k} ${n}`]), (v) => !spec.hideStatuses.includes(v), (v, on) => set({ hideStatuses: flip(spec.hideStatuses, v, on) })),
      checkGroup(`Relationships followed (none ticked = the ${prof.name} profile's own)`, kinds.map(([k, n]) => [k, `${k} ${n}`]), (v) => spec.kinds.includes(v), (v, on) => set({ kinds: on ? [...spec.kinds, v] : spec.kinds.filter((x) => x !== v) })),
      h("div", { class: "row" }, h("b", {}, "Group similar notes by "),
        h("select", { "aria-label": "Classifier", onchange: (e: Event) => { set({ collapse: (e.target as HTMLSelectElement).value as V.Classifier }); draw(); } }, ...V.CLASSIFIERS.map(([v, l]) => h("option", { value: v, selected: v === spec.collapse }, l))),
        h("label", {}, " when more than ", h("input", { type: "number", min: 1, max: 50, value: spec.collapseOver, style: "width:56px", onchange: (e: Event) => { set({ collapseOver: num((e.target as HTMLInputElement).value, 6) }); draw(); } }), " share a class at the same distance")));
  }

  function vGraph(): HTMLElement {
    const miss = needNote(); if (miss) return miss;
    const prof = V.PROFILES.find((p) => p.name === profile)!, spec: V.ViewSpec = { ...V.defaultSpec(prof), ...gspec };
    const g = V.traverse(ix!, sel, prof, spec.depth, Infinity, spec), placed = V.layoutRadial(g), pos = new Map(placed.map((p) => [p.path, p]));
    const xs = placed.map((p) => p.x), ys = placed.map((p) => p.y), pad = 110;
    const minX = Math.min(...xs) - pad, minY = Math.min(...ys) - 40, w = Math.max(...xs) - Math.min(...xs) + pad * 2, hh = Math.max(...ys) - Math.min(...ys) + 100;
    const svg = s("svg", { class: "g", viewBox: `${minX} ${minY} ${Math.max(w, 400)} ${Math.max(hh, 260)}`, role: "img", "aria-label": "Relationship graph" });
    svg.append(s("defs", {}, s("marker", { id: "ag", viewBox: "0 0 10 10", refX: 9, refY: 5, markerWidth: 6, markerHeight: 6, orient: "auto" }, s("path", { d: "M0 0L10 5L0 10z", fill: "currentColor" }))));
    for (const e of g.edges) {
      const a = pos.get(e.from), b = pos.get(e.to!); if (!a || !b) continue;
      svg.append(s("line", { class: "edge", x1: a.x, y1: a.y, x2: b.x, y2: b.y, "marker-end": "url(#ag)", style: "color:var(--mut)" }), s("text", { class: "elabel", x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - 3, "text-anchor": "middle" }, e.kind + (/×\d+/.exec(e.label)?.[0] ? " " + /×\d+/.exec(e.label)![0] : "")));
    }
    for (const p of placed) {
      const grpInfo = g.groups.get(p.path), n = note(p.path);
      if (grpInfo) {
        const grp = s("g", {}, s("title", {}, grpInfo.members.map((m) => note(m)?.title ?? m).join("\n")), s("rect", { class: "box", x: p.x - 70, y: p.y - 18, width: 140, height: 36, rx: 8, "stroke-dasharray": "4 3" }),
          s("rect", { x: p.x - 70, y: p.y - 18, width: 5, height: 36, fill: V.TYPE_COLOR[grpInfo.type] ?? "#888", rx: 2 }), s("text", { x: p.x - 60, y: p.y - 3 }, `${grpInfo.label.length > 18 ? grpInfo.label.slice(0, 17) + "…" : grpInfo.label}`), s("text", { class: "elabel", x: p.x - 60, y: p.y + 11 }, `×${grpInfo.members.length} notes`));
        svg.append(grp); continue;
      }
      if (!n) continue;
      const title = n.title.length > 22 ? n.title.slice(0, 21) + "…" : n.title;
      const grp = s("g", { style: "cursor:pointer" }, s("rect", { class: "box" + (p.depth === 0 ? " c" : ""), x: p.x - 70, y: p.y - 18, width: 140, height: 36, rx: 8 }),
        s("rect", { x: p.x - 70, y: p.y - 18, width: 5, height: 36, fill: V.typeColor(n.type, n.subtype) ?? "#888", rx: 2 }), s("text", { x: p.x - 60, y: p.y - 3 }, title), s("text", { class: "elabel", x: p.x - 60, y: p.y + 11 }, n.id));
      grp.addEventListener("click", () => select(p.path, "graph"));
      svg.append(grp);
    }
    return h("div", { class: "pane" }, h("h2", {}, "Graph around " + note(sel)!.title), h("div", { class: "row" },
      h("select", { "aria-label": "View profile", onchange: (e: Event) => { profile = (e.target as HTMLSelectElement).value; const { depth: _d, cap: _c, ...rest } = gspec; gspec = rest; draw(); } }, ...V.PROFILES.map((p) => h("option", { value: p.name, selected: p.name === profile }, p.name))),
      canvasButton(profile, spec), h("span", { class: "mut" }, prof.description)),
      viewSettings(prof, spec, g), g.nodes.length > 1 ? svg : empty("Nothing to show with these settings. Widen the relationships, types or connections-away."));
  }

  function vRels(): HTMLElement {
    const pane = h("div", { class: "pane" }, h("h2", {}, "Relationships")), kinds = V.edgeKinds(ix!);
    pane.append(h("div", { class: "row" }, h("input", { type: "search", placeholder: "Filter", value: relText, onchange: (e: Event) => { relText = (e.target as HTMLInputElement).value; draw(); } }),
      h("button", { class: "sm", onclick: () => { relKinds = kinds.map(([k]) => k); draw(); } }, "All"), h("button", { class: "sm", onclick: () => { relKinds = []; draw(); } }, "None"),
      ...kinds.map(([k, n]) => h("label", { class: "pill" }, h("input", { type: "checkbox", checked: relKinds.includes(k), onchange: (e: Event) => { relKinds = (e.target as HTMLInputElement).checked ? [...relKinds, k] : relKinds.filter((x) => x !== k); draw(); } }), ` ${k} ${n}`))));
    const rows = V.relationshipRows(ix!, relKinds, relText), cap = rows.slice(0, 1500);
    pane.append(h("div", { class: "mut" }, `${rows.length} relationships${rows.length > cap.length ? " (first 1,500 shown)" : ""}`),
      tableOf([["f", "From"], ["k", "Kind"], ["t", "To"], ["l", "Label"], ["v", "Via"]], cap.map((r) => [r.from === null ? h("span", { class: "gap" }, r.fromTitle + " (unresolved)") : lnk(r.from, r.fromTitle), h("span", { class: "tag k" }, r.kind), r.resolved || r.from === null ? lnk(r.to, r.toTitle) : h("span", { class: "gap" }, r.toTitle + " (unresolved)"), r.label, r.via])),
      h("button", { onclick: () => download("relationships.csv", ["from,kind,to,label,via", ...rows.map((r) => [r.fromTitle, r.kind, r.toTitle, r.label, r.via].map(csvCell).join(","))].join("\n")) }, "Export CSV"));
    return pane;
  }

  function vReview(): HTMLElement {
    const items = V.reviewQueue(ix!), pane = h("div", { class: "pane" }, h("h2", {}, "Review queue"));
    if (ix!.parser !== "passed") pane.append(h("div", { class: "callout" }, h("b", {}, "SysML blocks are not parser-checked"), ix!.parser === "failed" ? "The last parser check failed." : "No parser report was found. Blocks are shown as written; the pinned parser gate decides conformance."));
    if (!items.length) return (pane.append(empty("Nothing to review.")), pane);
    const cats = new Map<string, number>(); for (const i of items) cats.set(i.category, (cats.get(i.category) ?? 0) + 1);
    if (reviewCat && !cats.has(reviewCat)) reviewCat = "";
    const pill = (label: string, on: boolean, f: () => void): HTMLElement => h("button", { class: "pill" + (on ? " warn" : ""), "aria-pressed": on ? "true" : "false", onclick: f }, label);
    pane.append(h("div", { class: "row" }, pill(`all ${items.length}`, !reviewCat, () => { reviewCat = ""; draw(); }), ...[...cats].map(([k, n]) => pill(`${k} ${n}`, reviewCat === k, () => { reviewCat = reviewCat === k ? "" : k; draw(); }))));
    const sev = h("select", { "aria-label": "Severity", onchange: (e: Event) => { reviewSev = (e.target as HTMLSelectElement).value; draw(); } }, ...["", "high", "medium", "low"].map((v) => h("option", { value: v, selected: v === reviewSev }, v || "any severity")));
    const shown = items.filter((i) => (!reviewCat || i.category === reviewCat) && (!reviewSev || i.severity === reviewSev));
    pane.append(h("div", { class: "row" }, sev, h("span", { class: "mut" }, `${shown.length} of ${items.length}`),
      h("button", { onclick: () => download("review.csv", ["severity,category,note,detail", ...shown.map((i) => [i.severity, i.category, i.path, i.message].map(csvCell).join(","))].join("\n")) }, "Export CSV")));
    const cap = shown;
    pane.append(tableOf([["s", "Severity"], ["c", "Category"], ["n", "Note"], ["m", "Detail"]], cap.map((i) => [h("span", { class: i.severity === "high" ? "gap" : "" }, i.severity), i.category, i.path ? lnk(i.path) : "", i.message])));
    if (shown.length > cap.length) pane.append(h("div", { class: "mut" }, `${shown.length - cap.length} more not shown`));
    return pane;
  }

  function vGuide(): HTMLElement {
    const pane = h("div", { class: "pane" }, h("h2", {}, "Guide"));
    for (const s of GUIDE) pane.append(h("h3", {}, s.title), ...s.body.map((p) => h("p", {}, p)));
    return pane;
  }

  /* ---- shell ---- */
  const views: Record<string, () => HTMLElement> = { dashboard: vDashboard, parameters: () => mountParameterExplorer(ix!, p => select(p, "note")), table: vTable, pick: vPick, note: vNote, structure: vStructure, where: vWhere, trace: vTrace, design: vDesign, internal: vInternal, function: vFunction, states: vStates, reqs: vReqs, graph: vGraph, rels: vRels, review: vReview, guide: vGuide };
  function draw(): void {
    const header = h("header", {}, h("b", {}, "MDSE Workbench"), ix ? h("span", { class: "pill" }, `${ix.notes.size} notes · ${ix.edges.length} links · built in ${ix.builtMs} ms`) : null,
      ix ? h("span", { class: "pill " + (ix.parser === "passed" ? "ok" : ix.parser === "failed" ? "bad" : "warn") }, ix.parser === "passed" ? "SysML checked" : ix.parser === "failed" ? "SysML check failed" : "SysML not parser-checked") : null,
      loading ? h("span", { class: "pill warn" }, loading) : null, h("span", { id: "mdw-host-actions" }));
    const nav = h("nav", { class: "tabs", role: "tablist" }, ...TABS.map(([k, label, per]) => h("button", { role: "tab", "aria-selected": tab === k, disabled: !ix || (per && !sel) || undefined, onclick: () => { tab = k; draw(); } }, label)));
    let body: HTMLElement;
    try { body = ix ? views[tab]!() : h("div", { class: "pane" }, empty(loading || "Open a vault folder or an MDSE.zip to begin.")); }
    catch (e) { body = h("div", { class: "pane" }, h("div", { class: "callout flagConflict" }, h("b", {}, "This view failed to draw"), String((e as Error)?.message ?? e)), h("pre", {}, String((e as Error)?.stack ?? ""))); console.error(e); }
    const actions = wrap.querySelector("#mdw-host-actions"); const keep = actions ? [...actions.childNodes] : [];
    const main = h("main", {}, nav, body);
    wrap.replaceChildren(header, drawSidebar(), main);
    const slot = wrap.querySelector("#mdw-host-actions"); if (slot) slot.append(...keep);
  }
  draw();

  return {
    async setFiles(files) {
      loading = "Reading notes…"; ix = null; draw();
      const yieldFn = (): Promise<void> => new Promise((r) => setTimeout(r, 0));
      const parserReport = files.get("99_System/11_Import/Parser Check.md");
      ix = await buildIndexAsync(files, { ...(host.classes ? { classes: host.classes } : {}), ...(parserReport ? { parserReport } : {}), yieldEvery: 300, yieldFn }, (d, t) => { loading = `Reading notes… ${d}/${t}`; });
      loading = ""; sel = ""; tab = "dashboard"; draw();
    },
    select(p) { if (ix?.notes.has(p)) select(p, "note"); },
    index: () => ix,
    destroy() { wrap.remove(); style.remove(); },
  };
}
