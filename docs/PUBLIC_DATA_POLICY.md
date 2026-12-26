# Public development data policy

MDSE_Toolset may be public during rebaseline. Treat every branch, PR, issue, CI log, artifact and release as publicly visible even if visibility changes later.

Allowed: tool source intended for public development, general engineering information and product names that do not disclose restricted information (owner clarified), public standard references within applicable license terms, synthetic fixtures, generic classifications and non-proprietary engineering abstractions informed by real-world use. Derived examples must not identify customers, products, suppliers, internal part numbers, actual BOMs, confidential performance, design details or source records where those are restricted. Do not use reversible anonymization or small aggregates that expose restricted information.

Prohibited: proprietary engineering source and documents, credentials, internal infrastructure identifiers, customer/supplier records, private logs, confidential engineering identifiers and reconstructable derivatives. Do not put a confidential denylist into this repo. Run private-data review locally using an approved list outside the checkout; report only pass/hold counts in public. Quarantine ambiguous inputs in Engineering_Data or other approved internal storage until an authorized reviewer determines a safe generic representation.

The migration is pinned to the existing public source and limited to selected paths, with byte identity, path/type and credential-pattern checks. This is a limited backstop, not proof that all existing text is non-proprietary. Maintain human review and do not use this process for arbitrary private sources. If a disclosure is suspected, stop publication and notify the owner/IT privately; removing the current file does not erase Git history or caches.

## Pre-publication workflow

After staging, run `python3 scripts/check-public-data.py` locally before commit/push. For a company-informed change, also use `--private-denylist /path/outside/checkout.txt` with an authorized local list. The scanner reads staged Git object bytes, not unstaged files; restage and rerun after changes. It fails closed for prohibited paths, credential-like content, unreviewed binaries and unsupported index entries. The pinned reviewed vendor WASM is exempt only at its exact checksum. No names or matching terms are printed. CI repeats the generic scan, but CI runs after publication and cannot prevent disclosure that has already occurred. Human confidentiality review before push remains mandatory; never upload the private denylist or raw findings.
