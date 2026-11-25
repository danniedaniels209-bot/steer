// matches screens-final/S86-Stocktake.jpg
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ShopProduct, ShopStocktake } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  SearchPill,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { SmallButton } from '@/ui';

export default function StocktakeScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [history, setHistory] = useState<ShopStocktake[]>([]);
  const [query, setQuery] = useState('');
  const [counted, setCounted] = useState('');
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);

  const loadData = useCallback(() => {
    let cancelled = false;
    setLoadState('loading');
    void Promise.all([shop.listProducts(), shop.listStocktakes()]).then(([p, h]) => {
      if (cancelled) return;
      setProducts(p); setHistory(h); setLoadedAt(new Date()); setLoadState('ready');
    }).catch(() => { if (!cancelled) setLoadState('error'); });
    return () => { cancelled = true; };
  }, [shop]);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    void Promise.resolve().then(() => { if (!cancelled) cleanup = loadData(); });
    return () => { cancelled = true; cleanup?.(); };
  }, [loadData]);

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
    if (loadState !== 'ready') {
      o.toast(loadState === 'loading' ? 'Still loading stock. Try again in a moment.' : 'Stock could not be loaded. Retry before saving a count.');
      return;
    }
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
      headline={['Count my', 'stock.']}
      ctaLabel="Save stock count"
      onCtaPress={postAdjustment}
      onRefresh={loadData}
    >
      {loadState === 'error' && (products.length > 0 || history.length > 0) ? <AgCard><AgRow first icon="alert" title="Could not refresh" sub={`Showing what was loaded${loadedAt ? ` at ${loadedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}.`} right={<SmallButton label="Retry" tone="dark" onPress={loadData} />} /></AgCard> : null}
      {loadState === 'error' && products.length === 0 && history.length === 0 ? <AgCard><AgRow first icon="alert" title="Could not load stock" sub="Check your connection and try again." right={<SmallButton label="Retry" tone="dark" onPress={loadData} />} onPress={loadData} /></AgCard> : null}
      <AgCard>
        <AgRow
          first
          icon="tasks"
          title="Stock count"
          sub={`${products.length} product${products.length === 1 ? '' : 's'} to count`}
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

      <AgCard title="Difference">
        <AgRow
          first
          icon="box"
          title={selected ? selected.name : 'Product'}
            sub={
            diff != null
              ? `Difference ${diff >= 0 ? `+${diff}` : diff} · Value impact ${formatNairaCents(impactCents)}`
              : 'Not measured yet'
          }
            value={diff != null ? formatNairaCents(impactCents) : '—'}
        />
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="history"
          title="Past stock counts"
          sub={
            history.length > 0
              ? `${history.length} count(s) recorded`
              : 'No counts recorded yet.'
          }
        />
      </AgCard>
    </AgScreen>
  );
}
