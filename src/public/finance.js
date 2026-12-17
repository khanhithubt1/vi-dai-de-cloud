export const localDate=()=>new Date().toLocaleDateString('sv-SE');
const utc=d=>new Date(d+'T00:00:00Z');
const str=d=>d.toISOString().slice(0,10);
export function addDays(d,n){const x=utc(d);x.setUTCDate(x.getUTCDate()+n);return str(x);}
export function advance(d,period,anchor=d,offset=1){
 if(period==='daily')return addDays(d,offset);
 if(period==='weekly')return addDays(d,7*offset);
 const x=utc(d),a=utc(anchor),months=period==='monthly'?offset:period==='quarterly'?3*offset:12*offset;
 const y=x.getUTCFullYear(),m=x.getUTCMonth()+months,day=Math.min(a.getUTCDate(),new Date(Date.UTC(y,m+1,0)).getUTCDate());
 return str(new Date(Date.UTC(y,m,day)));
}
export function monthStart(d){return d.slice(0,7)+'-01';}
export function budgetPeriod(b,asOf=localDate()){
 if(asOf<b.start_date)return null;
 if(b.period==='custom') return asOf<=b.end_date?{start:b.start_date,end:b.end_date,index:0}:null;
 let index=0;
 if(['daily','weekly'].includes(b.period))index=Math.floor((utc(asOf)-utc(b.start_date))/864e5/(b.period==='weekly'?7:1));
 else {const a=utc(b.start_date),z=utc(asOf);index=Math.max(0,Math.floor(((z.getUTCFullYear()-a.getUTCFullYear())*12+z.getUTCMonth()-a.getUTCMonth())/(b.period==='yearly'?12:1)));if(advance(b.start_date,b.period,b.start_date,index)>asOf)index--;}
 return {start:advance(b.start_date,b.period,b.start_date,index),end:addDays(advance(b.start_date,b.period,b.start_date,index+1),-1),index};
}
export function budgetStats(b,txs,asOf=localDate()){
 const p=budgetPeriod(b,asOf); if(!p)return null;
 const eligible=txs.filter(t=>t.type==='expense'&&(!b.category||t.category===b.category)&&(!b.wallet||t.wallet===b.wallet)&&t.date>=b.start_date&&t.date<=p.end);
 const spent=eligible.filter(t=>t.date>=p.start).reduce((a,t)=>a+t.amount,0);
 // Unused allowance carries forward in aggregate; past overspending offsets carry.
 const history=eligible.filter(t=>t.date<p.start).reduce((a,t)=>a+t.amount,0);
 const carry=b.rollover?Math.max(0,p.index*b.amount-history):0;
 const total=b.amount+carry,remaining=total-spent;
 const remainingDays=Math.max(1,Math.floor((utc(p.end)-utc(asOf))/864e5)+1);
 return {...p,spent,carry,total,remaining,perDay:Math.max(0,Math.floor(remaining/remainingDays)),percent:total?spent/total*100:0};
}
export function goalSaved(g,events){return g.opening+events.filter(e=>e.goal===g.id).reduce((s,e)=>s+(e.direction==='deposit'?e.amount:-e.amount),0);}
export function debtPaid(d,events){return events.filter(e=>e.debt===d.id&&e.kind==='payment').reduce((s,e)=>s+e.principal,0);}
export function debtRemaining(d,events){return d.principal-debtPaid(d,events);}
export function debtDue(d,events){if(d.kind!=='installment'||!d.terms)return d.due_date;const paid=debtPaid(d,events);if(paid>=d.principal)return d.due_date;let i=0;while(i<d.terms-1&&paid>=Math.round(d.principal*(i+1)/d.terms))i++;return advance(d.due_date,'monthly',d.due_date,i);}
export function principalDelta(d,e){if(!e.wallet)return 0;return (d.kind==='lend'?-1:1)*(e.kind==='opening'?1:-1)*e.principal;}
