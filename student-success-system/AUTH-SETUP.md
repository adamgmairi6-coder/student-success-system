# Account setup (staging first)
Existing main remains untouched. This version adds Google OAuth sign-up/sign-in,
D1 account records, seven-day revocable cookie sessions, and explicit cloud saving
of tasks and grades. No password is collected; Google handles account recovery.
Guest mode remains available. Do not enter real student data until live testing.
1. In Cloudflare, verify Workers and D1 are on Free. Create a D1 database named
   student-success-accounts. Copy its database ID (not a secret).
2. Run the migrations/0001_accounts.sql SQL in the D1 console, or apply via Wrangler.
3. Add the following property to wrangler.jsonc, using the actual D1 ID:
   "d1_databases": [{"binding":"DB","database_name":"student-success-accounts","database_id":"YOUR_REAL_DATABASE_ID"}]
4. In Google Cloud Console create a Web application OAuth client; configure
   the consent screen, initially with test users only. Set redirect URI to
   https://student-success-system.adamgomairi48.workers.dev/api/auth/callback
   (for staging, use the actual staging origin instead and update PUBLIC_ORIGIN).
5. In Cloudflare Worker Settings > Variables and Secrets, set GOOGLE_CLIENT_ID
   and GOOGLE_CLIENT_SECRET as secrets. Never commit the secret to GitHub.
6. Deploy from the auth-d1 branch to a separate staging Worker first; set
   the config name and PUBLIC_ORIGIN to the staging name and URL, and use
   separate test D1 database. Root directory remains
   student-success-system/student-success-system. Build: npm run build.
   Deploy: npx wrangler deploy (no --assets override).
7. Test sign-in, logout, rejected cross-origin requests, saving and loading
   data in another browser, two different accounts, and conflict behavior.
   Confirm Google consent screen is appropriate for the intended audience.
8. Only after verifying staging, merge the changes into main and deploy the
   production config. Keep the previous deployment available for rollback.
No billing integration, email/password login or custom password recovery is implemented.
Cloud sync is explicit via Save to cloud. Guest browser data is not imported automatically.
