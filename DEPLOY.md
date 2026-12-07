# Deploying (about 15 minutes)

The PRD requires a **new** Supabase project and a **new** Vercel account. Do not use personal or existing ones. Never commit `.env` files.

## 1. Supabase (new project)

1. Create a new account or organisation at supabase.com, then **New project**. Pick the Mumbai region for India and save the database password somewhere safe.
2. **SQL Editor → New query**: paste all of `supabase/schema.sql` and run it. Then paste `supabase/seed.sql` and run it. Both files can safely be run again.
3. **Authentication**: email verification is set up in step 6 (custom SMTP, Confirm email on).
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
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay test keys (step 5) |
| `RAZORPAY_WEBHOOK_SECRET` | optional backup webhook (step 5) |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` | same SMTP account as Supabase Auth (step 6) |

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

## 5. Razorpay (payments)

1. Sign up at razorpay.com. Test mode is available immediately, with no KYC.
2. **Account & Settings → API Keys → Generate Test Key.** Put the Key ID in `RAZORPAY_KEY_ID` and the secret in `RAZORPAY_KEY_SECRET`.
3. Optional backup: **Webhooks → Add**: `https://YOUR-APP.vercel.app/api/payments/razorpay/webhook`, event `payment.captured`, with a secret of your choice in `RAZORPAY_WEBHOOK_SECRET`.
4. Redeploy. Test card: `5267 3181 8797 5449`, any future expiry, any CVV, then click **Success** on the test bank page.

## 6. SMTP and email verification

1. Gmail: turn on 2-Step Verification, then create an **App password** (myaccount.google.com → Security → App passwords).
2. Supabase → **Authentication → Emails → SMTP Settings**: enable custom SMTP. Host `smtp.gmail.com`, port `465`, username = the Gmail address, password = the app password, sender = the same address.
3. Supabase → **Authentication → Sign In / Providers**: turn **Confirm email** on.
4. Supabase → **Authentication → Emails → Confirm signup**: paste `supabase/email-templates/confirm-signup.html`.
5. Vercel: set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=465`, `SMTP_USER`, `SMTP_PASS` so order emails use the same account. Redeploy.

## 6. Smoke test (matches PRD §16)

1. Sign up, then configure race bibs and watch the price change. Set the quantity to 99, then 100, and see the 10 % discount apply.
2. Open **Design it online**. Try dragging the number off the bib: it stops at the dashed printable area. Rotate it and it still stays inside.
3. Attach a CSV with columns `number,name` (sample with 12 runners: `docs/sample-entry-list.csv`; race bibs have a minimum of 10). The quantity becomes the row count.
4. **Add to cart**, then **Go to payment**, then **Pay** in Razorpay with the test card. Proof v1 appears.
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
