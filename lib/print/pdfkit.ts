import 'server-only';
// PDFKit loads its built-in Helvetica with a dynamic require that serverless
// file tracing can't see, so the font file goes missing on Vercel. Import it
// statically and register it once, before any document is created.
import PDFDocument from 'pdfkit';
import * as pdfkitModule from 'pdfkit';
import Helvetica from 'pdfkit/standard-fonts/Helvetica';

type WithStdFonts = { registerStdFonts?: (...fonts: unknown[]) => void };
let registered = false;

export function ensureStdFonts() {
  if (registered) return;
  const reg = (pdfkitModule as unknown as WithStdFonts).registerStdFonts ?? (PDFDocument as unknown as WithStdFonts).registerStdFonts;
  reg?.(Helvetica);
  registered = true;
}

export { PDFDocument };
