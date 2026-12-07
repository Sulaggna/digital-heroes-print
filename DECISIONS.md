# Decisions and resolved ambiguities

The PRD says: *where it is silent, make a reasonable decision, document it, and be ready to defend it.* These are those decisions, roughly in PRD order.

## Business rules

| # | Ambiguity in the PRD | Decision | Why |
|---|---|---|---|
| 1 | §5 asks for "VAT-inclusive totals" and a Xero-ready export, but the business is Indian (`.co.in`). | Prices are **tax-inclusive, defaulting to INR and 18 % GST**. Currency, tax label and rate live in the `settings` table, so switching to VAT/GBP is a data change, not a code change. | Matches the Indian business. The inclusive pricing model the PRD wants works the same for GST and VAT. |
| 2 | §11 starts the pipeline at **Quote**, but §5 says "no quote forms, no waiting". | A **Quote is an unpaid order** created at checkout. The calculator prices everything instantly; *Quote* just means "priced, not yet paid". A quote PDF can be downloaded from the order page. | Keeps the six-stage pipeline exactly as written, without adding a manual quoting step. |
| 3 | Order vs Artwork vs Proof stages are not defined. | **Order** = paid, artwork received. A proof v1 is generated automatically from the artwork, which moves the job to **Proof**. If the customer requests changes it goes back to **Artwork** until v2 is issued. Approval of every line moves it to **Production**. Staff mark **Completed**. | Every stage has a clear entry condition that the system can enforce (`lib/pipeline.ts`). |
| 4 | §10 lists "Score / configuration of saved designs". | Read as a template leftover; implemented as **configuration of saved designs** (size, orientation, stock, finish, quantity, artwork source). | "Score" has no meaning for print. |
| 5 | Pricing formula not given. | `unit = max(min_unit, (base_unit + area_cm² × rate_per_cm2) × material × finish)`. The volume discount comes from the highest tier reached and applies to the whole quantity. A per-line setup fee is added. All values are editable per product in the admin. | Area pricing is how print is really priced, and it makes "dynamic sizing, not one SKU per size" work naturally. |
| 6 | Volume discount "from a defined floor (e.g. 100)". | Global tiers start at 100 (10 %, 15 %, 20 %, 25 %). A product can override them with its own tiers: stamps and trophies sell in small runs, so theirs start at 5 and 10. | Follows the PRD example, with an escape hatch for low-volume products. |
| 7 | Bleed, safe area and DPI per product are not specified. | Each product has a `print_spec`: bleed 0–3 mm, safe 1–8 mm, 300 dpi for print and 600 dpi for stamps, trophies and laser work. | Sensible trade defaults. Engraved products have no bleed. |
| 8 | Who creates proof v2? | Either side. The **customer** can edit the artwork in the designer ("Edit the artwork myself"), and **staff** can upload corrected artwork or re-issue the current one. Both create the next version. A pending proof is superseded when a newer one is issued. | Covers self-serve customers and studio-assisted jobs. Every version and decision is logged. |
| 9 | One-click reorder: pay again? approve again? | Reorder copies the latest **approved** artwork into a new order at **today's prices** and goes straight to payment. On payment its proof is created **already approved**, logged as "Approved at reorder", so files generate immediately. | "One click" without re-approving artwork that was already approved. Re-pricing avoids honouring stale prices. |
| 10 | CSV merge and quantity. | When an entry list is attached, **quantity = number of rows** (locked in the UI and enforced on the server). Columns are matched to placeholder keys case-insensitively. Missing columns keep the template text; empty cells print blank and are flagged. Limit 1,000 rows per line. | Each row is one physical piece (a bib or board). The limit keeps a single serverless render under its time budget; bigger fields split into several lines. |
| 11 | Uploaded artwork formats (PDF, SVG, AI, PNG). | PDF and AI files are placed as **vector** pages (AI files must be saved with *Create PDF Compatible File*, Illustrator's default) scaled to cover the bleed area. PNG, JPG and SVG are rendered through the same engine as designs. **No PNG is produced for PDF/AI uploads**, because there is no PDF rasteriser in a serverless function. The proof for those is the original file. | Keeps vector quality and avoids a heavy native dependency. The limitation is stated in the UI and admin warnings. |
| 12 | Where do customers' uploads go before checkout? | Straight from the browser to the private `artwork` bucket under `<user id>/`, enforced by storage policy. The server re-checks ownership of every referenced path. | Large files never pass through a serverless function body. |
| 13 | Payment provider. | **Razorpay** in test mode. The server creates a Razorpay order for the exact server-side total; the customer pays in Razorpay Checkout with test card details; the browser returns an HMAC signature that the server verifies with the key secret, then the server fetches the payment from Razorpay's API, checks the order id and amount, captures it if only authorised, and only then marks the order paid. A signed webhook (`payment.captured`) is a backup if the tab is closed early. Failed payments show Razorpay's reason and can be retried. Stripe Checkout is still supported in code, and a labelled simulated payment remains only for deployments with no gateway keys. | Stripe is invite-only for new Indian businesses, while Razorpay issues test keys immediately and supports INR, cards, UPI and netbanking. |
| 14 | Email and verification. | **SMTP.** Supabase Auth sends the sign-up verification email through a custom SMTP server, and sign-in is blocked until the address is verified. The verification link uses a `token_hash` handled by `/auth/confirm`, so it works on any device. The sign-up and sign-in screens offer a "resend verification email" button with a 60-second cooldown. The app's own order emails go through the same SMTP account (nodemailer), with Resend as an alternative, and every message is written to `email_log`. | Supabase's built-in mailer only delivers to the project's own team, so real users need custom SMTP. |
| 15 | Accounts and roles. | Two DB roles: `customer` and `admin`. A visitor is simply unauthenticated. New sign-ups are always customers. Admins promote users in **Admin → Users**. A trigger stops anyone but an admin from changing role, disabled flag or organisation, even with a direct API call. | Role escalation is blocked in the database, not just the UI. |

## Engineering choices

- **One renderer for everything.** A design document becomes SVG with **text converted to outlines** using the same TTF files the browser designer loads. That single SVG produces the proof preview (PNG via resvg), the print PDF (vector, via PDFKit, with TrimBox/BleedBox set) and the print PNG. *What is approved is what is printed*, and the printer needs none of our fonts.
- **Fitting rules are a pure function** (`lib/fit.ts`) shared by browser and server: tighten tracking to `minTracking` first, then shrink toward `minPt`, then flag overflow. Unit-tested.
- **Print-area constraint is enforced three times:** while dragging and transforming in the canvas (rotated bounds included), when saving (`/api/designs` rejects anything outside), and when issuing a proof.
- **Coordinates are millimetres, stored by element centre.** Rotation never moves an element, and resizing a product rescales the layout proportionally (`resizeDocument`).
- **Templates are fractions of the print area**, so one template fits every size the product allows.
- **Prices are never trusted from the client.** Checkout re-prices every line from the database.
- **Approval gate.** `generateOrderFiles` refuses to run unless every line has an approved proof. Files are built from the approved proof's snapshot, not from the editable design.
- **Order lines snapshot their artwork.** Later edits to a saved design never change an order that was already placed.
- **Row-level security on every table.** Customers have read-only access to their own orders. All order writes go through server routes that authenticate first and then use the service role. Production files and the email log are admin-only, both in the database and in storage.

## Scalability (PRD §14)

- **New divisions and products** are data. Admins can clone a product into a new range from the UI, and templates are JSON. No code change is needed.
- **Corporate / multi-account:** an `organizations` table exists, and `profiles.organization_id` and `orders.organization_id` are already in place for shared ordering.
- **Mobile app:** all business logic is in `lib/` (pure TypeScript) and JSON API routes. A React Native app can reuse `pricing`, `fit`, `design` and `csv` unchanged.
- **Xero API:** `lib/xero.ts` already maps orders to Xero's invoice fields for the CSV export. `lib/accounting/xero-api.ts` is the typed seam where live sync plugs into `markPaid`.
- **Heavy jobs:** file generation is isolated in `lib/print/`. If CSV jobs outgrow a serverless function, the same `buildItemFiles` call can move to a queue worker.

## Known limits

- No PNG output and no rendered proof preview for uploaded PDF/AI files (see 11).
- Designer text elements are single-line. Multi-line blocks are made from several text elements, which keeps fitting predictable.
- Up to 1,000 CSV rows per order line; PNG output caps the longest side at 9,000 px.
