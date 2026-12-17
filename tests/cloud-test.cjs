const vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
let active='owner@example.com',effective=active; const properties={},sheets={},files={}; let id=0,fail=false,commits=0;
const p={getProperty:k=>properties[k]??null,setProperty:(k,v)=>{properties[k]=v;return p;},setProperties:o=>Object.assign(properties,o),deleteProperty:k=>delete properties[k],getProperties:()=>({...properties})};
const ctx=vm.createContext({console,Utilities:{getUuid:crypto.randomUUID,formatDate:()=> '2026-12-17',computeDigest:(_,s)=>Array.from(crypto.createHash('sha256').update(s).digest()),DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'},newBlob:(s)=>s},PropertiesService:{getScriptProperties:()=>p},Session:{getActiveUser:()=>({getEmail:()=>active}),getEffectiveUser:()=>({getEmail:()=>effective})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Sheets:{Spreadsheets:{create:o=>{let k='db'+ ++id;sheets[k]={sheets:o.sheets.map(x=>({...x,rows:[]}))};return {spreadsheetId:k,spreadsheetUrl:'https://docs.google.com/spreadsheets/d/'+k};},get:k=>sheets[k],batchUpdate:(o,k)=>{if(fail)throw Error('mock API failure');commits++;for(const r of o.requests){if(r.updateCells){let u=r.updateCells,sh=sheets[k].sheets.find(x=>x.properties.sheetId===u.range.sheetId);sh.rows=u.rows.map(x=>x.values.map(c=>Object.values(c.userEnteredValue)[0]));}else if(r.appendDimension){let a=r.appendDimension,sh=sheets[k].sheets.find(x=>x.properties.sheetId===a.sheetId);sh.properties.gridProperties[a.dimension==='ROWS'?'rowCount':'columnCount']+=a.length;}}},Values:{batchGet:(k,o)=>({valueRanges:o.ranges.map(r=>({values:sheets[k].sheets.find(s=>s.properties.title===r.split("'")[1]).rows}))})}}},Drive:{Files:{create:(o,data)=>{let k='file'+ ++id;files[k]={...o,id:k,data,createdTime:new Date().toISOString(),size:data?.length||0};return files[k];},list:o=>({files:Object.values(files).filter(f=>f.appProperties&&o.q.includes("value='"+f.appProperties.workspace+"'"))})}},ScriptApp:{getOAuthToken:()=> 'mock'},UrlFetchApp:{fetch:url=>({getResponseCode:()=>200,getContentText:()=>files[url.split('/').pop().split('?')[0]]?.data||'{}'})}});
vm.runInContext(fs.readFileSync('gas/Code.gs','utf8'),ctx);const run=s=>vm.runInContext(s,ctx);
assert.equal(run('setupCloud().alreadySetup'),false);assert.equal(run('setupCloud().alreadySetup'),true);
// Icon delivery must never block the authorized app.
let faviconError=false;
ctx.HtmlService={createHtmlOutputFromFile(name){return {name,setTitle(t){this.title=t;return this;},addMetaTag(){return this;},setFaviconUrl(url){if(faviconError)throw Error('mock icon failure');this.icon=url;return this;}};},createHtmlOutput:html=>({html})};
assert.equal(run('doGet().title'),'Ví Đại Đế');
assert.match(run('doGet().icon'),/apple-touch-icon\.png$/);
faviconError=true;assert.equal(run('doGet().name'),'Index');faviconError=false;
active='other@example.com';assert.ok(run('doGet().html'));active=effective;

let space='',rev=null;function rpc(path,method='GET',body={},options={}){ctx.raw=JSON.stringify({path,method,body,workspace:space,revision:rev,...options});const r=JSON.parse(JSON.stringify(run('rpc(raw)')));if(!r.ok){console.log('RPC failure',path,r);return r;}rev=r.revision;return r.result;}
let status=rpc('status');space=status.workspace.id;let state=rpc('state');assert.equal(state.wallets.length,2);assert.equal(state.categories.length,12);
let tx={type:'expense',amount:45000,wallet:'cash',category:'cat4',date:'2026-12-17',note:'=1+1',client_id:'test1'};
state=rpc('transactions','POST',tx);assert.equal(state.transactions.length,1);assert.equal(rev,1);
assert.equal(rpc('transactions','POST',tx,{revision:0}).status,409);
assert.equal(rpc('transactions','POST',tx).transactions.length,1);
assert.equal(rpc('transactions','PUT',{...tx,amount:55000}).status,405);
state=rpc('transactions/test1','PUT',{...tx,amount:55000});assert.equal(state.transactions[0].amount,55000);
state=rpc('assets','POST',{name:'Vàng',kind:'gold',symbol:'SJC',unit:'chỉ',quantity:2,cost:12000000,price:14000000,note:''});assert.equal(state.assets.length,1);
state=rpc('budgets','POST',{name:'Ăn uống',amount:1000000,period:'monthly',start_date:'2026-12-01',category:'cat4',wallet:'cash',rollover:false});assert.equal(state.budgets.length,1);
state=rpc('goals','POST',{name:'Quỹ',target:1000000,opening:0,deadline:'2027-01-01',wallet:'bank',note:''});assert.equal(state.goals.length,1);
state=rpc('goals/'+state.goals[0].id+'/events','POST',{direction:'deposit',amount:100000,date:'2026-12-17',other_wallet:'cash'});assert.equal(state.goal_events.length,1);
state=rpc('debts','POST',{name:'Nợ',contact:'',kind:'borrow',principal:300000,start_date:'2026-12-01',due_date:'2027-01-01',wallet:'cash',note:''});assert.equal(state.debts.length,1);
state=rpc('recurring','POST',{name:'Cà phê',type:'expense',amount:20000,wallet:'cash',category:'cat4',start_date:'2026-12-17',period:'daily',auto:true,paused:false,note:''});assert.equal(state.recurring.length,1);
assert.equal(rpc('recurring/run','POST').count,1);
assert.equal(rpc('assistant/status').provider,'Gemini API');assert.ok(rpc('assistant/parse','POST',{text:'chi 45k ăn sáng tiền mặt',mode:'local'}).drafts.length);
// Dotted stable model identifiers work; path separators must remain rejected.
const checkModel=run(`(()=>{
 const state=()=>({wallets:[{id:'cash',name:'Tiền mặt',type:'cash',archived:false}],categories:[{id:'food',name:'Ăn uống',type:'expense',archived:false}]});
 let requested='';
 const fetchImpl=(url,opts)=>{requested=url;return {ok:true,json:()=>({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({drafts:[{type:'expense',amount:25000,wallet:'cash',destination:'',category:'food',date:'2026-12-17',note:'Cà phê',source_text:'25k'}],warnings:[]})}]}}]})};};
 const request=model=>Assistant.createAssistant({state,fetchImpl,env:{GEMINI_API_KEY:'mock-test-key',GEMINI_MODEL:model}}).route('parse','POST',{mode:'cloud',consent:true,text:'chi 25k cà phê tiền mặt'});
 const result=request('gemini-3.5-flash-lite');
 let rejected=false;try{request('../other');}catch(e){rejected=e.status===503;}
 return {amount:result.drafts[0].amount,requested,rejected};
})()`);
assert.equal(checkModel.amount,25000);
assert.match(checkModel.requested,/gemini-3\.5-flash-lite:generateContent$/);
assert.equal(checkModel.rejected,true);

const csv={text:'date,amount,note,ref\n2026-12-17,-55000,Match,ABC',wallet:'cash',delimiter:',',format:'plain',mapping:{date:0,amount:1,description:2,reference:3}};
assert.deepEqual(rpc('statements/parse','POST',csv),['date','amount','note','ref']);
const preview=rpc('statements/preview','POST',csv);assert.equal(preview.rows[0].matches[0].id,'test1');
const matched=rpc('statements/commit','POST',{...csv,confirm:true,rows:[{line:1,match:'test1'}]});assert.equal(matched.matched,1);assert.equal(rpc('statements/preview','POST',csv).rows[0].duplicate,true);
assert.equal(run("cell_('=1+1').userEnteredValue.stringValue"),'=1+1');
state=rpc('state');let copy=rpc('backups','POST');assert.ok(copy.id);assert.equal(rpc('backups').backups.length,1);assert.equal(rpc('backups/'+copy.id).transactions.length,state.transactions.length);
const prior=space;status=rpc('workspaces','POST',{name:'Gia đình',kind:'family'});space=status.workspace.id;assert.equal(rpc('state').transactions.length,0);assert.equal(rpc('backups').backups.length,0);assert.equal(rpc('backups/'+copy.id).status,404);
status=rpc('workspaces/switch','POST',{id:prior});space=status.workspace.id;assert.equal(rpc('state').transactions.length,state.transactions.length);
const before=rpc('state');fail=true;assert.equal(rpc('transactions','POST',{...tx,client_id:'failure'}).status,500);fail=false;assert.deepEqual(rpc('state'),before);
state=rpc('restore','POST',before);assert.equal(state.transactions.length,before.transactions.length);
active='';assert.equal(rpc('state').status,403);active='other@example.com';assert.equal(rpc('state').status,403);active=effective;
console.log('PASS mocked Apps Script: setup, CRUD, revisions, budget, savings, debt, recurring, Gemini local, backup scope, workspace isolation, atomic failure, restore, owner auth.',commits,'atomic commits');

async function renderTest(){
 const nodes=new Map(),handlers={};const node=s=>{if(!nodes.has(s))nodes.set(s,{innerHTML:'',className:'',textContent:'',classList:{add(){},toggle(){}},showModal(){},close(){},addEventListener(){}});return nodes.get(s);};
 const google={script:{run:{withSuccessHandler(ok){return {withFailureHandler(bad){return {rpc(raw){ctx.raw=raw;try{ok(JSON.parse(JSON.stringify(run('rpc(raw)'))));}catch(e){bad(e);}}};}};}}}};
 const front=vm.createContext({document:{querySelector:node,documentElement:node('html'),addEventListener:(e,fn)=>handlers[e]=fn,querySelectorAll:()=>[]},window:{addEventListener(){}},localStorage:{getItem:()=>null,setItem(){}},google,console,Intl,setTimeout,clearTimeout});
 vm.runInContext(fs.readFileSync('gas/Index.html','utf8').split('<script>')[1].split('</script>')[0],front);
 await new Promise(r=>setTimeout(r,30));assert.ok(node('#app').innerHTML.includes('Tài sản ròng theo sổ'),node('#app').innerHTML.slice(0,200));
 for(const [page,expected] of [['transactions','Tiền gốc'],['wallets','Tiền mặt'],['categories','Ăn uống'],['budgets','Giới hạn'],['goals','Góp tiền'],['debts','Gốc còn'],['recurring','Cà phê'],['alerts','Nhắc nhở'],['reports','Tổng thu'],['settings','Google Sheets riêng tư'],['assets','Tài sản'],['spaces','Các không gian'],['telegram','Kết nối Telegram'],['security','Sao lưu Google Drive']]){
 await handlers.click({target:{closest:s=>s==='[data-page]'?{dataset:{page}}:null},preventDefault(){}});await new Promise(r=>setTimeout(r,20));assert.ok(node('#app').innerHTML.includes(expected),page+' render: '+node('#app').innerHTML.slice(-300));
 }console.log('PASS DOM mock: dashboard + 14 routes');
}
renderTest().catch(e=>{console.error(e);process.exitCode=1;});
