// Server-only Firestore repository. Prisma is used for the existing domain types only.
import type {PrismaClient} from '@prisma/client';
import type {Transaction,DocumentReference} from 'firebase-admin/firestore';
import {randomUUID} from 'node:crypto';
import {store} from './firebase/admin';
type Row=Record<string,any>;
type Unit={tx:Transaction;writes:Array<()=>void>};
const defaults:Row={
 project:{},user:{role:'STAFF',isActive:true},supplier:{},brand:{},
 product:{brandId:null,brandTags:[],status:'ACTIVE',optionalNote:'CORE',orderDay:null,inventoryCheckDay:null,minimumOrder:null,currentStock:0,parLevel:0,unit:null,lastCountDate:null,nextCheckDate:null,notes:null,isActive:true},
 stockMovement:{userId:null,notes:null,previousStock:null,newStock:null},
 orderNeed:{userId:null,notes:null,done:false},inventoryCheck:{},orderSuggestion:{},auditLog:{},
 appSetting:{criticalPercent:50,lowStockThreshold:'PAR_LEVEL'},pushSubscription:{userId:null}
};
function matches(row:Row,where:Row):boolean{
 return Object.entries(where).every(([k,v])=>{
  if(k==='AND')return v.every((w:Row)=>matches(row,w));
  if(k==='OR')return v.some((w:Row)=>matches(row,w));
  if(k==='projectId_name')return matches(row,v);
  if(k==='product')return !!row.product&&matches(row.product,v);
  if(v instanceof Date)return row[k]?.getTime()===v.getTime();
  if(v && typeof v==='object'){
   if(Array.isArray(v.in))return v.in.includes(row[k]);
   if(typeof v.contains==='string')return String(row[k]??'').toLowerCase().includes(v.contains.toLowerCase());
   throw Error('Unsupported filter: '+k);
  }
  return v!==undefined&&row[k]===v;
 });
}
function hydrate(data:Row):Row{
 return Object.fromEntries(Object.entries(data).map(([key,value])=>[key,value?.toDate instanceof Function?value.toDate():value]));
}
function ref(model:string,id:string|number){
 if(!id||String(id).includes('/')||['.','..'].includes(String(id)))throw Error('Invalid record id');
 return store.collection(model).doc(String(id));
}
async function read(model:string,args:Row,u?:Unit):Promise<Row[]>{
 const where={...args.where};
 const flat=Object.assign({},where,...(where.AND??[]),where.projectId_name);
 let rows:Row[]=[];
 if(flat.id!==undefined){
  if(!flat.id)return [];
  const r=ref(model,flat.id);
  const d=u?await u.tx.get(r):await r.get();
  if(d.exists)rows=[hydrate(d.data()!)];
 }else{
  const key=['projectId','productId','userId','email','code','endpoint','weekStart','supplierId'].find(k=>typeof flat[k]==='string'||flat[k] instanceof Date);
  const col=store.collection(model);
  const q=key?col.where(key,'==',flat[key]):col;
  const docs=u?await u.tx.get(q):await q.get();
  rows=docs.docs.map(d=>hydrate(d.data()));
 }
 const related=async(m:string,id:string)=>id?(await read(m,{where:{id}},u))[0]??null:null;
 if(model==='pushSubscription'&&where.user){
  const filter=where.user;
  const needs=await read('orderNeed',{where:filter.project.products.some.orderNeeds.some,include:{product:true}},u);
  const projects=new Set(needs.map(n=>n.product?.projectId));
  const users=await read('user',{where:{isActive:true,...(filter.projectId?{projectId:filter.projectId}:{})}},u);
  const allowed=new Set(users.filter(x=>projects.has(x.projectId)).map(x=>x.id));
  rows=rows.filter(r=>allowed.has(r.userId));delete where.user;
 }
 if(where.product||args.include?.product){
  await Promise.all(rows.map(async r=>{r.product=await related('product',r.productId)}));
 }
 rows=rows.filter(r=>matches(r,where));
 if(args.include?._count){
  const products=await read('product',{where:{projectId:flat.projectId}},u);
  for(const r of rows)r._count={products:products.filter(p=>p.supplierId===r.id).length};
 }
 for(const r of rows){
  if(args.include?.project)r.project=await related('project',r.projectId);
  if(args.include?.user)r.user=await related('user',r.userId);
  if(args.include?.stockMovements)r.stockMovements=await read('stockMovement',{where:{productId:r.id},...args.include.stockMovements},u);
  if(!args.include?.product)delete r.product;
 }
 const order:Row[]=[args.orderBy??[]].flat();
 rows.sort((a,b)=>{
  for(const field of order)for(const [k,dir] of Object.entries(field)){
   if(a[k]<b[k])return dir==='desc'?1:-1;
   if(a[k]>b[k])return dir==='desc'?-1:1;
  }return 0;
 });
 if(args.distinct){
  const seen=new Set();
  rows=rows.filter(r=>{const key=JSON.stringify(args.distinct.map((k:string)=>r[k]));if(seen.has(key))return false;seen.add(key);return true});
 }
 if(args.select)rows=rows.map(r=>Object.fromEntries(Object.keys(args.select).filter(k=>args.select[k]).map(k=>[k,r[k]])));
 return args.take===undefined?rows:rows.slice(0,args.take);
}
async function atomic<T>(fn:(u:Unit)=>Promise<T>){
 return store.runTransaction(async tx=>{
  const u:Unit={tx,writes:[]};
  const result=await fn(u);
  for(const write of u.writes)write();
  return result;
 });
}
async function insert(model:string,input:Row,u:Unit){
 const {appSetting,...fields}=input;
 const row:Row={...defaults[model],id:randomUUID(),createdAt:new Date(),...fields};
 if(['project','user','product','brand','supplier','orderNeed','appSetting'].includes(model))row.updatedAt=new Date();
 if(model==='user')row.email=row.email.trim().toLowerCase();
 const unique:Row={project:['code'],user:['email'],orderNeed:['productId','weekStart'],supplier:['projectId','name'],brand:['projectId','name'],appSetting:['projectId'],pushSubscription:['endpoint']};
 if(unique[model]){
  const where=Object.fromEntries(unique[model].map((k:string)=>[k,row[k]]));
  if((await read(model,{where},u)).length)throw Error('Record already exists');
 }
 const r=ref(model,row.id);
 u.writes.push(()=>u.tx.create(r,clean(row)));
 if(appSetting?.create)await insert('appSetting',{projectId:row.id,...appSetting.create},u);
 return row;
}
function clean(row:Row){return Object.fromEntries(Object.entries(row).filter(([,v])=>v!==undefined))}
function repository(unit?:Unit){
 const db:Row={};
 for(const m of Object.keys(defaults)){
  const write=(fn:(u:Unit)=>Promise<any>)=>unit?fn(unit):atomic(fn);
  const mutate=(args:Row,op:string)=>write(async u=>{
   const rows=await read(m,{where:args.where},u);
   if(op==='upsert'&&!rows.length)return insert(m,args.create,u);
   if(!op.endsWith('Many')&&rows.length!==1)throw Error('Expected exactly one record');
   for(const row of rows){
    const r=ref(m,row.id);
    if(op.startsWith('delete')){u.writes.push(()=>u.tx.delete(r));continue}
    const changes=clean(args.data??args.update);
    if(row.updatedAt)changes.updatedAt=new Date();
    for(const [k,v] of Object.entries(changes))if(typeof v?.increment==='number')changes[k]=row[k]+v.increment;
    if(Object.keys(changes).length)u.writes.push(()=>u.tx.update(r,changes));
    Object.assign(row,changes);
   }
   return op.endsWith('Many')?{count:rows.length}:rows[0];
  });
  const first=async(a:Row)=>(await read(m,a,unit))[0]??null;
  db[m]={findMany:(a:Row)=>read(m,a,unit),findUnique:first,findFirst:first,
   count:async(a:Row)=>(await read(m,a,unit)).length,
   groupBy:async(a:Row)=>{
    const key=a.by[0],counts=new Map();
    for(const r of await read(m,a,unit))counts.set(r[key],(counts.get(r[key])??0)+1);
    return [...counts].map(([v,n])=>({[key]:v,_count:{[key]:n}}));
   },
   create:(a:Row)=>write(u=>insert(m,a.data,u)),
   ...Object.fromEntries(['update','updateMany','upsert','delete','deleteMany'].map(op=>[op,(a:Row)=>mutate(a,op)]))
  };
 }
 db.$transaction=(callback:(tx:Row)=>Promise<unknown>)=>atomic(u=>callback(repository(u)));
 return db;
}
export const prisma=repository() as unknown as PrismaClient;
