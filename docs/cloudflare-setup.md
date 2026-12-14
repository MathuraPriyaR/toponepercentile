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

Done once already (December 2026): `wrangler login`, two databases created and migrated, ids in `wrangler.toml`:

| Database | Used by | Migrate with |
|---|---|---|
| `top-db` | production (toponepercentile.com, branch `main`) | `npm run db:migrate:remote` |
| `top-db-preview` | every other branch, e.g. `https://test-series.toponepercentile.pages.dev` | `npm run db:migrate:preview` |

Run both migrate commands whenever a new file appears in `migrations/`.

Pages project (dashboard, once):
1. **Workers & Pages → Create → Pages → Connect to Git** → `MathuraPriyaR/toponepercentile`.
   Project name `toponepercentile`, production branch `main`, build command `npm run build`, output folder `_site`.
   Bindings come from `wrangler.toml`.
2. **Settings → Builds → Branch control**: automatic production deployments **off** until launch; preview deployments on.
3. **Settings → Variables and secrets → Preview**: `ADMIN_EMAILS` = your email. (Production too, at launch.)
4. Sign up on the test address with that email: it becomes the admin account.

Question images (R2) are not switched on yet: enabling R2 asks for a card even on the free plan.
When a test needs images: dashboard → R2 → enable, `npx wrangler r2 bucket create top-question-images`,
and add an `[[r2_buckets]]` binding `QIMG` (top level and under `[env.preview]`) to `wrangler.toml`.

At launch: merge `test-series` into `main`, switch production deployments on, set `ADMIN_EMAILS` for Production,
then move the domain (below).

## Email sending (Resend)

Create a free account at https://resend.com, add the domain `toponepercentile.com`, and add the DNS records it shows
(in Cloudflare after the move). Create an API key → `RESEND_API_KEY`.

## Moving the domain (last step)

1. Cloudflare → **Add a domain** → `toponepercentile.com` → Free plan. Check the copied DNS records.
2. GoDaddy → My Products → the domain → **DNS → Nameservers → Change** → "I'll use my own" → the two Cloudflare nameservers.
   The domain stays registered (and renewed) at GoDaddy.
3. Cloudflare Pages project → **Custom domains** → add `toponepercentile.com` and `www.toponepercentile.com`.
4. GitHub: remove the custom domain under Settings → Pages in both repositories, then delete `.github/workflows/deploy.yml`.
