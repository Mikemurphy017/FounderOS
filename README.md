# FounderOS

Decision support for small teams. Ask Mike AI works from team-approved guides, redacted screenshots and manually entered figures. No direct CRM or inbox access.

## Local pilot

Use Node 24 and npm. Run `npm ci` then `LOCAL_DEMO=1 npm run dev -- --webpack -H 127.0.0.1`. Open http://127.0.0.1:3000 locally. This development-only mode has an in-memory PostgreSQL-compatible database, simulated founder access and no model calls. Never expose this server. Try Campaigns → Check launch benchmarks, then Approvals → New request. Demo records reset on restart. The normal production build ignores LOCAL_DEMO.

## Railway from GitHub

1. Connect main to a Railway app service, add PostgreSQL and reference its DATABASE_URL from the app. Use the private network. Do not use a shared database with untrusted writers.
2. Set APP_ORIGIN to the exact HTTPS origin with no trailing slash. The service’s platform-assigned HTTPS subdomain under up.railway.app is also accepted when supplied by RAILWAY_PUBLIC_DOMAIN. Use a password manager to generate a random 48-character alphanumeric FOUNDER_SETUP_CODE. Save it only in Railway and your password manager. Set TEAM_CONFIG_JSON now if using a custom organization. Deploy and open the site.
3. Enter that code once on the founder setup screen along with your name, email and a different password of at least 14 characters. Keep the password in a password manager. Remove FOUNDER_SETUP_CODE from Railway after setup and redeploy. There is one founder per database. The code cannot reset an existing account.
4. Set OPENAI_API_KEY and optionally OPENAI_MODEL for a vision-capable Responses model. Review cost limits and data processing terms first. With no key, guides, reviews and manual calculations work while analysis is disabled.
5. Railway uses npm run build and npm run start. The health probe /api/health checks process liveness only. The first same-origin workspace check creates tables and imports optional team guides once. Database credentials need table creation rights. Guide changes thereafter are managed in the app. No pgvector dependency is needed for this small playbook. The entire current organization guide goes into each AI call.
6. Before inviting employees, test a founder, a member and an unlisted account. Confirm denial for unlisted users and isolation between members. Use a synthetic campaign image and check observations against source figures. Check opt-outs and advisor escalations. Confirm revocation. Configure backups, data deletion procedures and spending alerts before using client material.

## Native accounts

Open Team & security to create a member invitation. Deliver the code yourself through a private channel to the intended email address. It works once for 48 hours. The recipient chooses I have an invitation on the login page and enters the invited address, name, password and code. Ownership depends on private delivery. The app does not send email or verify inboxes independently. Creating another invitation replaces a pending code.

Revoke invalidates the session, password and pending invite. Re-inviting that address restores the same member identity and existing request history. Never reuse addresses across people. Founders can read team requests. Members see only their own. Both can change passwords under Security. For a forgotten member password, revoke and re-invite. No email resets or automated founder recovery are provided.

Passwords use salted Node scrypt. Opaque sessions and invitation tokens are stored as hashes. Each account has one active session, expiring after 12 hours. Sign-in replaces the previous session. Server-side checks apply on every request. Revocation blocks subsequent requests but cannot retract information already delivered. Sign out on shared devices. Keep the production database private. Rotate exposed credentials. Monitor account and shared rate limits.

## Private team configuration

Set TEAM_CONFIG_JSON in the app service variables. Paste the JSON value directly. Never commit live guides, credentials or membership lists. Use the same org as at founder creation (default team). Targets are the first day, last day, minimum acceptance percentage, minimum reply percentage and minimum lead count. This example uses synthetic values.

```json
{"org":"team","notes":[{"title":"Review process","body":"Submit exceptions to the founder."}],"targets":[10,30,22,16,3]}
```

Omit targets to hide the calculator. Omit the variable entirely to start with an empty guide library. Once seeded, edit the library in the app. Remove notes from the deployment variable after the first successful import by setting notes to an empty array and keeping org and targets. No workspace can read another workspace’s guides via the app.

## Data and limits

Redact third-party data before upload. Up to three PNG, JPEG or WebP images of 3 MB each per turn. The server decodes, resizes and removes metadata. The model sees the current images, question, up to four prior text turns and guide. Responses use store=false. Provider retention rules can still apply. Chats stay in tab memory until navigation or reload. Drop, paste or select screenshots in any message box. Chat images go to the model for that turn only. Attachments submitted with approvals, corrections and founder responses persist in Postgres with the request and are visible to the requester and founder. Guide images are shared across the workspace and can be removed in Edit guide. Saved record images are excluded from AI context. Only the guide text is included. AI answers are suggestions. No tool can execute a decision, send a message or update the guide automatically. Correction review and publishing a guide change are separate founder actions.

The calculator reads the configured workspace targets. Review lists show at most 200 items with pending first. Each user can make 30 combined AI and attachment-save attempts per clock hour. This is a pilot, without billing, self-service tenant onboarding, automated retention or background sync.

## Verification

Run `npm test` and `npm run build`. For UI tests, run the local demo on port 3000 with a clean database. Install Playwright Chromium or point CHROMIUM_PATH to your Chromium executable, then run `npx playwright test tests/ui.spec.ts tests/drop.spec.ts --workers=1`. Tests use synthetic data and a mocked OpenAI response. They do not validate live services.

For the native browser test, use a fresh development server bound to 127.0.0.1 on port 3000. Set LOCAL_AUTH_TEST=1 and a temporary random FOUNDER_SETUP_CODE in both the server and test environments. Run `npx playwright test tests/auth.spec.ts` with LOCAL_DEMO unset. This uses in-memory test data.

Ask Mike uses the same workspace thresholds as the calculator for low lead counts with healthy engagement. The model extracts the metrics, and the server checks the thresholds. The source label uses a matching workspace guide title or the configured benchmarks for the calculated answer. With neither guides nor targets, the assistant prompts for setup.

New corrections include editable copies of the question and answer. Redact them before submission. Reviewing a correction records feedback. Edit the relevant guide separately to change shared guidance.

## Reply drafts and team examples

Ask Mike and Reply assistant return separate draft and source fields. Copy reply copies the draft alone. A request for wording may retry once within the same timeout if the first answer sounds like coaching. Both requests use the same redacted inputs and may incur API fees. OPENAI_MODEL overrides the default gpt-5.4-mini. The model must support images and strict structured responses.

Founders can reopen a reviewed correction and choose Create team guide from response. Only the founder response goes into the draft. Add a de-identified situation, review the text and save to share it with the workspace. A New guide can also preview a text or Markdown file locally before saving. Only the saved guides in the current organization supply shared memory. Larger libraries use a limited selection ranked by terms and topic. No automatic inbox, chat, personal memory or private repository access is included.

## Founder guide import

Select Knowledge base → Import guides to review a JSON file locally. The format is `{"format":"FounderOS-guides-v1","team":[{"title":"Example","body":"Approved workflow"}],"founderOnly":[]}`. Use unique titles up to 80 characters and bodies up to 6,000 characters. The two lists support up to 100 entries each. Protect the file as confidential if it contains private material.

Import new guides writes both sections atomically, skipping existing titles. Team guides are shared with members and used by Ask Mike. Founder-only items use a separate database table restricted to the importing founder’s account and organization. They are read-only in the private section of the knowledge base and are excluded from AI retrieval. The database operator can still access stored records. Never import credentials. A repeated import will not replace edits.
