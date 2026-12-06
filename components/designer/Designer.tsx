'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { supabaseBrowser } from '@/lib/supabase/client';
import { quote } from '@/lib/pricing';
import { money } from '@/lib/money';
import { clampElement, documentFromTemplate, documentIssues, newId, printAreaFor, resizeDocument } from '@/lib/design';
import { fitText } from '@/lib/fit';
import { parseCsv, type CsvReport } from '@/lib/csv';
import { DEFAULT_FONT, FONTS } from '@/lib/fonts';
import type { DesignDocument, DesignElement, ItemConfig, PricingRule, PrintSpec, ProductConfigSchema, Template, TextElement, VolumeTier } from '@/lib/types';
import { loadDesignerFonts, measureEmClient } from './fonts-client';

const CanvasStage = dynamic(() => import('./CanvasStage'), { ssr: false, loading: () => <div className="aspect-[4/3] w-full animate-pulse rounded-tile bg-plate" /> });

export interface DesignerProduct {
  id: string;
  slug: string;
  name: string;
  config: ProductConfigSchema;
  pricing: PricingRule;
  print_spec: PrintSpec;
  supports_csv: boolean;
}

export interface DesignerProps {
  userId: string;
  product: DesignerProduct;
  templates: Template[];
  tiers: VolumeTier[];
  taxRate: number;
  taxLabel: string;
  initialConfig: ItemConfig;
  initialMode: 'design' | 'upload';
  existing?: {
    id: string | null;
    name: string;
    templateId: string | null;
    document: DesignDocument | null;
    upload: { path: string; mime: string; name: string } | null;
    csv: { path: string; text: string } | null;
  } | null;
  revise?: { orderItemId: string; orderId: string; orderNumber: string; note: string | null } | null;
}

const LOGO_TYPES: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', svg: 'image/svg+xml' };
const ART_TYPES: Record<string, string> = { ...LOGO_TYPES, pdf: 'application/pdf', ai: 'application/pdf' };
const MAX_UPLOAD_MB = 40;

function extOf(name: string) {
  return name.split('.').pop()?.toLowerCase() ?? '';
}

export function Designer(props: DesignerProps) {
  const { product, templates } = props;
  const router = useRouter();
  const supabase = useMemo(() => supabaseBrowser(), []);
  const spec = product.print_spec;
  const locked = Boolean(props.revise); // revising a proof: size/material/qty are fixed

  const [config, setConfig] = useState<ItemConfig>(props.initialConfig);
  const [mode, setMode] = useState<'design' | 'upload'>(props.existing?.upload && !props.existing.document ? 'upload' : props.initialMode);
  const defaultTemplate = templates.find((t) => t.id === props.existing?.templateId) ?? templates.find((t) => t.is_default) ?? templates[0] ?? null;
  const [templateId, setTemplateId] = useState<string | null>(defaultTemplate?.id ?? null);
  const [doc, setDoc] = useState<DesignDocument>(() => props.existing?.document ?? documentFromTemplate(defaultTemplate, config, spec));
  const [history, setHistory] = useState<DesignDocument[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState(props.existing?.name ?? `${product.name} ${config.width_mm}×${config.height_mm}`);
  const [upload, setUpload] = useState(props.existing?.upload ?? null);
  const [csv, setCsv] = useState<{ path: string; name: string; report: CsvReport } | null>(null);
  const [imageUrls, setImageUrls] = useState<Record<string, string>>({});
  const [fontsReady, setFontsReady] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [uploadUrl, setUploadUrl] = useState<string | null>(null);
  const canvasBox = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(640);

  useEffect(() => { loadDesignerFonts().then(() => setFontsReady(true)).catch(() => setFontsReady(true)); }, []);

  useEffect(() => {
    const el = canvasBox.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setCanvasWidth(Math.max(260, el.clientWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode]);

  // Existing CSV (editing a saved design)
  useEffect(() => {
    if (props.existing?.csv) setCsv({ path: props.existing.csv.path, name: 'entry list', report: parseCsv(props.existing.csv.text, keysOf(doc)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Signed URLs for logos already in the document
  useEffect(() => {
    const srcs = doc.elements.flatMap((e) => (e.type === 'image' && !imageUrls[e.src] ? [e.src] : []));
    if (!srcs.length) return;
    supabase.storage.from('artwork').createSignedUrls(srcs, 3600).then(({ data }) => {
      if (data) setImageUrls((u) => ({ ...u, ...Object.fromEntries(data.filter((d) => d.signedUrl && d.path).map((d) => [d.path as string, d.signedUrl as string])) }));
    });
  }, [doc.elements, imageUrls, supabase]);

  useEffect(() => {
    if (!upload) { setUploadUrl(null); return; }
    supabase.storage.from('artwork').createSignedUrl(upload.path, 3600).then(({ data }) => setUploadUrl(data?.signedUrl ?? null));
  }, [upload, supabase]);

  const effectiveConfig = useMemo(() => (csv && !csv.report.errors.length ? { ...config, quantity: csv.report.rows.length } : config), [config, csv]);
  const price = useMemo(() => quote({ config: product.config, pricing: product.pricing, tiers: props.tiers, item: effectiveConfig, taxRate: props.taxRate }), [product, props.tiers, effectiveConfig, props.taxRate]);
  const selected = doc.elements.find((e) => e.id === selectedId) ?? null;
  const issues = mode === 'design' ? documentIssues(doc) : [];
  const overflowing = fontsReady && mode === 'design'
    ? doc.elements.filter((e): e is TextElement => e.type === 'text' && fitText(e.text, e.fontFamily, e.w, e.h, e.fit, measureEmClient).overflow)
    : [];

  // ---------- document edits (with undo) --------------------------------
  const commit = useCallback((next: DesignDocument) => {
    setHistory((h) => [...h.slice(-49), doc]);
    setDoc(next);
  }, [doc]);

  const updateElement = useCallback((el: DesignElement) => {
    commit({ ...doc, elements: doc.elements.map((e) => (e.id === el.id ? clampElement(el, doc.printArea) : e)) });
  }, [commit, doc]);

  const patchSelected = (patch: Partial<DesignElement>) => {
    if (!selected) return;
    updateElement({ ...selected, ...patch } as DesignElement);
  };

  const undo = useCallback(() => {
    setHistory((h) => {
      if (!h.length) return h;
      setDoc(h[h.length - 1]);
      return h.slice(0, -1);
    });
  }, []);

  const removeSelected = useCallback(() => {
    if (!selectedId) return;
    commit({ ...doc, elements: doc.elements.filter((e) => e.id !== selectedId) });
    setSelectedId(null);
  }, [commit, doc, selectedId]);

  // Keyboard: delete, nudge, undo
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      if (t.closest('input, textarea, select, [contenteditable]')) return;
      if ((e.metaKey || e.ctrlKey) && e.key === 'z') { e.preventDefault(); undo(); return; }
      if (!selected) return;
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); removeSelected(); return; }
      const step = e.shiftKey ? 5 : 0.5;
      const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
      if (d) { e.preventDefault(); updateElement({ ...selected, cx: selected.cx + d[0], cy: selected.cy + d[1] }); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, removeSelected, undo, updateElement]);

  function addText() {
    const a = doc.printArea;
    const el: TextElement = {
      id: newId(), type: 'text', text: 'Your text', fontFamily: DEFAULT_FONT, color: '#23272E', align: 'center',
      cx: a.x + a.w / 2, cy: a.y + a.h / 2, w: a.w * 0.6, h: Math.min(a.h * 0.2, 20), rotation: 0,
      fit: { mode: 'shrink', minPt: 6, maxPt: null, tracking: 0, minTracking: -0.03 },
    };
    commit({ ...doc, elements: [...doc.elements, clampElement(el, a)] });
    setSelectedId(el.id);
  }

  function addShape() {
    const a = doc.printArea;
    const el: DesignElement = { id: newId(), type: 'rect', fill: '#E6007E', cx: a.x + a.w / 2, cy: a.y + a.h / 2, w: a.w * 0.3, h: a.h * 0.15, rotation: 0 };
    commit({ ...doc, elements: [...doc.elements, el] });
    setSelectedId(el.id);
  }

  function moveLayer(dir: 1 | -1) {
    if (!selected) return;
    const i = doc.elements.findIndex((e) => e.id === selected.id);
    const j = i + dir;
    if (j < 0 || j >= doc.elements.length) return;
    const els = [...doc.elements];
    [els[i], els[j]] = [els[j], els[i]];
    commit({ ...doc, elements: els });
  }

  function applyTemplate(id: string) {
    const t = templates.find((x) => x.id === id) ?? null;
    if (doc.elements.length && !confirm('Replace your current layout with this template?')) return;
    setTemplateId(id);
    commit(documentFromTemplate(t, config, spec));
    setSelectedId(null);
  }

  function changeConfig(patch: Partial<ItemConfig>) {
    const next = { ...config, ...patch };
    setConfig(next);
    if ((patch.width_mm || patch.height_mm) && next.width_mm > 0 && next.height_mm > 0) {
      const v = quote({ config: product.config, pricing: product.pricing, tiers: props.tiers, item: next, taxRate: props.taxRate });
      if (v.ok || !('size' in v.errors)) commit(resizeDocument(doc, next.width_mm, next.height_mm, spec));
    }
  }

  // ---------- uploads ---------------------------------------------------
  async function putFile(file: File, allowed: Record<string, string>) {
    const ext = extOf(file.name);
    const mime = allowed[ext];
    if (!mime) throw new Error(`Use one of: ${Object.keys(allowed).join(', ').toUpperCase()}.`);
    if (file.size > MAX_UPLOAD_MB * 1024 * 1024) throw new Error(`Files can be up to ${MAX_UPLOAD_MB} MB.`);
    const path = `${props.userId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage.from('artwork').upload(path, file, { contentType: mime === 'application/pdf' && ext === 'ai' ? 'application/pdf' : mime });
    if (error) throw new Error(`Upload failed: ${error.message}`);
    return { path, mime };
  }

  async function onLogo(file: File) {
    setError(null); setBusy('Uploading logo…');
    try {
      const { path, mime } = await putFile(file, LOGO_TYPES);
      const url = URL.createObjectURL(file);
      const dims = await new Promise<{ w: number; h: number }>((res) => { const i = new Image(); i.onload = () => res({ w: i.naturalWidth || 400, h: i.naturalHeight || 400 }); i.onerror = () => res({ w: 400, h: 400 }); i.src = url; });
      setImageUrls((u) => ({ ...u, [path]: url }));
      const a = doc.printArea;
      const ratio = dims.w / dims.h;
      let w = a.w * 0.35;
      let h = w / ratio;
      if (h > a.h * 0.5) { h = a.h * 0.5; w = h * ratio; }
      const el: DesignElement = { id: newId(), type: 'image', src: path, mime, cx: a.x + a.w / 2, cy: a.y + a.h / 2, w, h, rotation: 0, naturalW: dims.w, naturalH: dims.h };
      commit({ ...doc, elements: [...doc.elements, clampElement(el, a)] });
      setSelectedId(el.id);
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  async function onArtwork(file: File) {
    setError(null); setBusy('Uploading artwork…');
    try {
      const { path, mime } = await putFile(file, ART_TYPES);
      setUpload({ path, mime, name: file.name });
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  async function onCsv(file: File) {
    setError(null); setBusy('Reading entry list…');
    try {
      if (extOf(file.name) !== 'csv') throw new Error('Choose a .csv file.');
      const text = await file.text();
      const report = parseCsv(text, keysOf(doc));
      const path = `${props.userId}/${crypto.randomUUID()}.csv`;
      const { error } = await supabase.storage.from('artwork').upload(path, new Blob([text], { type: 'text/csv' }), { contentType: 'text/csv' });
      if (error) throw new Error(`Upload failed: ${error.message}`);
      setCsv({ path, name: file.name, report });
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  // ---------- server actions -------------------------------------------
  function payload() {
    return {
      product_slug: product.slug,
      template_id: mode === 'design' ? templateId : null,
      name,
      config: effectiveConfig,
      source: mode === 'design' ? 'designer' : 'upload',
      document: mode === 'design' ? doc : null,
      upload_path: mode === 'upload' ? upload?.path ?? null : null,
      upload_mime: mode === 'upload' ? upload?.mime ?? null : null,
      csv_path: mode === 'design' && csv && !csv.report.errors.length ? csv.path : null,
    };
  }

  function readyError(): string | null {
    if (mode === 'upload' && !upload) return 'Upload your artwork first.';
    if (mode === 'design' && !doc.elements.length) return 'Add something to your design first.';
    if (issues.length) return 'Some artwork is outside the printable area.';
    if (csv?.report.errors.length) return 'Fix the entry list or remove it.';
    if (!price.ok) return Object.values(price.errors)[0];
    return null;
  }

  async function call(url: string, body: unknown) {
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error ?? 'Something went wrong.');
    return j;
  }

  async function save(then: 'stay' | 'cart') {
    const err = readyError();
    if (err) { setError(err); return; }
    setError(null); setBusy(then === 'cart' ? 'Adding to cart…' : 'Saving…');
    try {
      const j = await call('/api/designs', { id: props.existing?.id ?? undefined, ...payload() });
      if (then === 'cart') {
        await call('/api/cart', { design_id: j.id });
        router.push('/cart');
      } else {
        router.replace(`/design/${product.slug}?design=${j.id}`);
        router.refresh();
      }
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  async function submitRevision() {
    const err = readyError();
    if (err) { setError(err); return; }
    setError(null); setBusy('Creating your new proof…');
    try {
      await call('/api/proofs/revise', { order_item_id: props.revise!.orderItemId, document: mode === 'design' ? doc : null, upload_path: mode === 'upload' ? upload?.path : null, upload_mime: mode === 'upload' ? upload?.mime : null });
      router.push(`/dashboard/orders/${props.revise!.orderId}`);
      router.refresh();
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  async function previewProof() {
    if (mode !== 'design') return;
    setBusy('Rendering proof…'); setError(null);
    try {
      const r = await fetch('/api/designs/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ product_slug: product.slug, document: doc, row: csv?.report.rows[0] ?? null }) });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error ?? 'Could not render the proof.');
      const blob = await r.blob();
      setPreview(URL.createObjectURL(blob));
    } catch (e) { setError((e as Error).message); } finally { setBusy(null); }
  }

  // ---------- render ------------------------------------------------------
  const area = printAreaFor(config.width_mm, config.height_mm, spec);

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-ctl border border-plate-dark bg-paper p-0.5" role="tablist" aria-label="Artwork source">
              {(['design', 'upload'] as const).map((m) => (
                <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                  className={`rounded-[3px] px-3 py-1.5 text-sm ${mode === m ? 'bg-ink text-white' : 'text-ink-soft'}`}>
                  {m === 'design' ? 'Design online' : 'Upload artwork'}
                </button>
              ))}
            </div>
          {mode === 'design' && (
            <>
              <button className="btn-ghost py-1.5" onClick={addText}>Add text</button>
              <label className="btn-ghost cursor-pointer py-1.5">
                Add logo
                <input type="file" accept=".png,.jpg,.jpeg,.svg" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onLogo(f); e.target.value = ''; }} />
              </label>
              <button className="btn-ghost py-1.5" onClick={addShape}>Add shape</button>
              <button className="btn-quiet py-1.5" onClick={undo} disabled={!history.length}>Undo</button>
            </>
          )}
        </div>

        {mode === 'design' ? (
          <div ref={canvasBox} className="rounded-tile border border-plate-line bg-plate p-3 sm:p-6">
            <div className="mx-auto shadow-lift" style={{ width: canvasWidth - (canvasWidth > 400 ? 48 : 24) }}>
              <CanvasStage doc={doc} width={canvasWidth - (canvasWidth > 400 ? 48 : 24)} selectedId={selectedId} imageUrls={imageUrls} fontsReady={fontsReady}
                cornerRadius={spec.corner_radius_mm} onSelect={setSelectedId} onChange={updateElement} />
            </div>
            <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-soft">
              <span><span className="mr-1 inline-block h-0 w-4 border-t border-dashed border-cyan align-middle" />Printable area</span>
              <span><span className="mr-1 inline-block h-0 w-4 border-t border-ink align-middle" />Trim edge</span>
              {spec.bleed_mm > 0 && <span><span className="mr-1 inline-block h-2.5 w-4 bg-ink/15 align-middle" />Bleed, trimmed off</span>}
              <span>Arrow keys nudge 0.5 mm, Shift for 5 mm</span>
            </p>
          </div>
        ) : (
          <div className="rounded-tile border border-dashed border-plate-dark bg-paper p-8 text-center">
            {upload ? (
              <div className="space-y-3">
                <p className="font-medium">{upload.name}</p>
                {uploadUrl && upload.mime.startsWith('image/') && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={uploadUrl} alt="Your uploaded artwork" className="mx-auto max-h-80 rounded-[3px] border border-plate-line" />
                )}
                {uploadUrl && upload.mime === 'application/pdf' && <iframe src={uploadUrl} title="Your uploaded artwork" className="mx-auto h-80 w-full max-w-xl rounded-[3px] border border-plate-line" />}
                <label className="btn-ghost cursor-pointer">Replace file<input type="file" accept=".pdf,.svg,.ai,.png,.jpg,.jpeg" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onArtwork(f); }} /></label>
              </div>
            ) : (
              <label className="block cursor-pointer">
                <span className="font-head text-lg font-bold">Upload finished artwork</span>
                <span className="mt-2 block text-sm text-ink-soft">PDF, SVG, AI or PNG, up to {MAX_UPLOAD_MB} MB. Supply it at {config.width_mm + 2 * spec.bleed_mm} × {config.height_mm + 2 * spec.bleed_mm} mm, which includes {spec.bleed_mm} mm bleed on each side.</span>
                <span className="btn-primary mt-5">Choose a file</span>
                <input type="file" accept=".pdf,.svg,.ai,.png,.jpg,.jpeg" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onArtwork(f); }} />
              </label>
            )}
          </div>
        )}

        {(issues.length > 0 || overflowing.length > 0) && (
          <div className="mt-3 rounded-ctl bg-yellow-tint p-3 text-sm" role="status">
            {issues.length > 0 && <p>Some elements are outside the printable area and will be moved back inside.</p>}
            {overflowing.map((e) => <p key={e.id}>&ldquo;{e.text}&rdquo; is too long to fit at its minimum size. Shorten it, widen its box or lower the minimum size.</p>)}
          </div>
        )}
      </div>

      <aside className="space-y-5">
        <div className="crop panel p-4">
          <span className="crop-b" aria-hidden="true" />
          {price.ok ? (
            <>
              <p className="text-sm text-ink-soft">{effectiveConfig.quantity.toLocaleString('en-IN')} pieces, {config.width_mm} × {config.height_mm} mm</p>
              <p key={price.total} className="animate-tick font-head text-3xl font-bold">{money(price.total)}</p>
              <p className="text-sm text-ink-soft">{money(price.unit)} each{price.discountPct ? `, ${price.discountPct}% volume discount` : ''}, {props.taxLabel} included</p>
            </>
          ) : <p className="text-sm text-bad">{Object.values(price.errors)[0]}</p>}
          {error && <p className="mt-3 text-sm text-bad" role="alert">{error}</p>}
          <div className="mt-4 grid gap-2">
            {props.revise ? (
              <button className="btn-primary" onClick={submitRevision} disabled={Boolean(busy)}>{busy ?? 'Send new artwork for proof'}</button>
            ) : (
              <>
                <button className="btn-primary" onClick={() => save('cart')} disabled={Boolean(busy)}>{busy ?? 'Add to cart'}</button>
                <button className="btn-ghost" onClick={() => save('stay')} disabled={Boolean(busy)}>Save design</button>
              </>
            )}
            {mode === 'design' && <button className="btn-quiet" onClick={previewProof} disabled={Boolean(busy)}>Preview the print proof</button>}
          </div>
        </div>

        {props.revise && (
          <div className="rounded-ctl bg-cyan-tint p-3 text-sm">
            Revising {props.revise.orderNumber}. Size, material and quantity stay as ordered.
            {props.revise.note && <p className="mt-1 text-ink-soft">Your note: {props.revise.note}</p>}
          </div>
        )}

        {mode === 'design' && selected ? (
          <Inspector el={selected} onPatch={patchSelected} onDelete={removeSelected} onLayer={moveLayer} onDone={() => setSelectedId(null)} csvEnabled={product.supports_csv} />
        ) : (
          <div className="panel space-y-4 p-4">
            {!props.revise && (
              <label className="block"><span className="label">Design name</span><input className="field" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} /></label>
            )}
            {mode === 'design' && templates.length > 1 && (
              <label className="block"><span className="label">Template</span>
                <select className="field" value={templateId ?? ''} onChange={(e) => applyTemplate(e.target.value)}>
                  {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                </select>
              </label>
            )}
            {mode === 'design' && (
              <label className="block"><span className="label">Background</span>
                <input type="color" className="h-9 w-16 cursor-pointer rounded-ctl border border-plate-dark" value={doc.background} onChange={(e) => commit({ ...doc, background: e.target.value.toUpperCase() })} />
              </label>
            )}
            <fieldset disabled={locked} className="space-y-3 disabled:opacity-60">
              <legend className="label">Specification</legend>
              <div className="flex items-end gap-2">
                <label className="flex-1"><span className="text-xs text-ink-soft">Width mm</span><input className="field" type="number" value={config.width_mm} onChange={(e) => changeConfig({ width_mm: Number(e.target.value) })} /></label>
                <label className="flex-1"><span className="text-xs text-ink-soft">Height mm</span><input className="field" type="number" value={config.height_mm} onChange={(e) => changeConfig({ height_mm: Number(e.target.value) })} /></label>
              </div>
              <select className="field" aria-label="Material" value={config.material} onChange={(e) => changeConfig({ material: e.target.value })}>
                {product.config.materials.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
              </select>
              <select className="field" aria-label="Finish" value={config.finish} onChange={(e) => changeConfig({ finish: e.target.value })}>
                {product.config.finishes.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
              </select>
              <label className="block"><span className="text-xs text-ink-soft">Quantity</span>
                <input className="field" type="number" value={effectiveConfig.quantity} disabled={Boolean(csv && !csv.report.errors.length)} onChange={(e) => changeConfig({ quantity: Math.floor(Number(e.target.value)) })} />
              </label>
              <p className="text-xs text-ink-faint">Printable area {area.w} × {area.h} mm</p>
            </fieldset>

            {mode === 'design' && product.supports_csv && !props.revise && (
              <div className="border-t border-plate-line pt-4">
                <p className="label">Entry list (optional)</p>
                <p className="mb-2 text-xs text-ink-soft">One artwork per row. Columns: {keysOf(doc).join(', ') || 'add text with a column name first'}.</p>
                {csv ? (
                  <div className="text-sm">
                    <p>{csv.name}: {csv.report.rows.length} rows, matched {csv.report.matched.join(', ') || 'nothing'}</p>
                    {csv.report.errors.map((e) => <p key={e} className="text-bad">{e}</p>)}
                    {csv.report.emptyCells.length > 0 && <p className="text-ink-soft">{csv.report.emptyCells.length} empty cells will print blank.</p>}
                    <button className="btn-quiet mt-1 px-0" onClick={() => setCsv(null)}>Remove entry list</button>
                  </div>
                ) : (
                  <label className="btn-ghost cursor-pointer py-1.5">Attach CSV<input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) onCsv(f); e.target.value = ''; }} /></label>
                )}
              </div>
            )}
          </div>
        )}
      </aside>

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/70 p-4" role="dialog" aria-modal="true" aria-label="Proof preview" onClick={() => setPreview(null)}>
          <div className="max-h-full max-w-3xl overflow-auto rounded-tile bg-paper p-4" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={preview} alt="Proof preview rendered by the print engine" className="w-full" />
            <p className="mt-3 text-sm text-ink-soft">Rendered by the same engine that makes your print file. The watermark and guide lines are not printed.</p>
            <button className="btn-ghost mt-3" onClick={() => setPreview(null)} autoFocus>Close preview</button>
          </div>
        </div>
      )}
    </div>
  );
}

function keysOf(doc: DesignDocument) {
  return doc.elements.flatMap((e) => (e.type === 'text' && e.key ? [e.key] : []));
}

function Inspector({ el, onPatch, onDelete, onLayer, onDone, csvEnabled }: {
  el: DesignElement; onPatch: (p: Partial<DesignElement>) => void; onDelete: () => void; onLayer: (d: 1 | -1) => void; onDone: () => void; csvEnabled: boolean;
}) {
  return (
    <div className="panel space-y-4 p-4">
      <div className="flex items-center justify-between">
        <p className="font-medium">{el.type === 'text' ? 'Text' : el.type === 'image' ? 'Logo' : 'Shape'}</p>
        <button className="btn-quiet px-0 py-0" onClick={onDone}>Done</button>
      </div>
      {el.type === 'text' && (
        <>
          <label className="block"><span className="label">Text</span><input className="field" value={el.text} maxLength={300} onChange={(e) => onPatch({ text: e.target.value })} /></label>
          <label className="block"><span className="label">Font</span>
            <select className="field" value={el.fontFamily} onChange={(e) => onPatch({ fontFamily: e.target.value })}>
              {FONTS.map((f) => <option key={f.family} value={f.family}>{f.label}</option>)}
            </select>
          </label>
          <div className="flex gap-3">
            <label><span className="label">Colour</span><input type="color" className="h-9 w-14 cursor-pointer rounded-ctl border border-plate-dark" value={el.color} onChange={(e) => onPatch({ color: e.target.value.toUpperCase() })} /></label>
            <fieldset className="flex-1"><legend className="label">Align</legend>
              <div className="inline-flex rounded-ctl border border-plate-dark p-0.5">
                {(['left', 'center', 'right'] as const).map((a) => (
                  <button key={a} type="button" aria-pressed={el.align === a} onClick={() => onPatch({ align: a })} className={`rounded-[3px] px-2 py-1 text-xs capitalize ${el.align === a ? 'bg-ink text-white' : ''}`}>{a}</button>
                ))}
              </div>
            </fieldset>
          </div>
          <fieldset className="space-y-2 rounded-ctl bg-plate-light p-3">
            <legend className="sr-only">Fitting</legend>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={el.fit.mode === 'shrink'} onChange={(e) => onPatch({ fit: { ...el.fit, mode: e.target.checked ? 'shrink' : 'none' } })} /> Shrink to fit the box</label>
            <div className="grid grid-cols-2 gap-2">
              <label><span className="text-xs text-ink-soft">Min size pt</span><input className="field" type="number" min={2} value={el.fit.minPt} onChange={(e) => onPatch({ fit: { ...el.fit, minPt: Math.max(2, Number(e.target.value)) } })} /></label>
              <label><span className="text-xs text-ink-soft">Max size pt</span><input className="field" type="number" min={2} placeholder="Box height" value={el.fit.maxPt ?? ''} onChange={(e) => onPatch({ fit: { ...el.fit, maxPt: e.target.value ? Math.max(2, Number(e.target.value)) : null } })} /></label>
            </div>
            <label className="block"><span className="text-xs text-ink-soft">Letter spacing {Math.round(el.fit.tracking * 1000)}</span>
              <input type="range" min={-100} max={300} step={10} className="w-full accent-magenta" value={el.fit.tracking * 1000} onChange={(e) => onPatch({ fit: { ...el.fit, tracking: Number(e.target.value) / 1000, minTracking: Math.min(el.fit.minTracking, Number(e.target.value) / 1000) } })} />
            </label>
          </fieldset>
          {csvEnabled && (
            <label className="block"><span className="label">Entry-list column</span>
              <input className="field" placeholder="e.g. name" value={el.key ?? ''} onChange={(e) => onPatch({ key: e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, '') || undefined })} />
              <span className="mt-1 block text-xs text-ink-faint">Rows in your CSV replace this text.</span>
            </label>
          )}
        </>
      )}
      {el.type === 'rect' && (
        <label><span className="label">Fill</span><input type="color" className="h-9 w-14 cursor-pointer rounded-ctl border border-plate-dark" value={el.fill} onChange={(e) => onPatch({ fill: e.target.value.toUpperCase() })} /></label>
      )}
      <div className="grid grid-cols-3 gap-2 text-sm">
        <label><span className="text-xs text-ink-soft">W mm</span><input className="field" type="number" value={Math.round(el.w * 10) / 10} onChange={(e) => onPatch({ w: Math.max(1, Number(e.target.value)) })} /></label>
        <label><span className="text-xs text-ink-soft">H mm</span><input className="field" type="number" value={Math.round(el.h * 10) / 10} onChange={(e) => onPatch({ h: Math.max(1, Number(e.target.value)) })} /></label>
        <label><span className="text-xs text-ink-soft">Rotate °</span><input className="field" type="number" value={el.rotation} onChange={(e) => onPatch({ rotation: Number(e.target.value) % 360 })} /></label>
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="btn-ghost py-1.5" onClick={() => onLayer(1)}>Bring forward</button>
        <button className="btn-ghost py-1.5" onClick={() => onLayer(-1)}>Send back</button>
        <button className="btn-ghost py-1.5" onClick={() => onPatch({ locked: !el.locked })}>{el.locked ? 'Unlock' : 'Lock'}</button>
        <button className="btn-ghost py-1.5 text-bad" onClick={onDelete}>Delete</button>
      </div>
    </div>
  );
}
