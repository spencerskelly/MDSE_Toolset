// Build/load spike only. No caller-selected paths, vault writes or production API.
#include <node_api.h>
#include <windows.h>
#include <objbase.h>
#include <filesystem>
#include <string>
#include <cwchar>
#include <cstring>
#include <stdexcept>
#include <vector>
#include <memory>
#include <map>

namespace {
constexpr uint32_t kContract = 1;
void require(bool ok, const char* message) {
    if (!ok) throw std::runtime_error(message);
}
void win(bool ok, const char* operation) {
    if (!ok) { DWORD error = GetLastError(); throw std::runtime_error(std::string(operation)+" Win32="+std::to_string(error)); }
}
struct Handle {
    HANDLE h;
    explicit Handle(HANDLE value) : h(value) {}
    ~Handle() { if (h != INVALID_HANDLE_VALUE) CloseHandle(h); }
    Handle(const Handle&) = delete;
};
void ordinaryAncestors(std::filesystem::path p) {
    for (;;) {
        DWORD a = GetFileAttributesW(p.c_str());
        win(a != INVALID_FILE_ATTRIBUTES, "ancestor attributes");
        require((a & FILE_ATTRIBUTE_DIRECTORY) && !(a & FILE_ATTRIBUTE_REPARSE_POINT), "unsafe temporary ancestor");
        auto parent = p.parent_path();
        if (parent.empty() || parent == p) break;
        p = parent;
    }
}
std::wstring finalPath(HANDLE h) {
    wchar_t buf[32768];
    DWORD n = GetFinalPathNameByHandleW(h, buf, 32768, FILE_NAME_NORMALIZED | VOLUME_NAME_DOS);
    win(n != 0, "final path");
    require(n < 32768, "path overflow");
    return std::wstring(buf,n);
}
FILE_ID_INFO identity(HANDLE h) {
    FILE_ATTRIBUTE_TAG_INFO attrs{};
    win(GetFileInformationByHandleEx(h, FileAttributeTagInfo, &attrs, sizeof(attrs)) != 0, "attributes");
    require((attrs.FileAttributes & FILE_ATTRIBUTE_DIRECTORY) &&
        !(attrs.FileAttributes & FILE_ATTRIBUTE_REPARSE_POINT), "unsafe directory");
    FILE_ID_INFO id{};
    win(GetFileInformationByHandleEx(h, FileIdInfo, &id, sizeof(id)) != 0, "file id");
    bool nonzero = false;
    for (auto b : id.FileId.Identifier) nonzero = nonzero || b != 0;
    require(nonzero, "invalid file id");
    return id;
}
bool same(const FILE_ID_INFO& a,const FILE_ID_INFO& b) {
    return a.VolumeSerialNumber == b.VolumeSerialNumber &&
        memcmp(a.FileId.Identifier,b.FileId.Identifier,16)==0;
}
HANDLE openDir(const std::wstring& p,bool write) {
    auto h=CreateFileW(p.c_str(), FILE_READ_ATTRIBUTES | (write?GENERIC_WRITE:0),
        FILE_SHARE_READ|FILE_SHARE_WRITE,nullptr,OPEN_EXISTING,
        FILE_FLAG_BACKUP_SEMANTICS|FILE_FLAG_OPEN_REPARSE_POINT|(write?FILE_FLAG_WRITE_THROUGH:0),nullptr);
    win(h!=INVALID_HANDLE_VALUE,"directory open");
    return h;
}
void selfTest() {
    wchar_t temp[32768],vol[32768],format[32];
    DWORD n=GetTempPathW(32768,temp);
    win(n!=0,"temp path");
    require(n<32768,"temp path overflow");
    std::filesystem::path base(temp);
    ordinaryAncestors(base);
    win(GetVolumePathNameW(temp,vol,32768)!=0,"volume path");
    require(GetDriveTypeW(vol)==DRIVE_FIXED,"fixed volume required");
    win(GetVolumeInformationW(vol,nullptr,0,nullptr,nullptr,nullptr,format,32)!=0,"filesystem");
    require(wcscmp(format,L"NTFS")==0,"NTFS required");
    GUID id{};
    require(SUCCEEDED(CoCreateGuid(&id)),"GUID creation");
    wchar_t guid[40];
    require(StringFromGUID2(id,guid,40)>0,"GUID format");
    std::wstring root=(base / (std::wstring(L"mdse-addon-spike-")+guid)).wstring();
    win(CreateDirectoryW(root.c_str(),nullptr)!=0,"exclusive fixture create");
    try {
        Handle original(openDir(root,false));
        auto expected=identity(original.h);
        auto expectedPath=finalPath(original.h);
        Handle writer(openDir(root,true));
        require(same(identity(writer.h),expected)&&finalPath(writer.h)==expectedPath,"before identity mismatch");
        win(FlushFileBuffers(writer.h)!=0,"native directory flush");
        Handle live(openDir(root,false));
        require(same(identity(live.h),expected)&&same(identity(writer.h),expected)&&
            finalPath(live.h)==expectedPath&&finalPath(writer.h)==expectedPath,"after identity mismatch");
    } catch (...) {
        // Remove only the empty directory exclusively created by this call.
        if (!RemoveDirectoryW(root.c_str())) throw std::runtime_error("fixture cleanup failed after probe failure");
        throw;
    }
    win(RemoveDirectoryW(root.c_str())!=0,"fixture cleanup");
}

// Fixture-bound port of the C# reference. No path-taking JS interface.
// Root containment is intentionally limited to one exact synthetic child.
class BoundDirectory {
    std::wstring root, canonical;
    FILE_ID_INFO rootId{};
    std::wstring resolve(const std::wstring& relative) const {
        if(relative==L".") return root;
        require(!relative.empty()&&relative.size()<=40,"invalid relative path");
        for(wchar_t c:relative)
            require((c>=L'a'&&c<=L'z')||(c>=L'A'&&c<=L'Z')||(c>=L'0'&&c<=L'9')||c==L'-',"invalid relative path");
        for(const auto& entry:std::filesystem::directory_iterator(root))
            if(entry.path().filename().wstring()==relative) return (std::filesystem::path(root)/relative).wstring();
        throw std::runtime_error("missing or aliased child");
    }
    std::wstring expectedPath(const std::wstring& relative) const {
        return relative==L"."?canonical:canonical+L"\\"+relative;
    }
    void checkRoot(HANDLE h) const {
        require(finalPath(h)==canonical&&same(identity(h),rootId),"root identity changed");
    }
    FILE_ID_INFO checkChild(HANDLE h,const std::wstring& relative) const {
        auto id=identity(h);
        require(finalPath(h)==expectedPath(relative),"canonical path mismatch");
        require(id.VolumeSerialNumber==rootId.VolumeSerialNumber,"different volume");
        return id;
    }
public:
    explicit BoundDirectory(const std::wstring& createdRoot):root(createdRoot) {
        ordinaryAncestors(root);
        Handle h(openDir(root,false));
        canonical=finalPath(h.h);
        require(canonical.rfind(L"\\\\?\\",0)==0&&canonical.rfind(L"\\\\?\\UNC\\",0)!=0,"not a local DOS path");
        rootId=identity(h.h);
    }
    FILE_ID_INFO binding() const {return rootId;}
    FILE_ID_INFO observe(const std::wstring& relative) const {
        ordinaryAncestors(root);
        Handle parent(openDir(root,false));
        checkRoot(parent.h);
        Handle target(openDir(resolve(relative),false));
        return checkChild(target.h,relative);
    }
    void flush(const std::wstring& relative,const FILE_ID_INFO& expectedRoot,const FILE_ID_INFO& expected) const {
        require(same(rootId,expectedRoot),"wrong root binding");
        ordinaryAncestors(root);
        Handle parent(openDir(root,false));
        checkRoot(parent.h);
        Handle target(openDir(resolve(relative),true));
        require(same(checkChild(target.h,relative),expected),"directory identity changed");
        win(FlushFileBuffers(target.h)!=0,"native directory flush");
        Handle live(openDir(resolve(relative),false));
        require(same(checkChild(live.h,relative),expected)&&same(checkChild(target.h,relative),expected),
            "post-flush identity changed");
        checkRoot(parent.h);
    }
};
void flushBound(const BoundDirectory* provider,const std::wstring& path,const FILE_ID_INFO& root,const FILE_ID_INFO& target) {
    require(provider!=nullptr,"provider unavailable");
    provider->flush(path,root,target);
}
template<class F> void reject(std::vector<std::string>& cases,const char* name,const char* reason,F call) {
    try {call();}
    catch(const std::exception& e) {
        if(std::string(e.what())!=reason) throw std::runtime_error(std::string(name)+" unexpected refusal: "+e.what());
        cases.emplace_back(std::string(name)+": refused");return;
    }
    throw std::runtime_error(std::string(name)+" unexpectedly succeeded");
}
std::wstring newFixtureRoot() {
    wchar_t temp[32768],vol[32768],format[32],guid[40];
    DWORD n=GetTempPathW(32768,temp);
    win(n!=0,"temp path");require(n<32768,"temp path overflow");
    ordinaryAncestors(std::filesystem::path(temp));
    win(GetVolumePathNameW(temp,vol,32768)!=0,"volume path");
    require(GetDriveTypeW(vol)==DRIVE_FIXED,"fixed volume required");
    win(GetVolumeInformationW(vol,nullptr,0,nullptr,nullptr,nullptr,format,32)!=0,"filesystem");
    require(wcscmp(format,L"NTFS")==0,"NTFS required");
    GUID id{};require(SUCCEEDED(CoCreateGuid(&id)),"GUID creation");
    require(StringFromGUID2(id,guid,40)>0,"GUID format");
    auto root=(std::filesystem::path(temp)/(std::wstring(L"mdse-addon-identity-")+guid)).wstring();
    win(CreateDirectoryW(root.c_str(),nullptr)!=0,"exclusive fixture create");
    return root;
}
void fixtureFile(const std::wstring& path) {
    Handle h(CreateFileW(path.c_str(),GENERIC_WRITE,0,nullptr,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,nullptr));
    win(h.h!=INVALID_HANDLE_VALUE,"exclusive fixture file");
    const char bytes[]="synthetic";DWORD written=0;
    win(WriteFile(h.h,bytes,9,&written,nullptr)!=0,"fixture write");require(written==9,"short fixture write");
    win(FlushFileBuffers(h.h)!=0,"fixture file flush");
}
void checkFixtureFile(const std::wstring& path) {
    Handle h(CreateFileW(path.c_str(),GENERIC_READ,FILE_SHARE_READ,nullptr,OPEN_EXISTING,FILE_FLAG_OPEN_REPARSE_POINT,nullptr));
    win(h.h!=INVALID_HANDLE_VALUE,"fixture read");
    char bytes[16]{};DWORD read=0;win(ReadFile(h.h,bytes,16,&read,nullptr)!=0,"fixture read");
    require(read==9&&memcmp(bytes,"synthetic",9)==0,"fixture content changed");
}
std::vector<std::string> runIdentityMatrix() {
    std::wstring root=newFixtureRoot(),journal=root+L"\\journal",other=root+L"\\other",
        retained=root+L"\\retained",alias=root+L"\\alias",file=root+L"\\file";
    std::vector<std::string> cases;
    // Track only entries created by this test. Never recursively delete.
    bool j=false,o=false,r=false,a=false,f=false;
    auto cleanup=[&](){
        if(a)win(RemoveDirectoryW(alias.c_str())!=0,"alias cleanup");
        if(f)win(DeleteFileW(file.c_str())!=0,"file cleanup");
        if(j)win(RemoveDirectoryW(journal.c_str())!=0,"journal cleanup");
        if(r)win(RemoveDirectoryW(retained.c_str())!=0,"retained cleanup");
        if(o)win(RemoveDirectoryW(other.c_str())!=0,"other cleanup");
        win(RemoveDirectoryW(root.c_str())!=0,"root cleanup");
    };
    try {
        win(CreateDirectoryW(journal.c_str(),nullptr)!=0,"journal create");j=true;
        win(CreateDirectoryW(other.c_str(),nullptr)!=0,"other create");o=true;
        fixtureFile(file);f=true;
        BoundDirectory provider(root);
        auto rootId=provider.binding(),journalId=provider.observe(L"journal"),otherId=provider.observe(L"other");
        require(!same(journalId,otherId),"distinct fixture identities required");
        flushBound(&provider,L".",rootId,rootId);cases.emplace_back("root flush: passed");
        flushBound(&provider,L"journal",rootId,journalId);cases.emplace_back("bound child flush: passed");
        reject(cases,"wrong root","wrong root binding",[&](){flushBound(&provider,L"journal",otherId,journalId);});
        reject(cases,"wrong identity","directory identity changed",[&](){flushBound(&provider,L"journal",rootId,otherId);});
        reject(cases,"missing","missing or aliased child",[&](){flushBound(&provider,L"missing",rootId,journalId);});
        reject(cases,"case alias","missing or aliased child",[&](){flushBound(&provider,L"Journal",rootId,journalId);});
        reject(cases,"traversal","invalid relative path",[&](){flushBound(&provider,L"..",rootId,journalId);});
        reject(cases,"absolute","invalid relative path",[&](){flushBound(&provider,journal,rootId,journalId);});
        reject(cases,"file instead of directory","unsafe directory",[&](){flushBound(&provider,L"file",rootId,journalId);});
        reject(cases,"missing provider","provider unavailable",[&](){flushBound(nullptr,L"journal",rootId,journalId);});
        win(MoveFileExW(journal.c_str(),retained.c_str(),0)!=0,"retain original directory");j=false;r=true;
        win(CreateDirectoryW(journal.c_str(),nullptr)!=0,"replacement fixture create");j=true;
        reject(cases,"replaced directory","directory identity changed",[&](){flushBound(&provider,L"journal",rootId,journalId);});
        flushBound(&provider,L"journal",rootId,provider.observe(L"journal"));
        cases.emplace_back("fresh binding after explicit re-observation: passed");
        // Requires the CI identity to be permitted to create a directory symlink.
        // This is not an administrator requirement for the flush provider.
        win(CreateSymbolicLinkW(alias.c_str(),other.c_str(),SYMBOLIC_LINK_FLAG_DIRECTORY|SYMBOLIC_LINK_FLAG_ALLOW_UNPRIVILEGED_CREATE)!=0,"reparse fixture create");a=true;
        reject(cases,"reparse directory","unsafe directory",[&](){flushBound(&provider,L"alias",rootId,otherId);});
        checkFixtureFile(file);
        require(same(provider.observe(L"other"),otherId),"symlink target changed");
        cases.emplace_back("source content retained: passed");
    } catch(...) {cleanup();throw;}
    cleanup();return cases;
}


// Synthetic transaction worker. The only input is a fixed boundary index.
// Every path and all source/intent/receipt bytes are constructed here.
void writeNewBytes(const std::wstring& path,const std::string& bytes) {
    Handle h(CreateFileW(path.c_str(),GENERIC_WRITE,0,nullptr,CREATE_NEW,FILE_ATTRIBUTE_NORMAL,nullptr));
    win(h.h!=INVALID_HANDLE_VALUE,"exclusive fixture file create");
    DWORD written=0;win(WriteFile(h.h,bytes.data(),static_cast<DWORD>(bytes.size()),&written,nullptr)!=0,"fixture write");
    require(written==bytes.size(),"short fixture write");
    win(FlushFileBuffers(h.h)!=0,"fixture file flush");
}
std::string readFixtureBytes(const std::wstring& path) {
    Handle h(CreateFileW(path.c_str(),GENERIC_READ,FILE_SHARE_READ,nullptr,OPEN_EXISTING,FILE_FLAG_OPEN_REPARSE_POINT,nullptr));
    win(h.h!=INVALID_HANDLE_VALUE,"fixture file open");
    FILE_ATTRIBUTE_TAG_INFO a{};
    win(GetFileInformationByHandleEx(h.h,FileAttributeTagInfo,&a,sizeof(a))!=0,"fixture file attributes");
    require(!(a.FileAttributes&(FILE_ATTRIBUTE_DIRECTORY|FILE_ATTRIBUTE_REPARSE_POINT)),"unsafe fixture file");
    char data[4096]{};DWORD count=0;
    win(ReadFile(h.h,data,sizeof(data),&count,nullptr)!=0,"fixture file read");
    require(count<sizeof(data),"fixture file exceeds bound");
    return std::string(data,count);
}
std::wstring createChildDir(const std::wstring& parent,const std::wstring& name,const BoundDirectory& binding) {
    auto child=(std::filesystem::path(parent)/name).wstring();
    win(CreateDirectoryW(child.c_str(),nullptr)!=0,"exclusive fixture directory create");
    binding.flush(L".",binding.binding(),binding.binding());
    return child;
}
std::wstring crashFixture(unsigned phase) {
    require(phase<6,"invalid crash boundary");
    const std::string before="before",after="after";
    const std::string intent=R"({"meta":{"id":"TX-123-0123456789abcdef","actor":"fixture","context":"Synthetic native interruption","capability":"fixture only","at":"2026-12-08T00:00:00Z"},"operations":[{"path":"Parts/A.md","before":"before","after":"after"}]})";
    const std::string receipt=R"({"id":"TX-123-0123456789abcdef","state":"completed","attempted":["Parts/A.md"],"verified":["Parts/A.md"],"conflicts":[]})";
    auto root=newFixtureRoot();
    // Failed fixtures are retained in the disposable CI temp area for diagnosis.
    BoundDirectory rootBinding(root);
    auto ops=createChildDir(root,L"_ops",rootBinding);
    BoundDirectory opsBinding(ops);
    auto transactions=createChildDir(ops,L"Transactions",opsBinding);
    BoundDirectory transactionBinding(transactions);
    auto parts=createChildDir(root,L"Parts",rootBinding);
    BoundDirectory partsBinding(parts);
    auto target=parts+L"\\A.md",stage=parts+L"\\stage.tmp";
    writeNewBytes(target,before);
    partsBinding.flush(L".",partsBinding.binding(),partsBinding.binding());
    require(readFixtureBytes(target)==before,"initial fixture readback");
    if(phase==0)return root;
    auto tx=createChildDir(transactions,L"TX-123-0123456789abcdef",transactionBinding);
    BoundDirectory txBinding(tx);
    writeNewBytes(tx+L"\\prepared.json",intent);
    txBinding.flush(L".",txBinding.binding(),txBinding.binding());
    require(readFixtureBytes(tx+L"\\prepared.json")==intent,"intent readback");
    if(phase==1)return root;
    writeNewBytes(stage,after);
    partsBinding.flush(L".",partsBinding.binding(),partsBinding.binding());
    require(readFixtureBytes(stage)==after&&readFixtureBytes(target)==before,"stage or baseline mismatch");
    if(phase==2)return root;
    win(MoveFileExW(stage.c_str(),target.c_str(),MOVEFILE_REPLACE_EXISTING|MOVEFILE_WRITE_THROUGH)!=0,"synthetic replacement");
    if(phase==3)return root;
    partsBinding.flush(L".",partsBinding.binding(),partsBinding.binding());
    require(readFixtureBytes(target)==after,"target readback");
    if(phase==4)return root;
    writeNewBytes(tx+L"\\receipt.json",receipt);
    txBinding.flush(L".",txBinding.binding(),txBinding.binding());
    require(readFixtureBytes(tx+L"\\receipt.json")==receipt,"receipt readback");
    return root;
}


// Test-only host-owned binding: one native-created root per process and
// fixed Core journal directories. No caller-selected root or arbitrary path.
// New directories are registered explicitly after exclusive creation; an
// existing registration can never be silently rebound.
class CoreFixtureBinding {
    std::wstring root, canonical;
    std::map<std::wstring,FILE_ID_INFO> bindings;
    using Held=std::vector<std::unique_ptr<Handle>>;
    static std::vector<std::wstring> chain(const std::wstring& relative) {
        if(relative==L".")return {L"."};
        // Bounded Git fixture only: the root is still exclusively created natively.
        if(relative==L".git")return {L".",L".git"};
        if(relative==L".git/mdse-private-stage")return {L".",L".git",relative};
        for(const auto* id:{L"000001",L"000002",L"000003",L"000004",L"000005",L"000006"}){
            const auto allowed=std::wstring(L".git/mdse-private-stage/private-stage-")+id;
            if(relative==allowed)return {L".",L".git",L".git/mdse-private-stage",relative};
        }
        if(relative==L".mdse")return {L".",L".mdse"};
        if(relative==L"_ops")return {L".",L"_ops"};
        if(relative==L"_ops/Transactions")return {L".",L"_ops",L"_ops/Transactions"};
        if(relative==L"_ops/Transactions/TX-123-0123456789abcdef"||
           relative==L"_ops/Transactions/TX-124-1111111111111111")
            return {L".",L"_ops",L"_ops/Transactions",relative};
        throw std::runtime_error("unsupported synthetic directory");
    }
    std::wstring diskPath(const std::wstring& relative) const {
        if(relative==L".")return root;
        auto suffix=relative;for(auto& c:suffix)if(c==L'/')c=L'\\';
        return root+L"\\"+suffix;
    }
    std::wstring expectedPath(const std::wstring& relative)const {
        if(relative==L".")return canonical;
        auto suffix=relative;for(auto& c:suffix)if(c==L'/')c=L'\\';
        return canonical+L"\\"+suffix;
    }
    FILE_ID_INFO check(HANDLE h,const std::wstring& relative)const {
        auto observed=identity(h);
        require(finalPath(h)==expectedPath(relative),"synthetic canonical path changed");
        require(observed.VolumeSerialNumber==bindings.at(L".").VolumeSerialNumber,"synthetic volume changed");
        return observed;
    }
    Held hold(const std::vector<std::wstring>& paths,bool writeLast)const {
        ordinaryAncestors(root);
        Held handles;
        for(size_t i=0;i<paths.size();++i){
            const auto& p=paths[i];
            auto expected=bindings.find(p);
            require(expected!=bindings.end(),"directory not registered");
            auto h=std::make_unique<Handle>(openDir(diskPath(p),writeLast&&i+1==paths.size()));
            require(same(check(h->h,p),expected->second),"synthetic directory identity changed");
            handles.push_back(std::move(h));
        }
        return handles;
    }
public:
    CoreFixtureBinding():root(newFixtureRoot()){
        Handle h(openDir(root,false));
        canonical=finalPath(h.h);
        require(canonical.rfind(L"\\\\?\\",0)==0&&canonical.rfind(L"\\\\?\\UNC\\",0)!=0,"not a local DOS path");
        bindings.emplace(L".",identity(h.h));
    }
    const std::wstring& location()const{return root;}
    void registerNew(const std::wstring& relative){
        auto paths=chain(relative);
        require(relative!=L"."&&bindings.count(relative)==0,"directory already registered");
        paths.pop_back();
        auto parents=hold(paths,false);
        Handle child(openDir(diskPath(relative),false));
        auto id=check(child.h,relative);
        bindings.emplace(relative,id);
    }
    void flush(const std::wstring& relative){
        auto paths=chain(relative);
        auto handles=hold(paths,true);
        win(FlushFileBuffers(handles.back()->h)!=0,"native Core directory flush");
        auto live=hold(paths,false);
        for(size_t i=0;i<paths.size();++i)
            require(same(check(handles[i]->h,paths[i]),bindings.at(paths[i]))&&
                    same(check(live[i]->h,paths[i]),bindings.at(paths[i])),"post-flush identity changed");
    }
};
// CI runs this experiment in a dedicated, single Node process; no worker API.
std::unique_ptr<CoreFixtureBinding> coreFixture;

void checked(napi_status s) { require(s==napi_ok,"Node-API operation failed"); }
void noArgs(napi_env env,napi_callback_info info) {
    size_t count=1; napi_value argv[1];
    checked(napi_get_cb_info(env,info,&count,argv,nullptr,nullptr));
    require(count==0,"no arguments accepted");
}
void setBool(napi_env env,napi_value o,const char* key,bool b) {
    napi_value value; checked(napi_get_boolean(env,b,&value)); checked(napi_set_named_property(env,o,key,value));
}
void setNumber(napi_env env,napi_value o,const char* key,uint32_t n) {
    napi_value value; checked(napi_create_uint32(env,n,&value)); checked(napi_set_named_property(env,o,key,value));
}
void setString(napi_env env,napi_value o,const char* key,const char* s) {
    napi_value value; checked(napi_create_string_utf8(env,s,NAPI_AUTO_LENGTH,&value)); checked(napi_set_named_property(env,o,key,value));
}
napi_value info(napi_env env,napi_callback_info cb) {
    try {
        noArgs(env,cb);
        napi_value o; checked(napi_create_object(env,&o));
        uint32_t runtime; checked(napi_get_version(env,&runtime));
        setNumber(env,o,"contractVersion",kContract);
        setNumber(env,o,"minimumNapi",NAPI_VERSION); setNumber(env,o,"runtimeNapi",runtime);
        setString(env,o,"platform","win32");
#if defined(_M_X64)
        setString(env,o,"arch","x64");
#elif defined(_M_ARM64)
        setString(env,o,"arch","arm64");
#else
        setString(env,o,"arch","unsupported");
#endif
        setBool(env,o,"syntheticOnly",true); setBool(env,o,"authorizesWrite",false);
        return o;
    } catch (const std::exception& e) { napi_throw_error(env,nullptr,e.what()); return nullptr; }
}
napi_value probe(napi_env env,napi_callback_info cb) {
    try {
        noArgs(env,cb); selfTest();
        napi_value o; checked(napi_create_object(env,&o));
        setBool(env,o,"flushSucceeded",true); setBool(env,o,"identityMatched",true);
        setBool(env,o,"cleanupSucceeded",true); setBool(env,o,"syntheticOnly",true);
        setBool(env,o,"productionQualified",false); setBool(env,o,"powerLossQualified",false);
        return o;
    } catch (const std::exception& e) { napi_throw_error(env,nullptr,e.what()); return nullptr; }
}
napi_value identityMatrix(napi_env env,napi_callback_info cb) {
    try {
        noArgs(env,cb);
        auto cases=runIdentityMatrix();
        napi_value result;checked(napi_create_array_with_length(env,cases.size(),&result));
        for(uint32_t i=0;i<cases.size();i++) {
            napi_value value;checked(napi_create_string_utf8(env,cases[i].c_str(),NAPI_AUTO_LENGTH,&value));
            checked(napi_set_element(env,result,i,value));
        }
        return result;
    } catch(const std::exception& e) {napi_throw_error(env,nullptr,e.what());return nullptr;}
}
napi_value crashBoundary(napi_env env,napi_callback_info cb) {
    try {
        size_t count=2;napi_value argv[2];
        checked(napi_get_cb_info(env,cb,&count,argv,nullptr,nullptr));
        require(count==1,"one boundary index required");
        napi_valuetype type;checked(napi_typeof(env,argv[0],&type));
        require(type==napi_number,"invalid crash boundary");
        double number;checked(napi_get_value_double(env,argv[0],&number));
        require(number>=0&&number<6&&number==static_cast<unsigned>(number),"invalid crash boundary");
        auto root=crashFixture(static_cast<unsigned>(number));
        napi_value result;checked(napi_create_string_utf16(env,reinterpret_cast<const char16_t*>(root.c_str()),root.size(),&result));
        return result;
    } catch(const std::exception& e){napi_throw_error(env,nullptr,e.what());return nullptr;}
}
std::wstring relativeArgument(napi_env env,napi_callback_info cb){
    size_t count=2;napi_value argv[2];
    checked(napi_get_cb_info(env,cb,&count,argv,nullptr,nullptr));
    require(count==1,"one relative directory required");
    napi_valuetype type;checked(napi_typeof(env,argv[0],&type));
    require(type==napi_string,"relative directory must be a string");
    size_t n=0;checked(napi_get_value_string_utf16(env,argv[0],nullptr,0,&n));
    require(n>0&&n<=100,"invalid relative directory length");
    std::vector<char16_t> buffer(n+1);
    checked(napi_get_value_string_utf16(env,argv[0],buffer.data(),buffer.size(),&n));
    return std::wstring(buffer.begin(),buffer.begin()+n);
}
napi_value createCoreFixture(napi_env env,napi_callback_info cb){
    try{
        noArgs(env,cb);require(!coreFixture,"fixture already created");
        coreFixture=std::make_unique<CoreFixtureBinding>();
        const auto& root=coreFixture->location();
        napi_value result;checked(napi_create_string_utf16(env,reinterpret_cast<const char16_t*>(root.c_str()),root.size(),&result));
        return result;
    }catch(const std::exception& e){napi_throw_error(env,nullptr,e.what());return nullptr;}
}
napi_value registerCoreDirectory(napi_env env,napi_callback_info cb){
    try{
        require(coreFixture!=nullptr,"fixture unavailable");
        coreFixture->registerNew(relativeArgument(env,cb));
        napi_value result;checked(napi_get_undefined(env,&result));return result;
    }catch(const std::exception& e){napi_throw_error(env,nullptr,e.what());return nullptr;}
}
napi_value flushCoreDirectory(napi_env env,napi_callback_info cb){
    try{
        require(coreFixture!=nullptr,"fixture unavailable");
        coreFixture->flush(relativeArgument(env,cb));
        napi_value result;checked(napi_get_undefined(env,&result));return result;
    }catch(const std::exception& e){napi_throw_error(env,nullptr,e.what());return nullptr;}
}
napi_value init(napi_env env,napi_value exports) {
    napi_property_descriptor methods[]={
        {"info",nullptr,info,nullptr,nullptr,nullptr,napi_default,nullptr},
        {"probe",nullptr,probe,nullptr,nullptr,nullptr,napi_default,nullptr},
        {"identityMatrix",nullptr,identityMatrix,nullptr,nullptr,nullptr,napi_default,nullptr},
        {"crashBoundary",nullptr,crashBoundary,nullptr,nullptr,nullptr,napi_default,nullptr},
        {"createCoreFixture",nullptr,createCoreFixture,nullptr,nullptr,nullptr,napi_default,nullptr},
        {"registerCoreDirectory",nullptr,registerCoreDirectory,nullptr,nullptr,nullptr,napi_default,nullptr},
        {"flushCoreDirectory",nullptr,flushCoreDirectory,nullptr,nullptr,nullptr,napi_default,nullptr}
    };
    if (napi_define_properties(env,exports,7,methods)!=napi_ok) {
        napi_throw_error(env,nullptr,"addon initialization failed"); return nullptr;
    }
    return exports;
}
}
NAPI_MODULE(NODE_GYP_MODULE_NAME,init)
