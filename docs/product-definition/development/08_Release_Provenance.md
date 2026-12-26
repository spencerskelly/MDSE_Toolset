# Release provenance

## Input verified for 0.20.171

| Item | SHA-256 or result |
|---|---|
| `MDSE_0.20.170_Populated_Native_Definition_Candidate.zip` | `77e768230a7245e2632064f01629687d3e7077222116bbe4730a5e787929c921` |
| Its outer checksum list | 49 of 49 files match |
| `MDSE_0.20.170_Public_Example_Staging.zip` | `aa9b7bcccf76b05cbb98fe0f45c8f0a520466ba6c45615c79de2991495293abe`; 20 of 20 enclosed files match |
| Enclosed `MDSE_Toolset_Source_0.20.170.zip` | `49f60756251200dfaa1e828e2f9cc9b99f1b198fc4c77cac3bb7ccd58af127be`, equal to the recorded value |
| Enclosed source manifest | 923 of 923 files match; release 0.20.170; source commit `b44abbdaf910fad026246ea41dc8982b711db913` |

The working repository was reconstructed from those 923 files. It has no Git ancestry to GitHub or MDSE_v2, and no remote was read or written. The local baseline commit is `721b0da`.

## Input for 0.20.172

Work continued in the same local repository from commit `f31dc4917100cdffd05caa572f8715204abee880`, the exact source of 0.20.171. That source ZIP has SHA-256 `b7874210ee36a6e59ff4a95a79b136e7637f5b6d120eda96bdc48838106dd5ad`, and its transfer package has `20a9b413b15febfa30b5f8eb7fff5e09b7bd6fdceb670b9d5f4a2d4974ab9320`.

## Input for 0.20.176

Two inputs: the published branch at commit `56564fc7a4559f048019b920619141cc2d9ab26f`, and `MDSE_Source_0.20.175.zip`, SHA-256 `50ca0743839f00486f4ff7378f8bd4bbe191537d91120802f8b1cb0565691ff6`. They were merged against commit `c782835`, the recovered 0.20.170 source with fictional names.

## Input for 0.20.173 to 0.20.175

0.20.173 is the exact 0.20.172 source with fictional names. 0.20.174 was built on `MDSE_Source_0.20.173.zip`, SHA-256 `f39425ee291c9f62212be780b5b0151fef8ec38b25c1ec0c02ab8e2c2a8b620d`. 0.20.175 was built on `MDSE_Source_0.20.174.zip`, SHA-256 `b270ff84c01921592418f477c850afe5aee2244cf166dbda623e1f90dc19da40`. None has a candidate or transfer package yet; each is a source ZIP.

## Output identity

A source file cannot contain its own commit or archive hash. The 0.20.172 values are recorded outside the source:

- `package-manifest.json` inside `MDSE_Toolset_Source_0.20.172.zip`: exact commit and the hash of every file
- `VERIFICATION.md` and `SHA256SUMS.txt` in the candidate
- `SHA256SUMS.txt` in `MDSE_Development_Transfer_0.20.172.zip`

## Chain of candidates

| Version | Evidence kept in the candidate |
|---|---|
| 0.20.166 to 0.20.170 | `VERIFICATION_<version>_BASELINE.md` |
| 0.20.170 | Complete candidate ZIP in the transfer package |
| 0.20.171 | Complete candidate ZIP in the transfer package |
| 0.20.172 | This source, its candidate and its verification report |

Fixtures are fictional and adapted from public sources listed in the [fixture README](../../../testing/fixtures/public-buck-example/README.md). They contain no company data, approval or measurement.
