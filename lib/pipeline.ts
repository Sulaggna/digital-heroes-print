// Production pipeline (PRD §11): QUOTE → ORDER → ARTWORK → PROOF → PRODUCTION → COMPLETED
//
//   quote      : order created at checkout, not yet paid
//   order      : paid; artwork received
//   artwork    : customer asked for changes, or staff are preparing artwork
//   proof      : a proof is waiting for the customer's decision
//   production : every line approved, print files unlocked
//   completed  : dispatched / collected; kept in the archive for repeat orders
import type { OrderStatus } from './types';

export const PIPELINE: OrderStatus[] = ['quote', 'order', 'artwork', 'proof', 'production', 'completed'];

export const STATUS_LABEL: Record<OrderStatus, string> = {
  quote: 'Quote',
  order: 'Order',
  artwork: 'Artwork',
  proof: 'Proof',
  production: 'Production',
  completed: 'Completed',
  cancelled: 'Cancelled',
};

export const STATUS_HELP: Record<OrderStatus, string> = {
  quote: 'Awaiting payment',
  order: 'Paid, artwork received',
  artwork: 'Artwork being revised',
  proof: 'Waiting for proof approval',
  production: 'Approved and printing',
  completed: 'Finished',
  cancelled: 'Cancelled',
};

export interface TransitionContext {
  paid: boolean;
  allApproved: boolean; // every line has an approved proof
  filesReady: boolean; // every line has production files
}

/** Why a move is not allowed, or null if it is. */
export function transitionBlocker(from: OrderStatus, to: OrderStatus, ctx: TransitionContext): string | null {
  if (from === to) return 'The order is already at this stage.';
  if (from === 'completed' && to !== 'production') return 'Completed orders can only be reopened to Production.';
  if (from === 'cancelled') return 'Cancelled orders cannot be moved.';
  if (to === 'cancelled') return ctx.paid ? 'Refund the payment before cancelling a paid order.' : null;
  if (to === 'quote') return ctx.paid ? 'A paid order cannot go back to Quote.' : null;
  if (!ctx.paid) return 'The order has not been paid yet.';
  if (to === 'production' || to === 'completed') {
    if (!ctx.allApproved) return 'Every line needs an approved proof first.';
    if (!ctx.filesReady) return 'Generate the print files first.';
  }
  if (to === 'completed' && from !== 'production') return 'Move the order through Production first.';
  return null;
}

export function nextStage(s: OrderStatus): OrderStatus | null {
  const i = PIPELINE.indexOf(s);
  return i >= 0 && i < PIPELINE.length - 1 ? PIPELINE[i + 1] : null;
}
