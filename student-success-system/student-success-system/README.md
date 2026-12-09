# Student Success System

Interactive pre-launch React/Vite prototype. English-language, aimed at US students, matching the approved purple SaaS concept.

## Currently working
- Home page, responsive student dashboard and pricing.
- Add/complete/delete/sort tasks and assignments.
- Grade weighted-average and target-score calculator.
- Study focus timer, light/dark switch.
- Data persistence in the same browser via localStorage (not secure cloud storage).

## Not yet implemented
- Secure login/signup, per-user database and cloud synchronization.
- PayPal subscriptions, billing verification and paid-plan entitlements. The Premium $3.99/month plan is labelled as planned; no payments are accepted.
- AI responses or study generation. AI requires server-side APIs and credentials; nothing is faked.
- Other roadmap ideas such as budgeting, exam upload, campus GPA conversion.

## Local development
Requires Node.js 20+.

```bash
npm install
npm run dev
npm test
npm run build
```

## Host this prototype free on Cloudflare Pages
Upload to GitHub, then connect that GitHub repository in Cloudflare Pages. Build command `npm run build`, output directory `dist`. This deploys only the public front-end prototype, **not** a production SaaS.

## Production next steps
Build a Cloudflare Workers API and D1 persistence with proper per-user authorization, established authentication, secure sessions, server-side token checks, data deletion, audit and rate limits. For payments confirm PayPal merchant eligibility for recurring subscriptions in Morocco, configure PayPal Subscriptions API and verify webhooks server-side before granting premium. Put credentials only in Cloudflare secrets. For AI connect a provider server-side with quotas, spending caps and privacy protection. Complete legal/privacy/tax review and test before launch.

The linked GitHub repository was observed to be PUBLIC. Make it private if you want to keep the source confidential. Never upload banking details or API credentials.
