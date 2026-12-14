# Running the site and the Test Series

## On your computer (localhost)

First time only:
```
npm install
cp .dev.vars.example .dev.vars      # then add your Gmail to ADMIN_EMAILS if you like
npm run db:migrate:local
npm run db:seed:local
```
Every time:
```
npm run dev
```
Open http://localhost:8788. Local test accounts (only on your computer):

| Email | Password | Role |
|---|---|---|
| admin@local.test | admin-pass-123 | admin (Staff panel at /staff/) |
| student@local.test | student-pass-123 | approved student, sample series unlocked |
| pending@local.test | pending-pass-123 | waiting for approval |

Emails (verification, password reset) are printed in the terminal instead of being sent.
`npm run db:seed:local` resets the local database to these accounts.

Tests: `npm run test:unit`, `npm test` (website), `npm run test:app` (logins and tests; starts its own server).

## Google sign-in (optional locally, needed for launch)

1. Go to https://console.cloud.google.com → create a project "Top One Percentile".
2. **APIs & Services → OAuth consent screen**: External, app name "Top One Percentile", your support email, publish the app.
3. **Credentials → Create credentials → OAuth client ID → Web application**. Authorised redirect URIs:
   - `http://localhost:8788/api/auth/google/callback`
   - `https://toponepercentile.com/api/auth/google/callback`
   - (until the domain moves) `https://<project>.pages.dev/api/auth/google/callback`
4. Put the Client ID and Client secret in `.dev.vars` (and later in Cloudflare, below).

## Cloudflare

The site runs as a **Cloudflare Worker** (project `toponepercentile`, connected to GitHub with Workers Builds).
`npm run build` builds the site into `_site` and compiles `functions/` into `dist/worker/index.js`;
Cloudflare then runs `npx wrangler deploy`. Settings live in `wrangler.toml`.

Done once already (December 2026): `wrangler login`, two databases created and migrated.

| Database | Used for | Notes |
|---|---|---|
| `top-db-preview` | the test address (now, while the domain is still on GitHub Pages) | bound as `DB` in `wrangler.toml` |
| `top-db` | real students, from launch | already migrated; switch `DB` to it at launch |

Run `npm run db:migrate:remote` whenever a new file appears in `migrations/` (it migrates the database bound as `DB`).

Dashboard settings (Worker → Settings → Builds): production branch `test-series` for now, build command
`npm run build`, deploy command `npx wrangler deploy`.

Admin email (once, typed by you, stored as a secret so deploys don't remove it):
```
npx wrangler secret put ADMIN_EMAILS
```
Then sign up on the test address with that email: it becomes the admin account.

Adding staff (admins) directly, without the sign-up form:
```
npm run staff:add              # live database; asks for email, name and password (typed hidden)
npm run staff:add -- --local   # the database on this computer
```
Running it again for the same email resets that person's password and signs them out everywhere.

Question images (R2) are not switched on yet: enabling R2 asks for a card even on the free plan.
When a test needs images: dashboard → R2 → enable, `npx wrangler r2 bucket create top-question-images`,
and add an `[[r2_buckets]]` binding `QIMG` to `wrangler.toml`.

At launch: merge `test-series` into `main`, set the production branch to `main`, switch `DB` to `top-db`,
then add the domain (below).

## Email sending (Resend)

Create a free account at https://resend.com, add the domain `toponepercentile.com`, and add the DNS records it shows
(in Cloudflare after the move). Create an API key → `RESEND_API_KEY`.

## Moving the domain (last step)

1. Cloudflare → **Add a domain** → `toponepercentile.com` → Free plan. Check the copied DNS records.
2. GoDaddy → My Products → the domain → **DNS → Nameservers → Change** → "I'll use my own" → the two Cloudflare nameservers.
   The domain stays registered (and renewed) at GoDaddy.
3. Worker `toponepercentile` → **Settings → Domains & Routes** → add `toponepercentile.com` and `www.toponepercentile.com` as custom domains.
4. GitHub: remove the custom domain under Settings → Pages in both repositories, then delete `.github/workflows/deploy.yml`.
