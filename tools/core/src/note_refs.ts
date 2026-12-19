/* Which notes a note refers to, in linear time (IMP-142 children-first order, IMP-143 parent holds).
 * A note is known by its frontmatter `id` (BOM parents name children as `OBJ_00002::P_…`) and by its file name
 * (wiki-links). References are the identifier tokens and wiki-link targets of the referring note's text. */
const nrToken = /[A-Za-z0-9_][A-Za-z0-9_.-]*/g;
const nrLink = /\[\[([^\]|#\n]+)/g;
const nrBase = (p: string): string => p.split("/").pop()!.replace(/\.md$/i, "").normalize("NFKC").toLowerCase();
/** The keys a note is known by: its id (when it has one) and its file name. */
export function noteKeys(path: string, text: string | null): string[] {
  const keys = [nrBase(path)], id = text === null ? null : /^---\n[\s\S]*?^id:[ \t]*["']?([^\s"']+)["']?[ \t]*$[\s\S]*?^---$/m.exec(text)?.[1];
  if (id) keys.push(id.normalize("NFKC").toLowerCase());
  return keys;
}
/** The keys a note's text refers to (identifier tokens and wiki-link targets), lower case. */
export function referencedKeys(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.matchAll(nrToken)) out.add(m[0].normalize("NFKC").toLowerCase());
  for (const m of text.matchAll(nrLink)) out.add(nrBase(m[1]!.trim()));
  return out;
}
/** For each note, the other notes of the set it refers to. */
export function noteReferences(notes: ReadonlyArray<{ path: string; text: string | null }>): Map<string, string[]> {
  const byKey = new Map<string, string>();
  for (const n of notes) for (const k of noteKeys(n.path, n.text)) if (k.length >= 2 && !byKey.has(k)) byKey.set(k, n.path);
  const out = new Map<string, string[]>();
  for (const n of notes) {
    const refs = new Set<string>();
    if (n.text !== null) for (const k of referencedKeys(n.text)) { const p = byKey.get(k); if (p && p !== n.path) refs.add(p); }
    out.set(n.path, [...refs]);
  }
  return out;
}
