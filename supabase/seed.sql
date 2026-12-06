-- =====================================================================
-- Seed data: six divisions, one parameter-driven product each,
-- templates with fitting rules, volume tiers, settings, gallery samples.
-- Money is in minor units (paise) and tax-inclusive. Safe to re-run.
-- =====================================================================

insert into public.settings (key, value) values
  ('tax', '{"label":"GST","rate":18,"inclusive":true}'),
  ('currency', '{"code":"INR","symbol":"₹","locale":"en-IN"}'),
  ('business', '{"name":"Digital Heroes Print","address":"Unit 4, Print Works Estate, Bengaluru 560001","tax_id":"29ABCDE1234F1Z5","email":"orders@digitalheroes.co.in"}')
on conflict (key) do update set value = excluded.value;

insert into public.divisions (slug, name, tagline, description, sort) values
  ('labels-stickers', 'Labels & stickers', 'Any size, any shape, from 10 pieces', 'Product labels, packaging seals and die-cut stickers on paper, vinyl, clear and holographic stock.', 1),
  ('race-numbers', 'Race & event numbers', 'Tear-proof bibs, merged from your entry list', 'Running and cycling bibs on Tyvek or waterproof synthetic. Upload your entry CSV and every bib is personalised.', 2),
  ('mtb-boards', 'MTB boards', 'Number boards that survive the mud', 'Mountain-bike and BMX number boards on polypropylene or PVC with cable-tie slots.', 3),
  ('stamps', 'Stamps', 'Self-inking, wooden and pocket stamps', 'Address, signature and company stamps made to size.', 4),
  ('trophies', 'Trophies', 'Engraved acrylic and brass awards', 'Acrylic trophies, engraved brass plates and walnut-backed awards for events and corporate recognition.', 5),
  ('laser-cut', 'Laser-cut work', 'Cut and engraved in wood and acrylic', 'House signs, displays, tags and custom shapes, laser-cut and engraved.', 6)
on conflict (slug) do update set name = excluded.name, tagline = excluded.tagline, description = excluded.description, sort = excluded.sort;

-- ---------- products ------------------------------------------------
insert into public.products (division_id, slug, name, summary, description, config, pricing, print_spec, supports_csv, sort)
select d.id, v.slug, v.name, v.summary, v.description, v.config::jsonb, v.pricing::jsonb, v.print_spec::jsonb, v.csv, v.sort
from (values
  ('labels-stickers', 'custom-labels', 'Custom labels', 'Rectangular or square labels on four stocks.',
   'Choose any size from 20 to 300 mm. Every size is priced by area, so you never pay for a bigger sheet than you need.',
   '{"sizes":{"min_w":20,"max_w":300,"min_h":20,"max_h":300,"presets":[{"label":"50 × 50 mm","w":50,"h":50},{"label":"100 × 70 mm","w":100,"h":70},{"label":"A6 148 × 105 mm","w":148,"h":105}]},
     "materials":[{"key":"matte-paper","label":"Matte paper","multiplier":1},{"key":"gloss-vinyl","label":"Gloss vinyl (waterproof)","multiplier":1.35},{"key":"clear-vinyl","label":"Clear vinyl","multiplier":1.5},{"key":"holographic","label":"Holographic","multiplier":2.2}],
     "finishes":[{"key":"none","label":"No laminate","multiplier":1},{"key":"gloss-lam","label":"Gloss laminate","multiplier":1.15},{"key":"matte-lam","label":"Soft-touch matte laminate","multiplier":1.2}],
     "orientations":["landscape","portrait"],"quantity":{"min":10,"max":10000,"step":1}}',
   '{"base_unit":200,"rate_per_cm2":15,"setup_fee":15000,"min_unit":300}',
   '{"bleed_mm":2,"safe_mm":2,"dpi":300,"corner_radius_mm":2}', false, 1),

  ('race-numbers', 'race-bibs', 'Race bibs', 'Personalised bibs from your entry CSV.',
   'Tear-proof Tyvek or waterproof synthetic. Add one bib design and an entry list; we produce one print file per runner.',
   '{"sizes":{"min_w":120,"max_w":250,"min_h":100,"max_h":200,"presets":[{"label":"A5 210 × 148 mm","w":210,"h":148},{"label":"Compact 180 × 120 mm","w":180,"h":120},{"label":"Large 240 × 180 mm","w":240,"h":180}]},
     "materials":[{"key":"tyvek","label":"Tyvek (tear-proof)","multiplier":1},{"key":"synthetic","label":"Waterproof synthetic","multiplier":1.25}],
     "finishes":[{"key":"4-holes","label":"4 pin holes","multiplier":1},{"key":"plain","label":"No holes","multiplier":0.97}],
     "orientations":["landscape"],"quantity":{"min":10,"max":5000,"step":1}}',
   '{"base_unit":1500,"rate_per_cm2":3,"setup_fee":50000,"min_unit":1800}',
   '{"bleed_mm":3,"safe_mm":4,"dpi":300,"corner_radius_mm":4}', true, 2),

  ('mtb-boards', 'mtb-number-boards', 'MTB number boards', 'Handlebar boards with cable-tie slots.',
   'Polypropylene or rigid PVC, printed edge to edge and cut with slots for cable ties. Personalise a whole field from a CSV.',
   '{"sizes":{"min_w":150,"max_w":260,"min_h":120,"max_h":220,"presets":[{"label":"Standard 180 × 150 mm","w":180,"h":150},{"label":"Enduro 230 × 180 mm","w":230,"h":180}]},
     "materials":[{"key":"pp-1mm","label":"Polypropylene 1 mm (flexible)","multiplier":1},{"key":"pvc-1-5mm","label":"PVC 1.5 mm (rigid)","multiplier":1.3}],
     "finishes":[{"key":"3-slots","label":"3 cable-tie slots","multiplier":1},{"key":"4-slots","label":"4 cable-tie slots","multiplier":1.04}],
     "orientations":["landscape"],"quantity":{"min":1,"max":2000,"step":1}}',
   '{"base_unit":6000,"rate_per_cm2":10,"setup_fee":50000,"min_unit":7000}',
   '{"bleed_mm":3,"safe_mm":6,"dpi":300,"corner_radius_mm":10}', true, 3),

  ('stamps', 'custom-stamps', 'Custom stamps', 'Self-inking, wooden or pocket stamps.',
   'Up to three lines of text plus a logo. The text plate is made to the exact size you choose.',
   '{"sizes":{"min_w":20,"max_w":80,"min_h":10,"max_h":40,"presets":[{"label":"38 × 14 mm","w":38,"h":14},{"label":"47 × 18 mm","w":47,"h":18},{"label":"58 × 22 mm","w":58,"h":22},{"label":"75 × 38 mm","w":75,"h":38}]},
     "materials":[{"key":"self-inking","label":"Self-inking","multiplier":1},{"key":"wooden","label":"Wooden handle","multiplier":0.8},{"key":"pocket","label":"Pocket stamp","multiplier":1.15}],
     "finishes":[{"key":"black","label":"Black ink","multiplier":1},{"key":"blue","label":"Blue ink","multiplier":1},{"key":"red","label":"Red ink","multiplier":1}],
     "orientations":["landscape"],"quantity":{"min":1,"max":100,"step":1}}',
   '{"base_unit":35000,"rate_per_cm2":400,"setup_fee":0,"min_unit":35000}',
   '{"bleed_mm":0,"safe_mm":1,"dpi":600,"corner_radius_mm":1}', false, 4),

  ('trophies', 'acrylic-awards', 'Acrylic awards & plates', 'Engraved acrylic, brass or walnut-backed.',
   'Engraved to your wording. Pick the size and material; artwork is engraved within a safe border.',
   '{"sizes":{"min_w":80,"max_w":300,"min_h":80,"max_h":300,"presets":[{"label":"100 × 150 mm","w":100,"h":150},{"label":"150 × 200 mm","w":150,"h":200},{"label":"200 × 250 mm","w":200,"h":250}]},
     "materials":[{"key":"acrylic-5mm","label":"Clear acrylic 5 mm","multiplier":1},{"key":"brass-plate","label":"Brushed brass plate","multiplier":1.6},{"key":"walnut-acrylic","label":"Walnut-backed acrylic","multiplier":1.8}],
     "finishes":[{"key":"stand","label":"With stand","multiplier":1},{"key":"wall","label":"Wall fixings","multiplier":0.95}],
     "orientations":["portrait","landscape"],"quantity":{"min":1,"max":500,"step":1}}',
   '{"base_unit":45000,"rate_per_cm2":30,"setup_fee":0,"min_unit":45000}',
   '{"bleed_mm":0,"safe_mm":8,"dpi":600,"corner_radius_mm":0}', true, 5),

  ('laser-cut', 'laser-cut-signs', 'Laser-cut signs & shapes', 'House signs, displays and tags.',
   'Cut to any size from 50 to 600 mm and engraved with your design.',
   '{"sizes":{"min_w":50,"max_w":600,"min_h":50,"max_h":600,"presets":[{"label":"House sign 300 × 150 mm","w":300,"h":150},{"label":"Tag 80 × 50 mm","w":80,"h":50},{"label":"Display 400 × 300 mm","w":400,"h":300}]},
     "materials":[{"key":"birch-3mm","label":"Birch ply 3 mm","multiplier":1},{"key":"mdf-3mm","label":"MDF 3 mm","multiplier":0.8},{"key":"acrylic-3mm","label":"Cast acrylic 3 mm","multiplier":1.4},{"key":"mirror-3mm","label":"Mirror acrylic 3 mm","multiplier":1.9}],
     "finishes":[{"key":"engrave","label":"Engraved","multiplier":1},{"key":"cut-only","label":"Cut only","multiplier":0.85}],
     "orientations":["landscape","portrait"],"quantity":{"min":1,"max":1000,"step":1}}',
   '{"base_unit":8000,"rate_per_cm2":8,"setup_fee":30000,"min_unit":10000}',
   '{"bleed_mm":0,"safe_mm":3,"dpi":600,"corner_radius_mm":0}', false, 6)
) as v(division_slug, slug, name, summary, description, config, pricing, print_spec, csv, sort)
join public.divisions d on d.slug = v.division_slug
on conflict (slug) do update set
  name = excluded.name, summary = excluded.summary, description = excluded.description,
  config = excluded.config, pricing = excluded.pricing, print_spec = excluded.print_spec,
  supports_csv = excluded.supports_csv, sort = excluded.sort;

-- ---------- volume tiers ---------------------------------------------
-- Global: discounts start at 100 units (PRD §5 example).
delete from public.volume_tiers where product_id is null;
insert into public.volume_tiers (product_id, min_qty, discount_pct) values
  (null, 100, 10), (null, 250, 15), (null, 500, 20), (null, 1000, 25);

-- Stamps and trophies sell in small runs, so they have their own tiers.
delete from public.volume_tiers where product_id in (select id from public.products where slug in ('custom-stamps', 'acrylic-awards'));
insert into public.volume_tiers (product_id, min_qty, discount_pct)
select p.id, t.min_qty, t.pct from public.products p
join (values ('custom-stamps', 5, 5), ('custom-stamps', 20, 10),
             ('acrylic-awards', 10, 7.5), ('acrylic-awards', 25, 12), ('acrylic-awards', 50, 15)) as t(slug, min_qty, pct)
  on t.slug = p.slug;

-- ---------- templates ------------------------------------------------
-- Element boxes are fractions of the print area: x, y, w, h in 0..1.
-- fit: shrink-to-fit with tracking first, then font size, never below minPt.
insert into public.templates (product_id, slug, name, background, elements, is_default, sort)
select p.id, t.slug, t.name, t.bg, t.elements::jsonb, t.is_default, t.sort
from (values
  ('custom-labels', 'brand-label', 'Brand label', '#FFFFFF',
   '[{"type":"rect","x":0,"y":0,"w":1,"h":0.18,"fill":"#E6007E"},
     {"type":"text","key":"brand","text":"Hill Station Honey","x":0.05,"y":0.28,"w":0.9,"h":0.3,"fontFamily":"Poppins Bold","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":6,"maxPt":40,"tracking":0,"minTracking":-0.04}},
     {"type":"text","key":"tagline","text":"Raw wildflower · 250 g","x":0.08,"y":0.64,"w":0.84,"h":0.14,"fontFamily":"Fira Sans","color":"#4A515C","align":"center","fit":{"mode":"shrink","minPt":5,"maxPt":16,"tracking":0.02,"minTracking":-0.02}}]', true, 1),
  ('custom-labels', 'product-label', 'Product label', '#F4F5F2',
   '[{"type":"text","key":"product","text":"Cold brew","x":0.06,"y":0.12,"w":0.88,"h":0.34,"fontFamily":"Archivo Black","color":"#23272E","align":"left","fit":{"mode":"shrink","minPt":6,"maxPt":48,"tracking":-0.01,"minTracking":-0.05}},
     {"type":"text","key":"detail","text":"Single origin · Chikmagalur","x":0.06,"y":0.55,"w":0.88,"h":0.14,"fontFamily":"Fira Sans Medium","color":"#4A515C","align":"left","fit":{"mode":"shrink","minPt":5,"maxPt":14,"tracking":0,"minTracking":-0.03}},
     {"type":"text","key":"volume","text":"500 ml","x":0.06,"y":0.76,"w":0.4,"h":0.14,"fontFamily":"Fira Sans Bold","color":"#E6007E","align":"left","fit":{"mode":"shrink","minPt":5,"maxPt":14,"tracking":0,"minTracking":-0.03}}]', false, 2),

  ('race-bibs', 'classic-bib', 'Classic bib', '#FFFFFF',
   '[{"type":"rect","x":0,"y":0,"w":1,"h":0.2,"fill":"#E6007E"},
     {"type":"text","key":"event","text":"Nandi Hills Half Marathon 2026","x":0.04,"y":0.03,"w":0.92,"h":0.14,"fontFamily":"Poppins Bold","color":"#FFFFFF","align":"center","fit":{"mode":"shrink","minPt":8,"maxPt":28,"tracking":0.02,"minTracking":-0.03}},
     {"type":"text","key":"number","text":"1042","x":0.04,"y":0.24,"w":0.92,"h":0.5,"fontFamily":"Anton","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":40,"maxPt":220,"tracking":0.02,"minTracking":-0.04}},
     {"type":"text","key":"name","text":"PRIYA SHARMA","x":0.08,"y":0.8,"w":0.84,"h":0.14,"fontFamily":"Fira Sans Bold","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":10,"maxPt":30,"tracking":0.06,"minTracking":-0.02}}]', true, 1),

  ('mtb-number-boards', 'plate', 'Race plate', '#FFED00',
   '[{"type":"text","key":"class","text":"ENDURO · ELITE MEN","x":0.06,"y":0.04,"w":0.88,"h":0.13,"fontFamily":"Fira Sans Bold","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":8,"maxPt":24,"tracking":0.08,"minTracking":0}},
     {"type":"text","key":"number","text":"27","x":0.04,"y":0.2,"w":0.92,"h":0.58,"fontFamily":"Anton","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":60,"maxPt":300,"tracking":0,"minTracking":-0.05}},
     {"type":"text","key":"name","text":"ARJUN RAO","x":0.06,"y":0.82,"w":0.88,"h":0.13,"fontFamily":"Fira Sans Bold","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":8,"maxPt":28,"tracking":0.05,"minTracking":-0.02}}]', true, 1),

  ('custom-stamps', 'address-stamp', 'Address stamp', '#FFFFFF',
   '[{"type":"text","key":"line1","text":"Digital Heroes Print","x":0,"y":0.02,"w":1,"h":0.36,"fontFamily":"Fira Sans Bold","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":5,"maxPt":18,"tracking":0,"minTracking":-0.03}},
     {"type":"text","key":"line2","text":"Unit 4, Print Works Estate","x":0,"y":0.4,"w":1,"h":0.28,"fontFamily":"Fira Sans","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":4,"maxPt":12,"tracking":0,"minTracking":-0.03}},
     {"type":"text","key":"line3","text":"Bengaluru 560001","x":0,"y":0.7,"w":1,"h":0.28,"fontFamily":"Fira Sans","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":4,"maxPt":12,"tracking":0,"minTracking":-0.03}}]', true, 1),

  ('acrylic-awards', 'award', 'Award plate', '#FFFFFF',
   '[{"type":"text","key":"title","text":"Volunteer of the Year","x":0.05,"y":0.1,"w":0.9,"h":0.16,"fontFamily":"Crimson Text Bold","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":10,"maxPt":40,"tracking":0,"minTracking":-0.03}},
     {"type":"rect","x":0.3,"y":0.31,"w":0.4,"h":0.006,"fill":"#23272E"},
     {"type":"text","key":"recipient","text":"Meera Iyer","x":0.05,"y":0.4,"w":0.9,"h":0.2,"fontFamily":"Poppins Bold","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":12,"maxPt":60,"tracking":0,"minTracking":-0.04}},
     {"type":"text","key":"event","text":"Bengaluru Runners Club · 2026","x":0.05,"y":0.72,"w":0.9,"h":0.1,"fontFamily":"Crimson Text","color":"#4A515C","align":"center","fit":{"mode":"shrink","minPt":8,"maxPt":20,"tracking":0.02,"minTracking":-0.02}}]', true, 1),

  ('laser-cut-signs', 'house-sign', 'House sign', '#FFFFFF',
   '[{"type":"text","key":"number","text":"14","x":0.02,"y":0.1,"w":0.3,"h":0.8,"fontFamily":"Archivo Black","color":"#23272E","align":"center","fit":{"mode":"shrink","minPt":20,"maxPt":300,"tracking":0,"minTracking":-0.05}},
     {"type":"text","key":"name","text":"Banyan House","x":0.36,"y":0.25,"w":0.62,"h":0.32,"fontFamily":"Crimson Text Bold","color":"#23272E","align":"left","fit":{"mode":"shrink","minPt":12,"maxPt":120,"tracking":0,"minTracking":-0.03}},
     {"type":"text","key":"street","text":"Palace Road","x":0.36,"y":0.6,"w":0.62,"h":0.18,"fontFamily":"Fira Sans","color":"#4A515C","align":"left","fit":{"mode":"shrink","minPt":8,"maxPt":60,"tracking":0.04,"minTracking":-0.02}}]', true, 1)
) as t(product_slug, slug, name, bg, elements, is_default, sort)
join public.products p on p.slug = t.product_slug
on conflict (product_id, slug) do update set name = excluded.name, background = excluded.background,
  elements = excluded.elements, is_default = excluded.is_default, sort = excluded.sort;

-- ---------- gallery --------------------------------------------------
-- Samples are rendered by the same engine that produces print files.
delete from public.gallery_items where image_path is null;
insert into public.gallery_items (division_id, title, description, sample, sort)
select d.id, g.title, g.description, g.sample::jsonb, g.sort
from (values
  ('race-numbers', 'Nandi Hills Half 2026', '2,400 bibs merged from one entry list, Tyvek.', '{"product":"race-bibs","template":"classic-bib","config":{"width_mm":210,"height_mm":148},"values":{"number":"1042","name":"PRIYA SHARMA"}}', 1),
  ('race-numbers', 'Night 10K', 'Waterproof synthetic, long names fitted automatically.', '{"product":"race-bibs","template":"classic-bib","config":{"width_mm":210,"height_mm":148},"values":{"event":"Cubbon Park Night 10K","number":"7","name":"VENKATARAMAN SUBRAMANIAM"},"background":"#FFFFFF","accent":"#009FE3"}', 2),
  ('mtb-boards', 'Western Ghats Enduro', 'PP boards with three slots.', '{"product":"mtb-number-boards","template":"plate","config":{"width_mm":180,"height_mm":150},"values":{"number":"27"}}', 3),
  ('labels-stickers', 'Hill Station Honey', 'Gloss vinyl, 60 × 60 mm.', '{"product":"custom-labels","template":"brand-label","config":{"width_mm":60,"height_mm":60},"values":{}}', 4),
  ('labels-stickers', 'Cold brew range', 'Soft-touch laminate, 100 × 70 mm.', '{"product":"custom-labels","template":"product-label","config":{"width_mm":100,"height_mm":70},"values":{}}', 5),
  ('stamps', 'Company address stamp', 'Self-inking, 58 × 22 mm.', '{"product":"custom-stamps","template":"address-stamp","config":{"width_mm":58,"height_mm":22},"values":{}}', 6),
  ('trophies', 'Club awards night', 'Walnut-backed acrylic.', '{"product":"acrylic-awards","template":"award","config":{"width_mm":150,"height_mm":200},"values":{}}', 7),
  ('laser-cut', 'Banyan House', 'Engraved birch ply, 300 × 150 mm.', '{"product":"laser-cut-signs","template":"house-sign","config":{"width_mm":300,"height_mm":150},"values":{}}', 8)
) as g(division_slug, title, description, sample, sort)
join public.divisions d on d.slug = g.division_slug;
