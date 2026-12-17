export function createAssistantUI(ctx){
 const {getData,setData,getPage,shell,btn,icon,esc,fmt,option,options,api,notify,empty,render}=ctx;
 const $=s=>document.querySelector(s);
 const now=()=>new Date().toLocaleDateString('sv-SE');
 const formatDay=d=>d?d.split('-').reverse().join('/'):'—';
 const types={income:'Khoản thu',expense:'Khoản chi',transfer:'Chuyển ví'};
 let tab='chat',status=null,statusBusy=false,statusError=false,statusEpoch=0,busy=false,chat=[],question='',entry='',receiptText='',image='',fileName='',lastResult='',insights=null,insightBusy=false,insightError='',insightMonth='',horizon=30,insightState=null;
 let sets={entry:{drafts:[],warnings:[]},ocr:{drafts:[],warnings:[]}};
 let recognition=null,epoch=0;
 const active=()=>getPage()==='assistant';
 const inInsights=()=>getPage()==='insights';
 const localState=()=>getData();
 const draftSet=()=>sets[tab]||sets.entry;
 const counts=()=>draftSet().drafts.filter(d=>d.selected).length;
 const mkId=()=>crypto.randomUUID();
 function reset(){epoch++;statusEpoch++;tab='chat';busy=false;chat=[];question='';entry='';receiptText='';image='';fileName='';lastResult='';sets={entry:{drafts:[],warnings:[]},ocr:{drafts:[],warnings:[]}};insights=null;insightState=null;insightBusy=false;insightError='';statusBusy=false;try{recognition?.abort();}catch{}recognition=null;}
 async function ensureStatus(){
  if(status||statusBusy||statusError)return;statusBusy=true;const run=++statusEpoch;
  try{const next=await api('assistant/status');if(run===statusEpoch)status=next;}catch{if(run===statusEpoch)statusError=true;}finally{if(run===statusEpoch){statusBusy=false;if(active())assistant();}}
 }
 const disabled=condition=>condition?' disabled':'';
 const cloudEnabled=()=>!!status?.cloud;
 const tips=['Tháng này tôi tiêu bao nhiêu?','Chi nhiều nhất vào khoản nào?','So sánh với tháng trước','Tổng số dư các ví','Ngân sách có vượt không?','Dự báo dòng tiền 30 ngày'];
 function statusRow(){return '<div class="assist-status"><span class="assist-badge">'+icon('lock')+' Phân tích tại máy</span><span class="assist-status-secondary">'+(statusBusy?'Đang kiểm tra cấu hình…':statusError?'Chưa đọc được cấu hình OCR/AI':status?.cloud?'Gemini đã cấu hình · '+esc(status.model):'Gemini: chưa cấu hình')+'</span><button class="text-btn" data-action="assistant-status">Kiểm tra lại</button></div>';}
 function tabs(){return '<div class="assist-tabs" role="tablist" aria-label="Chức năng trợ lý">'+[['chat','Hỏi đáp','sparkles'],['entry','Nhập thông minh','receipt'],['ocr','Quét hóa đơn','scan']].map(([id,label,i])=>'<button role="tab" aria-selected="'+(tab===id)+'" class="'+(tab===id?'active':'')+'" data-action="assistant-tab:'+id+'">'+icon(i)+label+'</button>').join('')+'</div>';}
 function cloudBtn(label,kind){return '<button class="btn cloud-btn" type="submit" value="cloud" title="'+(cloudEnabled()?'Gửi dữ liệu sau khi xác nhận':'Cấu hình Gemini API trong hướng dẫn README')+'"'+disabled(!cloudEnabled()||busy)+'>'+icon('sparkles')+label+'</button>';}
 function chatView(){return '<div class="assist-chat-layout"><section class="panel assist-chat-panel"><div class="panel-head"><div><h2>Trợ lý tài chính</h2><p>Hỏi về sổ thu chi của bạn. Không chỉnh sửa dữ liệu.</p></div><button class="text-btn" data-action="assistant-clear-chat">Xóa hội thoại</button></div><div class="chat-feed" id="chat-feed">'+(chat.length?chat.map(m=>'<div class="chat-message '+m.role+'"><span class="chat-avatar">'+icon(m.role==='user'?'other':'sparkles')+'</span><div><small>'+ (m.role==='user'?'Bạn':m.mode==='cloud'?'Gemini · có xác nhận':'Trợ lý cục bộ')+'</small><p>'+esc(m.text)+'</p></div></div>').join(''):'<div class="assist-empty"><img src="/logo.svg" alt=""><h3>Hôm nay đại đế muốn xem gì?</h3><p>Hỏi về số dư, chi tiêu, ngân sách hoặc công nợ.</p></div>')+(busy?'<div class="chat-thinking">Đang phân tích…</div>':'')+'</div><form id="assistant-chat-form"><label for="assistant-question">Câu hỏi</label><textarea id="assistant-question" rows="2" maxlength="2000" placeholder="Ví dụ: Tổng chi tiêu tháng này là bao nhiêu?" required>'+esc(question)+'</textarea><div class="assist-compose-actions"><small class="muted">Không tự chuyển tiền hoặc lưu giao dịch.</small><div>'+cloudBtn('Hỏi Gemini','chat')+'<button type="submit" value="local" class="btn primary"'+disabled(busy)+'>'+icon('send')+' Hỏi trợ lý</button></div></div></form></section><aside class="panel assist-suggestions"><h2>Câu hỏi gợi ý</h2>'+tips.map((t,i)=>'<button class="question-chip" data-action="assistant-question:'+i+'">'+esc(t)+icon('chevron')+'</button>').join('')+'<p class="muted">Câu hỏi cục bộ được tính từ dữ liệu đã ghi trong Ví Đại Đế. Kết quả AI online cần được kiểm tra lại.</p></aside></div>';}
 function entryView(){return '<section class="panel"><div class="panel-head"><div><h2>Ghi thu chi bằng câu văn</h2><p>Nhập nhiều khoản cùng lúc bằng tiếng Việt.</p></div></div><form id="assistant-entry-form"><label for="assistant-entry">Nội dung giao dịch</label><textarea id="assistant-entry" rows="4" maxlength="4000" required placeholder="Hôm nay ăn sáng 35k, cà phê 25k, đổ xăng 100k bằng tiền mặt">'+esc(entry)+'</textarea><div class="assist-examples">'+['Hôm nay ăn sáng 35k, cà phê 25k bằng tiền mặt','Hôm qua nhận lương 12tr5 qua ngân hàng','Chuyển 500k từ ngân hàng sang tiền mặt'].map((v,i)=>'<button class="question-chip" type="button" data-action="assistant-example:'+i+'">'+esc(v)+icon('chevron')+'</button>').join('')+'</div><div class="assist-compose-actions"><button type="button" class="btn secondary" data-action="assistant-voice"'+disabled(busy)+'>'+icon('mic')+' Nói tiếng Việt</button><div>'+cloudBtn('Phân tích Gemini','entry')+'<button class="btn primary" type="submit" value="local"'+disabled(busy)+'>'+icon('sparkles')+' Tách giao dịch</button></div></div></form></section>'+review();}
 function ocrView(){const engine=status?.ocr;
 return '<div class="ocr-grid"><section class="panel"><div class="panel-head"><div><h2>Ảnh hóa đơn</h2><p>PNG, JPEG, WEBP · tối đa 5 MiB.</p></div></div><label class="receipt-drop" for="assistant-image"><div class="receipt-preview">'+(image?'<img src="'+esc(image)+'" alt="Ảnh hóa đơn đã chọn">':'<span class="receipt-placeholder">'+icon('scan')+'<strong>Chọn ảnh hóa đơn</strong><small>Chụp rõ tổng tiền và ngày</small></span>')+'</div><input id="assistant-image" type="file" accept="image/png,image/jpeg,image/webp" aria-label="Chọn ảnh hóa đơn"'+disabled(busy)+'></label>'+(fileName?'<small class="muted">'+esc(fileName)+'</small>':'')+'<div class="ocr-engine"><strong>'+ (engine?.available?'OCR cục bộ sẵn sàng':'OCR cục bộ')+'</strong><small>'+esc(engine?.message||'Đang kiểm tra Tesseract…')+'</small></div><div class="settings-actions"><button class="btn primary" data-action="assistant-ocr:local"'+disabled(!image||busy||!engine?.available)+'>'+icon('scan')+' Đọc ảnh local</button><button class="btn cloud-btn" data-action="assistant-ocr:cloud"'+disabled(!image||busy||!cloudEnabled())+'>'+icon('sparkles')+' Đọc bằng Gemini</button>'+(image?'<button class="btn secondary" data-action="assistant-clear-image"'+disabled(busy)+'>Bỏ ảnh</button>':'')+'</div></section><section class="panel"><div class="panel-head"><div><h2>Văn bản hóa đơn</h2><p>Sửa kết quả OCR hoặc dán nội dung thủ công.</p></div></div><form id="assistant-receipt-form"><label for="assistant-receipt">Nội dung</label><textarea id="assistant-receipt" rows="10" maxlength="12000" required placeholder="Tên cửa hàng…&#10;Ngày…&#10;Tổng thanh toán…">'+esc(receiptText)+'</textarea><div class="assist-compose-actions"><small class="muted">'+esc(lastResult||'Không lưu ảnh vào database.')+'</small><button class="btn primary" type="submit"'+disabled(busy)+'>'+icon('receipt')+' Tạo bản nháp</button></div></form></section></div>'+review();}
 function field(name,label,control){return '<label>'+label+control+'</label>';}
 function review(){const set=draftSet();if(!set.drafts.length&&!set.warnings.length)return '';const data=localState();
 const rows=set.drafts.map((d,i)=>{
 const on=d.selected,attr=' data-draft="'+i+'"',dis=disabled(!on||busy),wallets=data.wallets.filter(w=>!w.archived),cats=data.categories.filter(c=>!c.archived&&c.type===d.type);
 const duplicate=data.transactions.some(t=>t.type===d.type&&t.amount===Number(d.amount)&&t.wallet===d.wallet&&t.date===d.date&&t.id!==d.client_id);
 const select=(n,op,req=true)=>'<select data-field="'+n+'"'+attr+dis+(req?' required':'')+'>'+op+'</select>';
 const optWallet=(current,exclude='')=>option('','Chọn ví',!current)+options(wallets.filter(w=>w.id!==exclude),current);
 return '<article class="draft-card'+(!on?' draft-disabled':'')+'"><div class="draft-head"><label class="check"><input type="checkbox" data-draft="'+i+'" data-field="selected"'+(on?' checked':'')+disabled(busy)+'> Chọn giao dịch '+(i+1)+'</label>'+(d.source_text?'<span class="pill">'+esc(d.source_text.slice(0,60))+'</span>':'')+'</div><div class="draft-fields">'+field('type','Loại',select('type',Object.entries(types).map(([k,v])=>option(k,v,k===d.type)).join('')))+field('amount','Số tiền (VNĐ)','<input type="number" inputmode="numeric" min="1" max="1000000000000" step="1" data-field="amount"'+attr+dis+' required value="'+esc(d.amount??'')+'">')+field('wallet','Ví nguồn',select('wallet',optWallet(d.wallet)))+(d.type==='transfer'?field('destination','Ví nhận',select('destination',optWallet(d.destination,d.wallet))):field('category','Danh mục',select('category',option('','Chọn danh mục',!d.category)+options(cats,d.category))))+field('date','Ngày','<input type="date" data-field="date"'+attr+dis+' required value="'+esc(d.date)+'">')+field('note','Ghi chú','<input data-field="note" maxlength="500"'+attr+dis+' value="'+esc(d.note)+'">')+'</div>'+(duplicate?'<small class="red-text">Có giao dịch cùng ngày, ví và số tiền. Kiểm tra để tránh ghi trùng.</small>':'')+'</article>';
 }).join('');
 return '<section class="panel draft-panel"><div class="panel-head"><div><h2>Kiểm tra trước khi ghi sổ</h2><p>Chỉnh sửa nội dung và bỏ chọn khoản không muốn lưu.</p></div><span class="pill good" id="draft-count">'+counts()+' giao dịch được chọn</span></div>'+(set.warnings.length?'<div class="draft-warnings">'+set.warnings.map(w=>'<div>'+esc(w)+'</div>').join('')+'</div>':'')+(set.drafts.length?'<form id="assistant-drafts-form">'+rows+'<div class="draft-footer"><small class="muted">Số dư chỉ cập nhật sau khi xác nhận.</small><button class="btn primary" type="submit"'+disabled(!counts()||busy)+'>'+icon('check')+' Ghi sổ đã chọn</button></div></form>':'')+'</section>';
 }
 function replaceDrafts(result,target){sets[target]={drafts:(result.drafts||[]).map(d=>({...d,client_id:mkId(),selected:true})),warnings:result.warnings||[]};}
 function cloudConsent(description){return confirm(description+'\n\nDữ liệu được gửi đến Gemini qua API và có thể phát sinh chi phí theo tài khoản API. Tiếp tục?');}
 async function process(kind,mode='local'){
 if(busy)return;let payload;
 if(kind==='chat'){if(!question.trim())return;payload={text:question.trim(),mode};if(mode==='cloud'&&!cloudConsent('Gửi câu hỏi, số liệu tổng hợp (bao gồm tên danh mục và câu trả lời cục bộ nếu có) đến Gemini. Không gửi toàn bộ lịch sử giao dịch.'))return;chat.push({role:'user',text:payload.text});question='';}
 if(kind==='entry'){if(!entry.trim())return;payload={text:entry,mode};if(mode==='cloud'&&!cloudConsent('Gửi câu văn và danh sách tên/ID ví, danh mục để nhận diện giao dịch.'))return;}
 if(kind==='ocr'){if(!image)return;payload={image,mode};if(mode==='cloud'&&!cloudConsent('Gửi toàn bộ ảnh hóa đơn đến Gemini. Ảnh có thể chứa thông tin riêng tư.'))return;}
 if(kind==='receipt'){if(!receiptText.trim())return;payload={text:receiptText};}
 if(mode==='cloud')payload.consent=true;
 const run=epoch;busy=true;if(active())assistant();
 try{const result=await api('assistant/'+({chat:'ask',entry:'parse',ocr:'ocr',receipt:'receipt-text'}[kind]),'POST',payload);if(run!==epoch)return;if(kind==='chat'){chat.push({role:'assistant',text:result.answer,mode:result.mode});chat=chat.slice(-40);}
 else if(kind==='entry')replaceDrafts(result,'entry');else{if(kind==='ocr'){receiptText=result.text;lastResult=result.mode==='cloud'?'Đã đọc bằng Gemini.':'Đã đọc cục bộ ('+result.language+').';}replaceDrafts(result,'ocr');}}
 catch(e){if(run===epoch){if(kind==='chat')chat.push({role:'assistant',text:e.message,mode:'local'});notify(e.message,true);}}
 finally{if(run===epoch){busy=false;if(active())assistant();}}
 }
 async function commit(){
 const current=draftSet(),selected=current.drafts.filter(d=>d.selected);
 if(!selected.length||busy)return;
 if(!confirm('Xác nhận ghi '+selected.length+' giao dịch đã chọn vào sổ?'))return;
 const run=epoch;busy=true;if(active())assistant();
 try{const payload=selected.map(({type,amount,wallet,destination,category,date,note,client_id})=>({type,amount:Number(amount),wallet,destination,category,date,note,client_id}));const r=await api('assistant/commit','POST',{confirm:true,drafts:payload});if(run!==epoch)return;setData(r.state);current.drafts=current.drafts.filter(d=>!d.selected);current.warnings=[];notify('Đã ghi '+r.inserted+' giao dịch mới.'+(r.inserted<selected.length?' Các giao dịch đã gửi trước được bỏ qua.':''));}
 catch(e){if(run===epoch)notify(e.message+' · Chưa xác nhận được kết quả; giữ nguyên bản nháp để thử lại.',true);}
 finally{if(run===epoch){busy=false;if(active())assistant();}}
 }
 function bindAssistant(){
 const q=$('#assistant-question');if(q)q.oninput=e=>question=e.target.value;
 const cf=$('#assistant-chat-form');if(cf)cf.onsubmit=e=>{e.preventDefault();process('chat',e.submitter?.value||'local');};
 const en=$('#assistant-entry');if(en)en.oninput=e=>entry=e.target.value;
 const ef=$('#assistant-entry-form');if(ef)ef.onsubmit=e=>{e.preventDefault();process('entry',e.submitter?.value||'local');};
 const r=$('#assistant-receipt');if(r)r.oninput=e=>receiptText=e.target.value;
 const rf=$('#assistant-receipt-form');if(rf)rf.onsubmit=e=>{e.preventDefault();process('receipt');};
 const imageInput=$('#assistant-image');if(imageInput)imageInput.onchange=async e=>{
  const f=e.target.files?.[0];if(!f)return;if(!['image/png','image/jpeg','image/webp'].includes(f.type)||f.size>5*1024*1024){notify('Chọn PNG, JPEG hoặc WEBP tối đa 5 MiB.',true);return;}
  const run=epoch;const reader=new FileReader();reader.onload=()=>{if(run!==epoch)return;image=String(reader.result);fileName=f.name.slice(0,150);if(active())assistant();};reader.onerror=()=>notify('Không đọc được ảnh.',true);reader.readAsDataURL(f);
 };
 const df=$('#assistant-drafts-form');if(df){df.oninput=e=>{const el=e.target;if(!el.dataset?.field)return;const d=draftSet().drafts[Number(el.dataset.draft)];if(!d)return;const field=el.dataset.field;d[field]=field==='selected'?el.checked:field==='amount'?(el.value===''?'':Number(el.value)):el.value;if(field==='type'){d.category='';d.destination='';}if(field==='type'||field==='selected'||field==='wallet'){assistant();}};df.onsubmit=e=>{e.preventDefault();commit();};}
 const feed=$('#chat-feed');if(feed&&chat.length)feed.scrollTop=feed.scrollHeight;
 }
 function assistant(){shell(statusRow()+tabs()+(tab==='chat'?chatView():tab==='entry'?entryView():ocrView()),'Trợ lý tài chính','Hỏi đáp, nhập giao dịch và đọc hóa đơn.',btn('Phân tích dòng tiền','chart','assistant-insights'));bindAssistant();ensureStatus();}
 const metric=(title,num,detail,cls='')=>'<article class="stat '+cls+'"><div class="stat-top"><span>'+title+'</span></div><strong>'+fmt(num)+'</strong><small>'+esc(detail)+'</small></article>';
 function insightsReport(x){const s=x.summary,f=x.forecast,a=x.anomalies;const top=s.categories.slice(0,6),max=Math.max(1,...top.map(c=>c.amount));const variance=s.expense-s.prevExpense;
 const cards='<div class="stats three">'+metric('Thu nhập',s.income,formatDay(s.start)+' – '+formatDay(s.end),'green')+metric('Chi tiêu',s.expense,'TB '+fmt(s.averageExpense)+'/ngày','red')+metric('Thu − chi',s.net,s.income?'Tỷ lệ: '+Math.round(s.net/s.income*100)+'%':'Không có thu nhập trong kỳ','blue')+'</div>';
 const comparison='<section class="panel"><div class="panel-head"><div><h2>So sánh chi tiêu</h2><p>'+formatDay(s.priorStart)+' – '+formatDay(s.priorEnd)+' (kỳ trước tương ứng)</p></div></div><div class="comparison-row"><span>Kỳ đã chọn</span><strong>'+fmt(s.expense)+'</strong><div class="progress-track"><div class="progress-fill" style="width:'+s.expense/Math.max(1,s.expense,s.prevExpense)*100+'%"></div></div></div><div class="comparison-row"><span>Kỳ trước</span><strong>'+fmt(s.prevExpense)+'</strong><div class="progress-track"><div class="progress-fill prior" style="width:'+s.prevExpense/Math.max(1,s.expense,s.prevExpense)*100+'%"></div></div></div><p class="muted">'+(variance>0?'Chi tăng '+fmt(variance):variance<0?'Chi giảm '+fmt(-variance):'Chi không đổi')+(s.prevExpense?' ('+(variance>=0?'+':'')+Math.round(variance/s.prevExpense*100)+'%)':'; kỳ trước không có chi tiêu')+'.</p></section>';
 const categories='<section class="panel"><div class="panel-head"><div><h2>Nhóm chi nhiều nhất</h2><p>Tỷ trọng theo dữ liệu đã ghi</p></div></div>'+(top.length?top.map(c=>'<div class="category-insight"><div><span>'+esc(c.name)+'</span><strong>'+fmt(c.amount)+'</strong></div><div class="progress-track"><div class="progress-fill" style="width:'+c.amount/max*100+'%"></div></div><small>'+Math.round(c.amount/s.expense*100)+'% tổng chi</small></div>').join(''):empty('Chưa có khoản chi','Thêm giao dịch để phân tích.'))+'</section>';
 const forecastCard='<section class="panel forecast-panel"><div class="panel-head"><div><h2>Dự báo dòng tiền '+f.horizon+' ngày</h2><p>'+formatDay(f.asOf)+' – '+formatDay(f.end)+'</p></div><span class="pill '+(f.confidence==='low'?'warn':'')+'">'+(f.confidence==='low'?'Ít dữ liệu lịch sử':'Ước tính')+'</span></div><div class="forecast-summary"><div><small>Số dư theo sổ hôm nay</small><strong>'+fmt(f.opening)+'</strong></div><div><small>Số dư ước tính</small><strong class="'+(f.endBalance<0?'red-text':'')+'">'+fmt(f.endBalance)+'</strong></div></div><div class="forecast-lines"><div><span>Thu/chi tương lai đã ghi</span><b>+'+fmt(f.recordedIn)+' / −'+fmt(f.recordedOut)+'</b></div><div><span>Lịch định kỳ dự kiến ('+f.occurrences+')</span><b>+'+fmt(f.plannedIncome)+' / −'+fmt(f.plannedExpense)+'</b></div><div><span>Ngoài lịch (trung bình 30 ngày)</span><b>+'+fmt(f.estimatedIncome)+' / −'+fmt(f.estimatedExpense)+'</b></div></div><p class="muted">'+esc(f.assumptions)+'</p>'+(f.overdue?'<p class="red-text">'+f.overdue+' kỳ đã đến hạn chưa được ghi; kiểm tra Lịch & hóa đơn.</p>':'')+'</section>';
 const anomalies='<section class="panel"><div class="panel-head"><div><h2>Khoản chi cần kiểm tra</h2><p>30 ngày gần đây · ≥3 lần trung vị cùng danh mục, chênh ít nhất 100.000 ₫</p></div></div>'+(a.length?a.map(t=>'<div class="notification-row"><span class="notice-icon warn">'+icon('alert')+'</span><div><strong>'+esc(t.note||t.category)+'</strong><small>'+formatDay(t.date)+' · '+esc(t.category)+' · '+t.ratio+' lần mức thường thấy</small></div><strong class="nowrap">'+fmt(t.amount)+'</strong></div>').join(''):empty('Chưa có khoản đủ điều kiện','Cần tối thiểu 3 khoản trước đó cùng danh mục.'))+'<p class="muted">Đây chỉ là dấu hiệu thống kê, không phải kết luận gian lận.</p></section>';
 return cards+'<div class="dashboard-grid">'+comparison+categories+'</div>'+forecastCard+'<div class="insight-bottom">'+anomalies+'</div>';
 }
 async function fetchInsights(){
 if(insightBusy)return;insightBusy=true;insightError='';const run=epoch;const source=localState();if(inInsights())insightPage();
 try{const out=await api('assistant/insights','POST',{month:insightMonth||now().slice(0,7),horizon});if(run!==epoch)return;insights=out;insightState=source;}catch(e){if(run===epoch)insightError=e.message;}finally{if(run===epoch){insightBusy=false;if(inInsights())insightPage();}}
 }
 function insightPage(){
 if(!insightMonth)insightMonth=now().slice(0,7);
 const controls='<label class="month-picker">'+icon('calendar')+'<input type="month" id="insight-month" max="'+now().slice(0,7)+'" aria-label="Tháng phân tích" value="'+esc(insightMonth)+'"></label><select id="insight-horizon" aria-label="Kỳ dự báo">'+[7,30,90].map(n=>option(String(n),n+' ngày',n===horizon)).join('')+'</select><button class="btn secondary" data-action="assistant-refresh-insights"'+disabled(insightBusy)+'>'+icon('refresh')+' Cập nhật</button>';
 shell((insightBusy?'<div class="panel muted">Đang tính từ dữ liệu sổ thu chi…</div>':insightError?'<div class="panel red-text">'+esc(insightError)+'</div>':insights?insightsReport(insights):'<div class="panel muted">Đang tải phân tích…</div>'),'Phân tích thông minh','Thói quen chi tiêu, khoản bất thường và dự báo dựa trên sổ thực tế.',controls);
 const m=$('#insight-month'),h=$('#insight-horizon');if(m)m.onchange=e=>{insightMonth=e.target.value||now().slice(0,7);fetchInsights();};if(h)h.onchange=e=>{horizon=Number(e.target.value);fetchInsights();};
 if(!insightBusy&&!insightError&&(!insights||insightState!==localState()))fetchInsights();
 }
 function voice(){const R=window.SpeechRecognition||window.webkitSpeechRecognition;if(!R){notify('Trình duyệt không hỗ trợ nhận dạng giọng nói. Có thể dùng tính năng đọc chính tả của bàn phím.',true);return;}if(recognition){try{recognition.stop();}catch{}return;}
 if(!confirm('Nhận dạng giọng nói bằng dịch vụ của trình duyệt; trình duyệt có thể gửi âm thanh qua mạng. Tiếp tục?'))return;
 const run=epoch;const rec=new R();recognition=rec;rec.lang='vi-VN';rec.interimResults=false;rec.continuous=false;rec.onstart=()=>notify('Đang nghe… hãy đọc khoản thu chi.');rec.onresult=e=>{if(run!==epoch)return;const text=Array.from(e.results).map(r=>r[0].transcript).join(' ');entry=(entry.trim()?entry.trim()+'; ':'')+text;if(active())assistant();notify('Đã nhận dạng. Kiểm tra câu văn trước khi tách giao dịch.');};rec.onerror=e=>{if(run===epoch)notify('Không nhận dạng được: '+String(e.error||'lỗi microphone'),true);};rec.onend=()=>{if(recognition===rec)recognition=null;};try{rec.start();}catch{recognition=null;notify('Không mở được microphone.',true);}}
 async function handle(parts){
 const [a,b]=parts;
 if(a==='assistant-tab'){if(busy){notify('Chờ xử lý hiện tại hoàn tất.',true);return;}tab=b;assistant();return;}
 if(a==='assistant-status'){status=null;statusError=false;assistant();return;}
 if(a==='assistant-clear-chat'){if(!busy){chat=[];assistant();}return;}
 if(a==='assistant-question'){if(!busy){question=tips[Number(b)]||'';assistant();$('#assistant-question')?.focus?.();}return;}
 if(a==='assistant-example'){const examples=['Hôm nay ăn sáng 35k, cà phê 25k bằng tiền mặt','Hôm qua nhận lương 12tr5 qua ngân hàng','Chuyển 500k từ ngân hàng sang tiền mặt'];if(!busy){entry=examples[Number(b)]||'';assistant();}return;}
 if(a==='assistant-voice'){voice();return;}
 if(a==='assistant-ocr'){await process('ocr',b);return;}
 if(a==='assistant-clear-image'){image='';fileName='';assistant();return;}
 if(a==='assistant-insights'){ctx.navigate('insights');return;}
 if(a==='assistant-refresh-insights'){await fetchInsights();return;}
 }
 return {pages:{assistant,insights:insightPage},handle,reset};
}
