# Digital Heroes Print: web-to-print platform

A transactional web-to-print platform for a print house with six divisions: labels & stickers, race & event numbers, MTB boards, stamps, trophies and laser-cut work. Customers configure, price, design, proof, pay for and reorder print online. Staff run every job from quote to completion in one production console.

Built for the Digital Heroes PRD (Level 2). **Read [DECISIONS.md](DECISIONS.md)** for how each ambiguity in the brief was resolved, **[DEPLOY.md](DEPLOY.md)** to put it live, and **[docs/SCHEMA.md](docs/SCHEMA.md)** for the data model.

## What it does

| PRD | Where |
|---|---|
| §4 Parameter-driven products, dynamic sizing | One `products` row per range with size ranges, presets, materials and finishes as data (`supabase/seed.sql`). Admins edit or clone products in **Admin → Products & templates**. |
| §5 Instant pricing, automatic volume discounts, tax-inclusive, Stripe, Xero-ready | `lib/pricing.ts` (shared by browser and server; re-priced at checkout), `components/PriceCalculator.tsx`, `lib/checkout.ts`, `/api/stripe/webhook`, `lib/xero.ts` |
| §6 Designer locked to print areas, live preview, uploads, saved designs | `components/designer/*` (Konva). Constraints in `lib/design.ts`, enforced while dragging and rotating and again on the server. |
| §7 Print-ready PDF/PNG with bleed, CSV merge, fitting rules, naming | `lib/print/*`: SVG with outlined text, then vector PDF (Trim/BleedBox) and PNG at product DPI. One file per CSV row, plus a merged PDF and a zip. Files are named `OrderID_ProductType_Date_Output`. |
| §8 Versioned proofs, approval log, change requests, approval gate | `lib/orders.ts` (`issueProof`, `decideProof`, `generateOrderFiles`), `proofs` and `proof_events` tables |
| §9–10 Accounts, history, saved designs, one-click reorder, invoices | `app/dashboard/*`, `/api/orders/[id]/reorder`, `/api/orders/[id]/invoice` |
| §11 Production pipeline, search, ready indicators, downloads, reports, archive | `app/admin/*` |
| §12 Mobile-first "boutique industrial" UI | Tailwind tokens in `tailwind.config.ts`: plate-grey base and process-magenta accent, Poppins headings, Fira Sans body, printer's crop marks as the one signature device |
| §13 Security, email, server-side generation | Supabase Auth and RLS on every table, `middleware.ts`, `lib/email.ts` (Resend or logged), Node runtime routes for rendering |

## Roles

- **Visitor**: browse products and gallery, use the price calculator, sign up.
- **Customer**: configure, design or upload, add to cart, pay, approve or reject proofs, revise artwork, see order history and invoices, save designs, reorder.
- **Admin**: everything in the production console: pipeline board, job database, stage changes (with guard rails), proof re-issue, file generation and download, reports and Xero export, products, templates, tiers and users.

## Stack

Next.js 15 (App Router) · React 19 · Tailwind CSS · Supabase (Postgres, Auth, Storage, RLS) · Stripe Checkout · PDFKit + svg-to-pdfkit (vector PDF) · resvg (PNG) · fontkit (text outlining and measuring) · pdf-lib (merging, placing uploads) · Konva (designer) · Zod (validation) · Vitest + PGlite (tests).

## Project layout

```
app/                     routes (storefront, designer, dashboard, admin, api)
components/              UI; designer/ and admin/ subfolders
lib/
  pricing.ts fit.ts design.ts csv.ts pipeline.ts xero.ts   pure, shared, unit-tested
  orders.ts              order and proof service (all state changes)
  print/                 renderer, PDF/PNG output, naming, storage I/O
  supabase/              browser, server and service-role clients
supabase/schema.sql      tables, RLS, storage buckets and policies
supabase/seed.sql        divisions, products, templates, tiers, gallery
scripts/seed-users.mjs   creates the reviewer test accounts
tests/                   45 tests
public/fonts/            OFL fonts shared by designer and print engine
```

## Run it

```bash
npm install
cp .env.example .env.local     # Supabase URL + keys (see DEPLOY.md)
npm run dev
npm test
```

Without Stripe keys, checkout runs in a clearly labelled **test mode** so the whole flow can be exercised end to end.

## Tests

`npm test` runs:
- **pricing**: area pricing, multipliers, tier boundaries (99 vs 100), inclusive tax, validation, product tier override
- **design**: fitting (tracking first, then size, min-size overflow), print-area clamping with rotation, resize, CSV parsing, naming convention
- **print**: real PDF/PNG output with page size and TrimBox checked, CSV merge to per-row files plus merged PDF plus zip, PDF/PNG upload placement
- **pipeline**: stage guard rails and the Xero CSV format
- **schema**: runs `schema.sql` + `seed.sql` (twice, for idempotency) in Postgres and checks the RLS rules: customers see only their own orders, never see production files, cannot change prices or statuses, and cannot promote themselves
