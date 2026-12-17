import {randomUUID} from 'node:crypto';
import {advance, localDate, goalSaved, debtRemaining} from './public/finance.js';
export function createModules(ctx){
 const {db,err,atom,clean,optional,money,date,id,flag,wallet,category,txFields,state}=ctx;
 db.exec(`
 CREATE TABLE IF NOT EXISTS budgets(id TEXT PRIMARY KEY,name TEXT NOT NULL,amount INTEGER NOT NULL,period TEXT NOT NULL,start_date TEXT NOT NULL,end_date TEXT,category TEXT REFERENCES categories(id),wallet TEXT REFERENCES wallets(id),rollover INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS goals(id TEXT PRIMARY KEY,name TEXT NOT NULL,target INTEGER NOT NULL,opening INTEGER NOT NULL,deadline TEXT NOT NULL,wallet TEXT NOT NULL REFERENCES wallets(id),note TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS goal_events(id TEXT PRIMARY KEY,goal TEXT NOT NULL REFERENCES goals(id),direction TEXT NOT NULL,amount INTEGER NOT NULL,date TEXT NOT NULL,other_wallet TEXT NOT NULL REFERENCES wallets(id),tx TEXT NOT NULL UNIQUE REFERENCES transactions(id));
 CREATE TABLE IF NOT EXISTS debts(id TEXT PRIMARY KEY,name TEXT NOT NULL,contact TEXT NOT NULL,kind TEXT NOT NULL,principal INTEGER NOT NULL,start_date TEXT NOT NULL,due_date TEXT NOT NULL,terms INTEGER NOT NULL,note TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS debt_events(id TEXT PRIMARY KEY,debt TEXT NOT NULL REFERENCES debts(id),kind TEXT NOT NULL,principal INTEGER NOT NULL,interest INTEGER NOT NULL,wallet TEXT REFERENCES wallets(id),date TEXT NOT NULL,note TEXT NOT NULL,interest_tx TEXT UNIQUE REFERENCES transactions(id));
 CREATE TABLE IF NOT EXISTS recurring(id TEXT PRIMARY KEY,name TEXT NOT NULL,type TEXT NOT NULL,amount INTEGER NOT NULL,wallet TEXT NOT NULL REFERENCES wallets(id),destination TEXT REFERENCES wallets(id),category TEXT REFERENCES categories(id),start_date TEXT NOT NULL,next_date TEXT NOT NULL,period TEXT NOT NULL,end_date TEXT,auto INTEGER NOT NULL,paused INTEGER NOT NULL,note TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS recurring_runs(id TEXT PRIMARY KEY,rule TEXT NOT NULL REFERENCES recurring(id),date TEXT NOT NULL,tx TEXT REFERENCES transactions(id) ON DELETE SET NULL,UNIQUE(rule,date));
 `);
 const tables=['budgets','goals','goal_events','debts','debt_events','recurring','recurring_runs'];
 const rows=(table)=>db.prepare('SELECT * FROM '+table+' ORDER BY rowid').all();
 const get=(table,key)=>{const row=db.prepare('SELECT * FROM '+table+' WHERE id=?').get(id(key));if(!row)err('Không tìm thấy dữ liệu.',404);return row;};
 const exists=(q,...a)=>!!db.prepare(q).get(...a);
 const insert=(table,o)=>db.prepare('INSERT INTO '+table+' ('+Object.keys(o).join(',')+') VALUES ('+Object.keys(o).map(()=>'?').join(',')+')').run(...Object.values(o));
 const update=(table,key,o)=>db.prepare('UPDATE '+table+' SET '+Object.keys(o).map(k=>k+'=?').join(',')+' WHERE id=?').run(...Object.values(o),key);
 const remove=(table,key)=>db.prepare('DELETE FROM '+table+' WHERE id=?').run(key);
 const enumOf=(v,list)=>{if(!list.includes(v))err('Lựa chọn không hợp lệ.');return v;};
 const nonnegative=v=>{money(v);if(v<0)err('Số tiền không được âm.');return v;};
 const activeWallet=(v,previous=null,restore=false)=>{const w=wallet(v);if(w.archived&&!restore&&w.id!==previous)err('Ví đã lưu trữ.');return w.id;};
 const activeCategory=(v,previous=null,restore=false)=>{const c=category(v);if(c.archived&&!restore&&c.id!==previous)err('Danh mục đã lưu trữ.');return c;};
 const endDate=(start,end,required=false)=>{if(!end&&!required)return null;date(end);if(end<start)err('Ngày kết thúc phải từ ngày bắt đầu.');return end;};
 const budgetFields=(b,prev={},restore=false)=>{const period=enumOf(b.period,['daily','weekly','monthly','yearly','custom']);const start=date(b.start_date);let cat=null;if(b.category){const c=activeCategory(b.category,prev.category,restore);if(c.type!=='expense')err('Ngân sách chỉ áp dụng cho danh mục chi.');cat=c.id;}return {name:clean(b.name),amount:money(b.amount,true),period,start_date:start,end_date:period==='custom'?endDate(start,b.end_date,true):null,category:cat,wallet:b.wallet?activeWallet(b.wallet,prev.wallet,restore):null,rollover:period==='custom'?0:flag(b.rollover)};};
 const goalFields=(b,prev={},restore=false)=>({name:clean(b.name),target:money(b.target,true),opening:nonnegative(b.opening),deadline:date(b.deadline),wallet:activeWallet(b.wallet,prev.wallet,restore),note:optional(b.note??'')});
 const debtFields=b=>{const kind=enumOf(b.kind,['borrow','lend','installment']),start=date(b.start_date);const terms=kind==='installment'?Number(b.terms):0;if(kind==='installment'&&(!Number.isInteger(terms)||terms<1||terms>120))err('Số kỳ trả góp phải từ 1–120.');const principal=money(b.principal,true);if(terms>principal)err('Tiền gốc quá nhỏ cho số kỳ.');return {name:clean(b.name),contact:optional(b.contact??'',100),kind,principal,start_date:start,due_date:endDate(start,b.due_date,true),terms,note:optional(b.note??'')};};
 const recurringFields=(b,prev={},restore=false)=>{const start=date(b.start_date),next=date(b.next_date??start),period=enumOf(b.period,['daily','weekly','monthly','quarterly','yearly']);if(next<start)err('Ngày tiếp theo không được trước ngày bắt đầu.');const [type,amount,w,d,c]=txFields({...b,date:start},prev,restore);return {name:clean(b.name),type,amount,wallet:w,destination:d,category:c,start_date:start,next_date:next,period,end_date:endDate(start,b.end_date),auto:flag(b.auto),paused:flag(b.paused),note:optional(b.note??'')};};
 const ledger=(b)=>{const k=randomUUID();db.prepare('INSERT INTO transactions VALUES(?,?,?,?,?,?,?,?,?)').run(k,...txFields(b),new Date().toISOString());return k;};
 function managed(key){return exists('SELECT 1 FROM goal_events WHERE tx=? UNION SELECT 1 FROM debt_events WHERE interest_tx=?',key,key);}
 function categoryUsed(key){return exists('SELECT 1 FROM budgets WHERE category=? UNION SELECT 1 FROM recurring WHERE category=?',key,key);}
 function walletUsed(key){return exists('SELECT 1 FROM budgets WHERE wallet=? UNION SELECT 1 FROM goals WHERE wallet=? UNION SELECT 1 FROM goal_events WHERE other_wallet=? UNION SELECT 1 FROM debt_events WHERE wallet=? UNION SELECT 1 FROM recurring WHERE wallet=? OR destination=?',key,key,key,key,key,key);}
 function goalEvent(g,b){const direction=enumOf(b.direction,['deposit','withdraw']),amount=money(b.amount,true),day=date(b.date),other=activeWallet(b.other_wallet);if(other===g.wallet)err('Hãy chọn một ví khác ví tiết kiệm.');if(day>localDate())err('Ngày đóng/rút tiền không được ở tương lai.');if(direction==='withdraw'&&amount>goalSaved(g,rows('goal_events')))err('Không thể rút vượt số tiền đã dành cho mục tiêu.');const tx=ledger({type:'transfer',amount,wallet:direction==='deposit'?other:g.wallet,destination:direction==='deposit'?g.wallet:other,date:day,note:(direction==='deposit'?'Góp quỹ: ':'Rút quỹ: ')+g.name});insert('goal_events',{id:randomUUID(),goal:g.id,direction,amount,date:day,other_wallet:other,tx});}
 function debtEvent(d,b){const principal=nonnegative(b.principal),interest=nonnegative(b.interest??0),day=date(b.date);if(day<d.start_date||day>localDate())err('Ngày thanh toán không hợp lệ.');if(principal===0&&interest===0)err('Nhập tiền gốc hoặc tiền lãi.');if(principal>debtRemaining(d,rows('debt_events')))err('Tiền gốc vượt dư nợ còn lại.');const w=activeWallet(b.wallet);let interest_tx=null;if(interest){const type=d.kind==='lend'?'income':'expense';const c=activeCategory(b.category);if(c.type!==type)err('Danh mục lãi không đúng loại.');interest_tx=ledger({type,amount:interest,wallet:w,category:c.id,date:day,note:(type==='income'?'Thu lãi: ':'Trả lãi: ')+d.name});}
 insert('debt_events',{id:randomUUID(),debt:d.id,kind:'payment',principal,interest,wallet:w,date:day,note:optional(b.note??''),interest_tx});}
 function runRule(r,cutoff=localDate()){
 if(r.paused)return 0;let count=0,next=r.next_date;
 while(next<=cutoff&&(!r.end_date||next<=r.end_date)&&count<366){
 if(!exists('SELECT 1 FROM recurring_runs WHERE rule=? AND date=?',r.id,next)){const tx=ledger({...r,date:next,note:r.note||r.name});insert('recurring_runs',{id:randomUUID(),rule:r.id,date:next,tx});}
 next=advance(next,r.period,r.start_date);count++;
 }
 if(next!==r.next_date)update('recurring',r.id,{next_date:next});return count;
 }
 function autoRun(){const errors=[];let count=0; for(const r of rows('recurring').filter(r=>r.auto&&!r.paused)){try{count+=atom(()=>runRule(r));}catch(e){errors.push({id:r.id,message:e.status?e.message:'Không thể chạy lịch.'});}}return {count,errors};}
 function fullState(){return Object.fromEntries(tables.map(t=>[t,rows(t)]));}
 function clear(){for(const t of [...tables].reverse())db.exec('DELETE FROM '+t);}
 function restoreExtra(b){
  if(b.version===1)return;
  for(const t of tables)if(!Array.isArray(b[t])||b[t].length>100000)err('Thiếu hoặc quá nhiều dữ liệu '+t);
  for(const x of b.budgets)insert('budgets',{id:id(x.id),...budgetFields(x,{},true)});
  for(const x of b.goals)insert('goals',{id:id(x.id),...goalFields(x,{},true)});
  for(const x of b.debts)insert('debts',{id:id(x.id),...debtFields(x)});
  for(const x of b.recurring)insert('recurring',{id:id(x.id),...recurringFields(x,{},true)});
  for(const x of b.goal_events){
   const g=get('goals',x.goal),direction=enumOf(x.direction,['deposit','withdraw']),other=activeWallet(x.other_wallet,null,true),amount=money(x.amount,true),day=date(x.date),t=get('transactions',x.tx);
   if(other===g.wallet||t.type!=='transfer'||t.amount!==amount||t.date!==day||t.wallet!==(direction==='deposit'?other:g.wallet)||t.destination!==(direction==='deposit'?g.wallet:other)||managed(t.id))err('Bút toán góp quỹ không khớp.');
   insert('goal_events',{id:id(x.id),goal:g.id,direction,amount,date:day,other_wallet:other,tx:t.id});
  }
  for(const g of rows('goals'))if(goalSaved(g,rows('goal_events'))<0)err('Quỹ tiết kiệm âm.');
  for(const x of b.debt_events){
   const d=get('debts',x.debt),kind=enumOf(x.kind,['opening','payment']),principal=nonnegative(x.principal),interest=nonnegative(x.interest),day=date(x.date),w=x.wallet?activeWallet(x.wallet,null,true):null;
   if(day<d.start_date||kind==='opening'&&(day!==d.start_date||principal!==d.principal||interest!==0||exists('SELECT 1 FROM debt_events WHERE debt=? AND kind=\'opening\'',d.id))||kind==='payment'&&(!w||principal+interest===0))err('Bút toán công nợ không hợp lệ.');
   let t=null;if(interest){t=get('transactions',x.interest_tx);if(t.type!==(d.kind==='lend'?'income':'expense')||t.amount!==interest||t.wallet!==w||t.date!==day||managed(t.id))err('Bút toán lãi không khớp.');}else if(x.interest_tx)err('Bút toán lãi không hợp lệ.');
   insert('debt_events',{id:id(x.id),debt:d.id,kind,principal,interest,wallet:w,date:day,note:optional(x.note??''),interest_tx:t?.id??null});
  }
  for(const d of rows('debts'))if(!exists('SELECT 1 FROM debt_events WHERE debt=? AND kind=\'opening\'',d.id)||debtRemaining(d,rows('debt_events'))<0)err('Dư nợ không hợp lệ.');
  for(const x of b.recurring_runs){const r=get('recurring',x.rule),t=x.tx?get('transactions',x.tx):null;const day=date(x.date);if(day<r.start_date||day>=r.next_date)err('Lịch sử định kỳ không hợp lệ.');insert('recurring_runs',{id:id(x.id),rule:r.id,date:day,tx:t?.id??null});}
 }
 async function route(p,method,b){
  if(p==='/api/recurring/run'&&method==='POST')return {handled:true,result:{...autoRun(),state:state()}};
  const m=p.match(/^\/api\/(budgets|goals|debts|recurring)(?:\/([-\w]+))?(?:\/(events|run))?(?:\/([-\w]+))?$/);
  if(!m)return null;
  const [,table,k,action,eventId]=m;
  const result=atom(()=>{
   if(!k){
    if(method!=='POST')err('Phương thức không hợp lệ.',405);
    const key=randomUUID();
    if(table==='budgets')insert(table,{id:key,...budgetFields(b)});
    if(table==='goals')insert(table,{id:key,...goalFields(b)});
    if(table==='recurring')insert(table,{id:key,...recurringFields(b)});
    if(table==='debts'){const d={id:key,...debtFields(b)};if(d.start_date>localDate())err('Ngày vay không được ở tương lai.');insert(table,d);insert('debt_events',{id:randomUUID(),debt:key,kind:'opening',principal:d.principal,interest:0,wallet:b.wallet?activeWallet(b.wallet):null,date:d.start_date,note:'Ghi nhận tiền gốc',interest_tx:null});}
   }else{
    const prev=get(table,k);
    if(action==='events'){
     if(table!=='goals'&&table!=='debts')err('Không tìm thấy API.',404);
     if(method==='POST'&&!eventId){if(table==='goals')goalEvent(prev,b);else debtEvent(prev,b);}
     else if(method==='DELETE'&&eventId){
      if(table==='goals'){const e=get('goal_events',eventId);if(e.goal!==k)err('Sai mục tiêu.');if(e.direction==='deposit'&&goalSaved(prev,rows('goal_events'))<e.amount)err('Xóa khoản góp này sẽ làm quỹ âm.');remove('goal_events',e.id);remove('transactions',e.tx);}
      else {const e=get('debt_events',eventId);if(e.debt!==k||e.kind!=='payment')err('Không thể xóa sự kiện này.');remove('debt_events',e.id);if(e.interest_tx)remove('transactions',e.interest_tx);}
     }else err('Phương thức không hợp lệ.',405);
    }else if(action==='run'&&table==='recurring'&&method==='POST'){if(prev.paused)err('Lịch đang tạm dừng.');if(prev.next_date>localDate())err('Lịch chưa đến hạn.');runRule(prev);}
    else if(!action&&method==='PUT'){
     if(table==='budgets')update(table,k,budgetFields(b,prev));
     if(table==='goals'){const g=goalFields(b,prev);const ev=rows('goal_events').filter(e=>e.goal===k);if(ev.length&&(g.wallet!==prev.wallet||g.opening!==prev.opening))err('Không thể đổi ví hoặc số dư ban đầu sau khi đã có đóng góp.');update(table,k,g);}
     if(table==='debts'){const d=debtFields({...prev,name:b.name,contact:b.contact,due_date:b.due_date,note:b.note});update(table,k,d);}
     if(table==='recurring'){const r=recurringFields({...b,start_date:prev.start_date,next_date:prev.next_date},prev);if(r.period!==prev.period&&exists('SELECT 1 FROM recurring_runs WHERE rule=?',k))err('Đã có lịch sử: tạo lịch mới để đổi chu kỳ.');update(table,k,r);}
    }else if(!action&&method==='DELETE'){
     if(table==='goals'&&exists('SELECT 1 FROM goal_events WHERE goal=?',k))err('Xóa lịch sử góp/rút trước khi xóa mục tiêu.');
     if(table==='debts'){if(exists('SELECT 1 FROM debt_events WHERE debt=? AND kind=\'payment\'',k))err('Xóa lịch sử trả nợ trước khi xóa khoản nợ.');db.prepare('DELETE FROM debt_events WHERE debt=?').run(k);}
     if(table==='recurring')db.prepare('DELETE FROM recurring_runs WHERE rule=?').run(k);
     remove(table,k);
    }else err('Phương thức không hợp lệ.',405);
   }
   return state();
  });
  return {handled:true,result};
 }
 return {fullState,clear,restoreExtra,route,managed,categoryUsed,walletUsed,autoRun};
}
