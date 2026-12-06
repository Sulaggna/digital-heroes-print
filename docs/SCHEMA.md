# Database schema

Source of truth: `supabase/schema.sql` (structure, row-level security, storage) and `supabase/seed.sql` (catalogue). Money is stored as **integer paise, tax-inclusive**. Dimensions are **millimetres**.

```
auth.users ─1:1─ profiles ─┬─< designs >── products >── divisions
                           │      │            │
                           │      └─< cart_items├─< templates
                           │                   └─< volume_tiers  (product_id null = global)
                           └─< orders ─┬─< order_items ─┬─< proofs ─< proof_events
                                       │                └─< production_files
                                       ├─< order_events
                                       └─< email_log
organizations ─< profiles, orders   (future corporate accounts)
settings (key/value: tax, currency, business)      gallery_items >── divisions
```

## Catalogue

| Table | Purpose | Key columns |
|---|---|---|
| `divisions` | The six product ranges | `slug`, `name`, `tagline`, `sort`, `active` |
| `products` | **One configurable product per range.** Never one row per size. | `config` jsonb (`sizes{min_w,max_w,min_h,max_h,presets[]}`, `materials[]`, `finishes[]` with price multipliers, `orientations[]`, `quantity{min,max,step}`), `pricing` jsonb (`base_unit`, `rate_per_cm2`, `setup_fee`, `min_unit`), `print_spec` jsonb (`bleed_mm`, `safe_mm`, `dpi`, `corner_radius_mm`), `supports_csv` |
| `volume_tiers` | Automatic discounts | `product_id` (null = global), `min_qty`, `discount_pct`. Product tiers override global ones. |
| `templates` | Starting layouts with placeholders | `elements` jsonb: boxes as **fractions of the print area**. Text has `key` (CSV column), `fontFamily`, `fit{mode,minPt,maxPt,tracking,minTracking}`. |
| `gallery_items` | Work gallery | either `image_path` (public bucket) or `sample` (rendered by the print engine) |
| `settings` | Tax, currency, business details | `tax {label, rate, inclusive}` |

## Customers and artwork

| Table | Purpose | Key columns |
|---|---|---|
| `profiles` | One per auth user | `role` (`customer` / `admin`), `disabled`, `organization_id`. A trigger blocks non-admins changing role or disabled. |
| `designs` | Saved artwork plus configuration | `config` (`width_mm`, `height_mm`, `material`, `finish`, `orientation`, `quantity`), `document` (design JSON) **or** `upload_path`/`upload_mime`, `csv_path`/`csv_rows`, `is_saved` |
| `cart_items` | Designs waiting for checkout | unique (`customer_id`, `design_id`) |

### Design document (`designs.document`, `order_items.document`, `proofs.document`)
```jsonc
{
  "version": 1, "width_mm": 210, "height_mm": 148, "bleed_mm": 3, "safe_mm": 4,
  "printArea": { "x": 4, "y": 4, "w": 202, "h": 140 },     // mm from trim top-left
  "background": "#FFFFFF",
  "elements": [
    { "id": "t2", "type": "text", "key": "number", "text": "1042",
      "cx": 105, "cy": 67.6, "w": 185.8, "h": 70, "rotation": 0,   // centre-based, mm
      "fontFamily": "Anton", "color": "#23272E", "align": "center",
      "fit": { "mode": "shrink", "minPt": 40, "maxPt": 220, "tracking": 0.02, "minTracking": -0.04 } },
    { "id": "el_x", "type": "image", "src": "<user id>/<uuid>.png", "mime": "image/png", "cx": 30, "cy": 20, "w": 40, "h": 20, "rotation": 0 },
    { "id": "t0", "type": "rect", "fill": "#E6007E", "cx": 105, "cy": 18, "w": 202, "h": 28, "rotation": 0 }
  ]
}
```

## Orders and production

| Table | Purpose | Key columns |
|---|---|---|
| `orders` | One checkout | `order_number` (`DH10001`…), `status` (`quote` → `order` → `artwork` → `proof` → `production` → `completed`, or `cancelled`), `payment_status`, `subtotal_ex_tax`, `tax_total`, `total`, `tax_label`, `tax_rate`, `currency`, Stripe ids, `paid_at`, `completed_at`, `archived`, `reorder_of` |
| `order_items` | Priced lines with an **artwork snapshot** | `product_slug`, `division_slug`, `config`, `document`/`upload_*`, `csv_path`, `csv_rows`, `quantity`, `unit_price`, `discount_pct`, `setup_fee`, `line_total`, `files_ready` |
| `proofs` | Versioned proofs per line: v1, v2… | `version` (unique per line), `document`/`upload_*` snapshot, `preview_path`, `status` (`pending`, `approved`, `changes_requested`, `superseded`), `issued_by`, `decided_by`, `decided_at`, `decision_note` |
| `proof_events` | Approval log: who did what to which version, and when | `action` (`issued`, `approved`, `changes_requested`, `superseded`), `actor_id`, `actor_role`, `note` |
| `order_events` | Pipeline history | `from_status`, `to_status`, `actor_id`, `note` |
| `production_files` | Print-ready output (admin only) | `kind` (`print_pdf`, `print_png`, `row_pdf`, `row_png`, `merged_pdf`, `bundle_zip`), `path`, `bytes`, `row_index`, `proof_id` |
| `email_log` | Every notification | `template`, `status` (`sent`, `failed`, `logged`) |

View `report_division_throughput`: paid orders, units and revenue per product family (`security_invoker`, so RLS applies).

## Storage buckets

| Bucket | Access | Layout |
|---|---|---|
| `artwork` | private. Owners read/write `<user id>/…`; admins read all | logos, finished artwork, CSV entry lists |
| `proofs` | private. Served to the owner through short-lived signed URLs | `DH10001/L1-proof-v2.png` |
| `production` | private, **admin only** | `DH10001/DH10001_race-bibs_20261206_L1-row0042.pdf` (`OrderID_ProductType_Date_Output`) |
| `gallery` | public | photos of finished work |

## Row-level security summary

| | Visitor | Customer | Admin |
|---|---|---|---|
| Catalogue, templates, tiers, gallery, settings | read (active only) | read (active only) | read and write |
| Own profile | – | read, update (not role) | all profiles |
| Designs, cart | – | own rows | read |
| Orders, lines, proofs, events | – | **read own only** | read and write |
| Production files, email log | – | **none** | read and write |

Every order and proof write goes through server routes that authenticate the caller first. Customers cannot change prices or statuses even with direct API access. `tests/schema.test.ts` checks this against a real Postgres.
