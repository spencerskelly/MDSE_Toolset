// Separate existing-root candidate. No file creation, rename, deletion, loader,
// account authentication or release authority. Only identity-bound directory flush.
#include <node_api.h>
#include <windows.h>
#include <string>
#include <vector>
#include <map>
#include <memory>
#include <stdexcept>
#include <sstream>
#include <iomanip>
#include <cwctype>
#include <cstring>

namespace {
void need(bool ok,const char* why){if(!ok)throw std::runtime_error(why);}
void win(bool ok,const char* why){if(!ok){auto e=GetLastError();throw std::runtime_error(std::string(why)+" Win32="+std::to_string(e));}}
void napiOk(napi_status s){need(s==napi_ok,"Node-API failure");}
struct Handle{
 HANDLE value;
 explicit Handle(HANDLE h):value(h){}
 ~Handle(){if(value!=INVALID_HANDLE_VALUE)CloseHandle(value);}
 Handle(const Handle&)=delete;
};
using Handles=std::vector<std::unique_ptr<Handle>>;
bool same(const FILE_ID_INFO& a,const FILE_ID_INFO& b){
 return a.VolumeSerialNumber==b.VolumeSerialNumber&&memcmp(a.FileId.Identifier,b.FileId.Identifier,16)==0;
}
std::string encode(const FILE_ID_INFO& id){
 std::ostringstream out;out<<std::hex<<std::setfill('0')<<std::setw(16)<<id.VolumeSerialNumber<<":";
 for(auto b:id.FileId.Identifier)out<<std::setw(2)<<static_cast<unsigned>(b);
 return out.str();
}
std::wstring finalPath(HANDLE h){
 std::vector<wchar_t> b(32768);
 DWORD n=GetFinalPathNameByHandleW(h,b.data(),static_cast<DWORD>(b.size()),FILE_NAME_NORMALIZED|VOLUME_NAME_DOS);
 win(n!=0,"final directory path");need(n<b.size(),"directory path too long");return {b.data(),n};
}
FILE_ID_INFO identity(HANDLE h,const std::wstring& expected){
 FILE_ATTRIBUTE_TAG_INFO attrs{};
 win(GetFileInformationByHandleEx(h,FileAttributeTagInfo,&attrs,sizeof(attrs))!=0,"directory attributes");
 // Reject reparse, offline and recall-on-open/data-access paths. Ordinary sync
 // folders can still look local; eligibility is a separate IT decision.
 need((attrs.FileAttributes&FILE_ATTRIBUTE_DIRECTORY)&&!(attrs.FileAttributes&(FILE_ATTRIBUTE_REPARSE_POINT|FILE_ATTRIBUTE_OFFLINE|0x00040000|0x00400000)),"unsafe directory attributes");
 need(finalPath(h)==L"\\\\?\\"+expected,"directory canonical path mismatch");
 FILE_ID_INFO id{};win(GetFileInformationByHandleEx(h,FileIdInfo,&id,sizeof(id))!=0,"directory identity");
 bool nonzero=false;for(auto b:id.FileId.Identifier)nonzero=nonzero||b!=0;
 need(nonzero,"invalid directory identity");return id;
}
void segment(const std::wstring& s){
 need(!s.empty()&&s.size()<=255&&s!=L"."&&s!=L".."&&s.back()!=L'.'&&s.back()!=L' ',"invalid directory component");
 for(auto c:s)need(c>=32&&c!=127&&std::wstring(L"\\/:*?\"<>|").find(c)==std::wstring::npos,"invalid directory component");
 auto base=s.substr(0,s.find(L'.'));for(auto& c:base)c=static_cast<wchar_t>(towupper(c));
 while(!base.empty()&&base.back()==L' ')base.pop_back();
 need(base!=L"CON"&&base!=L"PRN"&&base!=L"AUX"&&base!=L"NUL"&&base!=L"CONIN$"&&base!=L"CONOUT$","reserved directory component");
 if(base.size()==4&&(base.substr(0,3)==L"COM"||base.substr(0,3)==L"LPT"))
  need(!((base[3]>=L'0'&&base[3]<=L'9')||base[3]==0x00b9||base[3]==0x00b2||base[3]==0x00b3),"reserved directory component");
}
std::vector<std::wstring> split(const std::wstring& value,wchar_t separator){
 std::vector<std::wstring> parts;size_t start=0;
 for(;;){auto end=value.find(separator,start);auto p=value.substr(start,end==std::wstring::npos?end:end-start);segment(p);parts.push_back(p);
  need(parts.size()<=128,"directory depth exceeded");if(end==std::wstring::npos)break;start=end+1;}
 return parts;
}
std::vector<std::wstring> rootChain(const std::wstring& root){
 need(root.size()>3&&root.size()<=4096&&root[0]>=L'A'&&root[0]<=L'Z'&&root[1]==L':'&&root[2]==L'\\',"canonical local DOS root required");
 auto drive=root.substr(0,3);
 need(GetDriveTypeW(drive.c_str())==DRIVE_FIXED,"fixed local volume required");
 wchar_t format[32]{};win(GetVolumeInformationW(drive.c_str(),nullptr,0,nullptr,nullptr,nullptr,format,32)!=0,"volume information");
 need(std::wstring(format)==L"NTFS","NTFS required");
 std::vector<std::wstring> chain{drive};auto at=drive;
 for(const auto& p:split(root.substr(3),L'\\')){if(at.back()!=L'\\')at+=L'\\';at+=p;chain.push_back(at);}
 wchar_t volume[32768]{};win(GetVolumePathNameW(root.c_str(),volume,32768)!=0,"root volume");
 need(std::wstring(volume)==drive,"mounted or different volume refused");return chain;
}
std::unique_ptr<Handle> openDirectory(const std::wstring& p,bool write){
 auto h=CreateFileW(p.c_str(),FILE_READ_ATTRIBUTES|(write?GENERIC_WRITE:0),FILE_SHARE_READ|FILE_SHARE_WRITE,nullptr,OPEN_EXISTING,
  FILE_FLAG_BACKUP_SEMANTICS|FILE_FLAG_OPEN_REPARSE_POINT|(write?FILE_FLAG_WRITE_THROUGH:0),nullptr);
 win(h!=INVALID_HANDLE_VALUE,"directory open");return std::make_unique<Handle>(h);
}
struct Chain{Handles handles;std::vector<FILE_ID_INFO> ids;};
Chain openChain(const std::vector<std::wstring>& paths,bool writeLast){
 Chain c;
 for(size_t i=0;i<paths.size();++i){auto h=openDirectory(paths[i],writeLast&&i+1==paths.size());auto id=identity(h->value,paths[i]);
  if(!c.ids.empty())need(id.VolumeSerialNumber==c.ids.front().VolumeSerialNumber,"directory crosses volume");
  c.ids.push_back(id);c.handles.push_back(std::move(h));}
 return c;
}
class Binding{
 std::vector<std::wstring> ancestors;
 std::map<std::wstring,FILE_ID_INFO> pins;
 std::vector<std::wstring> paths(const std::wstring& relative)const{
  auto p=ancestors;if(relative==L".")return p;
  need(relative.size()<=4096,"relative directory too long");
  auto at=p.back();for(const auto& part:split(relative,L'/')){at+=L'\\';at+=part;p.push_back(at);}
  need(p.back().size()<=4096,"directory path too long");return p;
 }
 void compare(const std::vector<std::wstring>& p,const Chain& c)const{
  for(size_t i=0;i<p.size();++i){auto old=pins.find(p[i]);if(old!=pins.end())need(same(old->second,c.ids[i]),"bound directory identity changed");}
 }
 void pin(const std::vector<std::wstring>& p,const Chain& c){
  need(pins.size()+p.size()<=100000,"directory pin limit reached");
  for(size_t i=0;i<p.size();++i)pins.emplace(p[i],c.ids[i]);
 }
public:
 Binding(const std::wstring& root,const std::string& expected):ancestors(rootChain(root)){
  auto c=openChain(ancestors,false);need(encode(c.ids.back())==expected,"independent root identity mismatch");pin(ancestors,c);
 }
 void registerNew(const std::wstring& rel){
  auto p=paths(rel);need(rel!=L"."&&pins.count(p.back())==0,"directory already registered");
  // Caller owns exclusive creation. All parents must already have been pinned.
  for(size_t i=0;i+1<p.size();++i)need(pins.count(p[i])!=0,"parent directory not registered");
  auto c=openChain(p,false);compare(p,c);pin(p,c);
 }
 void flush(const std::wstring& rel){
  auto p=paths(rel);auto c=openChain(p,true);compare(p,c);pin(p,c);
  win(FlushFileBuffers(c.handles.back()->value)!=0,"native directory flush");
  // All ancestors and target stay open without delete sharing across the flush.
  for(size_t i=0;i<p.size();++i)need(same(identity(c.handles[i]->value,p[i]),c.ids[i]),"directory changed during flush");
 }
};
const napi_type_tag bindingTag={0x64ce307d84a74e13ULL,0xb3adcaa9db017a01ULL};
std::wstring str(napi_env env,napi_value v){
 napi_valuetype type;napiOk(napi_typeof(env,v,&type));need(type==napi_string,"string required");
 size_t n=0;napiOk(napi_get_value_string_utf16(env,v,nullptr,0,&n));need(n>0&&n<=4096,"invalid string length");
 std::vector<char16_t> b(n+1);napiOk(napi_get_value_string_utf16(env,v,b.data(),b.size(),&n));return std::wstring(b.begin(),b.begin()+n);
}
std::vector<napi_value> args(napi_env env,napi_callback_info cb,size_t expected){
 size_t n=expected+1;std::vector<napi_value> a(n);napiOk(napi_get_cb_info(env,cb,&n,a.data(),nullptr,nullptr));need(n==expected,"incorrect argument count");a.resize(n);return a;
}
napi_value stringValue(napi_env env,const std::string& s){napi_value v;napiOk(napi_create_string_utf8(env,s.data(),s.size(),&v));return v;}
napi_value undefined(napi_env env){napi_value v;napiOk(napi_get_undefined(env,&v));return v;}
void finalize(napi_env,void* data,void*){delete static_cast<Binding*>(data);}
Binding* unwrap(napi_env env,napi_value token){
 bool tagged=false;napiOk(napi_check_object_type_tag(env,token,&bindingTag,&tagged));need(tagged,"invalid native binding token");
 void* data=nullptr;napiOk(napi_unwrap(env,token,&data));need(data!=nullptr,"native binding unavailable");return static_cast<Binding*>(data);
}
napi_value info(napi_env env,napi_callback_info cb){
 try{args(env,cb,0);return stringValue(env,"mdse-existing-root-directory-candidate/1");}
 catch(const std::exception& e){napi_throw_error(env,nullptr,e.what());return nullptr;}
}
napi_value observe(napi_env env,napi_callback_info cb){
 try{auto a=args(env,cb,1);auto c=openChain(rootChain(str(env,a[0])),false);return stringValue(env,encode(c.ids.back()));}
 catch(const std::exception& e){napi_throw_error(env,nullptr,e.what());return nullptr;}
}
napi_value bind(napi_env env,napi_callback_info cb){
 try{auto a=args(env,cb,2);auto pin=str(env,a[1]);std::string expected(pin.begin(),pin.end());
  need(expected.size()==49,"invalid independent identity pin");
  auto b=std::make_unique<Binding>(str(env,a[0]),expected);
  napi_value token;napiOk(napi_create_object(env,&token));napiOk(napi_type_tag_object(env,token,&bindingTag));
  napiOk(napi_wrap(env,token,b.get(),finalize,nullptr,nullptr));b.release();return token;}
 catch(const std::exception& e){napi_throw_error(env,nullptr,e.what());return nullptr;}
}
napi_value flush(napi_env env,napi_callback_info cb){
 try{auto a=args(env,cb,2);unwrap(env,a[0])->flush(str(env,a[1]));return undefined(env);}
 catch(const std::exception& e){napi_throw_error(env,nullptr,e.what());return nullptr;}
}
napi_value registerNew(napi_env env,napi_callback_info cb){
 try{auto a=args(env,cb,2);unwrap(env,a[0])->registerNew(str(env,a[1]));return undefined(env);}
 catch(const std::exception& e){napi_throw_error(env,nullptr,e.what());return nullptr;}
}
napi_value init(napi_env env,napi_value exports){
 napi_property_descriptor methods[]={
  {"info",nullptr,info,nullptr,nullptr,nullptr,napi_default,nullptr},
  {"observeRootIdentity",nullptr,observe,nullptr,nullptr,nullptr,napi_default,nullptr},
  {"bindRoot",nullptr,bind,nullptr,nullptr,nullptr,napi_default,nullptr},
  {"flushDirectory",nullptr,flush,nullptr,nullptr,nullptr,napi_default,nullptr},
  {"registerCreatedDirectory",nullptr,registerNew,nullptr,nullptr,nullptr,napi_default,nullptr}};
 if(napi_define_properties(env,exports,5,methods)!=napi_ok){napi_throw_error(env,nullptr,"candidate initialization failed");return nullptr;}return exports;
}
}
NAPI_MODULE(NODE_GYP_MODULE_NAME,init)
