/* D-0209 (MOD-196, MOD-197, MOD-198): bringing an exchange package into a vault. Planning only; the importer
 * writes the `add` files through its guarded import write and records the receipt. Never overwrites or deletes.
 * Every package entry gets exactly one outcome, so the counts reconcile to the package. */
import MDSE from "./mdse_core.js";
import { exchangeSafePath, exchangeRole, exchangeIsGoverned } from "./vault_exchange.ts";
import type { ExchangePackage, ExchangeNote } from "./vault_exchange.ts";
import { vaultMigrationPath, VAULT_MIGRATIONS } from "./vault_migrations.ts";
import type { VaultMigration } from "./vault_migrations.ts";

export type BringInOutcome = "add" | "same" | "conflict" | "skipped";
export interface BringInEntry { source: string; path: string; uid: string | null; outcome: BringInOutcome; reason: string }
export interface BringInWrite { path: string; content?: string; bytes?: Uint8Array }
export interface BringInPlan { entries: BringInEntry[]; writes: BringInWrite[]; counts: Record<BringInOutcome, number>; total: number; migrations: string[] }
export interface BringInVault {
  /** Markdown files of the target vault (path → text) */
  files: ReadonlyMap<string, string>;
  /** every path in the target vault */
  allPaths: ReadonlySet<string>;
  /** bytes of a non-Markdown file at a path that the package also has; used only to tell `same` from `conflict` */
  readBytes?: (path: string) => Promise<Uint8Array | null>;
}
export interface BringInOptions { packageName: string; authorCode: string; runDate: string; classes: Record<string, { prefix: string; subtype?: string[]; prefixBySubtype?:Record<string,string> }>; steps?: VaultMigration[] }

const BI_UID = /^\d{17}[a-z-]{13}$/, BI_ID = /^([A-Z]+)-(\d{5})$/, BI_KEY = /^[A-Za-z][\w-]*$/;
const biFm = (t: string): string => /^---\r?\n([\s\S]*?)\r?\n---/.exec(t)?.[1] ?? "";
const biField = (t: string, k: string): string | null => { const m = new RegExp(`^${k}:[ \\t]*(.*)$`, "m").exec(biFm(t)); if (!m) return null; const v = m[1]!.trim().replace(/^"(.*)"$/, "$1").replace(/^'(.*)'$/, "$1"); return v || null; };
const biBase = (p: string): string => p.split("/").pop()!.replace(/\.md$/i, "").normalize("NFC").toLowerCase();
const biFold = (p: string): string => p.normalize("NFC").toLowerCase();
const biPartKey = (t: string): string | null => { const pn = biField(t, "partNumber"); return pn && biField(t, "type") === "Object" ? pn + "\u0000" + (biField(t, "revision") ?? "") : null; };
const biSameBytes = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((x, i) => x === b[i]);
const biNorm = (t: string): string => t.replace(/\r\n/g, "\n");
/** A frontmatter value as the importer writes it (quoted when YAML would misread it). */
function biYaml(v: unknown): string | null {
  const one = (x: unknown): string | null => { const s = String(x ?? "").trim(); if (/[\r\n]/.test(s)) return null; return s === "" ? "" : /^[\s'"[\]{},]|[:#]\s|[:#]$|\s$|^[-?!&*|>%@`]|^(true|false|null|yes|no|~)$/i.test(s) ? JSON.stringify(s) : s; };
  if (Array.isArray(v)) { const parts = v.map(one); return parts.some((p) => p === null) ? null : "[" + parts.map((p) => (p!.includes(",") && !p!.startsWith('"') ? JSON.stringify(p) : p)).join(", ") + "]"; }
  if (v !== null && typeof v === "object") return null;
  return one(v);
}
const biSafeName = (s: string): string => s.normalize("NFC").replace(/[\\/<>:"|?*\x00-\x1f]/g, "-").replace(/\s+/g, " ").trim().replace(/[. ]+$/, "").slice(0, 120) || "Untitled";

/** Renders a notes-only package record as an MDSE note (MOD-198). Relationships are only what its SysML text says. */
export function renderBringInNote(n: ExchangeNote & { uid: string; id: string }, o: { packageName: string; runDate: string }): string {
  const lines = ["---", "type: " + n.type];
  if (n.subtype) lines.push("subtype: " + n.subtype);
  lines.push("id: " + n.id, "uid: " + n.uid, "status: " + (biYaml(n.status || "Draft") ?? "Draft"));
  const props = { ...(n.properties ?? {}) };
  if (props.eaType !== undefined) { lines.push("eaType: " + biYaml(props.eaType)); delete props.eaType; }
  lines.push("tags: " + (biYaml(Array.isArray(props.tags) ? props.tags : []) ?? "[]")); delete props.tags;
  for (const k of ["uid", "id", "type", "subtype", "status"]) delete props[k];
  props.importSource ??= o.packageName; props.importedOn ??= o.runDate.slice(0, 10);
  for (const [k, v] of Object.entries(props)) {
    if (!BI_KEY.test(k)) throw Error(`property name "${k}" cannot be a frontmatter key`);
    const y = biYaml(v); if (y === null) throw Error(`property "${k}" has a value that cannot be written on one line`);
    lines.push(y === "" ? k + ":" : `${k}: ${y}`);
  }
  lines.push("---", "# " + n.title.trim(), "");
  if (n.userText?.trim()) lines.push(n.userText.replace(/\r\n/g, "\n").trim(), "");
  if (n.sourceText?.trim()) lines.push("", MDSE.SOURCE_HEADING, "", n.sourceText.replace(/\r\n/g, "\n").trim(), "");
  let text = lines.join("\n") + "\n";
  if (n.sysml?.trim()) text += "\n" + MDSE.renderSysmlSection(n.sysml);
  return text;
}

/** Plans bringing `pkg` into `vault` (MOD-196). Throws for a newer schema or a gap in the migration registry (MOD-197). */
export async function planBringIn(pkg: ExchangePackage, vault: BringInVault, o: BringInOptions): Promise<BringInPlan> {
  if (!/^[a-z][a-z-]{12}$/.test(o.authorCode)) throw Error("A 13-character author code is needed to bring notes in.");
  const steps = vaultMigrationPath(pkg.manifest.vaultSchema, undefined, o.steps ?? VAULT_MIGRATIONS);
  const entries: BringInEntry[] = [], writes: BringInWrite[] = [];
  // What the target vault holds, plus what this plan adds (so two package entries cannot claim the same thing).
  const byFold = new Map<string, string>(), byUid = new Map<string, string>(), byId = new Map<string, string>(), byPart = new Map<string, string>(), byBase = new Map<string, string>();
  const reservations = MDSE.identityInventory(vault.files);
  const maxId = new Map<string, number>(reservations.highest);
  const formerIds = reservations.formerIds as Map<string,Set<string>>;
  const formerUids = reservations.formerUids as Map<string,Set<string>>;
  const learn = (path: string, text: string | null) => {
    byFold.set(biFold(path), path);
    if (!/\.md$/i.test(path)) return;
    const b = biBase(path); if (!byBase.has(b)) byBase.set(b, path);
    if (text === null) return;
    const uid = biField(text, "uid"), id = biField(text, "id"), pk = biPartKey(text);
    if (uid) byUid.set(uid, path);
    if (id && uid) { byId.set(id, uid); MDSE.observeNumberedId(maxId,id); }
    if (pk && uid) byPart.set(pk, path);
  };
  for (const p of vault.allPaths) learn(p, vault.files.get(p) ?? null);
  for (const [p, t] of vault.files) if (!vault.allPaths.has(p)) learn(p, t);
  const add = (e: Omit<BringInEntry, "outcome" | "reason">, outcome: BringInOutcome, reason: string) => entries.push({ ...e, outcome, reason });

  /* Governed notes are decided in two passes: first who each note is (same, conflict, add, and with which id),
   * then the symbols are rewritten so references inside the package follow renumbered notes and point at the
   * vault's own note where a package note was left out because the vault already has that part. */
  const notes: Array<{ source: string; path: string; text: string; fromPackage?: boolean; allocatePrefix?: string }> = [];
  const symOf = (id: string) => id.replace("-", "_");
  const decideNotes = () => {
    const alias = new Map<string, string>(), claimed = new Map<string, string>(), oldIdCount = new Map<string, number>();
    for (const c of notes) { const id = biField(c.text, "id"); if (id && !c.allocatePrefix) oldIdCount.set(id, (oldIdCount.get(id) ?? 0) + 1); }
    const adds: Array<{ source: string; path: string; text: string; fromPackage?: boolean; allocatePrefix?: string; uid: string | null; oldId: string | null; newId: string | null }> = [];
    for (const c of notes) {
      const uid = biField(c.text, "uid"), id = biField(c.text, "id"), pk = biPartKey(c.text), e = { source: c.source, path: c.path, uid };
      if(uid&&formerUids.has(uid)&&!byUid.has(uid)){add(e,"conflict","UID was retired; reconcile the former identity");continue;}
      if(id?.startsWith("PN:")) { add(e,"conflict","PN identity schema is qualification-only; no import or sequence-ID conversion"); continue; }
      const target = (p: string) => { const t = vault.files.get(p), tid = t ? biField(t, "id") : null; if (!c.allocatePrefix && id && tid && tid !== id && oldIdCount.get(id) === 1) alias.set(symOf(id), symOf(tid)); };
      const atPath = byFold.get(biFold(c.path));
      if (atPath !== undefined) {
        const cur = vault.files.get(atPath);
        if (atPath === c.path && cur !== undefined && biNorm(cur) === biNorm(c.text)) { add(e, "same", "already in the vault"); continue; }
        const curPk = cur !== undefined ? biPartKey(cur) : null, curUid = cur !== undefined ? biField(cur, "uid") : null;
        if (cur !== undefined && c.fromPackage && biField(cur, "importSource") === o.packageName && biField(cur, "type") === biField(c.text, "type")) { target(atPath); add(e, "same", "brought in earlier from this package"); continue; }
        if (cur !== undefined && ((pk && curPk === pk) || (uid && curUid === uid))) { target(atPath); add(e, "conflict", (pk && curPk === pk ? "this part" : "this note") + " is already in the vault at this path with different content; references to it point there"); continue; }
        add(e, "conflict", atPath === c.path ? "a different file is already at this path" : `a file differing only in letter case is already at ${atPath}`); continue;
      }
      if (uid && byUid.has(uid)) {
        const other = byUid.get(uid)!, cur = vault.files.get(other); target(other);
        if (cur !== undefined && biNorm(cur) === biNorm(c.text)) add(e, "same", `already in the vault at ${other}`);
        else add(e, "conflict", `this note (uid ${uid}) is already in the vault at ${other} with different content`);
        continue;
      }
      if (pk && byPart.has(pk)) { const other = byPart.get(pk)!; target(other); const [pn, rev] = pk.split("\u0000"); add(e, "conflict", `part ${pn}${rev ? " revision " + rev : ""} is already in the vault at ${other}; references to it point there`); continue; }
      const b = byBase.get(biBase(c.path));
      if (b !== undefined) { add(e, "conflict", `another note already uses the file name (${b}); links would become ambiguous`); continue; }
      let newId: string | null = null;
      const m = id ? BI_ID.exec(id) : null;
      if(c.allocatePrefix)newId=MDSE.reserveNextNumberedId(maxId,c.allocatePrefix);
      else if (id && m && ((byId.has(id) && byId.get(id) !== uid) || (claimed.has(id) && claimed.get(id) !== uid) || formerIds.has(id))) {
        const allocated: string = MDSE.reserveNextNumberedId(maxId,m[1]!);
        newId = allocated;
        if (oldIdCount.get(id) === 1) alias.set(symOf(id), symOf(allocated));
      }
      const own = newId ?? id; if (own) claimed.set(own, uid ?? "");
      if (own && m) MDSE.observeNumberedId(maxId,own);
      if (pk) byPart.set(pk, c.path);
      byFold.set(biFold(c.path), c.path); byBase.set(biBase(c.path), c.path); if (uid) byUid.set(uid, c.path);
      adds.push({ ...c, uid, oldId: id, newId });
      add(e, "add", newId ? c.allocatePrefix ? `new; allocated ${newId}` : `new; id ${id} is taken in this vault, renumbered ${newId}` : "new");
    }
    const SYM = /\b([A-Z]+_\d{5})\b/g;
    for (const a of adds) {
      let text = a.newId ? a.text.replace(new RegExp(`^id:[ \\t]*"?${a.oldId}"?[ \\t]*$`, "m"), "id: " + a.newId) : a.text;
      if (a.newId && !a.allocatePrefix && oldIdCount.get(a.oldId!) !== 1) text = text.replace(new RegExp(`\\b${symOf(a.oldId!)}\\b`, "g"), symOf(a.newId));
      if (alias.size) text = text.replace(SYM, (s0: string) => alias.get(s0) ?? s0);
      writes.push({ path: a.path, content: text });
    }
  };

  if (!pkg.notesOnly) {
    for (const f of [...pkg.manifest.files].sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))) {
      const e = { source: "files/" + f.path, path: f.path, uid: null };
      const role = exchangeRole(f.path, null);
      if (role === "config") { add(e, "skipped", "the target vault keeps its own configuration"); continue; }
      if (role === "record") { add(e, "skipped", "the target vault keeps its own records; the receipt names this package"); continue; }
      const bytes = pkg.files.get(f.path);
      if (!bytes) { add(e, "skipped", "listed in the package without its bytes"); continue; }
      if (/\.md$/i.test(f.path)) {
        let text: string; try { text = new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { add(e, "conflict", "not valid UTF-8 text"); continue; }
        let path = f.path;
        for (const s of steps) if (s.file) ({ path, text } = s.file(path, text));
        if (path !== f.path && !exchangeSafePath(path)) { add({ ...e, path }, "conflict", "a migration step produced an unsafe path"); continue; }
        if (exchangeIsGoverned(text)) { notes.push({ source: e.source, path, text }); continue; }
        const atPath = byFold.get(biFold(path));
        if (atPath !== undefined) { const cur = vault.files.get(atPath); add({ ...e, path }, atPath === path && cur !== undefined && biNorm(cur) === biNorm(text) ? "same" : "conflict", atPath === path && cur !== undefined && biNorm(cur) === biNorm(text) ? "already in the vault" : "a different file is already at this path"); continue; }
        // README-type pages are not linked by name; the file-name rule (links by part number) is for governed notes only
        add({ ...e, path }, "add", "new"); writes.push({ path, content: text }); learn(path, text); continue;
      }
      const atPath = byFold.get(biFold(f.path));
      if (atPath !== undefined) {
        const cur = atPath === f.path && vault.readBytes ? await vault.readBytes(f.path) : null;
        add(e, cur && biSameBytes(cur, bytes) ? "same" : "conflict", cur && biSameBytes(cur, bytes) ? "already in the vault" : atPath === f.path ? "a different file is already at this path" : `a file differing only in letter case is already at ${atPath}`);
        continue;
      }
      add(e, "add", "new"); writes.push({ path: f.path, bytes }); learn(f.path, null);
    }
  } else {
    const used = new Set([...byUid.keys(), ...reservations.uids] as string[]), stamp = o.runDate.replace(/\D/g, "").slice(0, 14).padEnd(14, "0");
    let seq = 0;
    const nextUid = () => { for (;;) { const u = stamp + String(seq++).padStart(3, "0") + o.authorCode; if (seq > 999) throw Error("Too many notes for one second of uids; run again a second later."); if (!used.has(u)) { used.add(u); return u; } } };
    pkg.notes.forEach((raw, i) => {
      const source = `notes.jsonl line ${i + 1}`;
      let n: ExchangeNote = { ...raw };
      for (const s of steps) if (s.note) n = s.note(n as any) as unknown as ExchangeNote;
      const cls = o.classes[n.type];
      if (!cls) return add({ source, path: n.path ?? "", uid: n.uid ?? null }, "conflict", `type "${n.type}" is not an MDSE class (see classes.json)`);
      const uid = n.uid && BI_UID.test(n.uid) ? n.uid : nextUid();
      if(n.id?.startsWith("PN:"))return add({source,path:n.path??"",uid:n.uid??null},"conflict","PN identity schema is qualification-only; no import or sequence-ID conversion");
      const prefix=cls.prefixBySubtype?.[n.subtype??""]??cls.prefix;
      const suppliedId = n.id && BI_ID.test(n.id) && BI_ID.exec(n.id)![1] === prefix ? n.id : "";
      // A temporary in-memory token allows the same identity/path decisions
      // without consuming a live sequence number for held or repeated rows.
      const id = suppliedId || prefix+"-00000";
      const path = n.path && /\.md$/i.test(n.path) && exchangeSafePath(n.path) ? n.path : `Imported/${biSafeName(o.packageName.replace(/\.(mdse\.)?zip$/i, ""))}/${biSafeName(n.type)}/${biSafeName(n.title)}.md`;
      let text: string;
      try { text = renderBringInNote({ ...n, uid, id }, o); } catch (err) { return add({ source, path, uid }, "conflict", (err as Error).message); }
      notes.push({ source, path, text, fromPackage: !(n.uid && BI_UID.test(n.uid)),...(!suppliedId?{allocatePrefix:prefix}:{}) });
    });
  }
  decideNotes();
  entries.sort((x, y) => x.source.localeCompare(y.source, "en", { numeric: true }));
  const counts: Record<BringInOutcome, number> = { add: 0, same: 0, conflict: 0, skipped: 0 };
  for (const e of entries) counts[e.outcome]++;
  const total = pkg.notesOnly ? pkg.notes.length : pkg.manifest.files.length;
  if (entries.length !== total) throw Error(`Bring-in plan lost entries: ${entries.length} outcomes for ${total} package entries.`);
  return { entries, writes, counts, total, migrations: steps.map((s) => `${s.from} → ${s.to} (${s.decision})`) };
}
