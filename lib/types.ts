// Shared domain types. Money is always integer minor units (paise), tax-inclusive.

export type Role = 'customer' | 'admin';
export type OrderStatus = 'quote' | 'order' | 'artwork' | 'proof' | 'production' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'paid' | 'refunded';
export type ProofStatus = 'pending' | 'approved' | 'changes_requested' | 'superseded';

export interface Option {
  key: string;
  label: string;
  multiplier: number;
}

export interface SizePreset {
  label: string;
  w: number;
  h: number;
}

export interface ProductConfigSchema {
  sizes: { min_w: number; max_w: number; min_h: number; max_h: number; presets: SizePreset[] };
  materials: Option[];
  finishes: Option[];
  orientations: ('landscape' | 'portrait')[];
  quantity: { min: number; max: number; step: number };
}

export interface PricingRule {
  base_unit: number; // per unit
  rate_per_cm2: number; // per cm² of trim area, per unit
  setup_fee: number; // per order line
  min_unit: number; // floor per unit
}

export interface PrintSpec {
  bleed_mm: number;
  safe_mm: number;
  dpi: number;
  corner_radius_mm: number;
}

export interface VolumeTier {
  min_qty: number;
  discount_pct: number;
}

export interface Division {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  sort: number;
  active: boolean;
}

export interface Product {
  id: string;
  division_id: string;
  slug: string;
  name: string;
  summary: string;
  description: string;
  config: ProductConfigSchema;
  pricing: PricingRule;
  print_spec: PrintSpec;
  supports_csv: boolean;
  active: boolean;
  sort: number;
  divisions?: Pick<Division, 'slug' | 'name'> | null;
}

/** What the customer chose. Width/height are the trim size after orientation. */
export interface ItemConfig {
  width_mm: number;
  height_mm: number;
  material: string;
  finish: string;
  orientation: 'landscape' | 'portrait';
  quantity: number;
}

// ---------- design documents --------------------------------------------

export interface FitRule {
  mode: 'shrink' | 'none';
  minPt: number;
  maxPt: number | null;
  tracking: number; // em
  minTracking: number; // em
}

interface BaseElement {
  id: string;
  /** centre of the element, mm from the trim top-left */
  cx: number;
  cy: number;
  w: number;
  h: number;
  rotation: number; // degrees
  locked?: boolean;
}

export interface TextElement extends BaseElement {
  type: 'text';
  key?: string; // placeholder key, used for CSV merge
  text: string;
  fontFamily: string;
  color: string;
  align: 'left' | 'center' | 'right';
  fit: FitRule;
}

export interface ImageElement extends BaseElement {
  type: 'image';
  src: string; // artwork bucket path
  mime: string;
  naturalW?: number;
  naturalH?: number;
  /** cover = fill the box and crop (used for uploaded full-bleed artwork) */
  cover?: boolean;
}

export interface RectElement extends BaseElement {
  type: 'rect';
  fill: string;
  radius?: number;
}

export type DesignElement = TextElement | ImageElement | RectElement;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface DesignDocument {
  version: 1;
  width_mm: number;
  height_mm: number;
  bleed_mm: number;
  safe_mm: number;
  printArea: Rect; // mm relative to trim
  background: string;
  elements: DesignElement[];
}

/** Template element as stored in the DB: boxes are fractions of the print area. */
export interface TemplateElement {
  type: 'text' | 'rect';
  key?: string;
  text?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  fontFamily?: string;
  color?: string;
  align?: 'left' | 'center' | 'right';
  fit?: FitRule;
  fill?: string;
}

export interface Template {
  id: string;
  product_id: string;
  slug: string;
  name: string;
  background: string;
  elements: TemplateElement[];
  is_default: boolean;
  active: boolean;
  sort: number;
}

export interface Design {
  id: string;
  customer_id: string;
  product_id: string;
  template_id: string | null;
  name: string;
  config: ItemConfig;
  document: DesignDocument | null;
  source: 'designer' | 'upload';
  upload_path: string | null;
  upload_mime: string | null;
  csv_path: string | null;
  csv_rows: number | null;
  is_saved: boolean;
  created_at: string;
  updated_at: string;
  products?: Pick<Product, 'slug' | 'name' | 'supports_csv'> | null;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id: string;
  status: OrderStatus;
  payment_status: PaymentStatus;
  currency: string;
  tax_label: string;
  tax_rate: number;
  subtotal_ex_tax: number;
  tax_total: number;
  total: number;
  payment_ref: string | null;
  gateway: string | null;
  gateway_order_id: string | null;
  gateway_payment_id: string | null;
  paid_at: string | null;
  completed_at: string | null;
  archived: boolean;
  reorder_of: string | null;
  customer_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  line_no: number;
  product_id: string;
  product_slug: string;
  product_name: string;
  division_slug: string;
  design_id: string | null;
  config: ItemConfig;
  document: DesignDocument | null;
  source: 'designer' | 'upload';
  upload_path: string | null;
  upload_mime: string | null;
  csv_path: string | null;
  csv_rows: number | null;
  quantity: number;
  unit_price: number;
  discount_pct: number;
  setup_fee: number;
  line_total: number;
  files_ready: boolean;
}

export interface Proof {
  id: string;
  order_id: string;
  order_item_id: string;
  version: number;
  document: DesignDocument | null;
  upload_path: string | null;
  upload_mime: string | null;
  preview_path: string | null;
  status: ProofStatus;
  issued_by: string | null;
  issued_note: string | null;
  decided_by: string | null;
  decided_at: string | null;
  decision_note: string | null;
  created_at: string;
}
