import test from "node:test";
import assert from "node:assert/strict";
import * as X from "../src/ext_files.ts";

const NOTE = "---\ntype: Part\nuid: 20260101000000000-abc\npartNumber: \"1000001\"\nrevision: B02\n---\n# 1000001 B02\n\nMy notes about this part.\n\n## Source: EA\n\n- BOM Part Number: 1000001\n\n## SysML v2\n\n```sysml\npart def P_1000001_B;\n```\n";
const ref = (o: Partial<X.ExtRef> = {}): X.ExtRef => ({ kind: "drawing", root: "drawings", file: "Synthetic/1000001 B02.pdf", rev: "B02", sha256: "ab".repeat(32), size: 1234, mtime: 1700000000000, added: "2026-11-29T16:00:00", by: "pat", ...o });

test("a block round-trips, with quoting where a value needs it", () => {
  const r = ref({ file: "A folder/1000001: odd #1.pdf", flow: "CHG-2611-0001" });
  const text = X.renderExtBlock(r);
  assert.match(text, /^```mdse-file\n/);
  const back = X.extRefsOf("x\n\n" + text + "\n");
  assert.equal(back.length, 1);
  assert.deepEqual(back[0]!.ref, r);
  assert.equal(X.parseExtBlock("kind: model\nroot: x\nfile: y"), null, "an unknown kind is not a reference");
});

test("file names match the part number only at a separator", () => {
  for (const n of ["1000001.pdf", "1000001 B02.pdf", "1000001-60 B02.pdf", "sub/1000001_B02.PDF", "1000001(B02).pdf"]) assert.ok(X.nameMatchesPn(n, "1000001"), n);
  for (const n of ["10000010.pdf", "x1000001.pdf", "100000.pdf"]) assert.ok(!X.nameMatchesPn(n, "1000001"), n);
});

test("the revision is read from the end of the name", () => {
  assert.equal(X.revFromName("1000001 B02.pdf", "1000001"), "B02");
  assert.equal(X.revFromName("1000001-60 B02.pdf", "1000001"), "B02");
  assert.equal(X.revFromName("1000001 rev C.pdf", "1000001"), "C");
  assert.equal(X.revFromName("1000001.pdf", "1000001"), "");
  assert.equal(X.revFromName("1000001-60.pdf", "1000001"), "", "a document suffix is not a revision");
});

test("search puts part-number matches and the wanted revision first, and text narrows it", () => {
  const e = (file: string): X.ExtEntry => ({ root: "drawings", file, size: 1, mtime: 1 });
  const all = [e("A/1000001 A01.pdf"), e("A/1000001 B02.pdf"), e("B/10000010 B02.pdf"), e("C/notes 1000001.pdf"), e("A/1000001 B02.dwg")];
  const r = X.findExtFiles(all, { kind: "drawing", pn: "1000001", rev: "B02" });
  assert.deepEqual(r.hits.map((h) => h.file), ["A/1000001 B02.pdf", "A/1000001 A01.pdf", "C/notes 1000001.pdf"], "the part number elsewhere in a name comes after; 10000010 is another number");
  assert.equal(r.hits[0]!.revMatch, true);
  const t = X.findExtFiles(all, { kind: "drawing", pn: "1000001", text: "notes" });
  assert.deepEqual(t.hits.map((h) => h.file), ["C/notes 1000001.pdf"], "the search text finds names that do not start with the part number");
});

test("adding writes a section at the end of the user zone, above Source: EA, and leaves the rest byte for byte", () => {
  const out = X.withExtRef(NOTE, ref());
  const i = out.indexOf("## Drawing"), s = out.indexOf("## Source: EA");
  assert.ok(i > out.indexOf("My notes about this part.") && i < s);
  assert.equal(out.slice(s), NOTE.slice(NOTE.indexOf("## Source: EA")), "Source and SysML untouched");
  assert.equal(X.extRefsOf(out).length, 1);
  assert.match(out, /The file stays in its folder/);
});

test("drawings accumulate; the same document identity updates itself", () => {
  let t = X.withExtRef(NOTE, ref());
  t = X.withExtRef(t, ref({ file: "Synthetic/1000001 B03.pdf", rev: "B03" }));
  assert.deepEqual(X.extRefsOf(t).map((x) => x.ref.file), ["Synthetic/1000001 B02.pdf", "Synthetic/1000001 B03.pdf"]);
  assert.equal(t.match(/^## Drawing$/gm)!.length, 1);
  t = X.withExtRef(t, ref({ kind: "datasheet", root: "datasheets", file: "Acme/Acme_X1.pdf", rev: "" }));
  t = X.withExtRef(t, ref({ kind: "datasheet", root: "datasheets", file: "Acme/Acme_X2.pdf", rev: "" }));
  t = X.withExtRef(t, ref({ kind: "datasheet", root: "datasheets", file: "Acme/Acme_X1.pdf", rev: "", sha256: "cd".repeat(32) }));
  const ds = X.extRefsOf(t).filter((x) => x.ref.kind === "datasheet");
  assert.deepEqual(ds.map((x) => x.ref.file), ["Acme/Acme_X2.pdf", "Acme/Acme_X1.pdf"]);
  assert.equal(ds[1]!.ref.sha256, "cd".repeat(32));
  assert.ok(t.indexOf("## Datasheets") < t.indexOf("## Source: EA"));
  assert.equal(t.slice(t.indexOf("## Source: EA")), NOTE.slice(NOTE.indexOf("## Source: EA")));
});

test("removing the last reference removes its section and gives the note back", () => {
  const t = X.withExtRef(NOTE, ref());
  assert.equal(X.withoutExtRef(t, ref()), NOTE);
  const crlf = NOTE.replace(/\n/g, "\r\n");
  assert.equal(X.withoutExtRef(X.withExtRef(crlf, ref()), ref()), crlf, "CRLF notes keep CRLF");
});

test("a note without Source or SysML gets the section at its end; a fence is not a heading", () => {
  const plain = "# Notes\n\n```\n## Source: EA\n```\n";
  const out = X.withExtRef(plain, ref());
  assert.ok(out.indexOf("## Drawing") > out.lastIndexOf("```\n## Source"), "the heading inside a fence is not the zone end");
});

test("plans write only the selected note, and the target comes from the frontmatter", () => {
  const f = new Map([["BOM/Parts/1000001 B02.md", NOTE]]);
  const p = X.planAddExtRef(f, "BOM/Parts/1000001 B02.md", ref());
  assert.deepEqual(p.problems, []); assert.equal(p.writes.length, 1); assert.equal(p.writes[0]!.before, NOTE);
  assert.deepEqual(X.planAddExtRef(f, "missing.md", ref()).problems, ["missing.md is not in the vault."]);
  assert.deepEqual(X.extTargetOf("BOM/Parts/1000001 B02.md", NOTE), { pn: "1000001", rev: "B02", manufacturerPn: [] });
  assert.deepEqual(X.extTargetOf("BOM/Parts/2000002 C.md", "# no frontmatter"), { pn: "2000002", rev: "C", manufacturerPn: [] });
});

test("the viewer's check: size and time first, the hash decides", () => {
  const r = ref();
  assert.equal(X.extCheck(r, null), "missing");
  assert.equal(X.extCheck(r, { size: 1234, mtime: 1700000000500 }), "ok");
  assert.equal(X.extCheck(r, { size: 99, mtime: 1 }), "unchecked");
  assert.equal(X.extCheck(r, { size: 99, mtime: 1 }, "AB".repeat(32)), "ok");
  assert.equal(X.extCheck(r, { size: 99, mtime: 1 }, "00".repeat(32)), "changed");
});

test("revision links are exact while masters show all applicable revisions, including MPNs", () => {
  const master = X.extTargetOf("Parts/8000001.md", "---\npartNumber: 8000001\nmanufacturerPartNumber: ABC123\n---\n");
  const revision = X.extTargetOf("Parts/8000001 E.md", "---\npartNumber: 8000001\nrevision: E\nmanufacturerPartNumber: ABC123\n---\n");
  for (const n of ["8000001E.pdf", "8000001 E.pdf", "8000001 D.pdf", "8000001-01.pdf", "ABC123.pdf"]) {
    assert.equal(X.matchDocumentToPart(n, master).matched, true, n);
  }
  for (const n of ["8000001E.pdf", "8000001 E.pdf", "ABC123 E.pdf"]) assert.equal(X.matchDocumentToPart(n, revision).matched, true, n);
  for (const n of ["8000001 D.pdf", "8000001-01.pdf", "ABC123.pdf", "80000010.pdf"]) assert.equal(X.matchDocumentToPart(n, revision).matched, false, n);
  assert.equal(X.matchDocumentToPart("80000010.pdf", master).matched, false);
});

test("batch links preserve separate drawings and are idempotent", () => {
  const files = new Map([["Parts/1000001 B02.md", NOTE]]);
  const refs = [ref(), ref({ file: "Synthetic/1000001 B02-sheet2.pdf" })];
  const first = X.planAddExtRefs(files, [{ path: "Parts/1000001 B02.md", refs }]);
  assert.equal(first.writes.length, 1);
  assert.equal(X.extRefsOf(first.writes[0]!.after).length, 2);
  files.set("Parts/1000001 B02.md", first.writes[0]!.after);
  assert.equal(X.planAddExtRefs(files, [{ path: "Parts/1000001 B02.md", refs }]).writes.length, 0);
});

test("D-0183: CL1 drawing matching, appended names and numbered manufacturer part numbers",()=>{
 const target=X.extTargetOf("Parts/1000001 B.md",NOTE.replace("revision: B02","revision: B").replace("revision: B","mfgPn1: ACME1\nrevision: B"));
 assert.deepEqual(target.manufacturerPn,["ACME1"]);
 for(const file of ["1000001 B02.pdf","1000001B03.pdf","1000001(B01).pdf","ACME1 B02.pdf"]) assert.ok(X.matchDocumentToPart(file,target).matched,file);
 for(const file of ["1000001 C01.pdf","1000001.pdf","10000010 B02.pdf"]) assert.ok(!X.matchDocumentToPart(file,target).matched,file);
});
test("D-0183: explicit current and redline baseline preserve history and reject overwritten drawings",()=>{
 const path="Parts/1000001 B02.md", a=ref(), b=ref({file:"Synthetic/1000001 B02-sheet2.pdf"});
 let t=X.withExtRef(X.withExtRef(NOTE,a),b), f=new Map([[path,t]]);
 let plan=X.planCurrentDrawing(f,path,a); assert.deepEqual(plan.problems,[]); f.set(path,plan.writes[0]!.after);
 plan=X.planCurrentDrawing(f,path,b); f.set(path,plan.writes[0]!.after);
 assert.deepEqual(X.extRefsOf(f.get(path)!).map(x=>x.ref.drawingRole),["historical","current"]);
 assert.ok(X.planAddExtRef(f,path,ref({sha256:"cd".repeat(32)})).problems.length);
 const red=ref({file:"1000001 B02 redline.pdf",drawingRole:"redline",baseline:"B02"});
 assert.ok(X.planAddExtRef(f,path,{...red,baseline:"C"}).problems.length);
 const accepted=X.planAddExtRef(f,path,red); assert.deepEqual(accepted.problems,[]); f.set(path,accepted.writes[0]!.after);
 assert.ok(X.planCurrentDrawing(f,path,red).problems.length);
 assert.ok(X.isRedlineName(red.file));
});

test("D-0210 search: separators and case do not matter, close matches count, results page", () => {
  const e = (file: string): X.ExtEntry => ({ root: "drawings", file, size: 1, mtime: 1 });
  const all = [e("GSE/85001_002 B.pdf"), e("GSE/85001002 C.pdf"), e("Other/DWG-85001-002-rev-A.pdf"), e("Other/charger housing 85001-002.pdf"), e("Other/charger lid.pdf"), ...Array.from({ length: 150 }, (_, i) => e(`Bulk/85001-002 sheet ${i}.pdf`))];
  const typed = X.findExtFiles(all, { kind: "drawing", text: "85001-002" });
  assert.equal(typed.total, 154, "every spelling of the number is found");
  assert.equal(typed.hits.length, 100, "first page of 100");
  assert.equal(X.findExtFiles(all, { kind: "drawing", text: "85001-002", offset: 100 }).hits.length, 54);
  const close = X.findExtFiles(all, { kind: "drawing", text: "charger housing lid" });
  assert.deepEqual(close.hits.map((h) => [h.file, h.words]), [["Other/charger housing 85001-002.pdf", "close"], ["Other/charger lid.pdf", "close"]]);
  const byPn = X.findExtFiles(all, { kind: "drawing", pn: "85001-002", limit: 500 });
  assert.ok(byPn.hits.some((h) => h.file === "Other/DWG-85001-002-rev-A.pdf" && h.pnLoose), "a number later in the name is offered");
  assert.equal(X.extNorm("85001_002 B.PDF"), "85001002bpdf");
});

test("D-0210 folder listing: unchanged folders are reused, changed ones read again, Rescan reads all", async () => {
  const fsTree: Record<string, { mtime: number; items: Array<{ name: string; dir: boolean }> }> = {
    "": { mtime: 1, items: [{ name: "A", dir: true }, { name: "B", dir: true }, { name: ".hidden", dir: false }] },
    "A": { mtime: 1, items: [{ name: "1.pdf", dir: false }, { name: "~$lock.docx", dir: false }] },
    "B": { mtime: 1, items: [{ name: "2.pdf", dir: false }, { name: "C", dir: true }] },
    "B/C": { mtime: 1, items: [{ name: "3.pdf", dir: false }] },
  };
  let lists = 0;
  const host: X.ExtTreeHost = { stat: async (r) => (fsTree[r] ? { mtime: fsTree[r]!.mtime } : null), list: async (r) => { lists++; return fsTree[r]!.items; } };
  const first = await X.scanExtTree(host, "drawings", null);
  assert.deepEqual(first.entries.map((x) => x.file).sort(), ["A/1.pdf", "B/2.pdf", "B/C/3.pdf"]);
  assert.equal(lists, 4);
  fsTree["B/C"] = { mtime: 2, items: [{ name: "3.pdf", dir: false }, { name: "4.pdf", dir: false }] };
  lists = 0;
  const second = await X.scanExtTree(host, "drawings", JSON.parse(JSON.stringify(first.tree)));
  assert.equal(lists, 1, "only the changed folder is listed again");
  assert.deepEqual([second.read, second.reused], [1, 3]);
  assert.ok(second.entries.some((x) => x.file === "B/C/4.pdf"));
  delete fsTree["A"]; fsTree[""] = { mtime: 3, items: [{ name: "B", dir: true }] };
  const third = await X.scanExtTree(host, "drawings", second.tree);
  assert.ok(!third.entries.some((x) => x.file.startsWith("A/")), "a removed folder drops out");
  lists = 0; await X.scanExtTree(host, "drawings", third.tree, { full: true });
  assert.equal(lists, 3, "Rescan lists every folder");
});

test("Registered source: metadata and cache never establish identity or provide offline evidence", () => {
  const r = ref(), item = { bytes: 10, lastUsed: "2026-12-01T00:00:00", checkedAt: "2026-12-01T00:00:00" };
  const same = { size: r.size, mtime: r.mtime };
  assert.deepEqual(X.extViewPlan(r, same, item), { from: "folder", state: "check" });
  assert.deepEqual(X.extViewPlan(r, same, null), { from: "folder", state: "check" }, "first view pulls once and checks the hash");
  assert.deepEqual(X.extViewPlan(r, { size: r.size + 1, mtime: r.mtime }, item), { from: "folder", state: "check" }, "a changed file is read again, not taken from the cache");
  assert.deepEqual(X.extViewPlan(r, null, item), { from: "none", state: "missing" });
  assert.deepEqual(X.extViewPlan(r, null, null), { from: "none", state: "missing" });
});

test("D-0210 cache: the least recently viewed files go first, and the file being shown stays", () => {
  const idx: X.ExtCacheIndex = { a: { bytes: 40, lastUsed: "2026-12-01", checkedAt: "" }, b: { bytes: 40, lastUsed: "2026-12-03", checkedAt: "" }, c: { bytes: 40, lastUsed: "2026-12-02", checkedAt: "" } };
  assert.deepEqual(X.extCacheEvict(idx, 100), ["a"]);
  assert.deepEqual(X.extCacheEvict(idx, 40, ["a"]), ["c", "b"]);
  assert.deepEqual(X.extCacheEvict(idx, 1000), []);
});

test("D-0210 links: page links carry the file hash and open the full view at the page", () => {
  const sha = "ab".repeat(32);
  assert.equal(X.extPageLink(sha, 3), `[p.3](obsidian://mdse-file?sha=${sha}&page=3)`);
  assert.deepEqual(X.extLinkTarget({ sha, page: "3" }), { sha256: sha, page: 3 });
  assert.deepEqual(X.extLinkTarget({ sha: sha.toUpperCase(), page: "0" }), { sha256: sha, page: 1 });
  assert.equal(X.extLinkTarget({ sha: "nope" }), null);
});

test("D-0210 comments: PDF annotations become note lines with page links and stable block ids", () => {
  const pages = [
    { page: 3, annots: [{ subtype: "Text", contentsObj: { str: "Change Ø6.0 to Ø6.5" }, titleObj: { str: "S. Kelly" } }, { subtype: "Ink" }, { subtype: "Link" }] },
    { page: 1, annots: [{ subtype: "FreeText", contents: "Add  note\n 4" }, { subtype: "Popup", contents: "x" }] },
  ];
  const c = X.pdfCommentsOf(pages);
  assert.deepEqual(c.map((x) => [x.page, x.kind, x.text, x.id]), [[1, "FreeText", "Add note 4", "c1n1"], [3, "Text", "Change Ø6.0 to Ø6.5", "c3n1"], [3, "Ink", "", "c3n2"]]);
  const r = ref({ sha256: "cd".repeat(32) });
  const note = X.withExtRef(NOTE, r);
  const once = X.withCommentSection(note, r, c, "2026-12-11T10:00:00");
  assert.match(once, /- \[p\.3\]\(obsidian:\/\/mdse-file\?root=drawings&file=Synthetic%2F1000001%20B02.pdf&sha=cdcd[0-9a-f]+&page=3\) · Change Ø6\.0 to Ø6\.5 — S\. Kelly \^c-cdcdcdcd-c3n1$/m);
  assert.match(once, /Markups without text on \[p\.3\]/);
  assert.ok(once.indexOf("#### Comments on") > once.indexOf("```mdse-file") && once.indexOf("#### Comments on") < once.indexOf("## Source: EA"), "under the block, in the user zone");
  const twice = X.withCommentSection(once, r, c, "2026-12-12T10:00:00");
  assert.equal(twice.split("<!-- mdse-comments:").length, 2, "reading again replaces the section");
  assert.match(twice, /\^c-cdcdcdcd-c3n1$/m, "the same comment keeps its block id");
  assert.equal(twice.slice(twice.indexOf("## Source: EA")), NOTE.slice(NOTE.indexOf("## Source: EA")));
});

test("reviewed manufacturer applicability is many-to-many, preserves existing evidence and does not infer coverage",()=>{
 const path="Part.md",raw=NOTE.replace("revision: B02","revision: B02\nmanufacturer1: Acme\nmfgPn1: X-1\nmanufacturer2: Acme\nmfgPn2: X-2\nmanufacturer3: Other\nmfgPn3: X-1");
 const parts=X.manufacturerPartsOf(raw);assert.equal(parts.length,3);
 const doc=ref({kind:"datasheet",root:"datasheets",file:"series (2025).pdf",rev:""});
 assert.equal(X.manufacturerDocumentCoverage(raw,[doc]).filter(x=>x.refs.length).length,0);
 let plan=X.planAddExtRef(new Map([[path,raw]]),path,{...doc,manufacturerParts:[parts[0]!,parts[1]!]});
 assert.deepEqual(plan.problems,[]);let after=plan.writes[0]!.after!;
 assert.equal(X.extRefsOf(after)[0]!.ref.manufacturerParts!.length,2);
 assert.equal(X.manufacturerDocumentCoverage(after,X.extRefsOf(after).map(x=>x.ref))[2]!.refs.length,0);
 plan=X.planAddExtRef(new Map([[path,after]]),path,{...doc,manufacturerParts:[parts[2]!]});after=plan.writes[0]!.after!;
 assert.equal(X.extRefsOf(after)[0]!.ref.manufacturerParts!.length,3);
 assert.ok(X.manufacturerDocumentCoverage(after,X.extRefsOf(after).map(x=>x.ref)).every(x=>x.refs.length===1));
 assert.equal(X.planAddExtRef(new Map([[path,after]]),path,doc).writes.length,0);
 assert.ok(X.planAddExtRef(new Map([[path,after]]),path,{...doc,manufacturerParts:[{manufacturer:"Unknown",mpn:"X-1"}]}).problems.length);
 assert.ok(X.planAddExtRef(new Map([[path,after]]),path,{...doc,sha256:"ee".repeat(32)}).problems.length);
 assert.match(after,/\[Open source\]\(obsidian:\/\/mdse-document\?root=datasheets&file=series%20%282025%29.pdf&sha=/);
 assert.equal(X.exactExternalDocumentRef(new Map([[path,after]]),{root:doc.root,file:doc.file,sha:doc.sha256})?.file,doc.file);
 assert.equal(X.exactExternalDocumentRef(new Map([[path,after]]),{root:"other",file:doc.file,sha:doc.sha256}),null);
});
test("only exact revision-controlled drawing gets inline presentation",()=>{
 const path="Part.md";
 assert.equal(X.documentPresentation(path,NOTE,ref(),"revision"),"inline");
 for(const method of ["specification","review",""])assert.equal(X.documentPresentation(path,NOTE,ref(),method),"link");
 assert.equal(X.documentPresentation(path,NOTE,ref({kind:"datasheet"}),"revision"),"link");
 assert.equal(X.documentPresentation(path,NOTE,ref({rev:"C01"}),"revision"),"link");
 assert.equal(X.documentPresentation(path,NOTE.replace("revision: B02\n",""),ref(),"revision"),"link");
});

test("same logical root mapped on different PCs requires the same live bytes, not local timestamps",async()=>{
 const bytes=new TextEncoder().encode("released"),sha= await crypto.subtle.digest("SHA-256",bytes),hash=Array.from(new Uint8Array(sha),v=>v.toString(16).padStart(2,"0")).join("");
 const r=ref({sha256:hash,size:bytes.length,root:"pdm-drawings"});
 function host(local:string,content:Uint8Array=bytes,mtime=101){return {binding:()=>local,stat:async()=>({size:content.length,mtime}),read:async()=>content};}
 assert.equal((await X.verifyPortableDocument(r,host("C:/user-a/PDM"))).state,"verified");
 assert.equal((await X.verifyPortableDocument(r,host("P:/PDM",bytes,999))).state,"verified");
 const changed=await X.verifyPortableDocument(r,host("P:/PDM",new TextEncoder().encode("obsolete")));
 assert.equal(changed.state,"changed");assert.equal(changed.bytes,null);
 assert.equal((await X.verifyPortableDocument(r,null)).state,"unmapped");
 assert.equal((await X.verifyPortableDocument(r,{...host("P:/PDM"),stat:async()=>null})).state,"missing");
 assert.equal((await X.verifyPortableDocument({...r,file:"../escape"},host("P:/PDM"))).state,"held");
 assert.equal((await X.verifyPortableDocument(r,{...host("P:/PDM"),read:async()=>{throw Error("access denied");}})).state,"held");
 let binding="original";assert.equal((await X.verifyPortableDocument(r,{...host("P:/PDM"),binding:()=>binding,read:async()=>{binding="changed";return bytes;}})).state,"held");
 assert.equal((await X.verifyPortableDocument(r,host("P:/PDM"),1)).state,"held");
});
test("audit dedupes shared documents but legacy hash-only page links hold ambiguous paths",()=>{
 const r=ref(),other=ref({root:"pdm-drawings"});
 const files=new Map([["A.md",X.renderExtBlock(r)],["B.md",X.renderExtBlock(r)],["C.md",X.renderExtBlock(other)]]);
 assert.equal(X.registeredDocumentRefs(files).length,2);
 assert.equal(X.registeredDocumentRefs(files).find(x=>x.ref.root===r.root)?.notes.length,2);
 assert.equal(X.scopedExternalPageRef(files,{sha:r.sha256}),null);
 assert.equal(X.scopedExternalPageRef(files,{sha:r.sha256,root:r.root}),null);
 assert.deepEqual(X.scopedExternalPageRef(files,{sha:r.sha256,root:r.root,file:r.file}),r);
 assert.match(X.extScopedPageLink(r,2),/mdse-file\?root=drawings&file=Synthetic%2F1000001%20B02.pdf&sha=/);
});
