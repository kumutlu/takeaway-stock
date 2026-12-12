# Takeaway Stock on Firebase

The source for the initial App Hosting rollout is an archive. Pushing to this branch does not deploy it. Use Node 22, npm ci and npx prisma generate for the legacy types and import client. Set NEXT_PUBLIC_FIREBASE_API_KEY to the public Web app key for takeaway-stock at build and runtime. Do not upload a PostgreSQL URL, service account file or any local .env files. The runtime uses Application Default Credentials.

## Cutover

1. Confirm the existing app is readable. Stop writes on all devices for the duration of the transfer. Keep the original database intact.
2. Run scripts/transfer.command on the original Mac to count rows in a repeatable-read snapshot. The source guard checks the Supabase project. Verify project, user and product counts. Elsewhere use node --env-file=PATH scripts/migrate-stock.mjs with the same source pooler URL.
3. Use an authorised Google account with Firebase Auth and Firestore privileges via Application Default Credentials. Run scripts/transfer.command --apply --activate to import and verify, then enable the sign-in page. Without --activate the site remains locked. Conflicting identities or different existing rows halt the import. Do not delete destination records on failure. Resolve differences before retrying.
4. Check Google login, staff approval, product counts, suppliers and current orders before entering new stock. Email-password users must request a password reset. Passwords and browser push subscriptions are excluded. Configure VAPID credentials and a scheduler separately before using reminders. Users must opt in again.
5. Keep the old deployment as a fallback. After any new writes, reconcile changes before switching back. There is no live replication.

Run node --import tsx scripts/check-stock.ts for isolated repository tests. Do not use legacy seed, db push or import scripts against production.
