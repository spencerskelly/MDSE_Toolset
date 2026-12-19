# Build and verify a source-level Core interface candidate, without changing
# the review checkout, its artifacts, or the shipped application versions.
[CmdletBinding()]
param([Parameter(Mandatory)][string]$Binary,[Parameter(Mandatory)][string]$Sha256,[switch]$CurrentSource)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne 'true') { throw 'Windows CI only' }
$repo = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$root = Join-Path $env:RUNNER_TEMP ('mdse-provider-core-candidate-' + [Guid]::NewGuid().ToString('N'))
function Invoke-Checked([string]$Exe,[string[]]$Arguments) {
    & $Exe @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Exe failed: $LASTEXITCODE" }
}
if (Test-Path -LiteralPath $root) { throw 'Candidate root already exists' }
Invoke-Checked git @('-C',$repo,'worktree','add','--detach',$root,'HEAD')
try {
    if (-not $CurrentSource) {
        Invoke-Checked node @((Join-Path $PSScriptRoot 'windows-node-api/prepare-core-candidate.mjs'),$root)
    }
    Push-Location -LiteralPath $root
    try {
        if ($CurrentSource) {
            Invoke-Checked node @('--input-type=module','-e','import {assertCurrentCandidate} from "./scripts/experimental/windows-node-api/current-candidate-context.mjs";assertCurrentCandidate("stage");')
        }
        Invoke-Checked node @('--no-warnings','scripts/experimental/windows-node-api/explicit-core-provider.test.mjs',$Binary,$Sha256)
        if ($CurrentSource) {
            # Use the actual candidate source, not frozen 0.20.66 version metadata.
            # The detached checkout and provider are synthetic; nothing is published.
            # Current-source Core, lease and stage code are committed; adapt only test fixtures.
            Invoke-Checked node @('scripts/experimental/windows-node-api/desktop-evidence-fixture.test.mjs',$Binary,$Sha256)
            Invoke-Checked node @('scripts/experimental/windows-node-api/private-stage-candidate.mjs',$Binary,$Sha256,'--current-source')
            Invoke-Checked node @('scripts/experimental/windows-node-api/lease-candidate.mjs',$Binary,$Sha256,'--current-source')
            Invoke-Checked npm.cmd @('ci','--no-audit','--no-fund')
            # Exercise the exact committed local draft host and shared shard
            # transaction tests on Windows in addition to native directory tests.
            # No native provider is supplied to these local-only test fixtures.
            Invoke-Checked node @('--no-warnings','--test','tools/core/test/local_db_snapshots.test.mjs','tools/core/test/user_databases.test.mjs','scripts/standalone-evaluation.test.mjs')
            Invoke-Checked npm.cmd @('run','check:types')
            Invoke-Checked npm.cmd @('run','build')
            Invoke-Checked npm.cmd @('run','check:workbench')
            Invoke-Checked npm.cmd @('run','check:testbench')
            Invoke-Checked npm.cmd @('run','check:importer')
            Invoke-Checked node @('scripts/check-application-write-paths.mjs')
            Invoke-Checked git @('diff','--stat')
            Write-Output "MDSE-CURRENT-PROVIDER-CANDIDATE source=$env:GITHUB_SHA binary=$Sha256 syntheticOnly=true authorizesWrite=false productionQualified=false powerLossQualified=false"
            return
        }
        # Prepare the next version in this disposable checkout only.
        Invoke-Checked npm.cmd @('ci','--no-audit','--no-fund')
        Invoke-Checked node @('scripts/experimental/windows-node-api/version-core-candidate.mjs')
        Invoke-Checked npm.cmd @('run','bump','--','patch','Explicit host-owned Core directory durability dependency; existing production gates unchanged','--base','HEAD','--no-build')
        Invoke-Checked node @('-e','const fs=require("node:fs");const p="package-lock.json";const x=JSON.parse(fs.readFileSync(p,"utf8"));const v=JSON.parse(fs.readFileSync("package.json","utf8")).version;x.version=v;x.packages[""].version=v;fs.writeFileSync(p,JSON.stringify(x,null,2)+"\n");')
        Invoke-Checked npm.cmd @('run','check:types')
        Invoke-Checked npm.cmd @('run','build')
        Invoke-Checked npm.cmd @('run','check:workbench')
        Invoke-Checked npm.cmd @('run','check:testbench')
        Invoke-Checked npm.cmd @('run','check:importer')
        Invoke-Checked node @('scripts/check-application-write-paths.mjs')
        Invoke-Checked git @('diff','--stat')
        Invoke-Checked node @('scripts/experimental/windows-node-api/export-core-candidate.mjs')
        # After export, further experimental changes are NOT part of the 0.20.66 artifact.
        Invoke-Checked node @('scripts/experimental/windows-node-api/private-stage-candidate.mjs',$Binary,$Sha256)
        Invoke-Checked node @('scripts/experimental/windows-node-api/lease-candidate.mjs',$Binary,$Sha256)
        Write-Output 'MDSE-EXPLICIT-CORE-CANDIDATE: test, types and paired generated build passed; versioned delta ready for review; disposable only'
    } finally { Pop-Location }
} finally {
    Invoke-Checked git @('-C',$repo,'worktree','remove','--force',$root)
}
