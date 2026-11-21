// matches screens-final/S86-Stocktake.jpg
import { useEffect, useMemo, useState } from 'react';
import type { ShopProduct, ShopStocktake } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  NAIRA,
  SearchPill,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';

export default function StocktakeScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [history, setHistory] = useState<ShopStocktake[]>([]);
  const [query, setQuery] = useState('');
  const [counted, setCounted] = useState('');

  useEffect(() => {
    void Promise.all([
      shop.listProducts().catch(() => []),
      shop.listStocktakes().catch(() => []),
    ]).then(([p, h]) => {
      setProducts(p);
      setHistory(h);
    });
  }, [shop]);

  const selected = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return (
      products.find(
        (p) => (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q),
      ) ?? null
    );
  }, [products, query]);

  const sysQty = selected ? Number(selected.stock_qty ?? selected.quantity ?? 0) : 0;
  const diff = selected && counted.trim() !== '' ? Number(counted) - sysQty : null;
  const impactCents =
    diff != null && selected
      ? diff * Number(selected.cost_cents ?? selected.unit_price_cents ?? 0)
      : 0;

  const postAdjustment = () => {
    if (!selected || counted.trim() === '') {
      o.toast('Search a product and enter its counted quantity');
      return;
    }
    const cQty = Number(counted);
    const diffLabel = `Difference ${diff != null && diff >= 0 ? `+${diff}` : diff} · Value impact ${formatNairaCents(impactCents)}`;
    o.confirm({
      title: 'Post stock adjustments?',
      note: 'This updates system inventory to match your physical count.',
      lines: [
        ['Product', selected.name],
        ['Counted quantity', String(cQty)],
        ['Variance', diffLabel],
      ],
      confirm: 'Post adjustment',
      onConfirm: async () => {
        await shop.postStocktake([{ product_id: selected.id, counted_qty: cQty }]);
        return 'Stocktake posted';
      },
    });
  };

  return (
    <AgScreen
      bg="corp-warehouse-aisle"
      tab="shop"
      backTo="/shop/tools"
      headline={['Stocktake', 'and variance.']}
      ctaLabel="Post stock adjustments"
      onCtaPress={postAdjustment}
    >
      <AgCard>
        <AgRow
          first
          icon="tasks"
          title="Active count"
          sub="Reference — · Date — · 0 products counted"
        />
      </AgCard>

      <SearchPill
        value={query}
        onChangeText={setQuery}
        placeholder="Scan or search product"
        icon="scan"
      />

      <FieldsCard
        title={selected ? selected.name : 'Product'}
        fields={[
          {
            name: 'sys',
            label: 'System quantity',
            placeholder: '0',
            value: selected ? String(sysQty) : '',
            readOnly: true,
          },
          {
            name: 'cnt',
            label: 'Counted quantity',
            placeholder: 'Enter count',
            value: counted,
            onChangeText: setCounted,
            keyboardType: 'numeric',
          },
        ]}
      />

      <AgCard title="Variance">
        <AgRow
          first
          icon="box"
          title={selected ? selected.name : 'Product'}
          sub={
            diff != null
              ? `Difference ${diff >= 0 ? `+${diff}` : diff} · Value impact ${formatNairaCents(impactCents)}`
              : `Difference — · Value impact ${NAIRA}0`
          }
          value={diff != null ? formatNairaCents(impactCents) : `${NAIRA}0`}
        />
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="history"
          title="Stocktake history"
          sub={
            history.length > 0
              ? `${history.length} report(s) recorded`
              : `No reports yet · Net shrinkage ${NAIRA}0.`
          }
        />
      </AgCard>
    </AgScreen>
  );
}
