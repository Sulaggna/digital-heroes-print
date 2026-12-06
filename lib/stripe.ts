import 'server-only';
import Stripe from 'stripe';
import { serverEnv } from './env';

/** Returns null when Stripe isn't configured; checkout then runs in test mode. */
export function getStripe(): Stripe | null {
  const key = serverEnv().stripeSecretKey;
  return key ? new Stripe(key) : null;
}
