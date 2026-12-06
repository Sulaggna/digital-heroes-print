import 'server-only';
import path from 'node:path';
import * as fontkit from 'fontkit';
import { fontFile } from '../fonts';

// fontkit's types are loose; we only use a small, stable surface.
export interface FkPath { scale(x: number, y: number): FkPath; translate(x: number, y: number): FkPath; toSVG(): string }
export interface FkFont {
  unitsPerEm: number;
  ascent: number;
  descent: number;
  capHeight: number;
  layout(text: string): { glyphs: { path: FkPath }[]; positions: { xAdvance: number; xOffset: number; yOffset: number }[] };
}

const cache = new Map<string, FkFont>();
export const FONT_DIR = path.join(process.cwd(), 'public', 'fonts');

export function loadFont(family: string): FkFont {
  const file = fontFile(family);
  let f = cache.get(file);
  if (!f) {
    f = (fontkit as unknown as { openSync(p: string): FkFont }).openSync(path.join(FONT_DIR, file));
    cache.set(file, f);
  }
  return f;
}

/** Advance width in em (size 1, no tracking), kerning applied. */
export function measureEm(text: string, family: string): number {
  const font = loadFont(family);
  const run = font.layout(text);
  let adv = 0;
  for (const p of run.positions) adv += p.xAdvance;
  return adv / font.unitsPerEm;
}
