/* Import check (D-0175, IMP-140): after every import, the vault is read back and every record of the source is looked
 * for in it. A record is imported when the vault holds it, whether this run wrote it or the vault already had the
 * same value. Everything else is listed with the reason: not in the vault, different in the vault, left alone, or not
 * imported by a rule. Plain data in and out; the page reads the vault and writes the report note. */
import type { LedgerRow } from "./run.ts";
import type { UpdateScan } from "./bom_update.ts";
import { UPDATE_CATEGORY_TEXT, HOLD_TEXT } from "./bom_update.ts";
import type { SkippedRow } from "./bom.ts";
import { reviewBulletOpen, isReviewKind, REVIEW_HOLDS } from "./bom_review.ts";

export type CheckStatus =
  | "written"     // in the vault, written by this run
  | "present"     // in the vault already, the same value: counts as imported
  | "missing"     // in the source, not in the vault
  | "differs"     // in the vault with a different value
  | "review"      // D-0199: a different value listed on the note for an engineer to resolve (the import never overwrites)
  | "held"        // left alone on purpose (the vault's note is not in a form the importer may change)
  | "by-rule"     // not imported by a rule (skipped row, deferred family, empty row …)
  | "extra";      // in the vault, not in this source (information only)
export const CHECK_TEXT: Record<CheckStatus, string> = {
  written: "Written by this run", present: "Already in the vault, the same", missing: "Not in the vault", differs: "Different in the vault", review: "Flagged on the note for review",
  held: "Left alone", "by-rule": "Not imported by a rule", extra: "In the vault, not in this source",
};
/** Statuses that mean the source and the vault disagree in a way someone should look at. */
export const CHECK_PROBLEM: ReadonlySet<CheckStatus> = new Set(["missing", "differs", "held"]);
export interface CheckLine { status: CheckStatus; record: string; target: string; why: string }
export interface ImportCheck {
  source: string; kind: "EA model" | "BOM"; counts: Record<CheckStatus, number>; lines: CheckLine[];
  /** no record is missing, different or left alone */
  complete: boolean; note?: string;
}
const chkZero = (): Record<CheckStatus, number> => ({ written: 0, present: 0, missing: 0, differs: 0, review: 0, held: 0, "by-rule": 0, extra: 0 });
function chkFinish(source: string, kind: ImportCheck["kind"], lines: CheckLine[], extraCounts: Partial<Record<CheckStatus, number>> = {}, note?: string): ImportCheck {
  const counts = chkZero();
  for (const l of lines) counts[l.status]++;
  for (const [k, n] of Object.entries(extraCounts)) counts[k as CheckStatus] += n ?? 0;
  const c: ImportCheck = { source, kind, counts, lines: lines.filter((l) => l.status !== "written" && l.status !== "present"), complete: ![...CHECK_PROBLEM].some((s) => counts[s] > 0) };
  if (note) c.note = note;
  return c;
}

/* ---- EA model: one line per package, element and connector in the run's ledger ---- */
export interface EaRunForCheck {
  ledger: LedgerRow[]; files: Array<{ path: string; content?: string; bytes?: Uint8Array }>;
  changes?: Array<{ path: string; kind: string; field: string; detail: string }>; notes?: Array<{ path: string; guid: string }>;
}
/** Each element and connector of the run is looked for in the vault. Its note must be there, and must hold what the run
 * wrote into it (or, when the run left the note unchanged, be there as it was); a note's own element must also carry its
 * EA GUID. A package must have its folder. A field the merge kept from the vault is "left alone". A row the run sent
 * nowhere is "not imported by a rule", with the run's reason. */
export function checkEaImport(source: string, run: EaRunForCheck, vault: Map<string, string>, written: Set<string>, allPaths?: Set<string>): ImportCheck {
  const lines: CheckLine[] = [];
  const planned = new Map(run.files.filter((f) => !f.bytes && f.content !== undefined && /\.md$/i.test(f.path)).map((f) => [f.path, f.content!]));
  const ownGuid = new Map((run.notes ?? []).map((n) => [n.path, n.guid]));
  const folders = new Set<string>(); for (const p of [...vault.keys(), ...(allPaths ?? [])]) { const parts = p.split("/"); for (let i = 1; i < parts.length; i++) folders.add(parts.slice(0, i).join("/")); }
  const noteState = (path: string): { status: CheckStatus; why: string } => {
    const text = vault.get(path);
    if (text === undefined) return { status: "missing", why: "the note is not in the vault" };
    const want = planned.get(path);
    if (want !== undefined && want.replace(/\r\n/g, "\n") !== text.replace(/\r\n/g, "\n")) return { status: "differs", why: "the note in the vault is not what the import wrote (edited since, or the write did not complete)" };
    return { status: want !== undefined && written.has(path) ? "written" : "present", why: "" };
  };
  const seen = new Map<string, { status: CheckStatus; why: string }>();
  for (const r of run.ledger) {
    if (r.source_table !== "t_object" && r.source_table !== "t_connector" && r.source_table !== "t_package") continue;
    const record = `${r.source_table === "t_connector" ? "Connector" : r.source_table === "t_package" ? "Package" : "Element"} ${r.ea_type}${r.ea_stereotype ? ":" + r.ea_stereotype : ""} ${r.ea_guid}`.trim();
    const why = [r.disposition, r.diagnostic_code, r.operator_action].filter(Boolean).join(" · ");
    if (r.disposition === "error") { lines.push({ status: "missing", record, target: r.target_file, why: "the run failed on this row" + (r.evidence ? `: ${r.evidence}` : "") }); continue; }
    if (!r.target_file) { lines.push({ status: "by-rule", record, target: "", why: why || "no target" }); continue; }
    if (r.source_table === "t_package") { const ok = folders.has(r.target_file); lines.push({ status: ok ? "present" : "by-rule", record, target: r.target_file, why: ok ? "" : "empty package: no folder is written" }); continue; }
    const st = seen.get(r.target_file) ?? noteState(r.target_file); seen.set(r.target_file, st);
    if (st.status !== "missing" && ownGuid.get(r.target_file) === r.ea_guid && r.ea_guid && !vault.get(r.target_file)!.includes(r.ea_guid)) { lines.push({ status: "differs", record, target: r.target_file, why: "the note in the vault does not carry this element's EA GUID" }); continue; }
    lines.push({ status: st.status, record, target: r.target_file, why: st.why });
  }
  for (const c of run.changes ?? []) if (c.kind === "conflict") lines.push({ status: "held", record: `${c.path.slice(c.path.lastIndexOf("/") + 1).replace(/\.md$/, "")}${c.field ? " · " + c.field : ""}`, target: c.path, why: `the vault's value was kept: ${c.detail}` });
  return chkFinish(source, "EA model", lines);
}

/* ---- BOM: the update scan of the same file against the vault after the write ---- */
/** Rows the parser skips that hold no data. */
const CHK_EMPTY_ROWS = new Set(["EMPTY_ROW", "END_MARKER", "BLANK", "HEADER_REPEAT"]);
/** The BOM's records are compared with the vault by scanning the same file against the vault as it is now: what the
 * scan would still add is not in the vault, what it would change is different, what it holds back is left alone.
 * Notes that already match count as imported. Rows the reader skipped are listed with their reason. */
export function checkBomImport(source: string, scan: UpdateScan, skipped: SkippedRow[], written: Set<string>): ImportCheck {
  if (scan.result.status !== "WRITE_READY") return chkFinish(source, "BOM", [{ status: "missing", record: source, target: "", why: "the file could not be read again: " + (scan.result.problems.join(" ") || "unknown") }]);
  const lines: CheckLine[] = [];
  for (const it of scan.items) {
    // D-0199: a change or removal is never applied at import; once it is listed on the note it is accounted for (review 2026-12-10)
    const flagged = isReviewKind(it) && reviewBulletOpen(scan.current.get(it.path) ?? "", { path: it.path, field: it.category + (it.key ? " " + it.key : ""), previous: it.before || null, imported: it.after || null, previousSource: null, detail: "" });
    const status: CheckStatus = flagged ? "review" : it.kind === "add" ? "missing" : it.kind === "change" ? "differs" : "extra";
    lines.push({ status, record: it.pn || it.path, target: it.path, why: `${UPDATE_CATEGORY_TEXT[it.category] ?? it.category}: ${it.summary.replace((it.pn || "") + ": ", "")}` });
  }
  for (const hd of scan.holds) lines.push({ status: REVIEW_HOLDS.has(hd.code) && (scan.current.get(hd.path) ?? "").includes(`\n> - ${hd.code}: `) ? "review" : "held", record: hd.pn || hd.path, target: hd.path, why: `${HOLD_TEXT[hd.code] ?? hd.code}. ${hd.message}` });
  if (scan.rowChecks) {
    // a differing source row on a note whose differences are all listed on it for review is accounted for too
    const open = new Set(lines.filter((l) => l.status === "differs" || l.status === "extra").map((l) => l.target)), flaggedOn = new Set(lines.filter((l) => l.status === "review").map((l) => l.target));
    for (const r of scan.rowChecks) if (r.status!=="present" && r.status!=="by-rule") lines.push({status:r.status==="differs"&&flaggedOn.has(r.target)&&!open.has(r.target)?"review":r.status,record:`row ${r.row}`,target:r.target,why:r.reason});
  }
  for (const s of skipped) if (!CHK_EMPTY_ROWS.has(s.code)) lines.push({ status: "by-rule", record: `row ${s.row}`, target: "", why: `${s.code}: ${s.cells}` });
  const touched = new Set(scan.items.map((i) => i.path)), wrote = [...written].filter((p) => scan.generated.has(p) && !touched.has(p)).length;
  const present = Math.max(0, scan.unchanged - wrote);
  return chkFinish(source, "BOM", lines, { written: Math.min(wrote, scan.unchanged), present }, "Counts of written and already present are notes; the other lines are findings, including unresolved source rows. Relationship matches do not certify all source fields.");
}

/* ---- report ---- */
const chkEsc = (s: string): string => s.replace(/\|/g, "\\|").replace(/\n/g, " ");
export function renderImportCheck(checks: ImportCheck[], o: { label: string; runDate: string; afterWrite: boolean }): string {
  const ok = checks.every((c) => c.complete);
  const out = [`# Import Check ${o.label}`, "", `${o.runDate.slice(0, 16).replace("T", " ")} · ${o.afterWrite ? "after the import wrote the vault" : "the vault as it is, nothing written"} (D-0175).`, "",
    ok ? "**Complete.** Every record of the source is in the vault, or was left out by a rule listed below." : "**Not complete.** Some records of the source are not in the vault as the source has them. They are listed below.", ""];
  for (const c of checks) {
    out.push(`## ${c.kind}: \`${c.source}\``, "", "| Result | Count |", "| --- | ---: |", ...(Object.keys(CHECK_TEXT) as CheckStatus[]).filter((s) => c.counts[s]).map((s) => `| ${CHECK_TEXT[s]} | ${c.counts[s]} |`), "");
    if (c.note) out.push(c.note, "");
    for (const s of ["missing", "differs", "review", "held", "by-rule", "extra"] as CheckStatus[]) {
      const ls = c.lines.filter((l) => l.status === s); if (!ls.length) continue;
      out.push(`### ${CHECK_TEXT[s]} (${ls.length})`, "");
      if (s === "by-rule") {                                              // grouped by reason: usually many of a few kinds
        const by = new Map<string, CheckLine[]>(); for (const l of ls) { const k = l.why.split(":")[0]!.split(" · ").slice(0, 2).join(" · "); (by.get(k) ?? by.set(k, []).get(k)!).push(l); }
        out.push("| Reason | Count | Examples |", "| --- | ---: | --- |", ...[...by].sort((a, b) => b[1].length - a[1].length).map(([k, v]) => `| ${chkEsc(k)} | ${v.length} | ${chkEsc(v.slice(0, 5).map((l) => l.record).join("; "))} |`), "");
        continue;
      }
      // GOV-034: no cap; every record is listed
      out.push("| Record | Note | Why |", "| --- | --- | --- |", ...ls.map((l) => `| ${chkEsc(l.record)} | ${l.target ? `[[${l.target.replace(/\.md$/, "")}]]` : ""} | ${chkEsc(l.why)} |`));
      out.push("");
    }
  }
  return out.join("\n");
}
export const importCheckPath = (label: string): string => `99_System/11_Import/Import Check ${label}.md`;
