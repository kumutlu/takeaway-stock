import assert from 'node:assert/strict';
import {consolidateBrands} from '../src/lib/brand-transfer.ts';
import {BRANDS,canonicalBrand} from '../src/lib/brands.ts';
const names=["Wrap'nBowl"," Wrap'nBowl","WranBowlco","LEB+NOM","Eugreeka!","test","Wrap n bowl","WrapnBowlco","LEB+NOM | Eugreeka!","Wrapnbowl","Costco","Cling Film","Wrap’nBowl","Generic"];
const ids=["06809691-778a-4cbb-8ed5-8f07498e18f3","1d647942-9fd2-4e53-ae17-78b3bd8814f4","3aa48e47-1b7c-4b6e-b38f-0c0f9ef53dfb","734d533a-9ff2-4b95-9fa9-dcb7e316c539","9b274303-a395-4620-a4d5-551013cd5a5e","9d688bcc-f595-4249-a033-e95411e222da","a4afde07-7c0e-4698-927a-56e742180f41","b2a51f4f-543a-4015-a0bf-5f55788d5179","d3e45e6c-b402-40a8-aac0-33876571ed5d","d590ba42-94aa-4f95-96f6-4430b45fa420","de75385f-c0d2-4da9-9ad7-fe80445e6c96","f2a00832-d601-4cce-a19f-f7dd7dba7533","f47a041f-6bb9-486f-9f58-0a1f9f55c429","f52486c3-2d58-4d23-bd6f-81a4fb71714c"];
const expected=[0,0,0,2,1,0,0,0,3,0,0,0,0,0];
const brands=names.map((name,i)=>({id:ids[i],ref:ids[i],get:()=>name,data:()=>({name,id:ids[i]})}));
const products=names.map((name,i)=>({id:'p'+i,ref:'p'+i,data:()=>({brandId:ids[i],brandLabel:name,brandTags:[]})}));
const updated=new Map(),removed=[],created=new Map();
const tx={get:async name=>name==='brand'?{docs:brands}:name==='product'?{docs:products,size:products.length}:{exists:created.has(name)},update:(k,v)=>updated.set(k,v),delete:k=>removed.push(k),create:(k,v)=>created.set(k,v)};
const marker={collection:()=>({doc:()=> 'backup'})};
const db={doc:()=>marker,collection:k=>({where:()=>k}),runTransaction:fn=>fn(tx)};
await consolidateBrands(db);
assert.equal(removed.length,10);
assert.equal(created.get('backup').brands.length,14);
for(const [i,n] of names.entries()){
 assert.equal(canonicalBrand(n),BRANDS[expected[i]]);
 assert.equal(updated.get('p'+i).brandLabel,BRANDS[expected[i]]);
 assert(!removed.includes(updated.get('p'+i).brandId));
}
assert.deepEqual(updated.get('p8').brandTags,['Eugreeka!','LEB+NOM']);
assert.equal(canonicalBrand('other'),undefined);
await consolidateBrands(db);
assert.equal(removed.length,10);
console.log('All 14 labels, shared tags, backup, 4 surviving IDs and retry passed');
