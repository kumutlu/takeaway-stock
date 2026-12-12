import assert from 'node:assert/strict';
import {store} from '../src/lib/firebase/admin';
import {prisma} from '../src/lib/db';
// This test never uses real Firestore.
const rows=new Map<string,any>();
const snapshot=(key:string)=>({exists:rows.has(key),data:()=>rows.get(key)});
Object.assign(store,{
 collection:(name:string)=>({doc:(id:string)=>({key:name+'/'+id,get:()=>snapshot(name+'/'+id)}),
 where:(field:string,op:string,value:any)=>({get:()=>({docs:[...rows.entries()].filter(([k,r])=>k.startsWith(name+'/')&&r[field]===value).map(([k])=>snapshot(k))})})}),
 runTransaction:async(fn:any)=>fn({get:(r:any)=>r.get(),create:(r:any,data:any)=>rows.set(r.key,data),update:(r:any,data:any)=>rows.set(r.key,{...rows.get(r.key),...data})})
});
const p=await prisma.project.create({data:{name:'Test',code:'ABC',appSetting:{create:{}}}});
assert.equal((await prisma.appSetting.findUnique({where:{projectId:p.id}}))?.criticalPercent,50);
await assert.rejects(prisma.project.create({data:{name:'Collision',code:'ABC'}}));
const product=await prisma.product.create({data:{projectId:p.id,itemName:'Tomato',brandTags:[],brandLabel:'Local',supplierName:'Sample',supplierId:'s',storage:'AMBIENT'}});
assert.equal(await prisma.product.findFirst({where:{projectId:'elsewhere',id:product.id}}),null);
assert.equal((await prisma.product.findMany({where:{AND:[{projectId:p.id},{OR:[{itemName:{contains:'TOM',mode:'insensitive'}}]}]}})).length,1);
async function count(fail:boolean){
 await prisma.$transaction(async tx=>{
  await tx.product.update({where:{id:product.id},data:{currentStock:10}});
  if(fail)throw Error('rollback');
  await tx.stockMovement.create({data:{type:'COUNT',quantity:10,productId:product.id}});
 });
}
await assert.rejects(count(true));
assert.equal(rows.get('product/'+product.id).currentStock,0);
await count(false);
assert.equal(rows.get('product/'+product.id).currentStock,10);
assert.equal((await prisma.stockMovement.findMany({where:{productId:product.id}})).length,1);
console.log('Passed: defaults, uniqueness, isolation, filters, rollback and stock ledger');
