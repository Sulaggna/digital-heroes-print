// Fonts available in the designer. The same TTF files are loaded by the
// browser (FontFace) and by the server print engine (fontkit outlines),
// so what the customer sees is measured exactly as it will be printed.

export interface FontDef {
  family: string; // name used in design documents
  file: string; // under /public/fonts
  label: string;
}

export const FONTS: FontDef[] = [
  { family: 'Fira Sans', file: 'FiraSans-Regular.ttf', label: 'Fira Sans' },
  { family: 'Fira Sans Medium', file: 'FiraSans-Medium.ttf', label: 'Fira Sans Medium' },
  { family: 'Fira Sans Bold', file: 'FiraSans-Bold.ttf', label: 'Fira Sans Bold' },
  { family: 'Poppins', file: 'Poppins-Regular.ttf', label: 'Poppins' },
  { family: 'Poppins Bold', file: 'Poppins-Bold.ttf', label: 'Poppins Bold' },
  { family: 'Anton', file: 'Anton-Regular.ttf', label: 'Anton (condensed numbers)' },
  { family: 'Archivo Black', file: 'ArchivoBlack-Regular.ttf', label: 'Archivo Black' },
  { family: 'Crimson Text', file: 'CrimsonText-Regular.ttf', label: 'Crimson Text (serif)' },
  { family: 'Crimson Text Bold', file: 'CrimsonText-Bold.ttf', label: 'Crimson Text Bold' },
  { family: 'Liberation Mono Bold', file: 'LiberationMono-Bold.ttf', label: 'Mono Bold' },
];

export const DEFAULT_FONT = 'Fira Sans';

export function fontFile(family: string): string {
  return (FONTS.find((f) => f.family === family) ?? FONTS[0]).file;
}
