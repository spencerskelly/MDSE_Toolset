# Synthetic-only Windows API capability probe. No vault arguments, no elevation,
# no volume handles and no production write authorization. Run with pwsh on Windows.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'Windows PowerShell 7+ required' }

Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using Microsoft.Win32.SafeHandles;
using System.Security.Principal;
using System.ComponentModel;
public static class MdseWinCapability {
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    private static extern bool CreateDirectoryW(string path, IntPtr security);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    private static extern SafeFileHandle CreateFileW(string path, uint access, uint share,
        IntPtr security, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", SetLastError=true)]
    private static extern bool FlushFileBuffers(SafeFileHandle handle);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    private static extern bool MoveFileExW(string source, string destination, uint flags);
    [StructLayout(LayoutKind.Sequential)]
    private struct SidAndAttributes {
        public IntPtr Sid;
        public uint Attributes;
    }
    [DllImport("advapi32.dll", SetLastError=true)]
    private static extern bool CreateRestrictedToken(
        SafeAccessTokenHandle existing, uint flags, uint disableCount,
        [In] SidAndAttributes[] disableSids, uint deleteCount, IntPtr deletePrivileges,
        uint restrictCount, IntPtr restrictSids, out SafeAccessTokenHandle restricted);
    public sealed class RestrictedResult {
        public bool TokenCreated { get; set; }
        public bool AdministratorToken { get; set; }
        public bool SameUser { get; set; }
        public int TokenError { get; set; }
        public string Status { get; set; }
        public int[] DirectoryWrite { get; set; }
        public int[] DirectoryReadWriteThrough { get; set; }
        public int[] FileWrite { get; set; }
    }
    // This is a controlled privilege-reduction experiment using the same user,
    // NOT evidence of a separate standard-user login or production qualification.
    public static RestrictedResult ProbeRestricted(string directory, string file) {
        var result = new RestrictedResult { Status = "not-run" };
        var sid = new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null);
        byte[] bytes = new byte[sid.BinaryLength];
        sid.GetBinaryForm(bytes, 0);
        IntPtr mem = Marshal.AllocHGlobal(bytes.Length);
        try {
            Marshal.Copy(bytes, 0, mem, bytes.Length);
            using (WindowsIdentity original = WindowsIdentity.GetCurrent(TokenAccessLevels.MaximumAllowed)) {
                SafeAccessTokenHandle restricted;
                if (!CreateRestrictedToken(original.AccessToken, 1u, 1,
                    new SidAndAttributes[] { new SidAndAttributes { Sid=mem, Attributes=0 } },
                    0, IntPtr.Zero, 0, IntPtr.Zero, out restricted)) {
                    result.TokenError=Marshal.GetLastWin32Error();
                    if (restricted != null) restricted.Dispose();
                    result.Status="token-unavailable";
                    return result;
                }
                using (restricted) {
                    result.TokenCreated=true;
                    WindowsIdentity.RunImpersonated(restricted, () => {
                        using (WindowsIdentity effective = WindowsIdentity.GetCurrent()) {
                            result.AdministratorToken = new WindowsPrincipal(effective)
                                .IsInRole(WindowsBuiltInRole.Administrator);
                            result.SameUser = original.User.Equals(effective.User);
                            if (result.AdministratorToken || !result.SameUser) {
                                result.Status="unexpected-effective-identity";
                                return;
                            }
                            result.DirectoryWrite=OpenAndFlush(directory, 0x40000000u, true, false);
                            result.DirectoryReadWriteThrough=OpenAndFlush(directory, 0xC0000000u, true, true);
                            result.FileWrite=OpenAndFlush(file, 0x40000000u, false, false);
                            result.Status="measured-restricted-token";
                        }
                    });
                }
            }
        } catch (Win32Exception e) {
            result.Status="token-or-impersonation-unavailable";
            result.TokenError=e.NativeErrorCode;
        } finally {
            Marshal.FreeHGlobal(mem);
        }
        return result;
    }
    public static int CreateDirectoryExclusive(string path) {
        return CreateDirectoryW(path, IntPtr.Zero) ? 0 : Marshal.GetLastWin32Error();
    }
    // Results: Win32 open error and Win32 flush error (-1 means not attempted).
    public static int[] OpenAndFlush(string path, uint access, bool directory, bool writeThrough) {
        uint flags = 0x00200000u; // FILE_FLAG_OPEN_REPARSE_POINT
        if (directory) flags |= 0x02000000u; // FILE_FLAG_BACKUP_SEMANTICS
        if (writeThrough) flags |= 0x80000000u; // FILE_FLAG_WRITE_THROUGH
        using (SafeFileHandle h = CreateFileW(path, access, 7, IntPtr.Zero, 3, flags, IntPtr.Zero)) {
            if (h.IsInvalid) return new int[] {Marshal.GetLastWin32Error(), -1};
            return new int[] {0, FlushFileBuffers(h) ? 0 : Marshal.GetLastWin32Error()};
        }
    }
    public static int Move(string source, string destination, bool replace) {
        // MOVEFILE_WRITE_THROUGH, optionally REPLACE_EXISTING. Never COPY_ALLOWED.
        return MoveFileExW(source, destination, replace ? 9u : 8u) ? 0 : Marshal.GetLastWin32Error();
    }
}
'@

function Assert-NoReparse([string]$Path) {
    $item = Get-Item -LiteralPath $Path -Force
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) {
        throw 'Reparse point is not allowed in the synthetic probe'
    }
}
function Write-Exclusive([string]$Path, [string]$Content) {
    $data = [Text.Encoding]::UTF8.GetBytes($Content)
    $s = [IO.FileStream]::new($Path, [IO.FileMode]::CreateNew,
        [IO.FileAccess]::Write, [IO.FileShare]::None)
    try { $s.Write($data, 0, $data.Length); $s.Flush($true) }
    finally { $s.Dispose() }
}
function Assert-Content([string]$Path, [string]$Expected) {
    Assert-NoReparse $Path
    $actual = [Convert]::ToBase64String([IO.File]::ReadAllBytes($Path))
    $expectedBytes = [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($Expected))
    if ($actual -cne $expectedBytes) { throw 'Synthetic file readback differs' }
}
function Measure-Flush([string]$Path, [bool]$Directory, [string]$Phase) {
    Assert-NoReparse $Path
    foreach ($access in @(
        @{ name='read'; mask=[uint32]2147483648 },
        @{ name='write'; mask=[uint32]1073741824 },
        @{ name='read-write'; mask=[uint32]3221225472 }
    )) {
        foreach ($through in @($false, $true)) {
            $r = [MdseWinCapability]::OpenAndFlush($Path, $access.mask, $Directory, $through)
            [pscustomobject]@{
                phase=$Phase; access=$access.name; writeThrough=$through
                openError=$r[0]; flushError=$r[1]
                flushSucceeded=($r[0] -eq 0 -and $r[1] -eq 0)
            }
        }
    }
}

$temp = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$drive = [IO.DriveInfo]::new([IO.Path]::GetPathRoot($temp))
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
$report = [ordered]@{
    schema='mdse-win-capability-probe/1'; syntheticOnly=$true
    authorizesWrite=$false; powerLossQualified=$false; productionQualified=$false
    os=[Environment]::OSVersion.VersionString
    powerShell=$PSVersionTable.PSVersion.ToString()
    node=(& node --version)
    administratorToken=$principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
    filesystem=$drive.DriveFormat; driveType=$drive.DriveType.ToString()
    status='not-run'; directoryFlush=@(); fileFlush=@(); moves=@()
}
if ($drive.DriveType -ne [IO.DriveType]::Fixed -or $drive.DriveFormat -ne 'NTFS') {
    $report.status='unsupported-filesystem'
    $report | ConvertTo-Json -Depth 8
    exit 0 # Capability observation, not qualification.
}
# Ensure temporary directory and its ancestors are ordinary directories.
for ($p = [IO.DirectoryInfo]::new($temp); $null -ne $p; $p = $p.Parent) {
    Assert-NoReparse $p.FullName
}
$root = Join-Path $temp ('mdse-win-capability-' + [Guid]::NewGuid().ToString('N'))
$dir = Join-Path $root 'journal'
$a = Join-Path $dir 'target.txt'
$b = Join-Path $dir 'staged.txt'
$createdRoot = $false
try {
    $err = [MdseWinCapability]::CreateDirectoryExclusive($root)
    if ($err -ne 0) { throw "Exclusive synthetic root creation failed: $err" }
    $createdRoot = $true
    Assert-NoReparse $root
    $report.directoryFlush += @(Measure-Flush $root $true 'new-root')
    $err = [MdseWinCapability]::CreateDirectoryExclusive($dir)
    if ($err -ne 0) { throw "Exclusive synthetic journal creation failed: $err" }
    Assert-NoReparse $dir
    $report.directoryFlush += @(Measure-Flush $root $true 'after-child-create')
    Write-Exclusive $a 'original'
    Assert-Content $a 'original'
    $report.fileFlush += @(Measure-Flush $a $false 'original-file')
    $report.directoryFlush += @(Measure-Flush $dir $true 'after-file-create')
    # Same synthetic objects and user, with Administrators SID deny-only
    # and maximum privileges disabled. Do not change process elevation or ACLs.
    $report.restrictedToken = [MdseWinCapability]::ProbeRestricted($dir,$a)
    if ($report.restrictedToken.Status -eq 'unexpected-effective-identity') {
        throw 'Restricted token did not produce the expected non-admin effective identity'
    }
    Assert-Content $a 'original'
    $exclusiveRefused = $false
    try { Write-Exclusive $a 'must-not-overwrite' }
    catch [IO.IOException] {
        $code = $_.Exception.HResult -band 0xffff
        if ($code -notin @(80,183)) { throw }
        $exclusiveRefused = $true
    }
    if (-not $exclusiveRefused) { throw 'Exclusive create unexpectedly succeeded' }
    Assert-Content $a 'original'
    $report.exclusiveCreateRefused = $exclusiveRefused
    Write-Exclusive $b 'intended'
    $err = [MdseWinCapability]::Move($b, $a, $false)
    $report.moves += @{ phase='occupied-no-replace'; error=$err }
    if ($err -notin @(80,183)) { throw "Expected destination-exists refusal, got $err" }
    Assert-Content $a 'original'; Assert-Content $b 'intended'
    # Deny delete sharing on the target: the replacement must not remove it.
    $lock = [IO.FileStream]::new($a,[IO.FileMode]::Open,[IO.FileAccess]::Read,[IO.FileShare]::Read)
    try { $err = [MdseWinCapability]::Move($b, $a, $true) }
    finally { $lock.Dispose() }
    $report.moves += @{ phase='locked-target'; error=$err }
    if ($err -notin @(5,32,33)) { throw "Expected locked-target refusal, got $err" }
    Assert-Content $a 'original'; Assert-Content $b 'intended'
    $err = [MdseWinCapability]::Move($b, $a, $true)
    $report.moves += @{ phase='replace-write-through'; error=$err }
    if ($err -eq 0) {
        Assert-Content $a 'intended'
        if ([IO.File]::Exists($b)) { throw 'Stage remains after reported successful move' }
        $report.fileFlush += @(Measure-Flush $a $false 'replaced-file')
        $report.directoryFlush += @(Measure-Flush $dir $true 'after-replacement')
        $report.status='replacement-readback-verified'
    } else {
        Assert-Content $a 'original'; Assert-Content $b 'intended'
        $report.status='replacement-refused-original-preserved'
    }
} catch {
    $report.status='probe-error'
    $report.error=$_.Exception.Message
    throw
} finally {
    try {
        if ($createdRoot) {
            Assert-NoReparse $root
            if ([IO.Directory]::Exists($dir)) {
                Assert-NoReparse $dir
                foreach ($f in @($a,$b)) {
                    if ([IO.File]::Exists($f)) { Assert-NoReparse $f; [IO.File]::Delete($f) }
                }
                # No recursive deletion. Unexpected entries cause a visible error.
                [IO.Directory]::Delete($dir,$false)
            }
            [IO.Directory]::Delete($root,$false)
        }
    } finally {
        $report | ConvertTo-Json -Depth 8
    }
}
