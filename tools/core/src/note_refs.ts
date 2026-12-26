/* Which notes a note refers to, in linear time (IMP-142 children-first order, IMP-143 parent holds).
 * A note is known by its frontmatter `id` (BOM parents name children as `OBJ_00002::P_…`) and by its file name
 * (wiki-links). References are the identifier tokens and wiki-link targets of the referring note's text. */
import MDSE from "./mdse_core.js";
const nrToken = /[A-Za-z0-9_][A-Za-z0-9_.-]*/g;
const nrLink = /\[\[([^\]|#\n]+)/g;
const nrBase = (p: string): string => p.split("/").pop()!.replace(/\.md$/i, "").normalize("NFKC").toLowerCase();
/** The keys a note is known by: its id (when it has one) and its file name. */
export function noteKeys(path: string, text: string | null): string[] {
  const keys = [nrBase(path)];
  if(text!==null)try{
    const n=MDSE.parse(text),m=n.meta;
    if(m.id)keys.push(m.id.normalize("NFKC").toLowerCase());
    if(m.primarySymbol){
      keys.push(m.primarySymbol.normalize("NFKC").toLowerCase());
      // Package token is retained for conservative dependency holds.
      keys.push(m.primarySymbol.split("::")[0].normalize("NFKC").toLowerCase());
    }else if(/^[A-Z]+-\d{5}$/.test(m.id??""))keys.push(m.id.replace("-","_").toLowerCase());
    for(const [i,[off,h]] of n.h2.entries())if(h==="## Former ids"){
      for(const hit of n.text.slice(off,n.h2[i+1]?.[0]??n.text.length).matchAll(/\b[A-Z]+-\d{5}\b/g)){
        keys.push(hit[0].toLowerCase(),hit[0].replace("-","_").toLowerCase());
      }
    }
  }catch{}
  return keys;
}
/** The keys a note's text refers to (identifier tokens and wiki-link targets), lower case. */
export function referencedKeys(text: string): Set<string> {
  const out = new Set<string>();
  for (const m of text.matchAll(nrToken)) out.add(m[0].normalize("NFKC").toLowerCase());
  for (const m of text.matchAll(/\bPN:[A-Za-z0-9_.~%\-]+(?:@[A-Za-z0-9_.~%\-]+)?/g)) out.add(m[0].normalize("NFKC").toLowerCase());
  for (const m of text.matchAll(/\b\w+(?:::\w+)+/g)) out.add(m[0].normalize("NFKC").toLowerCase());
  for (const m of text.matchAll(nrLink)) out.add(nrBase(m[1]!.trim()));
  return out;
}
/** For each note, the other notes of the set it refers to. */
export function noteReferences(notes: ReadonlyArray<{ path: string; text: string | null }>): Map<string, string[]> {
  const byKey = new Map<string, Set<string>>();
  for (const n of notes) for (const k of noteKeys(n.path, n.text)) if (k.length >= 2) { const paths=byKey.get(k)??new Set<string>();paths.add(n.path);byKey.set(k,paths); }
  const out = new Map<string, string[]>();
  for (const n of notes) {
    const refs = new Set<string>();
    if (n.text !== null) for (const k of referencedKeys(n.text)) { for(const p of byKey.get(k)??[])if(p!==n.path)refs.add(p); }
    out.set(n.path, [...refs]);
  }
  return out;
}
