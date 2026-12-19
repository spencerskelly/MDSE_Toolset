# Synthetic process-termination test; never run against a live vault.
[CmdletBinding()]
param(
    [string]$ChildToken,
    [string]$Phase,
    [string]$RootId,
    [string]$JournalId
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Windows PowerShell 7+ required' }
$source = Join-Path $PSScriptRoot 'windows-directory-provider.cs'
if ($ChildToken) {
    Add-Type -Path $source
    [MdseSyntheticDirectoryProvider]::CrashChild($ChildToken,$Phase,$RootId,$JournalId)
    throw 'Child unexpectedly returned'
}
if ($Phase -or $RootId -or $JournalId) { throw 'Incomplete child arguments' }
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
$report = [ordered]@{
    schema='mdse-synthetic-directory-process-termination/1'
    syntheticOnly=$true; authorizesWrite=$false; productionQualified=$false; powerLossQualified=$false
    sourceSha256=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()
    os=[Environment]::OSVersion.VersionString
    node=(& node --version); powershell=$PSVersionTable.PSVersion.ToString()
    administratorToken=$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    status='not-run'; cases=@()
}
try {
    Add-Type -Path $source
    $report.cases=@([MdseSyntheticDirectoryProvider]::RunCrashMatrix($PSCommandPath,(Join-Path $PSHOME 'pwsh.exe')))
    if ($report.cases.Count -ne 6) { throw "Unexpected case count: $($report.cases.Count)" }
    $report.status='synthetic-process-termination-cases-passed'
} catch {
    $report.status='failed'; $report.error=$_.Exception.ToString(); throw
} finally {
    $report | ConvertTo-Json -Depth 5
}
