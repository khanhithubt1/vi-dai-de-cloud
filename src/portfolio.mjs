import {randomUUID} from 'node:crypto';
export function createPortfolio({db,err,atom,clean,optional,money,id,state}){
 db.exec(`CREATE TABLE IF NOT EXISTS assets(id TEXT PRIMARY KEY,name TEXT NOT NULL,kind TEXT NOT NULL,symbol TEXT NOT NULL,unit TEXT NOT NULL,quantity REAL NOT NULL,cost INTEGER NOT NULL,price INTEGER NOT NULL,note TEXT NOT NULL,updated TEXT NOT NULL);`);
 function fields(b){
  if(!['gold','stock','fund','property','other'].includes(b.kind))err('Loại tài sản không hợp lệ.');
  const q=b.quantity;if(!Number.isFinite(q)||q<=0||q>1e7||Math.abs(q*1e6-Math.round(q*1e6))>1e-2)err('Số lượng phải dương, tối đa 6 chữ số thập phân.');
  const cost=money(b.cost),price=money(b.price);if(cost<0||price<0||q*Math.max(cost,price)>1e12)err('Giá trị tài sản không hợp lệ.');
  return [clean(b.name),b.kind,optional(b.symbol??'',30),clean(b.unit,30),q,cost,price,optional(b.note??'')];
 }
 const fullState=()=>({assets:db.prepare('SELECT * FROM assets ORDER BY kind,name,id').all()});
 function restore(b){if(b.assets===undefined)return;if(!Array.isArray(b.assets)||b.assets.length>1000)err('Tài sản sao lưu không hợp lệ.');const insert=db.prepare('INSERT INTO assets VALUES(?,?,?,?,?,?,?,?,?,?)');for(const x of b.assets)insert.run(id(x.id),...fields(x),typeof x.updated==='string'&&x.updated.length<80?x.updated:new Date().toISOString());}
 function route(p,m,b){const match=p.match(/^\/api\/assets(?:\/([^/]+))?$/);if(!match)return;const key=match[1]?id(match[1]):null;if(m==='GET'&&!key)return {status:200,result:fullState()};if(key&&!db.prepare('SELECT 1 FROM assets WHERE id=?').get(key))err('Tài sản không tồn tại.',404);
  if(m==='POST'&&!key){if(db.prepare('SELECT count(*) n FROM assets').get().n>=1000)err('Tối đa 1000 tài sản.');db.prepare('INSERT INTO assets VALUES(?,?,?,?,?,?,?,?,?,?)').run(randomUUID(),...fields(b),new Date().toISOString());return {status:201,result:state()};}
  if(m==='PUT'&&key){db.prepare('UPDATE assets SET name=?,kind=?,symbol=?,unit=?,quantity=?,cost=?,price=?,note=?,updated=? WHERE id=?').run(...fields(b),new Date().toISOString(),key);return {status:200,result:state()};}
  if(m==='DELETE'&&key){db.prepare('DELETE FROM assets WHERE id=?').run(key);return {status:200,result:state()};}err('Phương thức không hợp lệ.',405);
 }
 return {route,fullState,restore,clear:()=>db.exec('DELETE FROM assets')};
}
