#!/usr/bin/env python3
"""Deterministically build Apps Script upload files from the V5.1 source adapters."""
from pathlib import Path
import re,base64,json
root=Path(__file__).resolve().parents[1]
src=root/'src'; gas=root/'gas';gas.mkdir(exist_ok=True)
def read(p):return (src/p).read_text()
def strip(s):return re.sub(r'^import .*?;\n','',s,flags=re.M).replace('export ','')
def wrap(name,code,deps,ex):return f'const {name}=(()=>{{\n{deps}\n{strip(code)}\nreturn {{'+','.join(ex)+'};\n})();\n'
finance_exports='localDate addDays advance monthStart budgetPeriod budgetStats goalSaved debtPaid debtRemaining debtDue principalDelta'.split()
v2_exports='allLedger debtDelta notifications createV2UI'.split()
backend=read('gas-adapter.js')+'\n'+read('memory-db.js')+'\n'
fin=read('public/finance.js').replace("new Date().toLocaleDateString('sv-SE')","cloudNow()")
backend+=wrap('Finance',fin,'',finance_exports)
backend+=wrap('V2',read('public/v2.js'),'const {'+','.join(finance_exports)+'}=Finance;',v2_exports)
backend+=wrap('AssistantCore',read('assistant-core.mjs'),'const {localDate,addDays,advance,budgetStats,goalSaved,debtRemaining,principalDelta}=Finance;const {allLedger}=V2;',re.findall(r'export (?:const|function) (\w+)',read('assistant-core.mjs')))
backend+=wrap('Modules',read('modules.mjs').replace('async function route','function route'),'const {advance,localDate,goalSaved,debtRemaining}=Finance;',['createModules'])
backend+=wrap('Portfolio',read('portfolio.mjs'),'',['createPortfolio'])
statement=read('statements.mjs').replace("const hash=s=>createHash('sha256').update(s).digest('hex');","const hash=sha256Hex;")
backend+=wrap('Statements',statement,'',['createStatements','parseCSV'])
assistant=strip(read('assistant-service.mjs'))
assistant=assistant.replace('const execute=promisify(execFile);','')
a=assistant.index('function imageData(');b=assistant.index('function createAssistant(',a)
assistant=assistant[:a]+'''function imageData(value){
 if(typeof value!=='string'||value.length>7.1e6)throw error('Ảnh tối đa 5 MiB.',413);
 const m=value.match(/^data:image\\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
 if(!m||m[2].length%4!==0)throw error('Ảnh không hợp lệ. Chỉ PNG, JPEG, WEBP.');
 const bytes=Utilities.base64Decode(m[2]).map(x=>(x+256)%256);
 if(bytes.length<12||bytes.length>5*1024*1024)throw error('Kích thước ảnh không hợp lệ.',413);
 const ok=m[1]==='png'?[137,80,78,71,13,10,26,10].every((x,i)=>bytes[i]===x):m[1]==='jpeg'?bytes[0]===255&&bytes[1]===216&&bytes[2]===255:String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
 if(!ok)throw error('Ảnh không khớp định dạng.');return {type:m[1],b64:m[2],url:value};
}
'''+assistant[b:]
a=assistant.index('function createAssistant(');b=assistant.index(' async function cloud',a)
assistant=assistant[:a]+'''function createAssistant({state,fetchImpl=gasFetch_,env=PropertiesService.getScriptProperties().getProperties(),now=localDate}){
 let activeCloud=false;
 const cloudConfigured=()=>!!(env.GEMINI_API_KEY?.trim()&&env.GEMINI_MODEL?.trim());
 function ocrStatus(){return {available:false,language:'',message:'Cloud không có Tesseract. Dán văn bản hóa đơn hoặc dùng Gemini Vision.'};}
 function localOCR(){throw error('OCR local không khả dụng trên Apps Script.',503);}
'''+assistant[b:]
assistant=assistant.replace('async function ','function ').replace('await ','').replace("m.bytes.toString('base64')","m.b64").replace(",signal:AbortSignal.timeout(45000)","")
backend+=wrap('Assistant',assistant,'const {localDate}=Finance;const {parseTransactions,parseReceipt,summarize,detectAnomalies,forecast,localAnswer}=AssistantCore;',['createAssistant'])
workspace=strip(read('workspace.mjs'))
a=workspace.index('function createWorkspace(data){');b=workspace.index('function err(',a)
workspace=workspace[:a]+'function createWorkspace(data){\nconst db=createMemoryDB(data);\n'+workspace[b:]
workspace=workspace.replace("const backups=createBackups({data,state,err});","")
workspace=re.sub(r"function daily\(\)\{.*?\}\n","",workspace)
workspace=workspace.replace('async function route','function route').replace('await ','')
workspace=re.sub(r"if\(p===?[^\n]*'/api/backups[^\n]*\n","",workspace)
workspace=workspace.replace("if(p.startsWith('/api/backups/')&&method==='GET')return send(200,backups.read(p.slice('/api/backups/'.length)));\n","")
workspace=workspace.replace("backups.create('pre-restore');","").replace('seed,daily,autoRun','seed,autoRun')
workspace=workspace.replace("const today=new Date();const ds=(offset)=>{const d=new Date(today.getFullYear(),today.getMonth(),Math.max(1,today.getDate()-offset));return d.toLocaleDateString('sv-SE');};","const day=cloudNow();const ds=(offset)=>day.slice(0,8)+String(Math.max(1,Number(day.slice(8))-offset)).padStart(2,'0');")
backend+=wrap('Workspace',workspace,'const {createModules}=Modules;const {createPortfolio}=Portfolio;const {createStatements}=Statements;const {createAssistant}=Assistant;',['createWorkspace'])
backend+='\n'+read('cloud.gs')+'\n'+read('telegram-cloud.gs')+'\n'
(gas/'Code.gs').write_text(backend)
# Browser bundle: use original V5 rendering modules in independent lexical scopes.
front=wrap('Finance',read('public/finance.js'),'',finance_exports)
front+=wrap('V2',read('public/v2.js'),'const {'+','.join(finance_exports)+'}=Finance;',v2_exports)
front+=wrap('AssistantUI',read('public/assistant-ui.js'),'',['createAssistantUI'])
v5=read('public/v5.js').replace('Chưa cấu hình TELEGRAM_BOT_TOKEN trên server.','Chưa cấu hình TELEGRAM_BOT_TOKEN trong Script Properties.').replace('Bot đã cấu hình token trên máy chủ.','Bot đã cấu hình token. Bật trigger Apps Script để nhận tin mỗi phút.')
a=v5.index(' function spaces(){');b=v5.index(' function spaceModal()',a)
v5=v5[:a]+read('spaces-ui.txt')+'\n'+v5[b:]
# Browser app cannot install native widgets or standalone service worker from Apps Script iFrame.
a=v5.index(' function widget(){');b=v5.index(' function admin(){',a)
v5=v5[:a]+read('widget-ui.txt')+'\n'+v5[b:]
v5=v5.replace("api('workspaces/switch','POST',{id:b});reload();","api('workspaces/switch','POST',{id:b});reload();")
front+=wrap('V5',v5,'',['createV5UI'])
front+=wrap('V3',read('cloud-backup-ui.js'),'',['createV3UI'])
app=strip(read('public/app.js'))
app=app.replace('let csrf=\'\',publicMode=false,identity={},signupAllowed=true;', "let csrf='',publicMode=true,identity={},signupAllowed=false,revision=null,pendingProfile=null;")
app=app.replace('setDraftScope(p.id,p.workspace?.id);','').replace('setDraftScope(null,null);','')
app=app.replace("async function api(path,method='GET',body)", "async function originalApi(path,method='GET',body)")
a=app.index('async function originalApi(');b=app.index('function notify(',a)
app=app[:a]+read('rpc-ui.txt')+'\n'+app[b:]
a=app.index('function login(setup,register=false)');b=app.index('async function load()',a)
app=app[:a]+'''function login(){app.innerHTML='<main class="auth"><section class="auth-card"><h2>Ví Đại Đế Cloud</h2><p>Phiên ứng dụng đã đóng. Tải lại trang để mở bằng tài khoản Google được cấp quyền.</p><button class="btn primary full" id="cloud-reopen">Mở lại</button></section></main>';$('#cloud-reopen').onclick=()=>bootCloud();}
function quickLaunch(){}
'''+app[b:]
a=app.index('async function load()');b=app.index('function offlineBanner()',a)
app=app[:a]+'''async function load(){data=await api('state');}
async function syncDrafts(){notify('Cloud cần mạng để ghi sổ.',true);}
'''+app[b:]
app=app.replace("reload:()=>window.location.reload()", "reload:()=>switchCloud()")
app=app.replace("'/logo.svg'","'"+'data:image/svg+xml;base64,'+base64.b64encode((src/'public/logo.svg').read_bytes()).decode()+"'").replace('src="/logo.svg"','src="data:image/svg+xml;base64,'+base64.b64encode((src/'public/logo.svg').read_bytes()).decode()+'"')
app=app.replace("'+(publicMode?'HTTPS':'Local')+' · SQLite","Google Sheets · Cloud")
app=app.replace('Ví Đại Đế V5.0','Ví Đại Đế V5.1 Cloud').replace('Dữ liệu trên máy chủ riêng của bạn.','Dữ liệu lưu trong Google Sheets riêng.')
app=app.replace("nav.filter(([key])=>key!=='admin'||identity.admin)","nav.filter(([key])=>key!=='admin')")
app=app.replace("['admin','Quản trị nền tảng','settings'],","").replace('Ví Đại Đế V5.0','Ví Đại Đế V5.1 Cloud').replace('V5.0 ·','V5.1 ·').replace('SQLite','Google Sheets')
a=app.index('function settings(){');b=app.index('function render(){',a)
app=app[:a]+read('settings-ui.txt')+'\n'+app[b:]
a=app.index("if(page==='settings'){");b=app.index('function openModal(',a)
app=app[:a]+'''if(page==='settings'){const f=$('#profileForm');f.onsubmit=async e=>{e.preventDefault();try{user=(await api('profile','PUT',{name:new FormData(f).get('name')})).name;render();notify('Đã cập nhật hồ sơ.');}catch(e){notify(e.message,true);}};$('#restoreFile').onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const b=JSON.parse(await file.text());if(!confirm('Khôi phục thay thế dữ liệu của không gian đang mở. Tiếp tục?'))return;data=await api('restore','POST',b);assistantUI.reset();render();notify('Đã khôi phục.');}catch(e){notify(e.message,true);}};}}
'''+app[b:]
# Nobackground offline draft queue in iframe. On network error no fake success.
app=app.replace("if(!e.offline)throw e;if(!confirm('Máy chủ chưa kết nối. Lưu bản nháp giao dịch trong trình duyệt (không mã hóa) để đồng bộ sau?'))throw e;await queueDraft(payload);draftCount=(await listDrafts()).length;queuedNotice=true;","throw e;")
# Original logout route replaced by local UI lock; Google account session is not silently signed out.
app=app.replace("await api('logout','POST',{});","")
# Remove service worker / original async bootstrap.
a=app.index("try{const s=await api('status');")
app=app[:a]+'''async function bootCloud(){try{const s=await api('status');if(!s.authenticated)throw Error('Cần đúng tài khoản Google chủ dự án.');user=s.name;setIdentity(s);await load();render();}catch(e){app.innerHTML='<div class="boot">'+esc(e.message)+' · Kiểm tra triển khai Apps Script Only myself và chạy setupCloud.</div>';}}
async function switchCloud(){if(!pendingProfile)return;const p=pendingProfile;pendingProfile=null;setIdentity(p);assistantUI.reset();v3.reset();v5.reset();data={wallets:[],categories:[],transactions:[]};page='dashboard';try{await load();render();}catch(e){notify(e.message,true);}}
bootCloud();
'''
front+='\n(()=>{const {createV2UI,allLedger,debtDelta}=V2;const {createAssistantUI}=AssistantUI;const {createV5UI}=V5;const {createV3UI}=V3;const clearDrafts=async()=>{};\n'+app+'\n})();'
# Prevent script parser closing script when user-visible text includes literal tags.
front=front.replace('</script','<\\/script')
css=read('public/styles.css')
html='<!DOCTYPE html><html lang="vi"><head><base target="_top"><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Ví Đại Đế</title><link rel="apple-touch-icon" sizes="180x180" href="https://raw.githubusercontent.com/khanhithubt1/vi-dai-de-cloud/main/src/public/apple-touch-icon.png?v=royal-1"><style>'+css+'</style></head><body><div id="app"><div class="boot">Đang kết nối Google Sheets…</div></div><dialog id="modal"></dialog><div id="toast" role="status" aria-live="polite"></div><script>'+front+'</script></body></html>'
(gas/'Index.html').write_text(html)
manifest={"timeZone":"Asia/Ho_Chi_Minh","exceptionLogging":"STACKDRIVER","runtimeVersion":"V8","dependencies":{"enabledAdvancedServices":[{"userSymbol":"Sheets","serviceId":"sheets","version":"v4"},{"userSymbol":"Drive","serviceId":"drive","version":"v3"}]},"oauthScopes":["https://www.googleapis.com/auth/userinfo.email","https://www.googleapis.com/auth/spreadsheets","https://www.googleapis.com/auth/drive.file","https://www.googleapis.com/auth/script.external_request","https://www.googleapis.com/auth/script.scriptapp"],"webapp":{"executeAs":"USER_DEPLOYING","access":"MYSELF"}}
(gas/'appsscript.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('Built',gas/'Code.gs',gas/'Index.html',gas/'appsscript.json')
