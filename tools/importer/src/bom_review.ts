/* D-0199 for BOM updates: a value that differs from the vault's is never written at import.
 * It becomes a review item: recorded in the import record (IMP-141) and listed on the note in
 * one flagConflict callout per import (IMP-083). An item already open on the note is not added
 * again, so an identical re-import changes nothing (IMP-076). */
import type { UpdateScan, UpdateItem } from "./bom_update.ts";
import type { OutFile } from "./merge.ts";
import { sha256Text } from "./sha256.ts";
export interface BomReviewItem {
  path: string; field: string; previous: string | null; imported: string | null;
  previousSource: "earlier-import" | "edited" | "unknown" | null; detail: string;
}
/** Hold codes that are differences to review (the others are recorded as not written). */
export const REVIEW_HOLDS = new Set(["CONFLICT", "SPEC_REVIEW", "CLASSIFICATION_REVIEW", "NO_BASELINE"]);
const brField = (i: UpdateItem): string => i.category + (i.key ? " " + i.key : "");
/** True when an item would replace or remove existing content: it is reviewed, not applied at import.
 * One exception, DEC-043: changed and removed lines of a revision whose file a person confirmed complete; applyRevisionUpdate checks it. */
export const isReviewKind = (i: UpdateItem): boolean => i.kind !== "add";   // No source layout or legacy plan flag authorizes replacement.
/** Where the existing value came from (D-0199). With import records (item 10): "earlier-import" only when it equals
 * the value the last record gave that field, otherwise "edited". Without a record for the field: the note's import stamp. */
export function bomPreviousSource(i: UpdateItem, history?: ReadonlyMap<string, string | null>): BomReviewItem["previousSource"] {
  const key = i.path + "\u0000" + brField(i);
  if (history && history.has(key)) return (history.get(key) ?? null) === (i.before || null) ? "earlier-import" : "edited";
  return i.baseUnknown ? "unknown" : i.edited ? "edited" : "earlier-import";
}
export function bomReviewItems(scan: UpdateScan, denied: ReadonlySet<string>, history?: ReadonlyMap<string, string | null>, applied: ReadonlySet<string> = new Set()): BomReviewItem[] {
  const out: BomReviewItem[] = [];
  for (const i of scan.items) if (isReviewKind(i) && !denied.has(i.id) && !applied.has(i.id))   // applied: lines of a revision confirmed complete (DEC-043)
    out.push({ path: i.path, field: brField(i), previous: i.before || null, imported: i.after || null, previousSource: bomPreviousSource(i, history), detail: i.summary });
  for (const h of scan.holds) if (REVIEW_HOLDS.has(h.code))
    out.push({ path: h.path, field: h.code, previous: null, imported: h.code === "CONFLICT" ? scan.generated.get(h.path) ?? null : null, previousSource: "unknown", detail: h.message });
  return out;
}
/* A long value is shortened on the note. Since review 2026-12-10 item 14 the shortened form ends with the first 8 hex digits of
 * the full value's SHA-256, so two long values that start alike (SysML blocks) are different items. Bullets written before
 * (no hash) are still recognised. */
const brFlat = (v: string | null): string => (v ?? "").replace(/\s+/g, " ").trim();
const brShort = (v: string | null): string => { const t = brFlat(v); return t.length > 80 ? t.slice(0, 66) + "... #" + sha256Text(v ?? "").slice(0, 8) : t; };
const brShortLegacy = (v: string | null): string => { const t = brFlat(v); return t.length > 80 ? t.slice(0, 77) + "..." : t; };
const brTick = (v: string | null, f = brShort): string => "`" + f(v).replace(/`/g, "'") + "`";
/** One bullet per item; the same text identifies an item already open on a note. */
export const reviewBullet = (r: BomReviewItem): string => `> - ${r.field}: ${brTick(r.previous)} → ${brTick(r.imported)}`;
/** The bullet as written before 0.20.88 (no hash on long values); equal to reviewBullet for short values. */
export const legacyReviewBullet = (r: BomReviewItem): string => `> - ${r.field}: ${brTick(r.previous, brShortLegacy)} → ${brTick(r.imported, brShortLegacy)}`;
/** The note line of an open review item (current or legacy form), or -1. */
export function reviewBulletLine(lines: readonly string[], r: BomReviewItem): number { const a = lines.indexOf(reviewBullet(r)); return a >= 0 ? a : lines.indexOf(legacyReviewBullet(r)); }
export const reviewBulletOpen = (note: string, r: BomReviewItem): boolean => note.includes(reviewBullet(r)) || note.includes(legacyReviewBullet(r));
/** Adds one flagConflict callout for `items` not already open on the note, at the end of the user zone (before the first of
 * `## SysML v2` / `## Source: EA`). Used by BOM updates and EA merges alike (IMP-083). */
export function addReviewCallout(note: string, items: readonly BomReviewItem[], importId: string, sourceName: string): { text: string; added: BomReviewItem[] } {
  const fresh: BomReviewItem[] = [], seen = new Set<string>();
  for (const r of items) { const b = reviewBullet(r); if (!seen.has(b) && !reviewBulletOpen(note, r)) { seen.add(b); fresh.push(r); } }
  if (!fresh.length) return { text: note, added: [] };
  const callout = [`> [!flagConflict] Import ${importId}: ${fresh.length} value(s) to review`, `> Source: \`${sourceName.replace(/`/g, "'")}\`. Not changed by the import; resolve in the Workbench review.`, ...fresh.map(reviewBullet)].join("\n");
  const m = /^## (?:SysML v2|Source: EA)[ \t]*$/m.exec(note);
  const text = m ? note.slice(0, m.index).replace(/\n+$/, "") + "\n\n" + callout + "\n\n\n\n" + note.slice(m.index) : note.replace(/\n+$/, "") + "\n\n" + callout + "\n";
  return { text, added: fresh };
}
/** Adds one flagConflict callout per note for the items not already listed on it. Returns the writes and the items actually added. */
export function addImportReviewFlags(writes: OutFile[], current: ReadonlyMap<string, string>, review: readonly BomReviewItem[], importId: string, sourceName: string): { writes: OutFile[]; added: BomReviewItem[] } {
  const byPath = new Map<string, BomReviewItem[]>();
  for (const r of review) (byPath.get(r.path) ?? byPath.set(r.path, []).get(r.path)!).push(r);
  const out = writes.map((w) => ({ ...w })), at = new Map(out.map((w, i) => [w.path, i])), added: BomReviewItem[] = [];
  for (const [path, items] of byPath) {
    const i = at.get(path), base = i !== undefined ? out[i]!.content : current.get(path);
    if (base === undefined) continue;
    const r = addReviewCallout(base, items, importId, sourceName);
    if (!r.added.length) continue;
    if (i !== undefined) out[i] = { ...out[i]!, content: r.text }; else { at.set(path, out.length); out.push({ path, content: r.text }); }
    added.push(...r.added);
  }
  return { writes: out, added };
}
