# Build and load an isolated, unsigned synthetic addon. Never install it.
[CmdletBinding()]
param([switch]$CurrentSource)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Windows required' }
if ($CurrentSource -and ($env:GITHUB_ACTIONS -ne 'true' -or $env:GITHUB_REPOSITORY -ne 'spencerskelly/MDSE_Toolset' -or $env:GITHUB_REF -notlike 'refs/heads/investigation/windows-provider/*')) { throw 'Current-source provider investigation requires its dedicated synthetic CI branch' }
$node = (Get-Command node -CommandType Application | Select-Object -First 1).Source
$nodeDir = Split-Path -Parent $node
$gyp = Join-Path $nodeDir 'node_modules/npm/node_modules/node-gyp/bin/node-gyp.js'
if (-not (Test-Path -LiteralPath $gyp -PathType Leaf)) { throw 'Bundled npm node-gyp unavailable; no implicit dependency install' }
$src = Join-Path $PSScriptRoot 'windows-node-api'
$root = Join-Path ([IO.Path]::GetTempPath()) ('mdse-addon-build-' + [Guid]::NewGuid().ToString('N'))
if (Test-Path -LiteralPath $root) { throw 'Build root already exists' }
New-Item -ItemType Directory -Path $root | Out-Null
try {
    foreach ($name in @('binding.gyp','addon.cc')) {
        $file = Join-Path $src $name
        Write-Output ("Source SHA256 {0}: {1}" -f $name,(Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash)
        Copy-Item -LiteralPath $file -Destination $root
    }
    Write-Output ('Node: ' + (& $node --version))
    Write-Output ('node-gyp: ' + (& $node $gyp --version))
    $vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio/Installer/vswhere.exe'
    if (-not (Test-Path -LiteralPath $vswhere -PathType Leaf)) { throw 'Visual Studio discovery tool unavailable' }
    $installation = & $vswhere -latest -products '*' -version '[17.0,18.0)' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -format json | ConvertFrom-Json
    if ($LASTEXITCODE -ne 0 -or -not $installation) { throw 'Visual Studio 2022 C++ toolchain unavailable' }
    Write-Output ('Visual Studio: ' + $installation.installationVersion)
    & $node $gyp rebuild --directory $root --arch=x64 --msvs_version=2022
    if ($LASTEXITCODE -ne 0) { throw "Native build failed: $LASTEXITCODE" }
    $binary = Join-Path $root 'build/Release/mdse_directory_spike.node'
    $hash = (Get-FileHash -LiteralPath $binary -Algorithm SHA256).Hash.ToLowerInvariant()
    & $node (Join-Path $src 'load.test.mjs') $binary $hash
    if ($LASTEXITCODE -ne 0) { throw "Native load or probe failed: $LASTEXITCODE" }
    & $node --no-warnings (Join-Path $src 'crash-core.test.mjs') $binary $hash
    if ($LASTEXITCODE -ne 0) { throw "Native interruption or Core inspection failed: $LASTEXITCODE" }
    # The synthetic loader test keeps its loaded DLL until Node exits.
    # Use a dedicated temp subtree owned by the build, then remove it with root.
    $loaderTemp = Join-Path $root 'loader-temp'
    New-Item -ItemType Directory -Path $loaderTemp | Out-Null
    $savedTemp = $env:TEMP
    $savedTmp = $env:TMP
    try {
        $env:TEMP = $loaderTemp
        $env:TMP = $loaderTemp
        & $node (Join-Path $src 'provider-load-gate.test.mjs') $binary $hash
        if ($LASTEXITCODE -ne 0) { throw "Signed synthetic provider load gate failed: $LASTEXITCODE" }
    } finally {
        $env:TEMP = $savedTemp
        $env:TMP = $savedTmp
    }
    & $node --no-warnings (Join-Path $src 'core-writer.test.mjs') $binary $hash
    if ($LASTEXITCODE -ne 0) { throw "Native-backed Core evidence writer failed: $LASTEXITCODE" }
    if ($env:GITHUB_ACTIONS -eq 'true') {
        & (Join-Path $PSScriptRoot 'windows-core-provider-candidate.test.ps1') -Binary $binary -Sha256 $hash -CurrentSource:$CurrentSource
    }
    # Retain only the tested binary for the dependent same-run CI job.
    # Not a release artifact. Local invocations keep no binary.
    if ($env:GITHUB_ACTIONS -eq 'true') {
        if (-not $env:RUNNER_TEMP -or -not $env:GITHUB_OUTPUT) { throw 'CI artifact context unavailable' }
        $out = Join-Path $env:RUNNER_TEMP 'mdse-addon-test-artifact'
        if (Test-Path -LiteralPath $out) { throw 'Artifact directory already exists' }
        New-Item -ItemType Directory -Path $out | Out-Null
        Copy-Item -LiteralPath $binary -Destination (Join-Path $out 'mdse_directory_spike.node')
        if ((Get-FileHash -LiteralPath (Join-Path $out 'mdse_directory_spike.node') -Algorithm SHA256).Hash.ToLowerInvariant() -cne $hash) { throw 'Artifact copy hash mismatch' }
        Add-Content -LiteralPath $env:GITHUB_OUTPUT -Value "binary_sha256=$hash" -Encoding utf8
    }
} finally {
    # Only the newly created build directory, never the repository or a vault.
    Remove-Item -LiteralPath $root -Recurse -Force
}
