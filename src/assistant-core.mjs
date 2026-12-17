import {localDate,addDays,advance,budgetStats,goalSaved,debtRemaining,principalDelta} from './public/finance.js';
import {allLedger} from './public/v2.js';
export const norm=s=>String(s??'').normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/đ/g,'d').replace(/Đ/g,'D').toLowerCase().trim();
const fmt=n=>Number(n).toLocaleString('vi-VN')+' ₫';
const clean=s=>String(s??'').trim().replace(/^[,;\s]+|[,;\s]+$/g,'');
const has=(s,word)=>(' '+s.replace(/[^a-z0-9]+/g,' ')+' ').includes(' '+word.replace(/[^a-z0-9]+/g,' ').trim()+' ');
const safeAmt=n=>Number.isSafeInteger(n)&&n>0&&n<=1e12;
const validDate=d=>/^\d{4}-\d{2}-\d{2}$/.test(d)&&!Number.isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
const p2=v=>String(v).padStart(2,'0');
function dateInfo(text,asOf){
 const raw=String(text),s=norm(raw);
 const iso=raw.match(/\b\d{4}-\d{2}-\d{2}\b/);
 if(iso)return {date:validDate(iso[0])?iso[0]:'',explicit:true};
 const dm=raw.match(/(?:\bngày\s*)?\b(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{4}|\d{2}))?\b/i);
 if(dm){const y=dm[3]?(dm[3].length===2?'20'+dm[3]:dm[3]):asOf.slice(0,4),candidate=y+'-'+p2(dm[2])+'-'+p2(dm[1]);return {date:validDate(candidate)?candidate:'',explicit:true};}
 if(/\bhom kia\b/.test(s))return {date:addDays(asOf,-2),explicit:true};
 if(/\bhom qua\b|\btoi qua\b/.test(s))return {date:addDays(asOf,-1),explicit:true};
 if(/\bhom nay\b|\bsang nay\b|\btoi nay\b|\bchieu nay\b/.test(s))return {date:asOf,explicit:true};
 return {date:asOf,explicit:false};
}
const aliases={cash:['tien mat','cash'],bank:['ngan hang','chuyen khoan','ck','bank'],ewallet:['vi dien tu'],saving:['vi tiet kiem','tiet kiem']};
function walletsIn(text,state){const s=norm(text),ws=state.wallets.filter(w=>!w.archived);const matched=ws.map(w=>({w,pos:s.indexOf(norm(w.name))})).filter(x=>x.w.name.length>1&&x.pos>=0&&has(s,norm(x.w.name))).sort((a,b)=>a.pos-b.pos||b.w.name.length-a.w.name.length);if(matched.length)return matched.map(x=>x.w);const inferred=ws.filter(w=>aliases[w.type]?.some(a=>has(s,a)));return inferred.length===1?inferred:[];}
const catRules=[
 ['income',['luong','nhan luong','salary'],['luong']],['income',['hoa hong','commission','doanh so'],['hoa hong']],['income',['thuong','bonus'],['thuong']],['income',['lai tiet kiem','lai suat','tien lai'],['lai']],
 ['expense',['an sang','an trua','an toi','an uong','com','pho','bun','tra sua','cafe','ca phe','coffee','restaurant','pizza','banh mi','nha hang'],['an uong','an sang','an trua','an toi','ca phe']],
 ['expense',['xang','do xang','grab','taxi','gui xe','phi xe','di lai','ve xe'],['di lai','xang xe']],
 ['expense',['dien nuoc','tien dien','tien nuoc','internet','wifi','hoa don','cuoc dien thoai'],['hoa don','dien nuoc']],
 ['expense',['tien nha','thue nha','tien phong','nha o'],['nha o','thue nha']],
 ['expense',['thuoc','kham benh','benh vien','suc khoe','nha thuoc'],['suc khoe']],
 ['expense',['game','cau long','xem phim','giai tri','netflix','spotify'],['giai tri']],
 ['expense',['mua','linh kien','quan ao','shopee','lazada','may tinh','pc','sieu thi'],['mua sam']]
];
export function suggestCategory(text,type,state){const s=norm(text),cs=state.categories.filter(c=>c.type===type&&!c.archived),direct=cs.filter(c=>has(s,norm(c.name))&&!['khac','thu nhap khac','chi khac'].includes(norm(c.name))).sort((a,b)=>b.name.length-a.name.length);if(direct.length)return direct[0].id;
 for(const [t,keywords,targets] of catRules){if(t!==type||!keywords.some(k=>has(s,k)))continue;for(const target of targets){const found=cs.find(c=>norm(c.name)===target)||cs.find(c=>has(norm(c.name),target));if(found)return found.id;}}
 return '';
}
function amountNumber(s,suffix=''){const raw=s.replace(/\s/g,'');let n;if(/^[0-9]{1,3}(\.[0-9]{3})+$/.test(raw)||/^[0-9]{1,3}(,[0-9]{3})+$/.test(raw)&&(!suffix||['d','vnd'].includes(suffix)))n=Number(raw.replace(/[.,]/g,''));else if(/^[0-9]+[.,][0-9]+$/.test(raw))n=Number(raw.replace(',','.'));else if(/^\d+$/.test(raw))n=Number(raw);else return null;const result=Math.round(n*(suffix==='ty'?1e9:/^(tr|trieu|cu)$/.test(suffix)?1e6:/^(k|nghin|ngan)$/.test(suffix)?1000:1));return safeAmt(result)?result:null;}
export function amountTokens(text){
 // Mask dates/times while preserving offsets; never interpret a date as money.
 const s=String(text),masked=s.replace(/\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}[/-]\d{1,2}(?:[/-]\d{2,4})?\b|\b\d{1,2}:\d{2}\b/g,m=>' '.repeat(m.length));
 const rx=/(?<![\p{L}\d])(?:\d+(?:[.,]\d+)*\s*(?:tr(?:iệu|ieu)?|củ|cu)(?:\d{1,3}\s*(?:k|nghìn|nghin|ngàn|ngan)?|\s+\d{1,3}\s*(?:k|nghìn|nghin|ngàn|ngan))(?![\p{L}\d.,])|\d+(?:[.,]\d+)*\s*(?:tỷ|ty|triệu|trieu|tr|củ|cu|nghìn|nghin|ngàn|ngan|k|vnđ|vnd|đ|₫)(?![\p{L}\d])|\d{1,3}(?:[.,]\d{3})+(?![\p{L}\d])|\d{4,}(?![\p{L}\d]))/giu;
 const items=[];
 for(const m of masked.matchAll(rx)){
 const original=s.slice(m.index,m.index+m[0].length).trim();const n=norm(original).replace(/₫/g,'d');let amount=null;
 const compound=n.match(/^(\d+(?:[.,]\d+)*)\s*(?:trieu|tr|cu)\s*(\d{1,3})\s*(k|nghin|ngan)?$/);
 if(compound){const a=amountNumber(compound[1],'tr');const tail=compound[3]?Number(compound[2])*1000:Number(compound[2])*10**(6-compound[2].length);amount=a===null?null:a+tail;}
 else {const one=n.match(/^(\d+(?:[.,]\d+)*)\s*(ty|trieu|tr|cu|nghin|ngan|k|vnd|d)?$/);if(one)amount=amountNumber(one[1],one[2]||'');}
 if(safeAmt(amount))items.push({start:m.index,end:m.index+m[0].length,amount,raw:original,sign:/^[+-]$/.test(s[m.index-1]||'')?s[m.index-1]:''});
 }
 return items;
}
function typeOf(text){const s=norm(text);if(/\b(tra no|thu no|di vay|cho vay|vay tien|tra gop|thu hoi no|lai vay)\b/.test(s))return 'debt';if(/\b(chuyen vi|chuyen tien tu|chuyen tu|rut tien tu)\b/.test(s)||/\bchuyen.*\bsang\b/.test(s))return 'transfer';if(/\b(nhan|thu nhap|tien luong|luong|hoa hong|thuong|duoc tra|thu tien|tien lai|lai tiet kiem|hoan tien)\b/.test(s)&&!/^chi\b|\bmua\b|\btra tien\b/.test(s))return 'income';return 'expense';}
const wordDigits={khong:0,mot:1,hai:2,ba:3,bon:4,tu:4,nam:5,lam:5,sau:6,bay:7,tam:8,chin:9};
const wordScale={nghin:1000,ngan:1000,trieu:1000000,ty:1000000000};
const numberWord=w=>Object.hasOwn(wordDigits,w)||Object.hasOwn(wordScale,w)||['muoi','tram','linh','le','ruoi','dong'].includes(w);
export function normalizeSpokenMoney(text){
 const ts=[...String(text).matchAll(/[\p{L}]+/gu)].map(m=>({w:norm(m[0]),start:m.index,end:m.index+m[0].length}));
 const replacements=[];
 for(let i=0;i<ts.length;i++){
  if(!Object.hasOwn(wordDigits,ts[i].w)&&ts[i].w!=='muoi')continue;
  let j=i;while(j+1<ts.length&&numberWord(ts[j+1].w)&&/^\s+$/.test(text.slice(ts[j].end,ts[j+1].start)))j++;
  let total=0,group=0,pending=null,scale=0,valid=false,last=-1;
  for(let k=i;k<=j;k++){const w=ts[k].w;
   if(Object.hasOwn(wordDigits,w)){if(pending!==null)break;pending=wordDigits[w];}
   else if(w==='tram'){group+=(pending??1)*100;pending=null;}
   else if(w==='muoi'){group+=(pending??1)*10;pending=null;}
   else if(w==='linh'||w==='le'){if(pending!==null){group+=pending;pending=null;}}
   else if(Object.hasOwn(wordScale,w)){const x=wordScale[w];if(scale&&x>=scale)break;const n=group+(pending??0);if(n<=0)break;total+=n*x;scale=x;group=0;pending=null;valid=true;last=k;}
   else if(w==='ruoi'){if(!scale||group||pending!==null)break;total+=scale/2;last=k;break;}
   else if(w==='dong'){if(valid){total+=group+(pending??0);group=0;pending=null;last=k;}else{total=group+(pending??0);valid=true;last=k;}break;}
  }
  if(valid&&last>=i&&safeAmt(total)){replacements.push({start:ts[i].start,end:ts[last].end,value:String(total)+'đ'});i=last;}
 }
 let result=String(text);for(const r of replacements.reverse())result=result.slice(0,r.start)+r.value+result.slice(r.end);return {text:result,changed:replacements.length>0};
}

export function parseTransactions(text,state,asOf=localDate()){
 text=String(text??'').trim().slice(0,4000);const spoken=normalizeSpokenMoney(text);text=spoken.text;const tokens=amountTokens(text),drafts=[],warnings=spoken.changed?['Đã đổi số tiền đọc bằng chữ thành số; hãy kiểm tra lại.']:[];
 if(!tokens.length)return {drafts:[],warnings:['Chưa tìm thấy số tiền. Ví dụ: “Ăn trưa 45k, cà phê 25k”.']};
 if(tokens.length>30)return {drafts:[],warnings:['Tối đa 30 giao dịch mỗi lần. Hãy chia đoạn văn.']};
 const sharedDate=dateInfo(text,asOf),globalWallet=walletsIn(text,state);
 const lone=globalWallet.length===1?globalWallet[0]:null;
 for(let i=0;i<tokens.length;i++){
  const t=tokens[i],prev=tokens[i-1],next=tokens[i+1];
  const before=clean(text.slice(prev?prev.end:0,t.start).replace(/^\s*(?:và|va)\s+/i,''));
  let suffix=next?'':clean(text.slice(t.end));
  // A qualifier after a value and before a comma belongs to the earlier item;
  // a trailing shared wallet applies to all ambiguous items only if unique.
  let prefix=before;
  if(prev){const split=prefix.search(/[,;\n]/);if(split>=0)prefix=clean(prefix.slice(split+1));}
  if(next){const gap=text.slice(t.end,next.start),separator=gap.search(/[,;\n]/);if(separator>=0)suffix=clean(gap.slice(0,separator));}
  const desc=clean(prefix+' '+suffix)||'Giao dịch';
  const guessed=typeOf(desc);const type=guessed==='debt'||guessed==='transfer'?guessed:t.sign==='+'?'income':t.sign==='-'?'expense':guessed;
  if(type==='debt'){warnings.push('Bỏ qua “'+desc+'”: dùng Công nợ & trả góp để hạch toán gốc/lãi.');continue;}
  const matches=walletsIn(desc,state);
  const date=dateInfo(desc,asOf);const day=date.explicit?date.date:sharedDate.date;
  const typeWallet=matches.length===1?matches[0]:lone;
  let source=typeWallet?.id||'',destination='';
  if(type==='transfer'){
    if(matches.length===2){source=matches[0].id;destination=matches[1].id;}
    else if(tokens.length===1&&globalWallet.length===2){source=globalWallet[0].id;destination=globalWallet[1].id;}
    else {source=matches[0]?.id||'';destination='';}
  }else if(matches.length>1)source='';
  const category=type==='transfer'?'':suggestCategory(desc,type,state);
  const note=desc.slice(0,500);
  drafts.push({type,amount:t.amount,wallet:source,destination,category,date:day,note,source_text:t.raw});
 }
 if(drafts.some(d=>!d.wallet||(!d.category&&d.type!=='transfer')||(!d.destination&&d.type==='transfer')||!d.date))warnings.push('Một số trường chưa rõ: chọn ví, danh mục, ngày hoặc ví nhận trước khi lưu.');
 if(tokens.length>1)warnings.push('Kiểm tra mỗi giao dịch và ví sử dụng; các cụm cuối câu có thể áp dụng cho nhiều khoản.');
 return {drafts,warnings};
}
export function parseReceipt(text,state,asOf=localDate()){
 const raw=String(text??'').slice(0,12000),lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const candidates=[];
 for(let i=0;i<lines.length;i++){const label=norm(lines[i]);if(/\b(sub\s*total|tam tinh|tien thua|tien khach dua|khach dua|cash tendered|change|vat|thue|discount|giam gia|tong so luong)\b/.test(label))continue;
 const score=/\b(tong thanh toan|tong tien thanh toan|so tien thanh toan|amount due|grand total|total due|balance due|tong cong)\b/.test(label)?4:/\b(tong tien|total|thanh toan)\b/.test(label)?3:/\b(thanh tien)\b/.test(label)?1:0;
 if(!score)continue;let values=amountTokens(lines[i]);if(!values.length&&i+1<lines.length&&/^[\d.,\s]+(?:vnd|vnđ|đ|₫)?$/i.test(lines[i+1]))values=amountTokens(lines[i+1]);if(values.length)candidates.push({amount:values.at(-1).amount,score,line:lines[i]});}
 candidates.sort((a,b)=>b.score-a.score);
 const best=candidates[0],distinct=candidates.filter(c=>c.score===best?.score&&c.amount!==best.amount);
 const di=dateInfo(raw,asOf),merchant=lines.find(l=>!(/\b(hoa don|receipt|invoice|ngay|date|tel|phone|mst|tax code|thank you)\b/.test(norm(l)))&&/[\p{L}]/u.test(l))||'Hóa đơn';
 const knownWallet=walletsIn(raw,state);
 const amount=best&&best.score>=3&&!distinct.length?best.amount:null;
 return {drafts:[{type:'expense',amount,wallet:knownWallet.length===1?knownWallet[0].id:'',destination:'',category:suggestCategory(raw,'expense',state),date:di.date,note:('Hóa đơn: '+merchant).slice(0,500),source_text:best?.line||''}],warnings:[...(amount?[]:['Chưa xác định tổng thanh toán chắc chắn; hãy nhập số tiền đúng từ hóa đơn.']),...(di.explicit?[]:['Không đọc được ngày; đang gợi ý ngày hôm nay.']),'Kiểm tra tổng tiền, ngày, danh mục và ví. Ảnh/OCR không tự tạo giao dịch.']};
}
const sum=(items,type)=>items.reduce((a,t)=>a+(t.type===type?t.amount:0),0);
const period=(d,from,to)=>d>=from&&d<=to;
const monthStart=d=>d.slice(0,7)+'-01';
const monthEnd=d=>addDays(advance(monthStart(d),'monthly'),-1);
const median=nums=>{const s=[...nums].sort((a,b)=>a-b),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2;};
export function walletBalances(state,asOf=localDate()){
 const ledger=allLedger(state).filter(t=>t.date<=asOf);
 return state.wallets.map(w=>({...w,balance:w.opening+ledger.reduce((a,t)=>a+(t.wallet===w.id&&['income','principal_in'].includes(t.type)?t.amount:0)-(t.wallet===w.id&&['expense','transfer','principal_out'].includes(t.type)?t.amount:0)+(t.type==='transfer'&&t.destination===w.id?t.amount:0),0)}));
}
export function summarize(state,asOf=localDate(),month=asOf.slice(0,7)){
 const start=month+'-01',end=month===asOf.slice(0,7)?asOf:monthEnd(start);const prevStart=advance(start,'monthly',start,-1),prevEnd=addDays(start,-1);
 // Current month comparison uses the same number of elapsed days when possible.
 const priorComparable=month===asOf.slice(0,7)?[prevEnd,addDays(prevStart,Number(asOf.slice(8))-1)].sort()[0]:prevEnd;
 const tx=state.transactions.filter(t=>period(t.date,start,end)),prior=state.transactions.filter(t=>period(t.date,prevStart,priorComparable));
 const income=sum(tx,'income'),expense=sum(tx,'expense'),prevIncome=sum(prior,'income'),prevExpense=sum(prior,'expense');
 const categories=state.categories.filter(c=>c.type==='expense').map(c=>({id:c.id,name:c.name,amount:tx.filter(t=>t.type==='expense'&&t.category===c.id).reduce((a,t)=>a+t.amount,0)})).filter(c=>c.amount).sort((a,b)=>b.amount-a.amount);
 const balances=walletBalances(state,asOf),walletTotal=balances.reduce((a,w)=>a+w.balance,0);
 const debts=state.debts||[],events=(state.debt_events||[]).filter(e=>e.date<=asOf);const receivable=debts.filter(d=>d.kind==='lend'&&d.start_date<=asOf).reduce((s,d)=>s+debtRemaining(d,events),0),payable=debts.filter(d=>d.kind!=='lend'&&d.start_date<=asOf).reduce((s,d)=>s+debtRemaining(d,events),0);
 const days=Math.max(1,Math.round((Date.parse(end)-Date.parse(start))/864e5)+1);
 return {month,start,end,priorStart:prevStart,priorEnd:priorComparable,income,expense,net:income-expense,prevIncome,prevExpense,days,averageExpense:Math.round(expense/days),categories,balances,walletTotal,receivable,payable,netWorth:walletTotal+receivable-payable,transactionCount:tx.length,budgets:(state.budgets||[]).map(b=>({name:b.name,stats:budgetStats(b,state.transactions.filter(t=>t.date<=asOf),asOf)})).filter(b=>b.stats),goals:(state.goals||[]).map(g=>({name:g.name,target:g.target,saved:goalSaved(g,state.goal_events||[]),deadline:g.deadline})),largest:tx.filter(t=>t.type==='expense').sort((a,b)=>b.amount-a.amount).slice(0,5)};
}
export function detectAnomalies(state,asOf=localDate()){
 const last30=addDays(asOf,-29),baselineStart=addDays(asOf,-89),expenses=state.transactions.filter(t=>t.type==='expense'&&t.date>=baselineStart&&t.date<=asOf),found=[];
 for(const tx of expenses.filter(t=>t.date>=last30)){
 const past=expenses.filter(t=>t.category===tx.category&&t.date<tx.date).map(t=>t.amount);
 if(past.length<3)continue;
 const usual=median(past);if(usual>0&&tx.amount>=usual*3&&tx.amount-usual>=100000)found.push({id:tx.id,date:tx.date,note:tx.note,amount:tx.amount,usual,ratio:Math.round(tx.amount/usual*10)/10,category:state.categories.find(c=>c.id===tx.category)?.name||'Khác'});
 }
 return found.sort((a,b)=>b.ratio-a.ratio).slice(0,10);
}
export function forecast(state,horizon=30,asOf=localDate()){
 if(!Number.isInteger(horizon)||horizon<0||horizon>90)horizon=30;
 const end=addDays(asOf,horizon),historyStart=addDays(asOf,-29),historyEnd=asOf;
 const recurrentTx=new Set((state.recurring_runs||[]).map(x=>x.tx).filter(Boolean));
 const hist=state.transactions.filter(t=>period(t.date,historyStart,historyEnd)&&!recurrentTx.has(t.id));
 const baseIncome=sum(hist,'income'),baseExpense=sum(hist,'expense'),histCount=hist.filter(t=>['income','expense'].includes(t.type)).length;
 const ledger=allLedger(state),future=ledger.filter(t=>t.date>asOf&&t.date<=end);
 const recordedIn=sum(future,'income')+sum(future,'principal_in'),recordedOut=sum(future,'expense')+sum(future,'principal_out');
 let plannedIncome=0,plannedExpense=0,overdue=0,occurrences=0;const rules=state.recurring||[],runs=new Set((state.recurring_runs||[]).map(x=>x.rule+'|'+x.date));
 for(const r of rules){if(r.paused||!['income','expense'].includes(r.type))continue;let next=r.next_date,guard=0;while(next<=end&&(!r.end_date||next<=r.end_date)&&guard++<4000){if(!runs.has(r.id+'|'+next)){if(next<=asOf)overdue++;else{occurrences++;if(r.type==='income')plannedIncome+=r.amount;else plannedExpense+=r.amount;}}next=advance(next,r.period,r.start_date);}}
 const opening=walletBalances(state,asOf).reduce((a,w)=>a+w.balance,0),estimatedIncome=Math.round(baseIncome/30*horizon),estimatedExpense=Math.round(baseExpense/30*horizon),endBalance=opening+recordedIn-recordedOut+plannedIncome-plannedExpense+estimatedIncome-estimatedExpense;
 return {asOf,end,horizon,opening,recordedIn,recordedOut,plannedIncome,plannedExpense,estimatedIncome,estimatedExpense,endBalance,histCount,occurrences,overdue,confidence:histCount<5?'low':'estimate',assumptions:'Dùng trung bình 30 ngày thu/chi ngoài lịch định kỳ, cộng giao dịch tương lai đã ghi và lịch sắp tới. Chưa đưa các nghĩa vụ nợ chưa lên lịch, biến động thu nhập hoặc các khoản phát sinh bất ngờ vào dự báo; giao dịch tương lai có thể trùng kế hoạch. Đây là ước tính, không phải số dư đảm bảo.'};
}
export function localAnswer(question,state,asOf=localDate()){
 const q=norm(question),month=/\bthang truoc\b/.test(q)?advance(monthStart(asOf),'monthly',monthStart(asOf),-1).slice(0,7):asOf.slice(0,7);
 const s=summarize(state,asOf,month),range='('+s.start.split('-').reverse().join('/')+' – '+s.end.split('-').reverse().join('/')+')';
 if(/\b(du bao|cuoi thang|dong tien tuong lai)\b/.test(q)){const h=horizonFor(q,asOf);const f=forecast(state,h,asOf);return 'Ước tính '+h+' ngày: số dư theo sổ '+fmt(f.opening)+', thu dự kiến '+fmt(f.recordedIn+f.plannedIncome+f.estimatedIncome)+', chi dự kiến '+fmt(f.recordedOut+f.plannedExpense+f.estimatedExpense)+'. Số dư ước tính: '+fmt(f.endBalance)+'. '+(f.confidence==='low'?'Dữ liệu lịch sử còn ít. ':'')+f.assumptions;}
 if(/\b(bat thuong|dot bien|khoan la)\b/.test(q)){const a=detectAnomalies(state,asOf);return a.length?'Các khoản chi cần kiểm tra (so với trung vị cùng danh mục):\n'+a.map(x=>'- '+(x.note||x.category)+': '+fmt(x.amount)+' ('+x.ratio+' lần)').join('\n')+'\nĐây không phải kết luận gian lận.':'Chưa phát hiện khoản đủ điều kiện cảnh báo; cần ít nhất 3 giao dịch trước đó cùng danh mục.';}
 if(/\b(ngan sach|vuot muc|han muc)\b/.test(q)){return s.budgets.length?'Ngân sách hiện tại:\n'+s.budgets.map(x=>'- '+x.name+': '+fmt(x.stats.spent)+' / '+fmt(x.stats.total)+' · '+Math.round(x.stats.percent)+'%').join('\n'):'Chưa có ngân sách đang áp dụng.';}
 if(/\b(muc tieu|tiet kiem)\b/.test(q)&&!/\b(ty le|bao nhieu tien|so du|con lai)\b/.test(q))return s.goals.length?'Mục tiêu tiết kiệm:\n'+s.goals.map(g=>'- '+g.name+': '+fmt(g.saved)+' / '+fmt(g.target)).join('\n'):'Chưa có mục tiêu tiết kiệm.';
 if(/\b(cong no|phai tra|phai thu|no bao nhieu|vay)\b/.test(q))return 'Theo sổ đến '+asOf+': phải thu '+fmt(s.receivable)+', phải trả '+fmt(s.payable)+'. Chênh lệch công nợ '+fmt(s.receivable-s.payable)+'.';
 if(/\b(tai san rong)\b/.test(q))return 'Tài sản ròng theo sổ đến '+asOf+': '+fmt(s.netWorth)+' = tổng ví '+fmt(s.walletTotal)+' + phải thu '+fmt(s.receivable)+' − phải trả '+fmt(s.payable)+'.';
 if(/\b(so du|bao nhieu tien|con bao nhieu|con lai trong|trong vi)\b/.test(q)){
 const matches=walletsIn(question,state);if(matches.length===1){const w=s.balances.find(w=>w.id===matches[0].id);return 'Số dư đến '+asOf+' trong '+w.name+': '+fmt(w.balance)+'.';}
 if(/\b(vi nao|tat ca vi|tong so du|so du)\b/.test(q))return 'Tổng số dư đến '+asOf+': '+fmt(s.walletTotal)+'.\n'+s.balances.filter(w=>!w.archived).map(w=>'- '+w.name+': '+fmt(w.balance)).join('\n');}
 if(/\b(so sanh|thang truoc va thang nay|tang|giam)\b/.test(q)){const current=summarize(state,asOf);return 'So sánh '+current.start+' – '+current.end+' với '+current.priorStart+' – '+current.priorEnd+':\n- Thu '+fmt(current.income)+' so với '+fmt(current.prevIncome)+'.\n- Chi '+fmt(current.expense)+' so với '+fmt(current.prevExpense)+'.\n- Chênh lệch chi '+fmt(current.expense-current.prevExpense)+'.';}
 if(/\b(nhieu nhat|khoan chi lon|top|danh muc|thoi quen)\b/.test(q)){return s.categories.length?'Chi tiêu theo danh mục '+range+':\n'+s.categories.slice(0,5).map(c=>'- '+c.name+': '+fmt(c.amount)+' ('+Math.round(c.amount/s.expense*100)+'%)').join('\n'):'Không có khoản chi trong kỳ đã chọn.';}
 if(/\b(thu|chi|tieu|luong|dong tien|bao cao|tiet kiem|thang nay|thang truoc)\b/.test(q)){
  let from=s.start,to=s.end;
  if(/\bhom qua\b/.test(q))from=to=addDays(asOf,-1);
  else if(/\bhom nay\b|\bsang nay\b/.test(q))from=to=asOf;
  else if(/\b7\s*ngay\b/.test(q)){from=addDays(asOf,-6);to=asOf;}
  else if(/\btuan nay\b/.test(q)){const weekday=new Date(asOf+'T00:00:00Z').getUTCDay();from=addDays(asOf,-((weekday+6)%7));to=asOf;}
  const rows=state.transactions.filter(t=>period(t.date,from,to)),inc=sum(rows,'income'),ex=sum(rows,'expense'),r='('+from.split('-').reverse().join('/')+' – '+to.split('-').reverse().join('/')+')';
  const matched=state.categories.filter(c=>!['khac','thu nhap khac'].includes(norm(c.name))&&has(q,norm(c.name))).sort((a,b)=>b.name.length-a.name.length);
  if(matched.length){const c=matched[0],value=rows.filter(t=>t.category===c.id&&t.type===c.type).reduce((a,t)=>a+t.amount,0);return 'Danh mục '+c.name+' '+r+': '+fmt(value)+'.';}
  const days=Math.max(1,Math.round((Date.parse(to)-Date.parse(from))/864e5)+1);
  return 'Tổng hợp '+r+':\n- Thu nhập: '+fmt(inc)+'.\n- Chi tiêu: '+fmt(ex)+'.\n- Thu − chi: '+fmt(inc-ex)+'.\n- Chi trung bình/ngày: '+fmt(Math.round(ex/days))+'.'+(inc?'\n- Tỷ lệ thu − chi / thu: '+Math.round((inc-ex)/inc*100)+'%.':'');
 }
 return 'Trợ lý cục bộ hiểu các câu hỏi về thu chi, số dư ví, ngân sách, mục tiêu, công nợ, chi lớn nhất, tài sản ròng, so sánh tháng và dự báo dòng tiền. Hãy chọn một câu gợi ý hoặc dùng Gemini nếu đã cấu hình.';
}
function horizonFor(q,asOf){if(/\bcuoi thang\b/.test(q))return Math.round((Date.parse(monthEnd(asOf))-Date.parse(asOf))/864e5);return /\b90\s*ngay\b/.test(q)?90:/\b7\s*ngay\b/.test(q)?7:30;}
