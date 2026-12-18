# Native-provisioned Core evidence inspection, synthetic-only.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Windows PowerShell 7+ required' }
$source = Join-Path $PSScriptRoot 'windows-directory-provider.cs'
$observer = Join-Path $PSScriptRoot 'windows-evidence-observer.mjs'
$node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$report = [ordered]@{
 schema='mdse-synthetic-native-core-evidence/1'; syntheticOnly=$true
 authorizesWrite=$false; productionQualified=$false; powerLossQualified=$false
 providerSourceSha256=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()
 observerSourceSha256=(Get-FileHash -LiteralPath $observer -Algorithm SHA256).Hash.ToLowerInvariant()
 os=[Environment]::OSVersion.VersionString; node=(& $node --version)
 status='not-run'; cases=@()
}
try {
 Add-Type -Path $source
 $report.cases=@([MdseSyntheticDirectoryProvider]::RunEvidenceMatrix($observer,$node))
 if ($report.cases.Count -ne 13) { throw "Unexpected case count: $($report.cases.Count)" }
 $report.status='synthetic-core-evidence-cases-passed'
} catch {
 $report.status='failed'; $report.error=$_.Exception.ToString(); throw
} finally { $report | ConvertTo-Json -Depth 5 }
