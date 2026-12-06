'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Product, Template, VolumeTier } from '@/lib/types';

async function send(url: string, method: string, body: unknown) {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error ?? 'Save failed.');
  return j;
}

function JsonField({ label, value, onChange, rows = 10, help }: { label: string; value: string; onChange: (v: string) => void; rows?: number; help?: string }) {
  let ok = true;
  try { JSON.parse(value); } catch { ok = false; }
  return (
    <label className="block">
      <span className="label">{label} {!ok && <span className="text-bad">(invalid JSON)</span>}</span>
      <textarea className={`field font-mono text-xs ${ok ? '' : 'border-bad'}`} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} spellCheck={false} />
      {help && <span className="mt-1 block text-xs text-ink-faint">{help}</span>}
    </label>
  );
}

export function ProductEditor({ product }: { product: Product }) {
  const router = useRouter();
  const [f, setF] = useState({
    name: product.name, summary: product.summary, description: product.description, active: product.active, supports_csv: product.supports_csv, sort: product.sort,
    config: JSON.stringify(product.config, null, 2), pricing: JSON.stringify(product.pricing, null, 2), print_spec: JSON.stringify(product.print_spec, null, 2),
  });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setMsg(null);
    try {
      await send(`/api/admin/products/${product.id}`, 'PATCH', { ...f, config: JSON.parse(f.config), pricing: JSON.parse(f.pricing), print_spec: JSON.parse(f.print_spec) });
      setMsg({ ok: true, text: 'Product saved. Prices update immediately.' });
      router.refresh();
    } catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  }
  return (
    <div className="panel space-y-4 p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block"><span className="label">Name</span><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
        <label className="block"><span className="label">Summary</span><input className="field" value={f.summary} onChange={(e) => setF({ ...f, summary: e.target.value })} /></label>
      </div>
      <label className="block"><span className="label">Description</span><textarea className="field" rows={3} value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} /></label>
      <div className="flex flex-wrap gap-6 text-sm">
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> On sale</label>
        <label className="flex items-center gap-2"><input type="checkbox" checked={f.supports_csv} onChange={(e) => setF({ ...f, supports_csv: e.target.checked })} /> Entry-list (CSV) merge</label>
        <label className="flex items-center gap-2">Sort <input className="field w-20" type="number" value={f.sort} onChange={(e) => setF({ ...f, sort: Number(e.target.value) })} /></label>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="lg:col-span-2"><JsonField label="Configuration" value={f.config} onChange={(v) => setF({ ...f, config: v })} rows={18} help="sizes (mm, min/max and presets), materials and finishes (price multipliers), orientations, quantity limits." /></div>
        <div className="space-y-4">
          <JsonField label="Pricing (paise, tax-inclusive)" value={f.pricing} onChange={(v) => setF({ ...f, pricing: v })} rows={7} help="unit = max(min_unit, (base_unit + cm² × rate_per_cm2) × material × finish). setup_fee once per line." />
          <JsonField label="Print specification" value={f.print_spec} onChange={(v) => setF({ ...f, print_spec: v })} rows={7} help="bleed_mm, safe_mm (printable inset), dpi, corner_radius_mm." />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <button className="btn-primary" onClick={save}>Save product</button>
        {msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-bad'}`} role="status">{msg.text}</span>}
      </div>
    </div>
  );
}

export function TiersEditor({ productId, tiers, label }: { productId: string | null; tiers: VolumeTier[]; label: string }) {
  const router = useRouter();
  const [rows, setRows] = useState(tiers.map((t) => ({ min_qty: t.min_qty, discount_pct: Number(t.discount_pct) })));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setMsg(null);
    try { await send('/api/admin/tiers', 'PUT', { product_id: productId, tiers: rows }); setMsg({ ok: true, text: 'Tiers saved.' }); router.refresh(); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  }
  return (
    <div className="panel p-5">
      <h2 className="font-bold">{label}</h2>
      <table className="table mt-3 max-w-md">
        <thead><tr><th>From quantity</th><th>Discount %</th><th /></tr></thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <td><input className="field w-28" type="number" value={r.min_qty} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, min_qty: Number(e.target.value) } : x)))} /></td>
              <td><input className="field w-24" type="number" step="0.5" value={r.discount_pct} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, discount_pct: Number(e.target.value) } : x)))} /></td>
              <td><button className="text-sm text-bad" onClick={() => setRows(rows.filter((_, j) => j !== i))}>Remove</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      {productId && !rows.length && <p className="mt-2 text-sm text-ink-soft">No product tiers: the global tiers apply.</p>}
      <div className="mt-3 flex items-center gap-3">
        <button className="btn-ghost py-1.5" onClick={() => setRows([...rows, { min_qty: (rows.at(-1)?.min_qty ?? 50) * 2, discount_pct: 5 }])}>Add tier</button>
        <button className="btn-primary py-1.5" onClick={save}>Save tiers</button>
        {msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-bad'}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

export function TemplateEditor({ template }: { template: Template }) {
  const router = useRouter();
  const [f, setF] = useState({ name: template.name, background: template.background, active: template.active, is_default: template.is_default, elements: JSON.stringify(template.elements, null, 2) });
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  async function save() {
    setMsg(null);
    try { await send(`/api/admin/templates/${template.id}`, 'PATCH', { ...f, elements: JSON.parse(f.elements) }); setMsg({ ok: true, text: 'Template saved.' }); router.refresh(); }
    catch (e) { setMsg({ ok: false, text: (e as Error).message }); }
  }
  return (
    <details className="panel p-4">
      <summary className="cursor-pointer font-medium">{template.name} {template.is_default && <span className="text-xs text-magenta">default</span>} {!template.active && <span className="text-xs text-ink-faint">hidden</span>}</summary>
      <div className="mt-4 space-y-3">
        <div className="flex flex-wrap gap-4">
          <label><span className="label">Name</span><input className="field" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
          <label><span className="label">Background</span><input type="color" className="h-9 w-14 rounded-ctl border border-plate-dark" value={f.background} onChange={(e) => setF({ ...f, background: e.target.value.toUpperCase() })} /></label>
          <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Visible</label>
          <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={f.is_default} onChange={(e) => setF({ ...f, is_default: e.target.checked })} /> Default</label>
        </div>
        <JsonField label="Elements" value={f.elements} onChange={(v) => setF({ ...f, elements: v })} rows={14} help="Boxes are fractions (0–1) of the printable area. Text placeholders: key (CSV column), fontFamily, fit { mode, minPt, maxPt, tracking, minTracking }." />
        <div className="flex items-center gap-3"><button className="btn-primary py-1.5" onClick={save}>Save template</button>{msg && <span className={`text-sm ${msg.ok ? 'text-ok' : 'text-bad'}`}>{msg.text}</span>}</div>
      </div>
    </details>
  );
}

export function NewProduct({ products, divisions }: { products: { id: string; name: string }[]; divisions: { id: string; name: string }[] }) {
  const router = useRouter();
  const [f, setF] = useState({ copy_from: products[0]?.id ?? '', division_id: divisions[0]?.id ?? '', name: '', slug: '' });
  const [msg, setMsg] = useState<string | null>(null);
  async function create(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    try { const j = await send('/api/admin/products', 'POST', f); router.push(`/admin/products/${j.id}`); }
    catch (err) { setMsg((err as Error).message); }
  }
  return (
    <form onSubmit={create} className="panel grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-5">
      <label><span className="label">Name</span><input className="field" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value, slug: e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') })} /></label>
      <label><span className="label">Slug</span><input className="field" required value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} /></label>
      <label><span className="label">Range</span><select className="field" value={f.division_id} onChange={(e) => setF({ ...f, division_id: e.target.value })}>{divisions.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select></label>
      <label><span className="label">Start from</span><select className="field" value={f.copy_from} onChange={(e) => setF({ ...f, copy_from: e.target.value })}>{products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <div className="flex items-end"><button className="btn-primary w-full">Create (hidden until on sale)</button></div>
      {msg && <p className="text-sm text-bad sm:col-span-2 lg:col-span-5">{msg}</p>}
    </form>
  );
}
