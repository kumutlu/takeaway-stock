import { cookies } from 'next/headers';
import { identity, store } from './admin';

export async function ready(){
  return (await store.doc('migration/status').get()).data()?.ready===true;
}
export async function currentUser(){
  const token=cookies().get('__session')?.value;
  if(!token || !await ready())return null;
  const u=await identity.verifySessionCookie(token,true).catch(()=>null);
  return u?.email_verified && u.email ? {id:u.uid,email:u.email.trim().toLowerCase()} : null;
}
export async function startSession(token:string){
  if(!await ready())throw Error("Migration pending");
  const u=await identity.verifyIdToken(token,true);
  if(!u.email_verified || !u.email || Date.now()/1000-u.auth_time>300)throw Error('Please verify your email and sign in again.');
  const expiresIn=14*86400000;
  const value=await identity.createSessionCookie(token,{expiresIn});
  cookies().set('__session',value,{maxAge:expiresIn/1000,httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/'});
}
export function clearSession(){cookies().delete('__session')}
export async function firebaseRequest(method:string, body:Record<string,string>){
  const response=await fetch('https://identitytoolkit.googleapis.com/v1/accounts:'+method+'?key='+process.env.NEXT_PUBLIC_FIREBASE_API_KEY,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,returnSecureToken:true}),cache:'no-store'});
  if(!response.ok)throw Error('Authentication failed');
  return response.json() as Promise<{idToken:string,localId:string, email:string}>;
}
