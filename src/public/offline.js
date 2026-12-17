// Store approved drafts only; separate database per user and workspace.
let scope='', dbPromise;
export function setDraftScope(user,workspace){const next=user&&workspace?String(user)+'-'+String(workspace):'';if(next!==scope){if(dbPromise)dbPromise.then(db=>db.close()).catch(()=>{});dbPromise=undefined;scope=next;}}
function open(){if(!scope)return Promise.reject(Error('Chưa chọn không gian.'));if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{const req=indexedDB.open('vi-dai-de-v5-drafts-'+scope,1);req.onupgradeneeded=()=>req.result.createObjectStore('drafts',{keyPath:'client_id'});req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);});return dbPromise;}
async function op(mode,fn){const db=await open();return new Promise((resolve,reject)=>{const t=db.transaction('drafts',mode),r=fn(t.objectStore('drafts'));t.oncomplete=()=>resolve(r.result);t.onerror=()=>reject(t.error);t.onabort=()=>reject(t.error);});}
export const listDrafts=()=>op('readonly',s=>s.getAll());
export const queueDraft=d=>op('readwrite',s=>s.put(d));
export const removeDraft=id=>op('readwrite',s=>s.delete(id));
export const clearDrafts=()=>op('readwrite',s=>s.clear());
