import {createModules} from './modules.mjs';
import {createBackups} from './backups.mjs';
import {createAssistant} from './assistant-service.mjs';
import {createPortfolio} from './portfolio.mjs';
import {createStatements} from './statements.mjs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';

export function createWorkspace(data){
mkdirSync(data,{recursive:true,mode:0o700});
const db = new DatabaseSync(join(data,'kmoney.sqlite'));
db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
CREATE TABLE IF NOT EXISTS account(id INTEGER PRIMARY KEY CHECK(id=1), name TEXT NOT NULL, salt TEXT NOT NULL, hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS wallets(id TEXT PRIMARY KEY,name TEXT NOT NULL,type TEXT NOT NULL,opening INTEGER NOT NULL,color TEXT NOT NULL,archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS categories(id TEXT PRIMARY KEY,name TEXT NOT NULL,type TEXT NOT NULL CHECK(type IN ('income','expense')),color TEXT NOT NULL,archived INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS transactions(id TEXT PRIMARY KEY,type TEXT NOT NULL CHECK(type IN ('income','expense','transfer')),amount INTEGER NOT NULL CHECK(amount>0),wallet TEXT NOT NULL REFERENCES wallets(id),destination TEXT REFERENCES wallets(id),category TEXT REFERENCES categories(id),date TEXT NOT NULL,note TEXT NOT NULL DEFAULT '',created TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS tx_date ON transactions(date);
`);
function err(message,status=400){throw Object.assign(new Error(message),{status});}
function atom(fn){db.exec('BEGIN IMMEDIATE');try{const out=fn();db.exec('COMMIT');return out;}catch(e){db.exec('ROLLBACK');throw e;}}
function clean(v,n=100){if(typeof v!=='string'||!v.trim()||v.trim().length>n)err('Thông tin không hợp lệ.');return v.trim();}
function optional(v,n=500){if(typeof v!=='string'||v.length>n)err('Ghi chú quá dài.');return v.trim();}
function money(v,positive=false){if(!Number.isSafeInteger(v)||Math.abs(v)>1e12||(positive&&v<=0))err('Số tiền không hợp lệ (tối đa 1.000 tỷ đồng).');return v;}
function color(v){if(typeof v!=='string'||!/^#[0-9a-f]{6}$/i.test(v))err('Màu không hợp lệ.');return v;}
function date(v){if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||Number.isNaN(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)err('Ngày không hợp lệ.');return v;}
function id(v){if(typeof v!=='string'||!/^[-a-z0-9_]{1,80}$/i.test(v))err('ID không hợp lệ.');return v;}
function flag(v){return v===true||v===1?1:0;}
function selectOne(table,key){return db.prepare('SELECT * FROM '+table+' WHERE id=?').get(key);}
function wallet(v){const w=selectOne('wallets',id(v));if(!w)err('Ví không tồn tại.');return w;}
function category(v){const c=selectOne('categories',id(v));if(!c)err('Danh mục không tồn tại.');return c;}
function walletFields(b){if(!['cash','bank','ewallet','saving','other'].includes(b.type))err('Loại ví không hợp lệ.');return [clean(b.name),b.type,money(b.opening),color(b.color),flag(b.archived)];}
function catFields(b){if(!['income','expense'].includes(b.type))err('Loại danh mục không hợp lệ.');return [clean(b.name),b.type,color(b.color),flag(b.archived)];}
function txFields(b,previous=null,restore=false){if(!['income','expense','transfer'].includes(b.type))err('Loại giao dịch không hợp lệ.');const w=wallet(b.wallet);if(w.archived&&!restore&&previous?.wallet!==w.id)err('Ví đã lưu trữ.');let dest=null,cat=null;if(b.type==='transfer'){const d=wallet(b.destination);if(d.id===w.id)err('Không thể chuyển vào cùng ví.');if(d.archived&&!restore&&previous?.destination!==d.id)err('Ví nhận đã lưu trữ.');dest=d.id;}else{const c=category(b.category);if(c.type!==b.type)err('Danh mục không đúng loại.');if(c.archived&&!restore&&previous?.category!==c.id)err('Danh mục đã lưu trữ.');cat=c.id;}return [b.type,money(b.amount,true),w.id,dest,cat,date(b.date),optional(b.note??'')];}
function state(){return {version:2, wallets:db.prepare('SELECT * FROM wallets ORDER BY archived,name').all(),categories:db.prepare('SELECT * FROM categories ORDER BY archived,type,name').all(),transactions:db.prepare('SELECT * FROM transactions ORDER BY date DESC,created DESC,id').all(),...modules.fullState(),...portfolio.fullState(),...statements.fullState()};}
function defaultData(demo){const colors=['#138b72','#3676dd','#a467dc','#f2a541','#f16375','#64748b'];const cats=[['Tiền lương','income'],['Hoa hồng','income'],['Tiền thưởng','income'],['Thu nhập khác','income'],['Ăn uống','expense'],['Đi lại','expense'],['Mua sắm','expense'],['Nhà ở','expense'],['Giải trí','expense'],['Sức khỏe','expense'],['Hóa đơn','expense'],['Khác','expense']];const addC=db.prepare('INSERT INTO categories VALUES(?,?,?,?,0)');cats.forEach(([name,t],i)=>addC.run('cat'+i,name,t,colors[i%colors.length]));const addW=db.prepare('INSERT INTO wallets VALUES(?,?,?,?,?,0)');addW.run('cash','Tiền mặt','cash',demo?1250000:0,colors[0]);addW.run('bank','Ngân hàng','bank',demo?3500000:0,colors[1]);if(!demo)return;addW.run('saving','Tiết kiệm','saving',5000000,colors[2]);const today=new Date();const ds=(offset)=>{const d=new Date(today.getFullYear(),today.getMonth(),Math.max(1,today.getDate()-offset));return d.toLocaleDateString('sv-SE');};const insert=db.prepare('INSERT INTO transactions VALUES(?,?,?,?,?,?,?,?,?)');[
['income',12500000,'bank',null,'cat0',ds(10),'Lương tháng'],
['income',3500000,'bank',null,'cat1',ds(5),'Hoa hồng bán hàng'],
['expense',2400000,'bank',null,'cat7',ds(9),'Tiền thuê nhà'],
['expense',850000,'bank',null,'cat6',ds(4),'Mua linh kiện PC'],
['expense',320000,'cash',null,'cat4',ds(3),'Ăn uống cùng bạn bè'],
['expense',180000,'cash',null,'cat5',ds(2),'Xăng xe'],
['expense',45000,'cash',null,'cat4',ds(0),'Cà phê sáng'],
['transfer',2000000,'bank','saving',null,ds(1),'Trích quỹ tiết kiệm']
].forEach((t,i)=>insert.run(randomUUID(),...t,new Date(Date.now()+i).toISOString()));}
function restore(b){if(![1,2].includes(b.version)||!Array.isArray(b.wallets)||!Array.isArray(b.categories)||!Array.isArray(b.transactions)||b.wallets.length>1000||b.categories.length>3000||b.transactions.length>100000)err('Tệp sao lưu không hợp lệ.');return atom(()=>{statements.clear();portfolio.clear();modules.clear();db.exec('DELETE FROM transactions;DELETE FROM categories;DELETE FROM wallets;');const w=db.prepare('INSERT INTO wallets VALUES(?,?,?,?,?,?)'),c=db.prepare('INSERT INTO categories VALUES(?,?,?,?,?)'),t=db.prepare('INSERT INTO transactions VALUES(?,?,?,?,?,?,?,?,?)');b.wallets.forEach(x=>w.run(id(x.id),...walletFields(x)));b.categories.forEach(x=>c.run(id(x.id),...catFields(x)));b.transactions.forEach(x=>t.run(id(x.id),...txFields(x,null,true),typeof x.created==='string'&&x.created.length<80?x.created:new Date().toISOString()));modules.restoreExtra(b);portfolio.restore(b);statements.restore(b);return state();});}
const modules=createModules({db,err,atom,clean,optional,money,date,id,flag,wallet,category,txFields,state});
const assistant=createAssistant({state});
const portfolio=createPortfolio({db,err,atom,clean,optional,money,id,state});
const statements=createStatements({db,err,atom,date,id,txFields,wallet,category,state});
const backups=createBackups({data,state,err});

function seed(demo=false){if(!db.prepare('SELECT 1 FROM wallets LIMIT 1').get()&&!db.prepare('SELECT 1 FROM categories LIMIT 1').get())atom(()=>defaultData(demo));}
function daily(){try{backups.daily();}catch(e){console.error('Workspace backup failed:',e.code||'unknown');}}
async function route(p,method,payload={},send=(status,result)=>({status,result})){
if(p==='/api/state'&&method==='GET')return send(200,state());
if(p==='/api/backups'&&method==='GET')return send(200,{backups:backups.list()});
if(p==='/api/backups'&&method==='POST'){payload;return send(201,backups.create('manual'));}
if(p.startsWith('/api/backups/')&&method==='GET')return send(200,backups.read(p.slice('/api/backups/'.length)));
if(p.startsWith('/api/assets')){const r=portfolio.route(p,method,payload);if(r)return send(r.status,r.result);}
if(p.startsWith('/api/statements/')){const r=statements.route(p,method,payload);if(r)return send(r.status,r.result);}
if(p==='/api/restore'&&method==='POST'){const b=payload;backups.create('pre-restore');return send(200,restore(b));}
if(p==='/api/assistant/commit'&&method==='POST'){
 const b=payload;if(!Array.isArray(b.drafts)||!b.drafts.length||b.drafts.length>30)err('Chọn 1–30 bản nháp để ghi sổ.');if(b.confirm!==true)err('Cần xác nhận ghi sổ.',403);
 const result=atom(()=>{let inserted=0;const seen=new Set();for(const draft of b.drafts){if(!draft||typeof draft!=='object'||Array.isArray(draft))err('Bản nháp không hợp lệ.');const k=id(draft.client_id);if(seen.has(k))err('Mã bản nháp bị trùng.');seen.add(k);const f=txFields(draft);const existing=selectOne('transactions',k);if(existing){if(modules.managed(k)||JSON.stringify(f)!==JSON.stringify([existing.type,existing.amount,existing.wallet,existing.destination,existing.category,existing.date,existing.note]))err('Mã giao dịch đã được sử dụng.',409);continue;}db.prepare('INSERT INTO transactions VALUES(?,?,?,?,?,?,?,?,?)').run(k,...f,new Date().toISOString());inserted++;}return {inserted,state:state()};});
 return send(201,result);
}
if(p.startsWith('/api/assistant/')){const result=await assistant.route(p.slice('/api/assistant/'.length),method,method==='POST'?payload:{});return send(200,result);}
if(/^\/api\/(budgets|goals|debts|recurring)(\/|$)/.test(p)){const r=await modules.route(p,method,method==='POST'||method==='PUT'?payload:{});if(r)return send(method==='POST'&&!p.endsWith('/run')?201:200,r.result);}
const match=p.match(/^\/api\/(wallets|categories|transactions)(?:\/([^/]+))?$/);
if(!match)err('Không tìm thấy API.',404);
const [,table,key]=match;if(key)id(key);const prev=key?selectOne(table,key):null;if(key&&!prev)err('Không tìm thấy dữ liệu.',404);
if(method==='POST'&&!key){const b=payload,k=table==='transactions'&&b.client_id?id(b.client_id):randomUUID();if(table==='wallets')db.prepare('INSERT INTO wallets VALUES(?,?,?,?,?,?)').run(k,...walletFields(b));if(table==='categories')db.prepare('INSERT INTO categories VALUES(?,?,?,?,?)').run(k,...catFields(b));if(table==='transactions'){const f=txFields(b);const existing=selectOne('transactions',k);if(existing){if(!b.client_id||JSON.stringify(f)!==JSON.stringify([existing.type,existing.amount,existing.wallet,existing.destination,existing.category,existing.date,existing.note]))err('Mã giao dịch đã được sử dụng.',409);}else db.prepare('INSERT INTO transactions VALUES(?,?,?,?,?,?,?,?,?)').run(k,...f,new Date().toISOString());}return send(201,state());}
if(method==='PUT'&&key){const b=payload;if(table==='wallets')db.prepare('UPDATE wallets SET name=?,type=?,opening=?,color=?,archived=? WHERE id=?').run(...walletFields(b),key);if(table==='categories'){if(prev.type!==b.type&&(db.prepare('SELECT 1 FROM transactions WHERE category=? LIMIT 1').get(key)||modules.categoryUsed(key)))err('Không thể đổi loại danh mục đã có giao dịch.');db.prepare('UPDATE categories SET name=?,type=?,color=?,archived=? WHERE id=?').run(...catFields(b),key);}if(table==='transactions'){if(statements.linked(key))err('Giao dịch đã được đối soát. Hủy đối soát trước khi sửa.');if(modules.managed(key))err('Bút toán được quản lý từ mục tiêu hoặc công nợ.');db.prepare('UPDATE transactions SET type=?,amount=?,wallet=?,destination=?,category=?,date=?,note=? WHERE id=?').run(...txFields(b,prev),key);}return send(200,state());}
if(method==='DELETE'&&key){if(table==='transactions'&&statements.linked(key))err('Giao dịch đã được đối soát. Hủy đối soát trước khi xóa.');if(table==='transactions'&&modules.managed(key))err('Bút toán được quản lý từ mục tiêu hoặc công nợ.');if(table==='wallets'&&modules.walletUsed(key))err('Ví đang được sử dụng trong kế hoạch hoặc công nợ.');if(table==='categories'&&modules.categoryUsed(key))err('Danh mục đang được sử dụng trong kế hoạch hoặc giao dịch định kỳ.');if(table==='wallets'&&db.prepare('SELECT 1 FROM transactions WHERE wallet=? OR destination=? LIMIT 1').get(key,key))err('Ví đã có giao dịch. Hãy lưu trữ ví thay vì xóa.');if(table==='categories'&&db.prepare('SELECT 1 FROM transactions WHERE category=? LIMIT 1').get(key))err('Danh mục đã có giao dịch. Hãy lưu trữ thay vì xóa.');db.prepare('DELETE FROM '+table+' WHERE id=?').run(key);return send(200,state());}
err('Phương thức không hợp lệ.',405);

}
return {db,state,route,seed,daily,autoRun:()=>modules.autoRun(),close:()=>db.close()};
}
