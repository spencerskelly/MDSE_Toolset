# Identity transition — accepted direction and compatibility candidate

> **Version boundary:** this reference documents incremental evaluation work through 0.20.149 (not all present in the GitHub 0.20.129 checkout). Use any commands or UI instructions only with the matching candidate source/runtime. See [current baseline and qualification holds](REBASELINE_CHECKPOINT.md). No deployment or live migration is authorized. The proposed schema label must be reconciled with the active schema compatibility policy before activation.

Owner decision: each element has a general identifier and an immutable 30-character UID (17 timestamp digits plus 13-character author code). Physical master identifier is the exact internal PN string; a physical revision is identified by PN plus governed CL1. CL2 is history, not a new master identifier. Nonphysical model definitions retain class-prefixed numbered IDs. Documents remain distinct. PN on an EA element alone is not physical-part authority. Do not infer part identity from filename or description. No automatic merging of model and part definitions.

## Current candidate
- Shared Core reads authoritative frontmatter, never identity examples in the body. Existing and former numbered IDs and UIDs reserve their allocations.
- QEAX and BOM allocation use the same inventory. New model notes are allocated before relationships are rendered. A distinct incoming model may take the next unallocated ID; a genuine identity conflict is held. Never modify a stored UID to get through an import.
- Importer's preflight reports whole-batch duplicate stored IDs, UIDs, physical keys, case-equivalent paths and existing conflicting records before writing. A valid same-path/same-identity update is permitted.
- The Workbench note inventory displays the general identifier separately from the stored legacy ID. The private read-only identifier review is available under Importer Maintenance. It exports candidate PN/CL1 mappings keyed by UID and reports ambiguous displays, duplicate part identities and duplicate UIDs. Do not upload it to a public repository.
- The existing-vault software update already refuses automatic injection of the 119 fixed-ID shipped abstract seeds. Existing model import remains independent from software deployment. An abstract catalog reconciliation is separate, not an instruction to delete or reassign BOM identities.
- **Compatibility limitation:** new physical notes still store a legacy sequence ID and reference it in SysML; the new PN/CL1 identity is derived, not a changed wire format. No schema migration runs automatically.

## Release gate for dropping redundant OBJ allocations
1. Specify collision-safe exact serialized ID for masters and a PN/CL1 composite (delimiters/escaping, leading zeros, whitespace, case and namespaces). Preserve exact original PN. A human-readable composite is not an unambiguous machine tuple.
2. Migrate using the UID-bound reviewed inventory, complete path/legacy ID/native symbol dependency graph and explicit immutable baseline witnesses. Retain old numbers as former IDs; never recycle them. Keep existing SysML package symbols if possible instead of rewriting model semantics. A physical PN change is a governed supersession/rename decision, not an automatic import correction.
3. Make BOM (all entry points), Workbench creation/edit/merge, exchange/bring-in, CLI gates, independent Python oracle, schemas, AI instructions and all dependency/symbol resolvers understand the new format. No new format write until these readers and guards agree; review and qualify exact paired software first.
4. Synthetic regression: BOM-first, QEAX-first, combined, repeat, moved notes, old/vault updates, concurrent branches, case collisions, retired IDs, ambiguous PN/CL1 displays, interrupted/stale migrations. Private representative payload and actual desktop qualification remain mandatory.

## 0.20.147 qualification increment

The proposed wire format is a reversible **serialization**, not another
allocated business identifier: `PN:<RFC3986 UTF-8 percent-encoded exact PN>`
for a master and `PN:<encoded exact PN>@<encoded exact CL1>` for a revision.
The delimiter, percent, whitespace, and all non-unreserved UTF-8 bytes are
escaped, with canonical uppercase hex. The exact input case and leading zeros
are retained. Example: PN `0001@A` is stored as `PN:0001%40A`; its CL1 B
is stored as `PN:0001%40A@B`. The human identifier is the PN or PN/CL1,
not the storage token. A real PN resembling `OBJ-00001` cannot collide with
that model ID. The existing UID stays the traceability anchor.

New native package names in the candidate are `PART_<UID>` with UID hyphens
converted to underscores (injective over the governed UID grammar).
Existing authoritative primary symbols are retained and used when rendering
BOM relationships and update dependencies, instead of deriving them from id.
Legacy master notes with source-evidenced current revision labels are still
masters; an explicit joined CL1/CL2 legacy definition is held for normalization
before this migration, while the ordinary approved BOM reconciliation remains
supported.

Maintenance **Identifier review** now exports a private plan containing the
exact scanned Markdown snapshot SHA-256, vault marker SHA-256, each target
path/UID/old ID/new ID/existing primary symbol, per-target before/after SHA-256,
potential inbound Markdown/native references and holds. The in-memory preview
changes only the ID field and adds the old allocation under Former ids; it
never changes native contents or file paths. A duplicate, malformed identity,
ambiguous human display, missing native symbol, or unresolved legacy joined
revision is held. The potential-reference list is deliberately conservative
and is not proof that every external or historical reference is resolved.
The output contains no note replacement bodies and does not authorize writes.
Any changed snapshot invalidates the review.

**Not activated:** the deployed schema remains mdse-vault/0.1. The PN writer
is a qualification-only BOM build option, not a browser UI control. Ordinary
import write gates and exchange intake refuse the new stored PN format;
publication and ERP gates remain on the prior active schema. No software
update or ordinary import converts existing notes. Physical candidates continue
to use legacy OBJ IDs during normal operation until migration and the exact
paired desktop/client/gate qualification are complete. Do not manually edit
the schema marker or copy the candidate replacement bytes into an active vault.

Before enabling mdse-vault/0.2: complete Workbench authoring/edit/merge,
exchange, publication/ERP, enhancement and AI contract qualification;
review authoritative source semantics and reference graph including historic
receipts, cached indexes, external records and released baselines; implement
explicit governed migration with stale-witness and crash-recovery checks;
qualify actual Windows/Obsidian and a private representative BOM/QEAX extract.

Legacy, already-approved EA/BOM note merges may have changed the surviving
EA type/subtype. A scoped BOM provenance line, BOM source SHA-256, import
stamp and former-ID merge trace are required to retain BOM matching in
that case. Such merged records are held by the identity migration planner
for explicit reconciliation; an EA PN property by itself is never authority.

## 0.20.148 consecutive numbered allocation

For every new numbered element, the common allocator issues the highest
number previously observed for its governed prefix plus one. It updates the
plan's reservation state immediately. Existing (including retired) identities,
Former ids, partial identity metadata and pending same-run allocations
contribute to the high-water mark. No filling historical gaps. The fixture
range 99000–99999 is separate and exhaustion of the production range holds.
A matching established UID keeps its identifier. Incoming established
exchange identities may be retained when unclaimed; if a fresh allocation
is needed, use the same consecutive allocator. Held/repeated notes-only
exchange rows do not consume fresh sequence numbers.

Workbench sync, async and cached indexes retain allocation reservations even
when a Markdown record cannot enter the model index. Fresh creations are
checked against actual Markdown reads under the engineering mutation guard
before a transaction journal is prepared; a stale preview is refreshed and
must be previewed again, not silently renamed after approval. Newly created
numbered records undone through Workbench become Retired identity stubs,
not deletions. The independent publication gate rejects reuse/removal of
former identity reservations; active duplicate IDs are already rejected.

A disconnected clone cannot know an allocation made on another disconnected
clone. The shared repository's protected publication gate must evaluate the
combined target tree against the latest authoritative base. The current
local allocator does not provide a central reservation service. For strictly
unique sequential allocations *across disconnected clients before merge*,
introduce a serialized online allocation authority (or defer final numbered
IDs until coordinated publication). Never silently renumber an established
element. No new PN storage activation is included in this increment.

## 0.20.149 offline reconciliation increment

Owner direction: offline numbered model IDs are provisional until merged into
the protected system. UID and assigned PN/CL1 remain immutable. At integration,
use the current target reservations, retain compatible pending claims, and assign
the next available per-prefix number to conflicting new UIDs. Never renumber an
established target note or any PN. The displaced provisional ID stays in private
review/commit provenance, not the permanent Former ids reservation of the loser.

The trusted helper in [Offline ID publication](OFFLINE_ID_PUBLICATION.md) previews
a three-snapshot reconciliation and can prepare a detached, independently
validated linear integration commit after explicit digest review. It does not
move refs, publish, change a worktree or bypass approval. Source and target
branches remain intact. Unsupported changes and unresolved ID-directed incoming
references hold; new part numbers remain subject to the existing controlled
business-number ledger and permanent PN conflict checks. The active vault schema
and PN migration gate are unchanged.
