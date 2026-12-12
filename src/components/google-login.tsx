'use client';
import {useState} from 'react';
import {getApps,initializeApp} from 'firebase/app';
import {getAuth,GoogleAuthProvider,signInWithPopup,signOut} from 'firebase/auth';
import {finishGoogle} from '@/app/(auth)/login/actions';
export default function GoogleLogin(){
 const [error,setError]=useState('');
 const [busy,setBusy]=useState(false);
 async function login(){
  setBusy(true);setError('');
  try {
   const app=getApps()[0]??initializeApp({apiKey:process.env.NEXT_PUBLIC_FIREBASE_API_KEY,authDomain:'takeaway-stock.firebaseapp.com',projectId:'takeaway-stock'});
   const auth=getAuth(app);
   const {user}=await signInWithPopup(auth,new GoogleAuthProvider());
   const token=await user.getIdToken();
   await signOut(auth);
   await finishGoogle(token);
  }catch{setError('Unable to sign in. Allow pop-ups and try again.')}
  finally{setBusy(false)}
 }
 return <div className="mt-6"><button disabled={busy} onClick={login} className="ui-btn ui-focus w-full py-3 text-sm">{busy?'Signing in…':'Continue with Google'}</button>{error&&<p role="alert">{error}</p>}</div>
}
