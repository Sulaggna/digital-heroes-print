import 'server-only';
import { renderSvg } from './print/svg';
import { supabaseAdmin } from './supabase/server';
import type { DesignDocument } from './types';

/**
 * Inline SVG thumbnail of a design (trim only). Logos are referenced through
 * short-lived signed URLs. Callers must already have checked ownership.
 */
export async function thumbSvg(doc: DesignDocument | null, values?: Record<string, string>): Promise<string | null> {
  if (!doc) return null;
  const srcs = doc.elements.flatMap((e) => (e.type === 'image' ? [e.src] : []));
  const images: Record<string, string> = {};
  if (srcs.length) {
    const { data } = await supabaseAdmin().storage.from('artwork').createSignedUrls(srcs, 3600);
    for (const d of data ?? []) if (d.path && d.signedUrl) images[d.path] = d.signedUrl.replace(/&/g, '&amp;');
  }
  let d = { ...doc, bleed_mm: 0 };
  if (values) d = { ...d, elements: d.elements.map((e) => (e.type === 'text' && e.key && values[e.key] !== undefined ? { ...e, text: values[e.key] } : e)) };
  return renderSvg(d, { images }).svg.replace(/width="[^"]+mm" height="[^"]+mm"/, 'width="100%" height="100%"');
}
