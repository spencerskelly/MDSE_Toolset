import test from "node:test";
import assert from "node:assert/strict";
import { QUICK_TEMPLATES, quickTemplatesFor, quickTemplate, planPlainNote, nextPartNumber, nextEcoNumber, ecoDateNumber, planCreateNumberedPart, planCreateUnnumberedPart, planAssignPartNumber, planCreateNumberedEco, planReplacePart, planPartLifecycle, partLifecycle, contextLinkChoices, previewContextLinks } from "../src/quick_create.ts";
import { planAddElement, planAddRelationship } from "../src/edit.ts";
import { buildIndex } from "../src/index.ts";
import * as NUM from "../src/numbering.ts";
import { buildBaseVault } from "../../base-vault/src/base_vault.ts";
import { classes } from "./harness.ts";

test("each MDSE workflow offers contextual, governed or ordinary creation templates", () => {
  for (const area of ["document", "define", "structure", "verify"] as const) {
    const available = quickTemplatesFor(area);
    assert.ok(available.length >= 3, area + " needs multiple useful creation choices");
    assert.ok(available.every((t) => t.area === area));
  }
  assert.equal(new Set(QUICK_TEMPLATES.map((x) => x.id)).size, QUICK_TEMPLATES.length, "template IDs unique");
  assert.equal(quickTemplate("meeting")?.kind, "plain");
  assert.equal(quickTemplate("requirement")?.type, "Requirement");
  assert.deepEqual(quickTemplatesFor("define").filter(t => ["design", "state"].includes(t.id)).map(t => [t.id, t.type, t.subtype]),
    [["design", "Condition", "design"], ["state", "Condition", "state"]]);
  assert.ok(quickTemplatesFor("verify").some(t => t.id === "verify-requirement" && t.type === "Requirement" && t.subtype === "functional"));
  assert.ok(quickTemplatesFor("define").some(t => t.id === "requirement"), "Define retains its Requirement action");
  assert.equal(quickTemplate("verification-case")?.subtype, "test");
  assert.equal(quickTemplate("unknown"), undefined);
  for (const t of QUICK_TEMPLATES.filter((x) => x.kind === "governed")) {
    const cls = classes[t.type! as keyof typeof classes];
    assert.ok(cls, t.id + " must use a governed class");
    assert.ok(!t.subtype || cls.subtype.includes(t.subtype), t.id + " must use an approved subtype");
  }
});

test("ordinary Markdown creation never assigns SysML or model identity", () => {
  const t = quickTemplate("meeting")!;
  const p = planPlainNote(t, "Engineering design review", "Documents/Meetings", new Set());
  assert.deepEqual(p.problems, []);
  assert.equal(p.writes[0]?.path, "Documents/Meetings/Engineering design review.md");
  const body = p.writes[0]!.after;
  assert.match(body, /^# Engineering design review\n/);
  assert.match(body, /## Agenda/);
  assert.match(body, /## Actions/);
  assert.doesNotMatch(body, /uid:|id:|## SysML v2|status: Draft/);
  assert.equal(planPlainNote(t, "Journal", "", new Set()).writes[0]?.path, "Journal.md");
  assert.ok(planPlainNote(t, "Engineering design review", "Documents/Meetings",
    new Set(["documents/meetings/engineering design review.md"])).problems.length);
  for (const [name, folder] of [["../unsafe", "Docs"], ["test", "../outside"], ["a/b", "Docs"], ["", "Docs"]]) {
    assert.ok(planPlainNote(t, name, folder, new Set()).problems.length, "reject " + name + " in " + folder);
  }
  assert.ok(planPlainNote(quickTemplate("requirement")!, "Not plain", "", new Set()).problems.length);
});

test("governed contextual creation uses the existing ID, UID and SysML writer", () => {
  const ix = buildIndex(new Map());
  for (const id of ["stakeholder-need", "use-case", "requirement", "function", "design", "state", "verify-requirement", "part", "interface",
    "verification-case", "test-plan", "test-procedure", "governed-document"]) {
    const t = quickTemplate(id)!;
    const p = planAddElement(ix, classes, { type: t.type!, subtype: t.subtype ?? "", title: "Example",
      folder: "Draft", author: "skellyspencer", now: new Date("2026-11-20T12:30:00") });
    assert.deepEqual(p.problems, [], id);
    assert.equal(p.writes.length, 1);
    assert.match(p.writes[0]!.after, /^---\ntype: /);
    assert.match(p.writes[0]!.after, /\nuid: \d{17}skellyspencer\n/);
    if (["part", "interface", "requirement", "verify-requirement", "design", "state", "stakeholder-need", "function", "use-case", "verification-case"].includes(id))
      assert.match(p.writes[0]!.after, /## SysML v2/, id + " must generate native SysML");
    if (id === "design" || id === "state")
      assert.match(p.writes[0]!.after, /state def Example;/, id + " must use a state definition, not invent a DesignDefinition");
    if (id === "verify-requirement")
      assert.match(p.writes[0]!.after, /requirement def Example;/, "Verify requirement uses the native requirement writer");
  }
});

test("Base Vault ships plain note templates matching the quick-create catalog", () => {
  const vault = buildBaseVault({ root: process.cwd(), release: "test", classes, plugins: [] });
  for (const t of QUICK_TEMPLATES.filter((x) => x.kind === "plain")) {
    const file = vault["99_System/05_Templates/Template - " + t.label + ".md"];
    assert.ok(file, "base vault must ship " + t.label);
    assert.ok(file!.includes("<% tp.file.title %>"));
    assert.ok(!file!.includes("## SysML v2") && !file!.includes("uid:"));
    for (const section of t.sections ?? []) assert.ok(file!.includes("## " + section));
  }
});

test("contextual creation does not create SysML relationships without a separate approved plan", () => {
  const author = "skellyspencer", now = new Date("2026-11-20T12:30:00");
  const original = new Map<string, string>();
  const parent = planAddElement(buildIndex(original, { classes }), classes,
    { type: "Requirement", subtype: "functional", title: "Output safe", folder: "20_Model", author, now });
  assert.deepEqual(parent.problems, []);
  const source = parent.writes[0]!;
  original.set(source.path, source.after);
  const child = planAddElement(buildIndex(original, { classes }), classes,
    { type: "Verification", subtype: "test", title: "Output safe test", folder: "70_Verify", author, now });
  assert.deepEqual(child.problems, []);
  const added = child.writes[0]!;
  assert.equal(child.writes.length, 1, "creation only writes its own new file");
  assert.equal(original.get(source.path), source.after, "creation planning never modifies the selected parent");
  assert.deepEqual(contextLinkChoices(buildIndex(original, { classes }), original, source.path, added.path), [],
    "uncommitted new notes have no writable relationship choices");

  const saved = new Map(original); saved.set(added.path, added.after);
  const ix = buildIndex(saved, { classes }), snapshot = new Map(saved);
  const choices = contextLinkChoices(ix, saved, source.path, added.path);
  assert.ok(choices.length, "saving the note enables independent relationship proposals");
  const verify = choices.find((c) => c.rel === "verify");
  assert.ok(verify, "verification case to requirement has native verify available");
  assert.equal(verify!.from, added.path, "the direction must be from verification to requirement");
  assert.equal(verify!.to, source.path);
  assert.ok(!choices.some((c) => c.rel === "verify" && c.from === source.path),
    "invalid reverse verification direction is not shown");
  assert.deepEqual(saved, snapshot, "listing proposals does not edit the vault");

  const link = planAddRelationship(ix, saved, { rel: verify!.rel, from: verify!.from, to: verify!.to });
  assert.deepEqual(link.problems, []);
  assert.equal(link.writes.length, 1, "relationship approval writes separately");
  assert.equal(link.writes[0]!.path, added.path, "the native statement is owned by the verification note");
  assert.notEqual(link.writes[0]!.after, saved.get(added.path));
  assert.equal(saved.get(added.path), added.after, "even relationship preview makes no edit until Apply");

  const plain = planPlainNote(quickTemplate("meeting")!, "Test meeting", "Documents", new Set(saved.keys()));
  saved.set(plain.writes[0]!.path, plain.writes[0]!.after);
  assert.deepEqual(contextLinkChoices(buildIndex(saved, { classes }), saved, source.path, plain.writes[0]!.path), [],
    "ordinary Markdown is not silently promoted to a governed model relationship");
  assert.deepEqual(contextLinkChoices(ix, saved, source.path, source.path), [], "self links are not proposed");
});

test("pre-create context preview inspects a virtual governed note and never writes relationships", () => {
  const author = "skellyspencer", now = new Date("2026-11-20T12:30:00");
  const files = new Map<string, string>();
  const parent = planAddElement(buildIndex(files, { classes }), classes, {
    type: "Requirement", subtype: "functional", title: "Safety threshold",
    folder: "20_Model", author, now,
  });
  assert.deepEqual(parent.problems, []);
  files.set(parent.writes[0]!.path, parent.writes[0]!.after);
  const origin = parent.writes[0]!.path;
  const ix = buildIndex(files, { classes });
  const child = planAddElement(ix, classes, {
    type: "Verification", subtype: "test", title: "Safety threshold verification",
    folder: "70_Verify", author, now,
  });
  const frozen = [...files.entries()];
  const proposals = previewContextLinks(ix, files, origin, child);
  assert.equal(proposals.createdPath, child.writes[0]!.path);
  assert.ok(proposals.choices.length > 0);
  assert.equal(proposals.choices[0]!.rel, "verify", "a native verify relationship is emphasized over generic dependencies");
  const verifies = proposals.choices.filter((c) => c.rel === "verify");
  assert.equal(verifies.length, 1);
  assert.equal(verifies[0]!.from, child.writes[0]!.path);
  assert.equal(verifies[0]!.to, origin);
  assert.deepEqual([...files.entries()], frozen, "in-memory preview does not change vault file contents");
  assert.equal(ix.notes.has(child.writes[0]!.path), false, "the original model index is not mutated");
  assert.ok(!files.has(child.writes[0]!.path), "preview does not create the note");
  assert.deepEqual(child.writes.map((w) => w.path), [child.writes[0]!.path],
    "the creation plan contains no link writes");

  const repeated = previewContextLinks(ix, files, origin, child);
  assert.deepEqual(repeated, proposals, "repeated preview stays deterministic with the same plan and files");
  const noScan = new Map(files);
  Object.defineProperty(noScan, Symbol.iterator, { value: () => { throw new Error("Full-vault scan is forbidden in a modal preview"); } });
  assert.deepEqual(previewContextLinks(ix, noScan, origin, child), proposals,
    "pre-create preview reads only the two relevant notes and does not iterate the complete vault");
  assert.deepEqual(previewContextLinks(ix, files, "", child).choices, [], "no selected governed source, no link proposals");
  assert.deepEqual(previewContextLinks(ix, files, origin,
    { writes: [], problems: ["invalid"] }).choices, [], "invalid creation plan gives no proposals");
  const existing = new Map(files); existing.set(child.writes[0]!.path, child.writes[0]!.after);
  assert.deepEqual(previewContextLinks(ix, existing, origin, child).choices, [],
    "a note already in the file map must not be treated as hypothetical");
  const plain = planPlainNote(quickTemplate("meeting")!, "Safety meeting", "Documents", new Set(files.keys()));
  assert.deepEqual(previewContextLinks(ix, files, origin, plain).choices, [],
    "ordinary Markdown cannot acquire a native SysML relationship in creation preview");
});

test("Structure replacement copies the SysML part definition under new identity and resolves native supersession", () => {
  const author = "skellyspencer", now = new Date("2026-11-21T11:00:00");
  const vault = new Map<string, string>();
  const base = planAddElement(buildIndex(vault, { classes }), classes, {
    type: "Object", subtype: "part", title: "Power relay old", folder: "20_Model/Parts", author, now,
  });
  assert.deepEqual(base.problems, []);
  const src = base.writes[0]!;
  const original = src.after.replace("part def PowerRelayOld;", "part def PowerRelayOld {\n        attribute ampRating = 100;\n    }");
  vault.set(src.path, original);
  const ix = buildIndex(vault, { classes });
  const plan = planReplacePart(ix, vault, classes, src.path, {
    title: "Power relay replacement", folder: "20_Model/Parts",
    change: "Increase relay rating to 150 A and revise coil.", author, now,
  });
  assert.deepEqual(plan.problems, []);
  assert.equal(plan.writes.length, 1, "the predecessor is not edited");
  const created = plan.writes[0]!;
  assert.notEqual(created.path, src.path);
  assert.match(created.after, /partLifecycle: proposed/);
  assert.match(created.after, /changeSummary:.*Increase relay rating/);
  assert.match(created.after, /part def PowerRelayReplacement \{/);
  assert.match(created.after, /attribute ampRating = 100;/, "the original detail is copied, not silently changed");
  assert.match(created.after, /dependency from .* to .*; \/\/ supersedes/);
  assert.notEqual(/^uid: (.*)$/m.exec(original)?.[1], /^uid: (.*)$/m.exec(created.after)?.[1]);
  assert.notEqual(/^primarySymbol: (.*)$/m.exec(original)?.[1], /^primarySymbol: (.*)$/m.exec(created.after)?.[1]);
  assert.equal(vault.get(src.path), original);
  const after = new Map(vault); after.set(created.path, created.after);
  const built = buildIndex(after, { classes });
  assert.ok(built.notes.has(created.path), "replacement is a governed note");
  assert.ok(built.edges.some((e) => e.from === created.path && e.to === src.path && e.kind === "supersedes" && e.via === "sysml"),
    "supersession is a resolved native dependency");
  assert.deepEqual(built.notes.get(created.path)?.warnings, [], "copied SysML scans without warnings");
  assert.equal(partLifecycle(built.notes.get(created.path)!), "proposed");
  assert.equal(partLifecycle(built.notes.get(src.path)!), "current");
  assert.ok(planReplacePart(ix, vault, classes, src.path, {
    title: "Replacement", folder: "", change: "", author, now,
  }).problems.length, "change rationale is mandatory");
});

test("part lifecycle is independent of model review status and does not rewrite historical usages", () => {
  const author = "skellyspencer", now = new Date("2026-11-21T12:00:00"), vault = new Map<string, string>();
  const source = planAddElement(buildIndex(vault, { classes }), classes,
    { type: "Object", subtype: "part", title: "Legacy module", folder: "Parts", author, now }).writes[0]!;
  vault.set(source.path, source.after);
  const ix = buildIndex(vault, { classes });
  const obsolete = planPartLifecycle(ix, vault, source.path, "obsolete");
  assert.deepEqual(obsolete.problems, []);
  assert.equal(obsolete.writes.length, 1);
  assert.match(obsolete.writes[0]!.after, /partLifecycle: obsolete/);
  assert.match(obsolete.writes[0]!.after, /status: Draft/, "review status is not the physical part lifecycle");
  assert.equal(vault.get(source.path), source.after, "preview does not write the vault");
  const after = new Map(vault); after.set(source.path, obsolete.writes[0]!.after);
  assert.equal(partLifecycle(buildIndex(after, { classes }).notes.get(source.path)!), "obsolete");
  const current = planPartLifecycle(buildIndex(after, { classes }), after, source.path, "current");
  assert.deepEqual(current.problems, []);
  assert.equal(partLifecycle(buildIndex(new Map([[source.path, current.writes[0]!.after]]), { classes }).notes.get(source.path)!), "current");
  assert.ok(planPartLifecycle(ix, vault, "missing.md", "obsolete").problems.length);
});


test("part numbering remains draft until an external range is explicitly approved", () => {
  const files = new Map<string,string>();
  const ix = buildIndex(files, { classes });
  const options = { title: "New bracket", folder: "Parts", text: "", author: "skellyspencer",
    now: new Date("2026-11-30T12:00:00") };
  assert.equal(NUM.parseNumberPolicy(undefined).status, "draft");
  assert.match(planCreateNumberedPart(ix, files, classes, options).problems.join("|"), /Draft/);
  files.set(NUM.NUMBER_POLICY_PATH, NUM.renderNumberPolicy({
    partStart: "42000000", partEnd: "99999999", status: "approved"
  }));
  assert.equal(nextPartNumber(buildIndex(files, { classes }), files), "42000000");
  const first = planCreateNumberedPart(buildIndex(files, { classes }), files, classes, options);
  assert.deepEqual(first.problems, []);
  assert.equal(first.writes[0]?.path, "Parts/42000000.md");
  assert.match(first.writes[0]!.after, /^partNumber: "42000000"$/m);
  const numbered = NUM.withNumberRegister(files, first.writes, options.author, options.now);
  assert.equal(numbered.length, 2);
  files.set(first.writes[0]!.path, first.writes[0]!.after);
  files.set(NUM.NUMBER_REGISTER_PATH, numbered[1]!.after);
  files.set("Imported/42000001.md", "---\\npartNumber: 42000001\\n---\\n");
  assert.equal(nextPartNumber(buildIndex(files, { classes }), files), "42000002");
  const voided = NUM.voidNumbers(files.get(NUM.NUMBER_REGISTER_PATH)!, new Set([first.writes[0]!.path]));
  files.delete(first.writes[0]!.path);
  files.set(NUM.NUMBER_REGISTER_PATH, voided);
  assert.equal(NUM.parseNumberRegister(voided)[0]!.status, "voided");
  assert.equal(nextPartNumber(buildIndex(files, { classes }), files), "42000002", "undo does not reissue numbers");
});

test("ECO number uses opening date and adds a suffix for more than one ECO that day", () => {
  const d = new Date(2026, 10, 30, 14);
  const blank = new Map<string, string>();
  assert.equal(ecoDateNumber(d), "ECO-261130");
  const first = planCreateNumberedEco(buildIndex(blank, { classes }), blank, classes,
    { title: "Correct connector", folder: "Changes", text: "Reason under review", author: "skellyspencer", now: d });
  assert.deepEqual(first.problems, []);
  assert.equal(first.writes[0]?.path, "Changes/ECO-261130.md");
  assert.match(first.writes[0]!.after, /^ecoNumber: "ECO-261130"$/m);
  blank.set(first.writes[0]!.path, first.writes[0]!.after);
  assert.equal(nextEcoNumber(buildIndex(blank, { classes }), blank, d), "ECO-261130-02");
});

test("unapproved PN policy still allows a governed unnumbered part with Review", () => {
  const files=new Map<string,string>(), ix=buildIndex(files,{classes});
  const plan=planCreateUnnumberedPart(ix,classes,{title:"Controller bracket",folder:"Parts",text:"Pending ERP item assignment",author:"skellyspencer"});
  assert.deepEqual(plan.problems, []);
  assert.match(plan.writes[0]!.after,/^numberingStatus: Review$/m);
  assert.doesNotMatch(plan.writes[0]!.after,/^partNumber:/m);
  assert.match(plan.writes[0]!.after,/part def/);
  assert.equal(NUM.withNumberRegister(files,plan.writes,"skellyspencer",new Date()).length,1,
    "unnumbered definitions do not allocate an ECO or PN");
});

test("assign a controlled number later without changing the modeled part UID", () => {
  const files=new Map<string,string>();
  const draft=planCreateUnnumberedPart(buildIndex(files,{classes}),classes,
    {title:"Harness retainer",folder:"Parts",text:"Pending item creation",author:"skellyspencer"});
  assert.deepEqual(draft.problems, []);
  const path=draft.writes[0]!.path, previous=draft.writes[0]!.after;
  files.set(path,previous);
  assert.match(planAssignPartNumber(buildIndex(files,{classes}),files,path).problems.join("|"),/Draft/);
  files.set(NUM.NUMBER_POLICY_PATH,NUM.renderNumberPolicy({partStart:"50000",partEnd:"59999",status:"approved"}));
  const planned=planAssignPartNumber(buildIndex(files,{classes}),files,path);
  assert.deepEqual(planned.problems, []);
  assert.match(planned.writes[0]!.after,/^partNumber: "50000"$/m);
  assert.match(planned.writes[0]!.after,/^numberingStatus: Assigned$/m);
  assert.equal((/^uid: (.+)$/m.exec(planned.writes[0]!.after) ?? [])[1],
    (/^uid: (.+)$/m.exec(previous) ?? [])[1]);
  const joined=NUM.withNumberRegister(files,planned.writes,"skellyspencer",new Date());
  assert.equal(joined.length,2);
  assert.equal(NUM.parseNumberRegister(joined[1]!.after)[0]?.number,"50000");
});
