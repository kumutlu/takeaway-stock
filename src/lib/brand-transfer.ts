import type {Firestore} from 'firebase-admin/firestore';
import {BRANDS, canonicalBrand} from './brands';
import {parseBrandTags} from './product-utils';

const projectId='00000000-0000-4000-8000-000000000001';
const ids=["06809691-778a-4cbb-8ed5-8f07498e18f3","9b274303-a395-4620-a4d5-551013cd5a5e","734d533a-9ff2-4b95-9fa9-dcb7e316c539","d3e45e6c-b402-40a8-aac0-33876571ed5d"];

export async function consolidateBrands(db:Firestore) {
  const marker=db.doc('migration/brands-v1');
  return db.runTransaction(async tx=>{
    if((await tx.get(marker)).exists)return;
    const scoped=(name:string)=>db.collection(name).where('projectId','==',projectId);
    const brands=await tx.get(scoped('brand'));
    const products=await tx.get(scoped('product'));
    const labels=new Map(brands.docs.map(d=>[d.id,canonicalBrand(d.get('name'))]));
    if(!products.size || ids.some((id,i)=>labels.get(id)!==BRANDS[i]) || [...labels.values()].some(x=>!x))
      throw Error('Brand inventory changed, review before proceeding');
    const previous:Record<string,unknown>={};
    const totals=[0,0,0,0];
    const now=new Date();
    for(const d of products.docs){
      const {brandId,brandLabel,brandTags}=d.data();
      const label=canonicalBrand(brandLabel);
      if(!label || (brandId && labels.get(brandId)!==label))throw Error('Check product brand '+d.id);
      const index=BRANDS.indexOf(label);
      totals[index]++;
      const tags=parseBrandTags(label);
      if(brandId===ids[index] && brandLabel===label && JSON.stringify(brandTags)===JSON.stringify(tags))continue;
      previous[d.id]={brandId:brandId??null,brandLabel,brandTags:brandTags??[]};
      tx.update(d.ref,{brandId:ids[index],brandLabel:label,brandTags:tags,updatedAt:now});
    }
    for(const d of brands.docs){
      const index=ids.indexOf(d.id);
      if(index<0)tx.delete(d.ref);
      else if(d.get('name')!==BRANDS[index])tx.update(d.ref,{name:BRANDS[index],updatedAt:now});
    }
    tx.create(marker,{projectId,completedAt:now,productCount:products.size,totals,changed:Object.keys(previous).length});
    tx.create(marker.collection('backup').doc('original'),{brands:brands.docs.map(d=>d.data()),previous});
  });
}
