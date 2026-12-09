# PayPal Sandbox — Student Success System

This branch integrates a monthly USD 4.99 test membership. No live payment
endpoint is included. The production Worker is explicitly excluded and the
existing production wrangler.jsonc is unchanged. All previous free tools and
Google sign-in remain; test Premium adds a server-authorized JSON account backup.
AI features remain planned, not included in membership.

## Set up a separate test environment (no real charges)

1. In https://developer.paypal.com/dashboard/ sign in to PayPal Developer.
   Select Sandbox, Apps & Credentials, create or choose a sandbox REST app.
   Never copy secrets into GitHub, chat, or the frontend. Use a sandbox business
   merchant and a sandbox personal buyer (Sandbox Accounts).
2. Create a Sandbox product and a fixed plan (USD 4.99 every month, indefinite,
   no setup fee, trial or tax). Use the Subscriptions REST API or the sandbox
   merchant subscription dashboard if available. Copy the returned P- plan ID.
   Reference: https://developer.paypal.com/docs/subscriptions/integrate/
3. Create a **separate** free D1 database and Worker named
   student-success-paypal-sandbox. Do not bind the production database.
   From this project directory, copy wrangler.sandbox.example.jsonc to
   wrangler.sandbox.jsonc, fill the actual new database ID, Worker origin and
   sandbox plan ID. Authenticate Wrangler and set Worker secrets (not build
   variables) GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, PAYPAL_CLIENT_ID,
   PAYPAL_CLIENT_SECRET, PAYPAL_WEBHOOK_ID. Add the sandbox Worker callback
   origin + /api/auth/callback to Google OAuth Authorized redirect URIs,
   and use a permitted Google test account.
4. Run npm ci, npm test (Node 24), npm run build. For the new test database
   only: npx wrangler d1 migrations apply student-success-paypal-sandbox
   --remote --config wrangler.sandbox.jsonc
   Apply both migrations; no production migration is needed.
   Deploy using npx wrangler deploy --config wrangler.sandbox.jsonc.
   Configure each secret via npx wrangler secret put NAME --config
   wrangler.sandbox.jsonc (or the separate Worker's Runtime UI).
5. Register the HTTPS sandbox Worker origin + /api/billing/webhook in the
   sandbox REST app. Copy its webhook ID into the secret PAYPAL_WEBHOOK_ID.
   Subscribe to BILLING.SUBSCRIPTION.CREATED, ACTIVATED, UPDATED, CANCELLED,
   EXPIRED, SUSPENDED, PAYMENT.FAILED (each with BILLING.SUBSCRIPTION. prefix)
   and PAYMENT.SALE.COMPLETED, REFUNDED, REVERSED (PAYMENT.SALE. prefix).
   Reference: https://developer.paypal.com/docs/subscriptions/reference/webhooks/
6. In the separate test site, sign in via Google, go to Pricing, choose
   Subscribe in PayPal Sandbox, approve with a sandbox personal buyer only.
   Never use a real PayPal buyer or card. Refresh subscription after return;
   verify that paid status and backup become available only after settlement.
   Check the sandbox merchant's payment and D1 subscription row. Verify
   cancellation, failed/refunded payment, another user's isolation, and retry.
   PayPal's mock webhook simulator cannot pass postback signature verification;
   use real sandbox transaction events, not the mock simulator.

## Security behavior

Price validation is server-side. Server creates a subscription linked to an
opaque request ID and user row, not an arbitrary client-supplied subscription.
Idempotency key prevents duplicate creation within the retry window; stale
ambiguous requests require operator reconciliation before retry. Only sandbox
approval URLs and API host are accepted. Each status/export checks PayPal
directly (including matching completed last payment, next billing date, no
outstanding balance, and expected plan), and fails closed on error. Signed
webhook processing re-fetches authoritative subscription state; no entitlement
is granted by a redirect or webhook body alone. Cancelled or suspended
memberships immediately lose test Premium; free features remain available.
Use actual sandbox events to validate PayPal's transaction timing, refunds,
and plan response fields before considering a separate live implementation.
No live payment implementation or deployment is authorized by this branch.
