// Shared (server + browser) helpers for a configured item.
import type { ItemConfig, ProductConfigSchema } from './types';

export function orient(w: number, h: number, o: 'landscape' | 'portrait'): [number, number] {
  const long = Math.max(w, h);
  const short = Math.min(w, h);
  return o === 'landscape' ? [long, short] : [short, long];
}

export function defaultItem(config: ProductConfigSchema): ItemConfig {
  const p = config.sizes.presets[0] ?? { w: config.sizes.min_w, h: config.sizes.min_h };
  const orientation = config.orientations[0];
  const [w, h] = orient(p.w, p.h, orientation);
  return { width_mm: w, height_mm: h, material: config.materials[0].key, finish: config.finishes[0].key, orientation, quantity: Math.max(config.quantity.min, Math.min(100, config.quantity.max)) };
}

export function itemQuery(item: ItemConfig) {
  return new URLSearchParams({ w: String(item.width_mm), h: String(item.height_mm), m: item.material, f: item.finish, o: item.orientation, q: String(item.quantity) }).toString();
}
