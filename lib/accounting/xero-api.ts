import 'server-only';
// Future full Xero API integration (PRD §14). The CSV export in lib/xero.ts
// already uses the Xero invoice field mapping; switching on live sync means:
//   1. Register a Xero app, store XERO_CLIENT_ID / XERO_CLIENT_SECRET.
//   2. Complete OAuth once from /admin and store the refresh token in `settings`.
//   3. Call pushInvoice() from markPaid() in lib/orders.ts.
// Kept as an explicit, typed seam so the rest of the app does not change.

import type { XeroOrder } from '../xero';

export interface AccountingProvider {
  pushInvoice(order: XeroOrder): Promise<{ externalId: string }>;
}

export const xeroEnabled = () => Boolean(process.env.XERO_CLIENT_ID && process.env.XERO_CLIENT_SECRET);

export const xeroProvider: AccountingProvider = {
  async pushInvoice() {
    throw new Error('Xero API sync is not switched on. Use the CSV export in Admin → Reports.');
  },
};
