# Windows CI synthetic provider test only. No arguments or vault access.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Windows PowerShell 7+ required' }
$source = Join-Path $PSScriptRoot 'windows-directory-provider.cs'
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
$report = [ordered]@{
    schema='mdse-synthetic-directory-provider/1'
    syntheticOnly=$true; authorizesWrite=$false; productionQualified=$false; powerLossQualified=$false
    sourceSha256=(Get-FileHash -LiteralPath $source -Algorithm SHA256).Hash.ToLowerInvariant()
    os=[Environment]::OSVersion.VersionString
    node=(& node --version); powershell=$PSVersionTable.PSVersion.ToString()
    administratorToken=$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    status='not-run'; cases=@()
}
try {
    Add-Type -Path $source
    $report.cases=@([MdseSyntheticDirectoryProvider]::Run())
    if ($report.cases.Count -ne 14) { throw "Unexpected case count: $($report.cases.Count)" }
    $report.status='synthetic-cases-passed'
} catch {
    $report.status='failed'; $report.error=$_.Exception.ToString(); throw
} finally {
    $report | ConvertTo-Json -Depth 5
}
