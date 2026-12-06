# Deploying (about 15 minutes)

The PRD requires a **new** Supabase project and a **new** Vercel account. Do not use personal or existing ones. Never commit `.env` files.

## 1. Supabase (new project)

1. Create a new account or organisation at supabase.com, then **New project**. Pick the Mumbai region for India and save the database password somewhere safe.
2. **SQL Editor → New query**: paste all of `supabase/schema.sql` and run it. Then paste `supabase/seed.sql` and run it. Both files can safely be run again.
3. **Authentication → Sign In / Providers → Email**: for review convenience, turn **off** "Confirm email" so test sign-ups can log in immediately. You can leave it on; sign-up then sends a confirmation link.
4. **Authentication → URL Configuration**: set **Site URL** to your Vercel URL (you can update it after step 2), and add `https://YOUR-APP.vercel.app/auth/callback` to the redirect URLs.
5. **Project Settings → API**: copy the Project URL, the `anon` public key and the `service_role` key.

## 2. Code on GitHub

Push this folder to a new GitHub repository. `.gitignore` already excludes `.env*`, `node_modules` and `.next`.

## 3. Vercel (new account)

1. Sign up for a new Vercel account and **Add New → Project**, then import the repository. The framework preset is Next.js and needs no changes.
2. Before the first deploy, add these **Environment Variables**. `NEXT_PUBLIC_*` values are baked in at build time, so if you change one later, redeploy.

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL from step 1.5 |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | service_role key (server only) |
| `NEXT_PUBLIC_SITE_URL` | `https://YOUR-APP.vercel.app` |
| `STRIPE_SECRET_KEY` | optional, `sk_test_…`. Leave empty for test mode |
| `STRIPE_WEBHOOK_SECRET` | optional, see step 5 |
| `RESEND_API_KEY` / `EMAIL_FROM` | optional, for real email |

3. Click **Deploy**. Then go back to Supabase step 1.4 and put in the real URL.

## 4. Test accounts

From your machine, in this folder:

```bash
npm install
cp .env.example .env.local      # fill in the Supabase values and choose two passwords
node --env-file=.env.local scripts/seed-users.mjs
```

This creates `admin@digitalheroes.test` (admin) and `customer@digitalheroes.test` (customer) with the passwords you set. Share those credentials with the reviewers.

To make any existing user an admin instead, run this in the SQL editor:
```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

## 5. Stripe (optional)

Without Stripe keys the checkout shows a **Test mode** payment page, and the rest of the flow is identical. To use real Stripe test payments:

1. In the Stripe dashboard, in test mode, copy the secret key into `STRIPE_SECRET_KEY`.
2. Go to **Developers → Webhooks → Add endpoint**: `https://YOUR-APP.vercel.app/api/stripe/webhook`, event `checkout.session.completed`. Copy the signing secret into `STRIPE_WEBHOOK_SECRET`.
3. Redeploy. Pay with test card `4242 4242 4242 4242`, any future date and any CVC.

The return page also confirms payment with Stripe directly, so orders are marked paid even if the webhook is slow.

## 6. Smoke test (matches PRD §16)

1. Sign up, then configure race bibs and watch the price change. Set the quantity to 99, then 100, and see the 10 % discount apply.
2. Open **Design it online**. Try dragging the number off the bib: it stops at the dashed printable area. Rotate it and it still stays inside.
3. Attach a CSV with columns `number,name` (sample with 12 runners: `docs/sample-entry-list.csv`; race bibs have a minimum of 10). The quantity becomes the row count.
4. **Add to cart**, then **Go to payment**, then **Confirm test payment**. Proof v1 appears.
5. Request changes, then **Edit the artwork myself**. Proof v2 appears, and v1 is marked as changes requested.
6. Approve v2. The order moves to Production.
7. As admin: **Production console → Pipeline**, open the job and download the per-row PDFs/PNGs, the merged PDF or the zip. Move the job to Completed.
8. As the customer: **Reorder** goes straight to payment, then straight to Production.
9. Admin **Reports**: totals, product-family throughput, Xero CSV export.

## Local development

```bash
npm install
cp .env.example .env.local   # point at your Supabase project
npm run dev                  # http://localhost:3000
npm test                     # 45 tests: pricing, fitting, constraints, print engine, schema + RLS
```
