import type { ShopProduct, ShopSale } from '@/api/shop';

/** Rebuild a basket from the last completed sale using products still in this shop. */
export function cartFromSale(sale: ShopSale | null, products: ShopProduct[]): Record<string, number> {
  if (!sale || sale.status !== 'completed') return {};
  const available = new Set(products.map((product) => product.id));
  const cart: Record<string, number> = {};
  for (const line of sale.lines ?? sale.items ?? []) {
    const id = line.product_id;
    const quantity = Number(line.qty);
    if (!id || !available.has(id) || !Number.isFinite(quantity) || quantity <= 0) continue;
    cart[id] = (cart[id] ?? 0) + quantity;
  }
  return cart;
}
