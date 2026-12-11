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

## Cloudflare (production)

1. Create a free account at https://dash.cloudflare.com. Then in this folder: `npx wrangler login`.
2. Database and image storage:
   ```
   npx wrangler d1 create top-db              # copy the database_id it prints into wrangler.toml
   npx wrangler r2 bucket create top-question-images
   npm run db:migrate:remote
   ```
3. **Workers & Pages → Create → Pages → Connect to Git** → choose `MathuraPriyaR/toponepercentile`.
   Build command `npm run build`, output folder `_site`. Bindings come from `wrangler.toml`.
4. **Settings → Variables and secrets** (Production): `ADMIN_EMAILS` (your Gmail), `GOOGLE_CLIENT_ID`,
   `GOOGLE_CLIENT_SECRET`, `RESEND_API_KEY`, `EMAIL_FROM`.
5. Test everything on the `https://<project>.pages.dev` address.

## Email sending (Resend)

Create a free account at https://resend.com, add the domain `toponepercentile.com`, and add the DNS records it shows
(in Cloudflare after the move). Create an API key → `RESEND_API_KEY`.

## Moving the domain (last step)

1. Cloudflare → **Add a domain** → `toponepercentile.com` → Free plan. Check the copied DNS records.
2. GoDaddy → My Products → the domain → **DNS → Nameservers → Change** → "I'll use my own" → the two Cloudflare nameservers.
   The domain stays registered (and renewed) at GoDaddy.
3. Cloudflare Pages project → **Custom domains** → add `toponepercentile.com` and `www.toponepercentile.com`.
4. GitHub: remove the custom domain under Settings → Pages in both repositories, then delete `.github/workflows/deploy.yml`.
