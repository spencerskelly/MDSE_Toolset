# Same-run test artifact only. Never install a production addon.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne 'true') { throw 'Windows CI required' }
if ($env:MDSE_EXPECTED_SHA256 -cnotmatch '^[a-f0-9]{64}$') { throw 'Missing build-job binary digest' }
$binary = Join-Path $env:RUNNER_TEMP 'mdse-addon-electron-artifact/mdse_directory_spike.node'
$actual = (Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash.ToLowerInvariant()
if ($actual -cne $env:MDSE_EXPECTED_SHA256) { throw 'Cross-job binary hash mismatch' }
$version = '45.6.0'
$zipName = "electron-v$version-win32-x64.zip"
$uri = "https://github.com/electron/electron/releases/download/v$version"
$root = Join-Path $env:RUNNER_TEMP ('mdse-electron-spike-' + [Guid]::NewGuid().ToString('N'))
if (Test-Path -LiteralPath $root) { throw 'Fixture already exists' }
New-Item -ItemType Directory -Path $root | Out-Null
try {
    $zip = Join-Path $root $zipName
    $checksums = Join-Path $root 'SHASUMS256.txt'
    Invoke-WebRequest -Uri "$uri/SHASUMS256.txt" -OutFile $checksums
    Invoke-WebRequest -Uri "$uri/$zipName" -OutFile $zip
    $matches = @(Get-Content -LiteralPath $checksums | Where-Object { $_ -cmatch ('^[a-fA-F0-9]{64}\s+\*?' + [regex]::Escape($zipName) + '$') })
    if ($matches.Count -ne 1) { throw 'Exact Electron release checksum not found' }
    $expected = $matches[0].Substring(0,64).ToLowerInvariant()
    if ((Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant() -cne $expected) { throw 'Electron archive checksum mismatch' }
    Write-Output "Electron archive SHA256: $expected"
    $runtime = Join-Path $root 'runtime'
    Expand-Archive -LiteralPath $zip -DestinationPath $runtime
    $exe = Join-Path $runtime 'electron.exe'
    $testApp = Join-Path $root 'app'
    New-Item -ItemType Directory -Path $testApp | Out-Null
    foreach ($name in @('electron-main.cjs','load-check.mjs')) {
        Copy-Item -LiteralPath (Join-Path $PSScriptRoot "windows-node-api/$name") -Destination $testApp
    }
    '{"name":"mdse-electron-spike","version":"0.0.0","main":"electron-main.cjs","private":true}' | Set-Content -LiteralPath (Join-Path $testApp 'package.json') -Encoding utf8
    $report = Join-Path $root 'result.json'
    $start = [Diagnostics.ProcessStartInfo]::new($exe)
    $start.UseShellExecute = $false
    $start.Environment.Remove('ELECTRON_RUN_AS_NODE') | Out-Null
    foreach ($arg in @($testApp,$binary,$actual,(Join-Path $root 'profile'),$report)) { $start.ArgumentList.Add($arg) }
    $process = [Diagnostics.Process]::Start($start)
    try {
        if (-not $process.WaitForExit(120000)) { $process.Kill($true); $process.WaitForExit(); throw 'Electron test timed out' }
        if (Test-Path -LiteralPath $report) { Get-Content -LiteralPath $report -Raw | Write-Output }
        if ($process.ExitCode -ne 0) { throw "Electron load failed: $($process.ExitCode)" }
        $result = Get-Content -LiteralPath $report -Raw | ConvertFrom-Json
        if ($result.host -cne 'electron-main' -or $result.versions.electron -cne $version -or
            $result.binarySha256 -cne $actual -or $result.cases.Count -ne 9 -or $result.identityCases.Count -ne 14 -or
            $result.probeMs.Count -ne 5 -or $result.authorizesWrite -ne $false -or
            $result.productionQualified -ne $false -or $result.powerLossQualified -ne $false) {
            throw 'Unexpected Electron report'
        }
    } finally {
        if (-not $process.HasExited) { $process.Kill($true); $process.WaitForExit() }
        $process.Dispose()
    }
} finally {
    Remove-Item -LiteralPath $root -Recurse -Force
}
