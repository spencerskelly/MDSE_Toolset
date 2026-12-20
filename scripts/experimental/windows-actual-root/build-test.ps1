# Separate existing-root candidate, never installed or uploaded.
$ErrorActionPreference = 'Stop'
if (-not $IsWindows -or $env:GITHUB_ACTIONS -ne 'true' -or $env:GITHUB_REPOSITORY -ne 'spencerskelly/MDSE_Toolset' -or $env:GITHUB_REF -notlike 'refs/heads/investigation/windows-provider/actual-root-*') { throw 'Dedicated Windows candidate CI required' }
$node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$gyp = Join-Path (Split-Path -Parent $node) 'node_modules/npm/node_modules/node-gyp/bin/node-gyp.js'
if (-not (Test-Path -LiteralPath $gyp -PathType Leaf)) { throw 'Bundled node-gyp unavailable' }
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
$vs = & $vswhere -latest -products '*' -version '[17.0,18.0)' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -format json | ConvertFrom-Json
if ($LASTEXITCODE -ne 0 -or -not $vs) { throw 'VS 2022 C++ tools unavailable' }
$root = Join-Path $env:RUNNER_TEMP ('mdse-existing-root-build-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $root -ErrorAction Stop | Out-Null
try {
    foreach ($name in @('addon.cc','binding.gyp')) {
        $file = Join-Path $PSScriptRoot $name
        Write-Output ("Source SHA256 {0}: {1}" -f $name,(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash)
        Copy-Item -LiteralPath $file -Destination $root
    }
    & $node $gyp rebuild --directory $root --arch=x64 --msvs_version=2022
    if ($LASTEXITCODE -ne 0) { throw 'Existing-root native build failed' }
    $binary = Join-Path $root 'build/Release/mdse_directory_provider_candidate.node'
    $hash = (Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash.ToLowerInvariant()
    & $node --no-warnings (Join-Path $PSScriptRoot 'actual-root.test.mjs') $binary $hash
    if ($LASTEXITCODE -ne 0) { throw 'Existing-root Core integration failed' }
} finally {
    Remove-Item -LiteralPath $root -Recurse -Force
}
