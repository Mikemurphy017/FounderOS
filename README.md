# FounderOS

Decision support for small teams. Ask Mike AI works from team-approved guides, redacted screenshots and manually entered figures. No direct CRM or inbox access.

## Local pilot

Use Node 24 and npm. Run `npm ci` then `LOCAL_DEMO=1 npm run dev -- --webpack -H 127.0.0.1`. Open http://127.0.0.1:3000 locally. This development-only mode has an in-memory PostgreSQL-compatible database, simulated founder access and no model calls. Never expose this server. Try Campaigns → Check launch benchmarks, then Approvals → New request. Demo records reset on restart. The normal production build ignores LOCAL_DEMO.

## Railway from GitHub

1. Connect main to a Railway app service, add PostgreSQL and reference its DATABASE_URL from the app. Use the private network. Do not use a shared database with untrusted writers.
2. Set a stable HTTPS domain. Configure a Clerk application with that origin, invitation-only sign-in and verified accounts. Set NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY before build, CLERK_SECRET_KEY at runtime, and APP_ORIGIN to the exact origin without a trailing slash. Keep secret values in Railway. Never paste keys into chat or Git.
3. Set MEMBERS_JSON to a JSON object keyed by verified Clerk user IDs, following .env.example. Set the owner to founder. Each permitted employee needs a separate member entry in the same org. No automatic admission based on email or sign-up. Revoke by removing the entry, redeploying and ending the Clerk session. Founder can see all requests for the organization. Members see their own and can read team guides.
4. Set OPENAI_API_KEY and optionally OPENAI_MODEL for a vision-capable Responses model. Review cost limits and data processing terms first. With no key, guides, reviews and manual calculations work while analysis is disabled.
5. Railway uses npm run build and npm run start. The health probe /api/health checks process liveness only. The first authenticated workspace load creates tables and imports optional team guides once. Database credentials need table creation rights. Guide changes thereafter are managed in the app. No pgvector dependency is needed for this small playbook. The entire current organization guide goes into each AI call.
6. Before inviting employees, test a founder, a member and an unlisted account. Confirm denial for unlisted users and isolation between members. Use a synthetic campaign image and check observations against source figures. Check opt-outs and advisor escalations. Confirm revocation. Configure backups, data deletion procedures and spending alerts before using client material.

## Private team configuration

Set TEAM_CONFIG_JSON in the app service variables. Paste the JSON value directly. Never commit live guides, credentials or membership lists. The org must match the desired MEMBERS_JSON entries. Targets are the first day, last day, minimum acceptance percentage, minimum reply percentage and minimum lead count. This example uses synthetic values.

```json
{"org":"team","notes":[{"title":"Review process","body":"Submit exceptions to the founder."}],"targets":[10,30,22,16,3]}
```

Omit targets to hide the calculator. Omit the variable entirely to start with an empty guide library. Once seeded, edit the library in the app. Remove notes from the deployment variable after the first successful import by setting notes to an empty array and keeping org and targets. No workspace can read another workspace’s guides via the app.

## Data and limits

Redact third-party data before upload. Up to three PNG, JPEG or WebP images of 3 MB each per turn. The server decodes, resizes and removes metadata. The model sees the current images, question, up to four prior text turns and guide. Responses use store=false. Provider retention rules can still apply. Chats stay in tab memory until navigation or reload. Explicit review submissions persist as text in Postgres until manually removed. AI answers are suggestions. No tool can execute a decision, send a message or update the guide automatically. Correction review and publishing a guide change are separate founder actions.

The calculator reads the configured workspace targets. Review lists show at most 200 items with pending first. Each user can make 30 analysis attempts per clock hour. This is a pilot, without billing, self-service tenant onboarding, automated retention or background sync.

## Verification

Run `npm test` and `npm run build`. For UI tests, run the local demo on port 3000 with a clean database. Install Playwright Chromium or point CHROMIUM_PATH to your Chromium executable, then run `npx playwright test tests/ui.spec.ts`. Tests use synthetic data and a mocked OpenAI response. They do not validate live services.
