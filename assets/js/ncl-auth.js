// Supabase client for pages with sign-in (My membership and the admin area).
// Members and staff keep separate sessions, so signing in to one does not sign in to the other.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.120.1/+esm';
import { SUPABASE_KEY, SUPABASE_URL } from './ncl-config.js';

export function authClient(storageKey) {
  return createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { storageKey, flowType: 'implicit', detectSessionInUrl: true, persistSession: true, autoRefreshToken: true },
  });
}

export const money = (pence) => `£${(pence / 100).toFixed(pence % 100 ? 2 : 0)}`;

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' });
export const formatDate = (value) => (value ? dateFormat.format(new Date(value.length === 10 ? `${value}T12:00:00Z` : value)) : '');

export const STATUS_LABELS = { pending: 'Awaiting payment', active: 'Active', lapsed: 'Lapsed', cancelled: 'Cancelled' };
export const METHOD_LABELS = { bank_transfer: 'Bank transfer', standing_order: 'Standing order', card: 'Card', cash: 'Cash', other: 'Other' };
export const PAYMENT_STATUS = { pending: 'Being checked', confirmed: 'Paid', failed: 'Failed', refunded: 'Refunded' };

// A membership that has passed its paid-until date reads as lapsed, even before an admin updates it.
export function effectiveStatus(member) {
  const today = new Date().toISOString().slice(0, 10);
  if (member.status === 'active' && member.expires_on && member.expires_on < today) return 'lapsed';
  return member.status;
}

export function showStatus(element, kind, message) {
  element.className = `form-status form-status--${kind}`;
  element.textContent = message;
  element.hidden = false;
  if (kind !== 'busy') element.focus();
}
