import {createHash,randomUUID} from 'node:crypto';
const hash=s=>createHash('sha256').update(s).digest('hex');
const die=m=>{throw Object.assign(Error(m),{status:400});};
export function parseCSV(text,delimiter=','){
 if(typeof text!=='string'||text.length>2e6)die('CSV tối đa 2 MB ký tự.');if(![',',';','\t'].includes(delimiter))die('Dấu phân cách không hợp lệ.');
 text=text.replace(/^\uFEFF/,'');let rows=[],row=[],cell='',quoted=false,closed=false;
 function push(){row.push(cell);cell='';closed=false;}function line(){push();if(row.some(x=>x.trim()))rows.push(row);row=[];if(rows.length>5001)die('Tối đa 5.000 dòng mỗi lần.');}
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c===delimiter){push();continue;}if(c==='\n'||c==='\r'){if(c==='\r'&&text[i+1]==='\n')i++;line();continue;}
  if(c==='"'&&!cell&&!closed){quoted=true;continue;}if(closed&&c.trim())die('CSV có dấu ngoặc kép không hợp lệ.');if(!closed)cell+=c;
 }
 if(quoted)die('CSV thiếu dấu ngoặc kép đóng.');if(cell||row.length)line();if(rows.length<2)die('CSV cần tiêu đề và ít nhất một dòng.');if(rows[0].length>50)die('Tối đa 50 cột.');return {headers:rows.shift().map(x=>x.trim()),rows};
}
function amount(s,format){
 let x=String(s??'').trim().replace(/\s+/g,'');if(!x)return 0;
 const group=format==='vi'?'.':format==='en'?',':'';
 if(group){const sep=group==='.'?'\\.':',';if(new RegExp('^[+-]?\\d{1,3}('+sep+'\\d{3})+$').test(x))x=x.split(group).join('');}
 if(!/^[+-]?\d+$/.test(x))die('Số tiền không hợp lệ; chọn đúng định dạng số nguyên VNĐ.');
 let n=Number(x);if(!Number.isSafeInteger(n)||Math.abs(n)>1e12)die('Số tiền vượt giới hạn.');return n;
}
function day(s){const x=String(s??'').trim();let m=x.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);return m?m[3]+'-'+m[2].padStart(2,'0')+'-'+m[1].padStart(2,'0'):x;}
export function createStatements({db,err,atom,date,id,txFields,wallet,category,state}){
 db.exec(`CREATE TABLE IF NOT EXISTS statement_links(id TEXT PRIMARY KEY,wallet TEXT NOT NULL REFERENCES wallets(id),fingerprint TEXT UNIQUE NOT NULL,tx TEXT NOT NULL UNIQUE REFERENCES transactions(id),reference TEXT NOT NULL,created TEXT NOT NULL,source TEXT NOT NULL);`);
 const fullState=()=>({statement_links:db.prepare('SELECT * FROM statement_links ORDER BY created DESC,id').all()});
 const linked=k=>!!db.prepare('SELECT 1 FROM statement_links WHERE tx=?').get(k);
 const selectLink=k=>db.prepare('SELECT * FROM statement_links WHERE fingerprint=?').get(k);
 function build(b){
  const w=wallet(b.wallet);if(w.archived)err('Ví đã lưu trữ.');const csv=parseCSV(b.text,b.delimiter||',');const m=b.mapping??{};
  const col=k=>Number.isInteger(m[k])&&m[k]>=0&&m[k]<csv.headers.length?m[k]:-1;
  if(col('date')<0||(col('amount')<0&&(col('credit')<0||col('debit')<0)))err('Chọn cột ngày và số tiền hoặc tiền vào/ra.');
  const fmt=b.format||'plain';if(!['plain','vi','en'].includes(fmt))err('Định dạng số không hợp lệ.');
  const seen=new Set();
  const find=db.prepare("SELECT id,note FROM transactions WHERE wallet=? AND date=? AND amount=? AND type=? AND NOT EXISTS(SELECT 1 FROM statement_links WHERE tx=transactions.id) LIMIT 15");
  return {headers:csv.headers,wallet:w.id,rows:csv.rows.map((r,index)=>{
   const line=index+1;try{
    if(r.length!==csv.headers.length)err('Số cột không khớp.');
    const val=k=>r[col(k)]??'',d=date(day(val('date')));
    let n;if(col('amount')>=0)n=amount(val('amount'),fmt);else{const c=amount(val('credit'),fmt),v=amount(val('debit'),fmt);if(c<0||v<0||(c&&v))err('Tiền vào và ra phải không âm, chỉ một bên có tiền.');n=c-v;}
    if(!n)err('Số tiền bằng 0.');const note=val('description').trim().slice(0,500),reference=val('reference').trim().slice(0,200),type=n>0?'income':'expense',abs=Math.abs(n);
    const fingerprint=hash(JSON.stringify(reference?[w.id,'ref',reference]:[w.id,'no-ref',d,n,note]));
    const existing=selectLink(fingerprint);const duplicate=!!existing||seen.has(fingerprint);seen.add(fingerprint);
    return {line,date:d,type,amount:abs,note,reference,fingerprint,duplicate,existing:existing?.tx||null,matches:duplicate?[]:find.all(w.id,d,abs,type)};
   }catch(e){return {line,error:e.status?e.message:'Dòng không hợp lệ.'};}
  })};
 }
 function restore(b){if(b.statement_links===undefined)return;if(!Array.isArray(b.statement_links)||b.statement_links.length>100000)err('Dữ liệu đối soát không hợp lệ.');const ins=db.prepare('INSERT INTO statement_links VALUES(?,?,?,?,?,?,?)');for(const x of b.statement_links){if(!/^[a-f0-9]{64}$/.test(x.fingerprint)||typeof x.reference!=='string'||x.reference.length>200||!['created','matched'].includes(x.source))err('Liên kết sao kê không hợp lệ.');const t=db.prepare('SELECT wallet FROM transactions WHERE id=?').get(id(x.tx));if(!t||t.wallet!==id(x.wallet))err('Liên kết sao kê sai ví.');ins.run(id(x.id),id(x.wallet),x.fingerprint,id(x.tx),x.reference,typeof x.created==='string'&&x.created.length<80?x.created:new Date().toISOString(),x.source);}}
 function route(p,m,b){
  if(p==='/api/statements/parse'&&m==='POST')return {status:200,result:parseCSV(b.text,b.delimiter||',').headers};
  if(p==='/api/statements/preview'&&m==='POST')return {status:200,result:build(b)};
  if(p==='/api/statements/commit'&&m==='POST'){
   if(b.confirm!==true||!Array.isArray(b.rows)||!b.rows.length||b.rows.length>5000)err('Chọn dòng và xác nhận đối soát.');
   const preview=build(b),byLine=new Map(preview.rows.map(r=>[r.line,r]));let created=0,matched=0,skipped=0;
   atom(()=>{const seen=new Set();for(const action of b.rows){if(!action||seen.has(action.line))err('Dòng được chọn bị trùng.');seen.add(action.line);const r=byLine.get(action.line);if(!r||r.error)err('Dòng không hợp lệ.');if(r.duplicate||selectLink(r.fingerprint)){skipped++;continue;}
     let tx,source;
     if(action.match){tx=id(action.match);const t=db.prepare('SELECT * FROM transactions WHERE id=?').get(tx);if(!t||t.wallet!==preview.wallet||t.type!==r.type||t.amount!==r.amount||t.date!==r.date||linked(tx))err('Giao dịch đối soát không còn khớp.',409);source='matched';matched++;}
     else{const f=txFields({type:r.type,date:r.date,amount:r.amount,wallet:preview.wallet,category:action.category,note:r.note});tx=randomUUID();db.prepare('INSERT INTO transactions VALUES(?,?,?,?,?,?,?,?,?)').run(tx,...f,new Date().toISOString());source='created';created++;}
     db.prepare('INSERT INTO statement_links VALUES(?,?,?,?,?,?,?)').run(randomUUID(),preview.wallet,r.fingerprint,tx,r.reference,new Date().toISOString(),source);
   }});
   return {status:201,result:{created,matched,skipped,state:state()}};
  }
  const mm=p.match(/^\/api\/statements\/links\/([^/]+)$/);
  if(mm&&m==='DELETE'){if(!db.prepare('DELETE FROM statement_links WHERE id=?').run(id(mm[1])).changes)err('Không tìm thấy liên kết.',404);return {status:200,result:state()};}
  return null;
 }
 return {route,fullState,restore,linked,clear:()=>db.exec('DELETE FROM statement_links')};
}
