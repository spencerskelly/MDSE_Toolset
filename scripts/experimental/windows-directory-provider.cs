// Synthetic-only Win32 provider experiment. No public arbitrary-path API,
// no vault access, no elevation and no claim of power-loss durability.
using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Text;
using Microsoft.Win32.SafeHandles;

public static class MdseSyntheticDirectoryProvider {
    const uint ReadAttributes = 0x80, GenericWrite = 0x40000000;
    const uint DirectoryAttribute = 0x10, ReparseAttribute = 0x400;
    const uint BackupSemantics = 0x02000000, OpenReparsePoint = 0x00200000;
    const uint WriteThrough = 0x80000000;
    [StructLayout(LayoutKind.Sequential)]
    struct FileIdInfo { public ulong Volume, Low, High; }
    [StructLayout(LayoutKind.Sequential)]
    struct AttributeTagInfo { public uint Attributes, ReparseTag; }
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    static extern SafeFileHandle CreateFileW(string path, uint access, uint share,
        IntPtr security, uint disposition, uint flags, IntPtr template);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    static extern bool CreateDirectoryW(string path, IntPtr security);
    [DllImport("kernel32.dll", SetLastError=true, EntryPoint="GetFileInformationByHandleEx")]
    static extern bool GetId(SafeFileHandle h, int cls, out FileIdInfo info, uint size);
    [DllImport("kernel32.dll", SetLastError=true, EntryPoint="GetFileInformationByHandleEx")]
    static extern bool GetAttributes(SafeFileHandle h, int cls, out AttributeTagInfo info, uint size);
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    static extern uint GetFinalPathNameByHandleW(SafeFileHandle h, StringBuilder path, uint size, uint flags);
    [DllImport("kernel32.dll", SetLastError=true)]
    static extern bool FlushFileBuffers(SafeFileHandle h);

    static void Require(bool ok, string reason) { if (!ok) throw new InvalidOperationException(reason); }
    static Exception Native(string operation) { return new Win32Exception(Marshal.GetLastWin32Error(), operation); }
    static void CheckAncestors(string path) {
        for (DirectoryInfo d = new DirectoryInfo(path); d != null; d = d.Parent) {
            var attrs = File.GetAttributes(d.FullName);
            Require((attrs & FileAttributes.Directory) != 0 &&
                    (attrs & FileAttributes.ReparsePoint) == 0, "unsafe ancestor");
        }
    }
    static SafeFileHandle OpenDirectory(string path, bool write) {
        // Share read/write only: hold the directory against ordinary delete/rename
        // while observing identity and flushing. This is not external-writer CAS.
        var h = CreateFileW(path, ReadAttributes | (write ? GenericWrite : 0u), 3,
            IntPtr.Zero, 3, BackupSemantics | OpenReparsePoint | (write ? WriteThrough : 0u), IntPtr.Zero);
        if (h.IsInvalid) { var e = Native("open directory"); h.Dispose(); throw e; }
        try {
            AttributeTagInfo attr;
            if (!GetAttributes(h, 9, out attr, (uint)Marshal.SizeOf<AttributeTagInfo>()))
                throw Native("attribute query");
            Require((attr.Attributes & DirectoryAttribute) != 0 &&
                    (attr.Attributes & ReparseAttribute) == 0, "not an ordinary directory");
            return h;
        } catch { h.Dispose(); throw; }
    }
    static string FinalPath(SafeFileHandle h) {
        var b = new StringBuilder(32768);
        uint n = GetFinalPathNameByHandleW(h, b, (uint)b.Capacity, 0);
        if (n == 0) throw Native("final path");
        Require(n < b.Capacity, "final path too long");
        string value = b.ToString();
        Require(value.StartsWith(@"\\?\", StringComparison.Ordinal) &&
                !value.StartsWith(@"\\?\UNC\", StringComparison.OrdinalIgnoreCase), "not a local DOS path");
        return value.Substring(4);
    }
    static FileIdInfo Identity(SafeFileHandle h) {
        FileIdInfo id;
        if (!GetId(h, 18, out id, (uint)Marshal.SizeOf<FileIdInfo>())) throw Native("file identity");
        Require(id.Low != 0 || id.High != 0, "invalid file id");
        return id;
    }
    static bool Same(FileIdInfo a, FileIdInfo b) {
        return a.Volume == b.Volume && a.Low == b.Low && a.High == b.High;
    }
    static void CheckPath(SafeFileHandle h, string expected) {
        Require(String.Equals(FinalPath(h), expected, StringComparison.Ordinal), "canonical path mismatch");
    }
    static void CreateExclusive(string p) {
        if (!CreateDirectoryW(p, IntPtr.Zero)) throw Native("exclusive directory creation");
    }

    // Private fixture-bound provider, never a distributable desktop API.
    sealed class Provider {
        readonly string root;
        readonly FileIdInfo boundRoot;
        public Provider(string createdRoot) {
            CheckAncestors(createdRoot);
            using (var h = OpenDirectory(createdRoot, false)) {
                root = FinalPath(h);
                boundRoot = Identity(h);
            }
        }
        public FileIdInfo RootIdentity { get { return boundRoot; } }
        string Resolve(string relative) {
            if (relative == ".") return root;
            // One exact synthetic child only; no absolute, nested, ADS or traversal paths.
            Require(!String.IsNullOrEmpty(relative) && relative.Length <= 40 &&
                    relative.All(c => c >= 'a' && c <= 'z' || c >= 'A' && c <= 'Z' ||
                        c >= '0' && c <= '9' || c == '-'), "invalid relative path");
            Require(Directory.EnumerateFileSystemEntries(root).Any(p =>
                String.Equals(Path.GetFileName(p), relative, StringComparison.Ordinal)), "missing or aliased child");
            return Path.Combine(root, relative);
        }
        SafeFileHandle BoundRoot() {
            CheckAncestors(root);
            var h = OpenDirectory(root, false);
            try {
                CheckPath(h, root);
                Require(Same(Identity(h), boundRoot), "root identity changed");
                return h;
            } catch { h.Dispose(); throw; }
        }
        public FileIdInfo Observe(string relative) {
            using (var parent = BoundRoot()) {
                string p = Resolve(relative);
                using (var h = OpenDirectory(p, false)) {
                    CheckPath(h, p);
                    var id = Identity(h);
                    Require(id.Volume == boundRoot.Volume, "different volume");
                    return id;
                }
            }
        }
        public void Flush(string relative, FileIdInfo expectedRoot, FileIdInfo expected) {
            Require(Same(expectedRoot, boundRoot), "wrong root binding");
            using (var parent = BoundRoot()) {
                string p = Resolve(relative);
                using (var h = OpenDirectory(p, true)) {
                    CheckPath(h, p);
                    var id = Identity(h);
                    Require(id.Volume == boundRoot.Volume && Same(id, expected), "directory identity changed");
                    if (!FlushFileBuffers(h)) throw Native("directory flush");
                    // Reopen while original handles remain held. Do not acknowledge
                    // a successful native flush on a different or unbound object.
                    using (var live = OpenDirectory(Resolve(relative), false)) {
                        CheckPath(live, p);
                        Require(Same(Identity(live), expected) && Same(Identity(h), expected), "post-flush identity changed");
                    }
                    CheckPath(parent, root);
                    Require(Same(Identity(parent), boundRoot), "post-flush root changed");
                }
            }
        }
    }
    static void FlushBound(Provider provider, string relative, FileIdInfo root, FileIdInfo target) {
        Require(provider != null, "provider unavailable");
        provider.Flush(relative, root, target);
    }
    static void Reject(List<string> results, string name, Action action, string reason) {
        try { action(); }
        catch (InvalidOperationException e) {
            Require(e.Message == reason, name + " wrong refusal: " + e.Message);
            results.Add(name + ": refused");
            return;
        }
        throw new Exception(name + " unexpectedly succeeded");
    }
    public static string[] Run() {
        string temp = Path.GetFullPath(Path.GetTempPath());
        CheckAncestors(temp);
        var drive = new DriveInfo(Path.GetPathRoot(temp));
        Require(drive.DriveType == DriveType.Fixed && drive.DriveFormat == "NTFS", "fixed NTFS required");
        string root = Path.Combine(temp, "mdse-provider-" + Guid.NewGuid().ToString("N"));
        string journal = Path.Combine(root, "journal"), other = Path.Combine(root, "other");
        string retained = Path.Combine(root, "retained"), alias = Path.Combine(root, "alias");
        string file = Path.Combine(root, "file");
        var results = new List<string>();
        CreateExclusive(root);
        try {
            CreateExclusive(journal); CreateExclusive(other);
            File.WriteAllText(file, "synthetic");
            var provider = new Provider(root);
            var rootId = provider.RootIdentity;
            var journalId = provider.Observe("journal");
            var otherId = provider.Observe("other");
            Require(!Same(journalId, otherId), "distinct fixture identity required");
            FlushBound(provider, ".", rootId, rootId);
            results.Add("root flush: passed");
            FlushBound(provider, "journal", rootId, journalId);
            results.Add("bound child flush: passed");
            Reject(results, "wrong root", () => FlushBound(provider, "journal", otherId, journalId), "wrong root binding");
            Reject(results, "wrong identity", () => FlushBound(provider, "journal", rootId, otherId), "directory identity changed");
            Reject(results, "missing", () => FlushBound(provider, "missing", rootId, journalId), "missing or aliased child");
            Reject(results, "case alias", () => FlushBound(provider, "Journal", rootId, journalId), "missing or aliased child");
            Reject(results, "traversal", () => FlushBound(provider, "..", rootId, journalId), "invalid relative path");
            Reject(results, "absolute", () => FlushBound(provider, journal, rootId, journalId), "invalid relative path");
            Reject(results, "file instead of directory", () => FlushBound(provider, "file", rootId, journalId), "not an ordinary directory");
            Reject(results, "missing provider", () => FlushBound(null, "journal", rootId, journalId), "provider unavailable");
            // Actual path substitution: original directory remains alive under
            // another name, making its identity distinct from the new directory.
            Directory.Move(journal, retained);
            CreateExclusive(journal);
            Reject(results, "replaced directory", () => FlushBound(provider, "journal", rootId, journalId), "directory identity changed");
            FlushBound(provider, "journal", rootId, provider.Observe("journal"));
            results.Add("fresh binding after explicit re-observation: passed");
            // Both ends of the symlink are disposable, inside the fixture.
            // Failure to create the fixture is a failed test, not a skipped pass.
            Directory.CreateSymbolicLink(alias, other);
            Reject(results, "reparse directory", () => FlushBound(provider, "alias", rootId, otherId), "not an ordinary directory");
            Require(File.ReadAllText(file) == "synthetic", "fixture file changed");
            Require(Directory.Exists(other), "symlink target lost");
            results.Add("source content retained: passed");
            return results.ToArray();
        } finally {
            // Only known synthetic entries, no recursive deletion.
            if (Directory.Exists(alias)) Directory.Delete(alias, false);
            if (File.Exists(file)) File.Delete(file);
            foreach (string d in new[]{journal, retained, other})
                if (Directory.Exists(d)) Directory.Delete(d, false);
            Directory.Delete(root, false);
        }
    }

    // Process-termination experiment. All paths are derived from a random
    // fixture token; no caller-supplied vault path or file content is accepted.
    const string BeforeImage = "synthetic original\n", AfterImage = "synthetic intended\n";
    const string Intent = "{\"before\":\"synthetic original\\n\",\"after\":\"synthetic intended\\n\"}";
    const string Receipt = "{\"state\":\"completed\"}";
    static readonly string[] CrashPhases = { "before-intent", "intent-flushed", "stage-flushed",
        "target-replaced", "target-flushed", "receipt-flushed" };
    static string CrashRoot(string token) {
        Require(token != null && token.Length == 32 && token.All(c => c >= '0' && c <= '9' || c >= 'a' && c <= 'f'),
            "invalid synthetic token");
        string temp = Path.GetFullPath(Path.GetTempPath());
        CheckAncestors(temp);
        var drive = new DriveInfo(Path.GetPathRoot(temp));
        Require(drive.DriveType == DriveType.Fixed && drive.DriveFormat == "NTFS", "fixed NTFS required");
        return Path.Combine(temp, "mdse-provider-crash-" + token);
    }
    static string IdText(FileIdInfo id) {
        return id.Volume.ToString("X16") + id.Low.ToString("X16") + id.High.ToString("X16");
    }
    static void WriteNew(string path, string content) {
        byte[] bytes = new UTF8Encoding(false).GetBytes(content);
        using (var f = new FileStream(path, FileMode.CreateNew, FileAccess.Write, FileShare.None)) {
            f.Write(bytes, 0, bytes.Length);
            f.Flush(true);
        }
    }
    static string ReadExact(string path) {
        var attrs = File.GetAttributes(path);
        Require((attrs & (FileAttributes.Directory | FileAttributes.ReparsePoint)) == 0, "unsafe synthetic file");
        return File.ReadAllText(path, new UTF8Encoding(false, true));
    }
    static void PauseAt(string chosen, string current) {
        if (chosen != current) return;
        Console.WriteLine("MDSE-BOUNDARY:" + current);
        Console.Out.Flush();
        System.Threading.Thread.Sleep(System.Threading.Timeout.Infinite);
        throw new InvalidOperationException("boundary unexpectedly resumed");
    }
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, ExactSpelling=true, SetLastError=true)]
    static extern bool MoveFileExW(string source, string destination, uint flags);

    // Used only by the companion test child process. The parent creates and
    // binds the random fixture; all files and operations are predetermined.
    public static void CrashChild(string token, string phase, string expectedRoot, string expectedJournal) {
        Require(CrashPhases.Contains(phase), "unknown boundary");
        string root = CrashRoot(token), journal = Path.Combine(root, "journal");
        var p = new Provider(root);
        var rootId = p.RootIdentity;
        var journalId = p.Observe("journal");
        Require(IdText(rootId) == expectedRoot && IdText(journalId) == expectedJournal, "fixture binding changed");
        Require(ReadExact(Path.Combine(root, "fixture.txt")) == token, "fixture marker mismatch");
        string target = Path.Combine(journal, "target.txt"), stage = Path.Combine(journal, "stage.txt");
        string intent = Path.Combine(journal, "intent.json"), receipt = Path.Combine(journal, "receipt.json");
        Require(Directory.EnumerateFileSystemEntries(journal).Count() == 1 &&
                ReadExact(target) == BeforeImage, "fixture is not fresh");
        FlushBound(p, "journal", rootId, journalId);
        PauseAt(phase, "before-intent");
        WriteNew(intent, Intent);
        FlushBound(p, "journal", rootId, journalId);
        PauseAt(phase, "intent-flushed");
        WriteNew(stage, AfterImage);
        FlushBound(p, "journal", rootId, journalId);
        PauseAt(phase, "stage-flushed");
        Require(ReadExact(target) == BeforeImage && ReadExact(stage) == AfterImage, "baseline changed");
        // Same-directory, no cross-volume fallback. REPLACE_EXISTING | WRITE_THROUGH.
        if (!MoveFileExW(stage, target, 9)) throw Native("synthetic staged replacement");
        PauseAt(phase, "target-replaced");
        FlushBound(p, "journal", rootId, journalId);
        Require(ReadExact(target) == AfterImage && !File.Exists(stage), "target readback failed");
        PauseAt(phase, "target-flushed");
        WriteNew(receipt, Receipt);
        FlushBound(p, "journal", rootId, journalId);
        PauseAt(phase, "receipt-flushed");
        throw new InvalidOperationException("no termination boundary reached");
    }
    public static string[] RunCrashMatrix(string trustedScript, string pwsh) {
        var results = new List<string>();
        foreach (string phase in CrashPhases) {
            string token = Guid.NewGuid().ToString("N");
            string root = CrashRoot(token), journal = Path.Combine(root, "journal");
            CreateExclusive(root);
            try {
                CreateExclusive(journal);
                WriteNew(Path.Combine(root, "fixture.txt"), token);
                WriteNew(Path.Combine(journal, "target.txt"), BeforeImage);
                var provider = new Provider(root);
                var rootId = provider.RootIdentity;
                var journalId = provider.Observe("journal");
                FlushBound(provider, ".", rootId, rootId);
                FlushBound(provider, "journal", rootId, journalId);
                var start = new System.Diagnostics.ProcessStartInfo(pwsh) {
                    UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true,
                    CreateNoWindow = true
                };
                foreach (string arg in new[]{ "-NoLogo", "-NoProfile", "-NonInteractive", "-File", trustedScript,
                    "-ChildToken", token, "-Phase", phase, "-RootId", IdText(rootId), "-JournalId", IdText(journalId) })
                    start.ArgumentList.Add(arg);
                using (var child = System.Diagnostics.Process.Start(start)) {
                    Require(child != null, "child not started");
                    var stderr = child.StandardError.ReadToEndAsync();
                    try {
                        var line = child.StandardOutput.ReadLineAsync();
                        Require(line.Wait(TimeSpan.FromSeconds(60)), "child boundary timeout");
                        Require(line.Result == "MDSE-BOUNDARY:" + phase,
                            "wrong or missing boundary: " + line.Result + (child.HasExited ? " " + stderr.Result : ""));
                        Require(!child.HasExited, "child exited before termination");
                        child.Kill();
                        Require(child.WaitForExit(10000), "child did not terminate");
                        Require(child.ExitCode != 0, "child unexpectedly completed normally");
                    } finally {
                        if (!child.HasExited) { child.Kill(); child.WaitForExit(); }
                    }
                }
                // Fresh provider observation after the actual process exit.
                var reopened = new Provider(root);
                Require(Same(reopened.RootIdentity, rootId) && Same(reopened.Observe("journal"), journalId),
                    "fixture identity changed after termination");
                int idx = Array.IndexOf(CrashPhases, phase);
                string target = Path.Combine(journal, "target.txt");
                string stage = Path.Combine(journal, "stage.txt"), intent = Path.Combine(journal, "intent.json");
                string receipt = Path.Combine(journal, "receipt.json");
                Require(ReadExact(target) == (idx >= 3 ? AfterImage : BeforeImage), "wrong target after termination");
                Require(File.Exists(intent) == (idx >= 1), "wrong intent presence");
                if (idx >= 1) Require(ReadExact(intent) == Intent, "intent bytes changed");
                Require(File.Exists(stage) == (idx == 2), "wrong stage presence");
                if (idx == 2) Require(ReadExact(stage) == AfterImage, "stage bytes changed");
                Require(File.Exists(receipt) == (idx == 5), "premature or missing receipt");
                if (idx == 5) Require(ReadExact(receipt) == Receipt, "receipt bytes changed");
                int expectedCount = 1 + (idx >= 1 ? 1 : 0) + (idx == 2 ? 1 : 0) + (idx == 5 ? 1 : 0);
                Require(Directory.EnumerateFileSystemEntries(journal).Count() == expectedCount, "unexpected artifact");
                string state = idx == 0 ? "untouched" : idx < 3 ? "held-before" : idx < 5 ? "held-after" : "receipt-and-after-observed";
                results.Add(phase + ": " + state);
            } finally {
                // No recursive removal; unexpected artifacts make the test fail.
                foreach (string name in new[]{"target.txt","stage.txt","intent.json","receipt.json"}) {
                    string path = Path.Combine(journal, name);
                    if (File.Exists(path)) File.Delete(path);
                }
                if (Directory.Exists(journal)) Directory.Delete(journal, false);
                string marker = Path.Combine(root, "fixture.txt");
                if (File.Exists(marker)) File.Delete(marker);
                Directory.Delete(root, false);
            }
        }
        return results.ToArray();
    }

    // Actual Core journal-format fixtures, generated with native directory
    // flushes. The separate Node observer gets no mutation capability.
    const string EvidenceTx = "TX-123-0123456789abcdef";
    const string OverlapTx = "TX-124-1111111111111111";
    const string TargetRel = "Parts/A.md";
    const string EvidenceBefore = "before", EvidenceAfter = "after";
    static string EvidenceMeta(string id) {
        return "{\"id\":\"" + id + "\",\"actor\":\"fixture\",\"context\":\"Synthetic evidence\",\"capability\":\"fixture only\",\"at\":\"2026-12-08T00:00:00Z\"}";
    }
    static string TextPrepared(string id, bool mixed = false) {
        return "{\"meta\":" + EvidenceMeta(id) + ",\"operations\":[{\"path\":\"Parts/A.md\",\"before\":\"before\",\"after\":\"after\"}" +
            (mixed ? ",{\"path\":\"Parts/B.md\",\"before\":\"before\",\"after\":\"after\"}" : "") + "]}";
    }
    static string CompletedReceipt(string target) {
        return "{\"id\":\"" + EvidenceTx + "\",\"state\":\"completed\",\"attempted\":[\"" + target +
            "\"],\"verified\":[\"" + target + "\"],\"conflicts\":[]}";
    }
    static void FlushFixtureDirectory(string path) {
        var p = new Provider(path);
        FlushBound(p, ".", p.RootIdentity, p.RootIdentity);
    }
    static string AddFixtureDir(string parent, string name) {
        string p = Path.Combine(parent, name);
        CreateExclusive(p);
        FlushFixtureDirectory(parent);
        return p;
    }
    public static string[] RunEvidenceMatrix(string observer, string node) {
        var cases = new[]{"missing-receipt-before","missing-receipt-after","missing-intent",
            "corrupt-intent","corrupt-receipt","wrong-receipt-target","mixed-targets",
            "external-edit","invalid-resolution","overlap","corrupt-binary-archive",
            "valid-completion","historical-completion-drift"};
        var results = new List<string>();
        foreach (string scenario in cases) {
            string token = Guid.NewGuid().ToString("N"), root = CrashRoot(token);
            CreateExclusive(root);
            var dirs = new List<string>{root};
            var files = new List<string>();
            try {
                string ops = AddFixtureDir(root, "_ops"); dirs.Add(ops);
                string transactions = AddFixtureDir(ops, "Transactions"); dirs.Add(transactions);
                string tx = AddFixtureDir(transactions, EvidenceTx); dirs.Add(tx);
                string parts = AddFixtureDir(root, "Parts"); dirs.Add(parts);
                Action<string,string> put = (path, value) => {
                    WriteNew(path, value); files.Add(path);
                    FlushFixtureDirectory(Path.GetDirectoryName(path));
                };
                put(Path.Combine(root, "fixture.txt"), token);
                put(Path.Combine(parts, "A.md"), scenario == "missing-receipt-before" || scenario == "mixed-targets"
                    ? EvidenceBefore : scenario == "external-edit" || scenario == "historical-completion-drift"
                    ? "external" : EvidenceAfter);
                if (scenario == "mixed-targets") put(Path.Combine(parts, "B.md"), EvidenceAfter);
                if (scenario == "corrupt-binary-archive") {
                    // Correct hash/size for retained expected image, wrong actual archive.
                    string hash = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(
                        Encoding.UTF8.GetBytes("after"))).ToLowerInvariant();
                    put(Path.Combine(tx, "prepared.json"), "{\"meta\":" + EvidenceMeta(EvidenceTx) +
                        ",\"kind\":\"binary-create-v1\",\"path\":\"Parts/A.md\",\"beforeHash\":null,\"afterHash\":\"" + hash +
                        "\",\"afterSize\":5,\"afterArchive\":\"_ops/Transactions/" + EvidenceTx + "/after.bin\"}");
                    put(Path.Combine(tx, "after.bin"), "wrong");
                    put(Path.Combine(tx, "receipt.json"), CompletedReceipt(TargetRel));
                } else {
                    if (scenario != "missing-intent")
                        put(Path.Combine(tx, "prepared.json"), scenario == "corrupt-intent" ? "{" : TextPrepared(EvidenceTx, scenario == "mixed-targets"));
                    if (scenario == "missing-intent" || scenario == "corrupt-intent" ||
                        scenario == "valid-completion" || scenario == "historical-completion-drift")
                        put(Path.Combine(tx, "receipt.json"), CompletedReceipt(TargetRel));
                    if (scenario == "corrupt-receipt") put(Path.Combine(tx, "receipt.json"), "{");
                    if (scenario == "wrong-receipt-target") put(Path.Combine(tx, "receipt.json"), CompletedReceipt("Parts/B.md"));
                    if (scenario == "invalid-resolution") put(Path.Combine(tx, "resolution.json"), "{\"schema\":1,\"kind\":\"reviewed-terminal-v1\"}");
                    if (scenario == "overlap") {
                        string other = AddFixtureDir(transactions, OverlapTx); dirs.Add(other);
                        put(Path.Combine(other, "prepared.json"), TextPrepared(OverlapTx));
                    }
                }
                var start = new System.Diagnostics.ProcessStartInfo(node) {
                    UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true,
                    CreateNoWindow = true
                };
                foreach (string arg in new[]{"--no-warnings", observer, token, scenario}) start.ArgumentList.Add(arg);
                using (var child = System.Diagnostics.Process.Start(start)) {
                    Require(child != null, "observer not started");
                    var stdout = child.StandardOutput.ReadToEndAsync();
                    var stderr = child.StandardError.ReadToEndAsync();
                    try {
                        Require(child.WaitForExit(60000), "observer timeout");
                        Require(child.ExitCode == 0, "observer failed [" + scenario + "] after [" + String.Join(", ", results) + "]: " + stderr.Result + stdout.Result);
                        Require(stdout.Result.Trim() == "MDSE-EVIDENCE:" + scenario + ":passed",
                            "unexpected observer result: " + stdout.Result);
                        results.Add(scenario + ": passed");
                    } finally {
                        if (!child.HasExited) { child.Kill(); child.WaitForExit(); }
                    }
                }
            } finally {
                foreach (string f in files) if (File.Exists(f)) File.Delete(f);
                for (int i = dirs.Count - 1; i >= 0; --i)
                    if (Directory.Exists(dirs[i])) Directory.Delete(dirs[i], false);
            }
        }
        return results.ToArray();
    }
}
