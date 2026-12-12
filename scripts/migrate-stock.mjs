// node --env-file=.env scripts/migrate-stock.mjs [--apply] [--activate]
// Requires ADC on the destination and read access to the source PostgreSQL database.
import {PrismaClient} from '@prisma/client';
import {initializeApp} from 'firebase-admin/app';
import {getFirestore,Timestamp} from 'firebase-admin/firestore';
import {getAuth} from 'firebase-admin/auth';
import {deepStrictEqual as equal} from 'node:assert';
const sql=new PrismaClient();
const models=['project','user','supplier','brand','product','stockMovement','orderNeed','inventoryCheck','orderSuggestion','auditLog','appSetting'];
const snapshot=()=>sql.$transaction(models.map(m=>sql[m].findMany({orderBy:{id:'asc'}})),{isolationLevel:'RepeatableRead'});
const normalize=x=>JSON.parse(JSON.stringify(x,(_,v)=>v instanceof Timestamp?v.toDate().toISOString():v));
async function run(){
 const source=new URL(process.env.DATABASE_URL);
 if(source.username!=='postgres.euteilsppfbpvnxiwpxc'||!source.hostname.endsWith('.pooler.supabase.com'))throw Error('Wrong source project');
 const data=await snapshot();
 for(const [i,rows] of data.entries()) console.log(models[i],rows.length);
 if(!data[0].length||!data[1].some(u=>u.isActive&&u.role==='ADMIN'))throw Error('No active admin or empty source');
 if(!process.argv.includes('--apply'))return;
 const app=initializeApp({projectId:'takeaway-stock'});
 const db=getFirestore(app),auth=getAuth(app);
 const ready=db.doc('migration/status');
 if((await ready.get()).data()?.ready)throw Error('Destination is already live');
 for(const u of data[1]){
  const user=await auth.getUserByEmail(u.email).catch(e=>{if(e.code!=='auth/user-not-found')throw e;return null});
  if(user && user.uid!==u.id)throw Error('Identity conflict. Review before importing.');
  if(!user)await auth.createUser({uid:u.id,email:u.email,emailVerified:false});
 }
 // Never overwrite a destination record. Reruns verify existing rows before resuming.
 for(const [i,rows] of data.entries()){
  const col=db.collection(models[i]);
  const existing=await col.get();
  const ids=new Set(rows.map(r=>String(r.id)));
  if(existing.docs.some(d=>!ids.has(d.id)))throw Error('Unexpected destination rows: '+models[i]);
  for(let n=0;n<rows.length;n+=100){
   const part=rows.slice(n,n+100);
   const refs=part.map(r=>col.doc(String(r.id)));
   const before=await db.getAll(...refs);
   const batch=db.batch();
   let changed=false;
   before.forEach((d,k)=>{
    if(d.exists)equal(normalize(d.data()),normalize(part[k]));
    else{batch.create(d.ref,part[k]);changed=true}
   });
   if(changed)await batch.commit();
   (await db.getAll(...refs)).forEach((d,k)=>equal(normalize(d.data()),normalize(part[k])));
  }
 }
 equal(normalize(await snapshot()),normalize(data));
 if(process.argv.includes('--activate'))await ready.create({ready:true,verifiedAt:new Date()});
 console.log('Verified all imported records. Browser push subscriptions require re-enrolment.');
}
run().catch(e=>{console.error('Migration stopped:',e.code||e.name,e.name==='AssertionError'?'Data mismatch':e.name==='PrismaClientInitializationError'?'Could not connect to Supabase':e.message.split('\n')[0]);process.exitCode=1}).finally(()=>sql.$disconnect());
