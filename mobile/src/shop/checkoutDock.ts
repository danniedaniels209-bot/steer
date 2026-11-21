import { formatNairaCents } from '@/lib/ag-ui';

/** The count and label shown in the fixed POS checkout dock. */
export function checkoutDockState(cart: Record<string, number>, totalCents: number) {
  const itemCount = Object.values(cart).reduce((sum, qty) => sum + Math.max(0, qty), 0);
  const total = formatNairaCents(totalCents);
  return { itemCount, total, disabled: itemCount === 0,
    summary: `${itemCount} ${itemCount === 1 ? 'item' : 'items'} · ${total}`,
    action: `Review payment · ${total}` };
}
