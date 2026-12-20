/* The Flow view (D-0169, WKB-076): one scrollable form per flow, drawn inside the Workbench panel. Plain DOM; vault
 * strings are set as text. The logic is in flows.ts. Saving goes through the host's applyPlan (compare-before-write, Undo). */
import { h } from "./ui.ts";
import type { Child } from "./ui.ts";
import type { ModelIndex } from "./index.ts";
import type { EditPlan } from "./edit.ts";
import * as F from "./flows.ts";
import * as X from "./ext_files.ts";
import {redlineSourceChoices,redlineOpenPath,redlineCompletedRef,redlineWorkingCopies} from "./redlines.ts";

/** This computer's flow database (D-0170), when the host has one. Drafts are unsaved edits between submits. */
export interface FlowStore {
  saveDraft(rec: F.FlowRecord,baseline?:string|null): void;
  loadDraft(guid: string): { rec: F.FlowRecord; savedAt: string; baseline?:string|null } | null;
  draftReview?(guid:string):{state:string;detail:string}|null;
  removeDraft(guid: string): void;
  unsaved(): Array<{ guid: string; label: string; savedAt: string }>;
  openOn(element: string, exceptGuid: string): Array<{ flow_id: string; name: string; pick_title: string; record_path: string; author: string }>;
}
export interface FlowHost {
  files(): Map<string, string>;
  store?: FlowStore;
  /** registered 13-character author code, "" when none */
  author(): string;
  applyPlan(plan: EditPlan): Promise<{ message: string; undo: () => Promise<string> }>;
  /** open the flow's guide note (written from flow_guide.ts if missing or out of date) at a section heading */
  openGuide?(def: F.FlowDef, heading?: string): Promise<void>;
  /** D-0173: search this computer's folders for a drawing or datasheet and add it to the note (preview, Apply, Undo).
   * Resolves to the reference added, or null when the person closed the search. Desktop only. */
  attachExternal?(notePath: string, kind: X.ExtKind, o: { flowId: string; rev: string }): Promise<X.ExtRef | null>;
  /** open a referenced external file in the computer's default app */
  openExternal?(ref: X.ExtRef): Promise<void>;
  createRedlineCopy?(rec:F.FlowRecord,ref:X.ExtRef,expectedNote:string):Promise<{path:string;reused:boolean}>;
  openRedlineCopy?(rec:F.FlowRecord):Promise<void>;
  exportRedline?(rec:F.FlowRecord):Promise<{file:string;removed:boolean}>;
  reconcileRedlineExport?(rec:F.FlowRecord):Promise<{file:string;removed:boolean}>;
}
export interface FlowCtx {
  getIx(): ModelIndex | null;
  host: FlowHost;
  open(path: string): void;
  /** report a message (and an undo) in the panel's status line */
  done(message: string, undo: (() => Promise<string>) | null): void;
}

interface Current { def: F.FlowDef; rec: F.FlowRecord; baseline:string|null }
let flowSubmitting=false;
let CUR: Current | null = null;
export const currentFlow = (): Current | null => CUR;
export const closeFlow = (): void => { if(!flowSubmitting)CUR = null; };

/** Start a new flow on the selected note. Returns an error message, or "" when started. */
export function beginFlow(defId: string, ix: ModelIndex | null, sel: string, host: FlowHost, now = new Date()): string {
  if(flowSubmitting)return "A flow submission is active; wait for its result.";
  RESTORED = "";
  const def = F.flowDef(defId); if (!def) return `Unknown flow ${defId}.`;
  const author = host.author();
  if (!author) return "Register your author code first (Bootstrap, or 99_System vault settings): a flow is signed with it.";
  const records = F.listFlows(host.files()).map((x) => x.rec);
  const rec = F.startFlow(def, ix, ix?.notes.has(sel) ? sel : "", author, now, records), who = F.authorName(host.files(), author);
  for (const k of ["rs.by", "u.by"]) if (k in rec.vals && !rec.vals[k]) rec.vals[k] = who;            // Raised by, Tested by
  // Include private draft IDs so two local unfinished flows do not claim the same number.
  const local=(host.store?.unsaved()??[]).map(d=>host.store?.loadDraft(d.guid)?.rec).filter((x):x is F.FlowRecord=>!!x);
  rec.flowId=F.nextFlowId(def.id,now,[...records,...local]);
  if(local.some(d=>d.guid===rec.guid))return "Local flow GUID collision; start again.";
  try{host.store?.saveDraft(rec,null);}catch(e){return "Could not retain new local draft: "+(e instanceof Error?e.message:String(e));}
  CUR = { def, rec, baseline:null };
  return "";
}
/** Reopen a saved flow record; unsaved edits kept on this computer since its last save are restored. Returns an error message, or "". */
export function openFlowRecord(path: string, host: FlowHost): string {
  if(flowSubmitting)return "A flow submission is active; wait for its result.";
  const text = host.files().get(path); if (text === undefined) return `${path} is not in the vault.`;
  const rec = F.parseFlowNote(text), def = rec ? F.flowDef(rec.flow) : undefined;
  if (!rec || !def) return `${path} is not a flow record this Workbench can read.`;
  const d=host.store?.loadDraft(rec.guid),baseline=F.flowDraftBaseline(text);
  if(d){const review=host.store?.draftReview?.(rec.guid);if(d.baseline!==baseline||d.rec.flowId!==rec.flowId||d.rec.author!==host.author()||review?.state==="review")return "Local draft requires review in Workspace → Local drafts. Existing work preserved.";
    CUR={def,rec:d.rec,baseline};RESTORED=d.savedAt;
  }else {CUR={def,rec,baseline};RESTORED="";}
  return "";
}
/** Reopen a flow that was never submitted, from this computer's drafts. */
export function openDraft(guid: string, host: FlowHost): string {
  if(flowSubmitting)return "A flow submission is active; wait for its result.";
  const d = host.store?.loadDraft(guid), def = d ? F.flowDef(d.rec.flow) : undefined;
  if (!d || !def) return "That draft is no longer on this computer.";
  const review=host.store?.draftReview?.(guid),raw=host.files().get(F.flowPath(d.rec.flowId))??null,baseline=F.flowDraftBaseline(raw);
  if(review?.state==="review"||d.rec.author!==host.author()||(raw!==null?d.baseline!==baseline:d.baseline!==undefined&&d.baseline!==null))return review?.detail??"Draft baseline or author differs; preserve for review.";
  CUR = { def, rec: d.rec, baseline }; RESTORED = d.savedAt; return "";
}
let RESTORED = "";
/** The entries of the Flow drop-down: flows to start, by group, and saved flows to reopen. */
export function flowMenu(files: Map<string, string> | null, store?: FlowStore): { start: Array<{ group: string; items: Array<{ id: string; label: string }> }>; open: Array<{ path: string; label: string }>; drafts: Array<{ guid: string; label: string }> } {
  const start = F.FLOW_GROUPS.map((g) => ({ group: g, items: F.flowDefs().filter((d) => d.group === g).map((d) => ({ id: d.id, label: d.name })) }));
  const open = files ? F.listFlows(files).slice(0, 25).map(({ path, rec }) => ({ path, label: `${rec.flowId} · ${F.flowDef(rec.flow)?.name ?? rec.flow}${rec.pickTitle ? " · " + rec.pickTitle : ""}${rec.status === "complete" ? " (complete)" : ""}` })) : [];
  const drafts = store ? store.unsaved().slice(0, 15).map((d) => ({ guid: d.guid, label: d.label })) : [];
  return { start, open, drafts };
}

export const FLOW_STYLE = `
.mdfl .fhd{position:relative;border:1px solid var(--line);border-radius:8px;padding:8px 40px 8px 8px;margin:0 0 8px;background:var(--bg2)}
.mdfl .fhelp{position:absolute;top:6px;right:6px;width:26px;height:26px;border-radius:50%;border:1px solid var(--acc,#2557d6);background:var(--background-primary,#fff);color:var(--acc,#2557d6);font-weight:700;font-size:14px;line-height:22px;padding:0;cursor:pointer}
.mdfl .fhd .ids{font-size:11px;color:var(--mut);word-break:break-all}.mdfl .fhd .cnt{font-size:12px;margin-top:4px}
.mdfl details.fs{border:1px solid var(--line);border-radius:8px;margin:0 0 8px;padding:0 8px 8px}
.mdfl details.fs>summary{cursor:pointer;padding:6px 0;font-weight:600;display:flex;gap:6px;align-items:center;flex-wrap:wrap}
.mdfl .chip{font-size:11px;font-weight:500;border-radius:999px;padding:1px 7px;border:1px solid var(--line)}
.mdfl .chip.ok{background:#e7f5ec;color:#1b7a3a;border-color:#9fd3b1}.mdfl .chip.st{background:#fff4e0;color:#8a5300;border-color:#f0c27a}
.mdfl .who{font-size:11.5px;color:var(--mut)}.mdfl .intro{font-size:12.5px;margin:4px 0 6px}
.mdfl .grp{margin:8px 0}.mdfl .grp>b{font-size:12px}.mdfl .grp.crit>b{color:var(--acc)}.mdfl .grp .cap{font-size:11.5px;color:var(--mut)}
.mdfl label.fl{display:block;font-size:12px;color:var(--mut);margin:6px 0 2px}.mdfl label.fl .req{color:#b3261e}
.mdfl input[type=text],.mdfl select,.mdfl textarea{width:100%;box-sizing:border-box}.mdfl textarea{min-height:56px}
.mdfl .chg input,.mdfl .chg select,.mdfl .chg textarea{outline:2px solid #2557d6;outline-offset:-1px}.mdfl .was{font-size:11px;color:#2557d6}
.mdfl .ro{font-size:12.5px;padding:2px 0}.mdfl .hint{font-size:11px;color:var(--mut)}.mdfl .tag{font-size:10.5px;color:var(--mut);margin-left:4px}
.mdfl .tbl{overflow-x:auto;margin:6px 0}.mdfl table{border-collapse:collapse;font-size:12px;width:100%}.mdfl th,.mdfl td{border-top:1px solid var(--line);padding:2px 3px;text-align:left;vertical-align:top}
.mdfl td input,.mdfl td select{min-width:70px}.mdfl .yaml{font-family:var(--font-monospace,monospace);font-size:11.5px;border:1px solid var(--line);border-radius:6px;padding:4px 6px}
.mdfl .yaml .c{background:#e8efff}.mdfl .subrow{display:flex;gap:8px;align-items:center;margin-top:8px;padding-top:6px;border-top:1px dashed var(--line);font-size:12.5px}
.mdfl .err{color:#b3261e;font-size:12px}
`;

/** The view. It keeps its own element and redraws in place, so typing never loses focus. */
export function flowView(ctx: FlowCtx): HTMLElement {
  const root = h("div", { class: "mdfl" });
  const open = new Set<string>();
  let note = "", busy = false;
  const scrollBox = (): HTMLElement | null => { let e: HTMLElement | null = root.parentElement; while (e && e.scrollHeight <= e.clientHeight) e = e.parentElement; return e; };
  const redraw = (): void => { const sb = scrollBox(), top = sb?.scrollTop ?? 0; root.replaceChildren(...draw().filter((c): c is Node | string => !!c)); if (sb) sb.scrollTop = top; };
  // Typing never rebuilds the form: a rebuild while focus moves to the next field or a button would lose the focus
  // or swallow the click. Text fields update their own "changed" mark; the rest of the form catches up on the next
  // button or menu action, all of which redraw.

  function draw(): Child[] {
    if (!CUR) return [h("div", { class: "mut" }, "Choose a flow from the Flow menu beside the work areas. It starts on the note selected here.")];
    const { def, rec } = CUR, ix = ctx.getIx(), secs = F.flowSections(def);
    const subs = secs.filter(F.submittable), done = subs.filter((s) => F.sectionState(def, rec, s) === "submitted").length;
    const changed = Object.keys(rec.base).filter((k) => (rec.vals[k] ?? "") !== rec.base[k]).length;
    const missing = subs.reduce((a, s) => a + F.missingRequired(def, rec, s).length, 0), review=F.flowReviewFields(def,rec);
    const saved = ctx.host.files().has(F.flowPath(rec.flowId));
    const help = ctx.host.openGuide ? h("button", { class: "fhelp", "aria-label": "How to complete this flow", title: "How to complete this flow: the guide for each section",
      onclick: () => { const first = subs.find((s) => F.sectionState(def, rec, s) !== "submitted"), i = first ? secs.indexOf(first) : -1;
        ctx.host.openGuide!(def, i >= 0 ? `${i + 1}. ${first!.title}` : undefined).catch((e) => { note = "Could not open the guide: " + String((e as Error)?.message ?? e); redraw(); }); } }, "?") : null;
    const head = h("div", { class: "fhd" }, help,
      h("div", {}, h("b", {}, `${def.name} flow`), " ", h("span", { class: "chip" + (rec.status === "complete" ? " ok" : "") }, rec.status === "complete" ? "All sections submitted" : "Open")),
      h("div", { class: "ids" }, `Flow ID ${rec.flowId} · GUID ${rec.guid}`),
      h("div", { class: "cnt" }, "Works on: ", rec.pick ? h("a", { href: "#", onclick: (e: Event) => { e.preventDefault(); ctx.open(rec.pick); } }, rec.pickTitle || rec.pick) : h("i", {}, "nothing selected"), h("span", { class: "mut" }, ` (${def.pick})`)),
      h("div", { class: "cnt" }, `${done} of ${subs.length} sections submitted · ${changed} field${changed === 1 ? "" : "s"} changed · ${missing} required field${missing === 1 ? "" : "s"} empty · ${review.length} deferred for review`),
      h("div", { class: "cnt mut" }, (saved ? `Saved as ${F.flowPath(rec.flowId)}. Each submit saves it again.` : "Not saved yet. The first submitted section saves the flow.") + (ctx.host.store ? " Edits in between are kept on this computer." : "")),
      h("div", { class: "acts2" },
        saved ? h("button", { class: "sm", onclick: () => ctx.open(F.flowPath(rec.flowId)) }, "Open the record note") : null,
        h("button", { class: "sm", onclick: () => { for (const s of secs) open.add(s.key); redraw(); } }, "Expand all"),
        h("button", { class: "sm", onclick: () => { open.clear(); redraw(); } }, "Collapse all"),
        h("button", { class: "sm", onclick: () => { if(flowSubmitting)return;closeFlow(); ctx.done("Flow closed. Saved sections stay in the record; reopen it from the Flow menu.", null); } }, "Close flow")),
      RESTORED ? h("div", { class: "cnt" }, `Restored unsaved edits from this computer (${RESTORED.slice(0, 16).replace("T", " ")}).`) : null,
      review.length ? h("div",{class:"err"},"Outstanding review: "+review.map(f=>f.label).join("; ")+". The flow cannot complete until resolved.") : null,
      ...others(rec),
      note ? h("div", { class: "err" }, note) : null,
      !rec.pick && def.id !== "NEW" ? h("div", { class: "err" }, `No note was selected when this flow started. It expects: ${def.pick}.`) : null);
    if (!open.size) { const first = subs.find((s) => F.sectionState(def, rec, s) !== "submitted"); open.add((first ?? secs[0]!).key); }
    return [head, ...secs.map((s, i) => section(def, rec, s, i, ix))];
  }

  function others(rec: F.FlowRecord): Child[] {
    const o = rec.pick && ctx.host.store ? ctx.host.store.openOn(rec.pick, rec.guid) : [];
    if (!o.length) return [];
    return [h("div", { class: "err" }, `Other open flows on this element: `, ...o.slice(0, 5).flatMap((x, i) => [i ? ", " : "",
      h("a", { href: "#", onclick: (e: Event) => { e.preventDefault(); ctx.open(x.record_path); } }, `${x.flow_id} ${x.name} (${x.author})`)]), ". Changes may collide at merge.")];
  }
  /** Keep unsaved edits on this computer (debounced), so nothing typed between submits is lost. */
  function touched(): void {
    const st=ctx.host.store;if(!st||!CUR||flowSubmitting)return;
    // Capture each edit in the in-memory SQLite DB immediately; disk saves remain coalesced by the host.
    try{st.saveDraft(CUR.rec,CUR.baseline);}catch(e){note="Local draft capture failed: "+(e instanceof Error?e.message:String(e));console.error(e);}
  }
  function section(def: F.FlowDef, rec: F.FlowRecord, s: F.FlowSection, i: number, ix: ModelIndex | null): HTMLElement {
    const st = F.sectionState(def, rec, s), can = F.submittable(s), review=F.flowReviewFields(def,rec,s);
    const chip = !can ? null : st === "submitted" ? h("span", { class: review.length?"chip st":"chip ok" }, review.length?"Submitted — Review":"Submitted") : st === "stale" ? h("span", { class: "chip st" }, "Edited since submitted") : h("span", { class: "chip" }, "Not submitted");
    const d = h("details", { class: "fs" }, h("summary", {}, `${i + 1}. ${s.title}`, chip)) as HTMLDetailsElement;
    d.open = open.has(s.key);
    d.addEventListener("toggle", () => { if (d.open) open.add(s.key); else open.delete(s.key); });
    const hd = s.head;
    d.append(h("div", { class: "who" }, [hd.codes, hd.who].filter(Boolean).join(" · ")), hd.intro ? h("div", { class: "intro" }, hd.intro) : "");
    for (const b of s.blocks) { if (!F.flowShown(def, rec, b)) continue; d.append(block(def, rec, b, ix)); }
    if (can) {
      const miss = F.missingRequired(def, rec, s);
      const box = h("input", { type: "checkbox", checked: st === "submitted" || undefined, disabled: (st === "submitted" || busy) || undefined,
        title: miss.length ? "Fill in: " + miss.join(", ") : "Records this section, including any outstanding review items, and saves the flow" }) as HTMLInputElement;
      box.addEventListener("change", () => { if (box.checked) void submit(s.key); });
      d.append(h("label", { class: "subrow" }, box,
        h("span", {}, h("b", {}, "Submitted"), review.length?" — record progress with outstanding review items; not final acceptance.":" — I checked this section and the values are correct.",
          st === "stale" ? h("span", { class: "err" }, " Edited since it was submitted; submit it again.") : "",
          miss.length && st !== "submitted" ? h("span", { class: "hint" }, ` Required: ${miss.join(", ")}.`) : "",
          st === "submitted" ? h("span", { class: "hint" }, ` ${rec.sub[s.key]!.at.slice(0, 16).replace("T", " ")} by ${rec.sub[s.key]!.by}. Change a value to reopen it.`) : "")));
    }
    return d;
  }

  function block(def: F.FlowDef, rec: F.FlowRecord, b: F.FlowBlock, ix: ModelIndex | null): HTMLElement {
    if (b.t === "group") return h("div", { class: "grp" + (b.crit ? " crit" : "") }, h("b", {}, b.label ?? ""), b.caption ? h("div", { class: "cap" }, b.caption) : "", ...(b.fields ?? []).map((f) => field(def, rec, f, ix)));
    if (b.t === "table") return table(rec, b);
    if (b.t === "yaml") return h("div", { class: "grp" }, h("b", {}, b.title ?? "YAML"), b.note ? h("div", { class: "cap" }, b.note) : "",
      h("div", { class: "yaml" }, ...F.firmwareYaml(def, rec).map((l) => h("div", { class: l.changed ? "c" : "" }, l.line, l.changed && l.was ? h("span", { class: "was" }, `   # was ${l.was}`) : ""))));
    if (b.t === "ext") return b.item==="redline"?redlineBlock(rec):extBlock(rec, b);
    if (b.t === "canvas") { const g = F.planGroups(rec, b); return h("div", { class: "grp" }, h("b", {}, b.title ?? "Plan"), b.note ? h("div", { class: "cap" }, b.note) : "",
      g.length ? h("ul", {}, ...g.map((x) => h("li", {}, h("b", {}, x.group + ": "), x.items.join(", ")))) : h("div", { class: "hint" }, "No test cases included yet."),
      h("div", { class: "hint" }, "The canvas file itself is not written in this version; the grouping is saved in the flow record.")); }
    return h("div", {});
  }

  function field(def: F.FlowDef, rec: F.FlowRecord, f: F.FlowField, ix: ModelIndex | null): HTMLElement {
    const lab = h("label", { class: "fl" }, f.label, f.req ? h("span", { class: "req" }, " *") : "", f.tag ? h("span", { class: "tag" }, f.tag) : "");
    if (f.kind === "read") { const v = f.dyn ? F.dynValue(f.dyn, ix, rec, def) : f.v ?? ""; return h("div", {}, lab, h("div", { class: "ro" }, v || "—")); }
    const cur = rec.vals[f.id] ?? "", base = rec.base[f.id], chg = base !== undefined && cur !== base;
    let inp: HTMLElement;
    if (f.kind === "select") inp = h("select", { "aria-label": f.label }, ...F.fieldOptions(f, rec).map((o) => h("option", { value: o, selected: o === cur || undefined }, o || "—")));
    else if (f.kind === "area") inp = h("textarea", { "aria-label": f.label, placeholder: f.ph ?? "" });
    else inp = h("input", { type: "text", "aria-label": f.label, placeholder: f.ph ?? "" });
    if (f.kind !== "select") (inp as HTMLInputElement).value = cur;
    const was = h("div", { class: "was" }, `${def.wasLabel} ${base || "—"}`), box = h("div", { class: chg ? "chg" : "" }, lab, inp, chg ? was : "", f.hint ? h("div", { class: "hint" }, f.hint) : "");
    const mark = (): void => { const c = base !== undefined && (rec.vals[f.id] ?? "") !== base; box.className = c ? "chg" : ""; if (c && !was.isConnected) inp.after(was); else if (!c) was.remove(); };
    inp.addEventListener("input", () => { rec.vals[f.id] = (inp as HTMLInputElement).value; if(rec.vals[f.id]!.trim())F.setFlowReview(rec,f,false); touched(); if (f.kind !== "select") mark(); });
    inp.addEventListener("change", () => { rec.vals[f.id] = (inp as HTMLInputElement).value; if(rec.vals[f.id]!.trim())F.setFlowReview(rec,f,false); note = ""; touched(); if (f.kind === "select") redraw(); else mark(); });
    if(f.req&&!cur.trim())box.append(h("button",{class:"sm",onclick:()=>{F.setFlowReview(rec,f,!F.flowNeedsReview(rec,f));touched();redraw();}},F.flowNeedsReview(rec,f)?"Review — clear deferral":"Defer for review"));
    return box;
  }

  function redlineBlock(rec:F.FlowRecord):HTMLElement{
    const text=ctx.host.files().get(rec.pick)??"",identity={flowId:rec.flowId,guid:rec.guid,author:rec.author,at:rec.created};
    const choices=redlineSourceChoices(text),copy=rec.vals["m.link"]??"",linked=redlineOpenPath(text,identity,copy);
    const rows=choices.map(ref=>h("div",{class:"cnt"},ref.root+": "+ref.file+" · "+ref.rev,
      h("button",{class:"sm",disabled:busy||!!copy||!ctx.host.createRedlineCopy||rec.status==="complete"||undefined,onclick:async()=>{
        if(busy||CUR?.rec!==rec||!ctx.host.createRedlineCopy||rec.vals["m.link"])return;
        busy=true;root.inert=true;
        try{const r=await ctx.host.createRedlineCopy(rec,ref,text);
          if(CUR?.rec!==rec){note="Redline created at "+r.path+"; reopen its revision note.";return;}
          rec.vals["m.link"]=r.path;rec.vals["m.fmt"]=/\.pdf$/i.test(r.path)?"PDF":/\.png$/i.test(r.path)?"PNG":"JPEG";touched();note="Working copy linked: "+r.path+". Open it in an editor and save changes in place.";
        }catch(e){note=String((e as Error)?.message??e);}finally{busy=false;root.inert=false;redraw();}
      }},"Pull for markup")));
    // D-0210 (WKB-087): after Export the flow's redline is the block in the "redlines" folder, linked on the note
    const exportedRef= text ? redlineCompletedRef(text,rec.guid) : null;
    const recovered=redlineWorkingCopies(text).filter(w=>w.guid===rec.guid&&redlineOpenPath(text,identity,w.copyPath));
    const exportBtn=linked&&ctx.host.exportRedline?h("button",{class:"sm",disabled:busy||undefined,onclick:async()=>{
      if(busy||CUR?.rec!==rec)return;busy=true;root.inert=true;
      try{const r=await ctx.host.exportRedline!(rec);rec.vals["m.link"]="redlines:"+r.file;touched();note="Exported to redlines: "+r.file+(r.removed?". The working copy was removed from the vault.":". Working file retained at "+copy+"; compare it with the export before any cleanup.");}
      catch(e){note=String((e as Error)?.message??e);}finally{busy=false;root.inert=false;redraw();}
    }},"Export redline"):null;
    return h("div",{class:"grp"},h("b",{},"Redline working copy"),h("div",{class:"cap"},"Pull copies a linked PDF or image into the vault to mark up in Inkling; Export copies the marked-up file to the redlines folder, links it with comments, and retains the working file for reviewed cleanup. The original is never changed. No release authorization."),
      linked&&ctx.host.openRedlineCopy?h("button",{class:"sm",disabled:busy||undefined,onclick:()=>{ctx.host.openRedlineCopy!(rec).catch(e=>{note=String((e as Error)?.message??e);redraw();});}},"Open working copy in Obsidian (Inkling)"):null,
      exportBtn,
      exportedRef?h("div",{class:"cnt"},"Exported: "+exportedRef.root+": "+exportedRef.file,
        ctx.host.openExternal?h("button",{class:"sm",onclick:()=>{ctx.host.openExternal!(exportedRef).catch(e=>{note=String(e);redraw();});}},"Open exported redline"):null,
        copy!=="redlines:"+exportedRef.file?h("button",{class:"sm",disabled:busy||rec.author!==ctx.host.author()||rec.status==="complete"||!ctx.host.reconcileRedlineExport||undefined,onclick:async()=>{
          if(busy||CUR?.rec!==rec||rec.author!==ctx.host.author()||rec.status==="complete"||!ctx.host.reconcileRedlineExport)return;
          busy=true;root.inert=true;const expectedPath=rec.pick,expectedLink=copy;
          try{
            const r=await ctx.host.reconcileRedlineExport(rec);
            if(CUR?.rec!==rec||rec.pick!==expectedPath||(rec.vals["m.link"]??"")!==expectedLink||r.file!==exportedRef.file)throw Error("Flow or export changed; reopen and review.");
            rec.vals["m.link"]="redlines:"+r.file;rec.vals["m.fmt"]=/\.pdf$/i.test(r.file)?"PDF":/\.png$/i.test(r.file)?"PNG":"JPEG";
            note="Existing export verified; working copy retained. Submit the flow section to save the restored link.";touched();
          }catch(e){note=String((e as Error)?.message??e);}finally{busy=false;root.inert=false;redraw();}
        }},"Verify export and restore flow link"):null):null,
      !linked&&!exportedRef&&recovered.length===1?h("button",{class:"sm",onclick:()=>{rec.vals["m.link"]=recovered[0]!.copyPath;touched();redraw();}},"Restore working-copy link"):null,
      copy&&!linked&&!exportedRef?h("div",{class:"hint"},"Existing markup field is not a verified working-copy association. Review it; no new copy will overwrite it."):null,
      exportedRef||recovered.length?null:choices.length?rows.length?h("div",{},...rows):null:h("div",{class:"hint"},"Link a fingerprinted PDF, PNG or JPEG to the note first (a drawing must match the note's revision)."),
      !ctx.host.createRedlineCopy?h("div",{class:"hint"},"Creating a copy requires the desktop Workbench."):null);
  }

  /** D-0173: the drawings or datasheets on the flow's note, and the search that adds one. */
  function extBlock(rec: F.FlowRecord, b: F.FlowBlock): HTMLElement {
    const kind = (b.item === "datasheet" ? "datasheet" : "drawing") as X.ExtKind, text = rec.pick ? ctx.host.files().get(rec.pick) : undefined;
    const refs = text ? X.extRefsOf(text).map((x) => x.ref).filter((r) => r.kind === kind) : [];
    const target = text ? X.extTargetOf(rec.pick, text) : { pn: "", rev: "" }, rev = rec.vals["p.new"] || rec.vals["cr.rev"] || target.rev;   // the change's new revision, else the affected one
    const list = refs.length ? h("ul", {}, ...refs.map((r) => h("li", {}, `${r.root}: ${r.file}`, r.rev ? ` · revision ${r.rev}` : "", r.rev && rev && r.rev.toUpperCase() !== rev.toUpperCase() ? h("span", { class: "err" }, ` (differs from ${rev})`) : "",
      ctx.host.openExternal ? h("button", { class: "sm", onclick: () => { ctx.host.openExternal!(r).catch((e) => { note = String((e as Error)?.message ?? e); redraw(); }); } }, "Open") : null)))
      : h("div", { class: "hint" }, rec.pick ? `No ${kind} on ${rec.pickTitle || rec.pick} yet.` : "No note was selected when this flow started.");
    const btn = rec.pick && ctx.host.attachExternal ? h("button", { class: "sm", disabled: busy || undefined, onclick: () => {
      ctx.host.attachExternal!(rec.pick, kind, { flowId: rec.flowId, rev }).then((r) => {
        if (r && kind === "drawing") { rec.vals["dw.state"] = "Added to the note"; touched(); }
        redraw();
      }, (e) => { note = "Could not add the file: " + String((e as Error)?.message ?? e); redraw(); });
    } }, `Find and add ${kind === "drawing" ? "the drawing" : "a datasheet"}…`) : h("div", { class: "hint" }, "Adding a file needs the desktop app.");
    return h("div", { class: "grp" }, h("b", {}, b.title ?? (kind === "drawing" ? "Drawing" : "Datasheets")), h("div", { class: "cap" }, `Searched by part number ${target.pn || "—"}${rev ? `, revision ${rev} first` : ""}. The file stays where it is.`), list, btn);
  }

  function table(rec: F.FlowRecord, b: F.FlowBlock): HTMLElement {
    const cols = b.cols ?? [], id = b.id ?? "", fixed = id === "files", rows = fixed ? (b.rows ?? []) : (rec.rows[id] ??= []);
    const t = h("table", {}, h("thead", {}, h("tr", {}, ...cols.map((c) => h("th", {}, c.label)), fixed ? null : h("th", {}, ""))));
    const tb = h("tbody", {});
    rows.forEach((r, ri) => {
      tb.append(h("tr", {}, ...cols.map((c) => {
        if (fixed || !c.edit) return h("td", {}, r[c.k] ?? "");
        let inp: HTMLElement;
        if (c.opts) inp = h("select", { "aria-label": c.label }, ...[...new Set([...(c.opts), r[c.k] ?? ""])].map((o) => h("option", { value: o, selected: o === (r[c.k] ?? "") || undefined }, o || "—")));
        else { inp = h("input", { type: "text", "aria-label": c.label }); (inp as HTMLInputElement).value = r[c.k] ?? ""; }
        inp.addEventListener("input", () => { r[c.k] = (inp as HTMLInputElement).value; touched(); });
        inp.addEventListener("change", () => { r[c.k] = (inp as HTMLInputElement).value; touched(); if (c.opts) redraw(); });
        return h("td", {}, inp);
      }), fixed ? null : h("td", {}, h("button", { class: "sm", title: "Remove this row", onclick: () => { rows.splice(ri, 1); touched(); redraw(); } }, "×"))));
    });
    if (!rows.length) tb.append(h("tr", {}, h("td", { colspan: String(cols.length + 1), class: "hint" }, b.src && b.src !== "files" ? "Nothing found in the vault for the selected note. Add rows by hand if needed." : "No rows yet.")));
    t.append(tb);
    return h("div", { class: "grp" }, h("b", {}, b.title ?? ""), b.note ? h("div", { class: "cap" }, b.note) : "", h("div", { class: "tbl" }, t),
      fixed ? null : h("button", { class: "sm", onclick: () => { rows.push(Object.fromEntries(cols.map((c) => [c.k, c.opts ? c.opts[0] ?? "" : ""]))); touched(); redraw(); } }, "Add row"));
  }

  async function submit(key: string): Promise<void> {
    if (!CUR || busy || flowSubmitting) return;
    const { def,baseline } = CUR, before = CUR.rec;
    if(F.flowDraftBaseline(ctx.host.files().get(F.flowPath(before.flowId))??null)!==baseline){note="Shared flow changed since this editing session began. Local draft retained; review before submitting.";redraw();return;}
    const r = F.submitSection(def, before, key, ctx.host.author() || before.author, new Date());
    if ("error" in r) { note = r.error; redraw(); return; }
    const plan = F.planSaveFlow(def, r.rec, ctx.host.files());
    if (plan.problems.length) { note = plan.problems[0]!; redraw(); return; }
    busy = true;flowSubmitting=true;redraw();root.inert=true;
    try {
      const res = await ctx.host.applyPlan(plan);
      CUR = { def, rec: r.rec,baseline:F.flowDraftBaseline(plan.writes[0]!.after) }; note = ""; RESTORED = "";
      ctx.host.store?.removeDraft(r.rec.guid);                                // the record now holds everything
      const flowId = r.rec.flowId;
      ctx.done(`${res.message} Section submitted.`, async () => {
        const m = await res.undo();
        const back = ctx.host.files().get(F.flowPath(flowId));
        const prev = back ? F.parseFlowNote(back) : null;
        if (CUR && CUR.rec.flowId === flowId) CUR = prev ? { def, rec: prev,baseline:F.flowDraftBaseline(back??null) } : { def, rec: before,baseline };
        return m;
      });
    } catch (e) { note = "Could not save: " + String((e as Error)?.message ?? e); }
    finally { busy = false;flowSubmitting=false;root.inert=false;redraw(); }
  }

  redraw();
  (root as HTMLElement & { refresh?: () => void }).refresh = redraw;
  return root;
}
