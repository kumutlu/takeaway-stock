import {getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
const app=getApps()[0] ?? initializeApp({projectId:'takeaway-stock'});
export const identity=getAuth(app);
export const store=getFirestore(app);
