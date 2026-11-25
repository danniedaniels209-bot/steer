// matches screens-final/S85-Batches.jpg
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ShopBatch } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  PillTray,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';
import { friendlyValue } from '@/ui/DatePick';

export default function BatchesScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [batches, setBatches] = useState<ShopBatch[]>([]);
  const [filter, setFilter] = useState<'all' | 'expired' | '30' | '90' | 'safe'>('all');
  const [nowMs] = useState(() => Date.now());

  const load = useCallback(() => {
    void shop.listBatches().then(setBatches).catch(reportLoadError);
  }, [shop]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(() => {
    return batches.filter((b) => {
      if (filter === 'all') return true;
      const days = b.expires_at ? Math.ceil((new Date(b.expires_at).getTime() - nowMs) / 86400000) : null;
      if (filter === 'expired') return days != null && days < 0;
      if (filter === '30') return days != null && days >= 0 && days <= 30;
      if (filter === '90') return days != null && days >= 0 && days <= 90;
      return days == null || days > 90;
    });
  }, [batches, filter, nowMs]);

  const openPromo = () =>
    o.sheet('Create clearance promotion', (close) => (
      <FormSheetBody
        fields={[
          { name: 'name', label: 'Promotion name', required: true, placeholder: 'Clearance offer name' },
          { name: 'discount_pct', label: 'Discount (%)', required: true, keyboardType: 'numeric', placeholder: 'Percentage off' },
        ]}
        submitLabel="Create promotion"
        close={close}
        onSubmit={async (vals) => {
          await shop.createPromotion({
            title: vals.name ?? '',
            kind: 'pct_off',
            discount_value: Number(vals.discount_pct),
          });
          o.toast('Promotion created');
        }}
      />
    ));

  const openBatch = () =>
    o.sheet('Stock in batch', (close) => (
      <FormSheetBody
        fields={[
          { name: 'product_id', label: 'Product ID', required: true, placeholder: 'Enter product identifier' },
          { name: 'qty', label: 'Quantity', required: true, keyboardType: 'numeric', placeholder: 'Units received' },
          { name: 'batch_code', label: 'Lot number', placeholder: 'Optional lot code' },
          { name: 'expires_at', label: 'Expiry date', kind: 'date' },
        ]}
        submitLabel="Save batch"
        close={close}
        onSubmit={async (vals) => {
          await shop.createBatch({
            product_id: vals.product_id ?? '',
            qty: Number(vals.qty),
            batch_code: vals.batch_code || undefined,
            expires_at: vals.expires_at || undefined,
          });
          o.toast('Batch logged');
          load();
        }}
      />
    ));

  return (
    <AgScreen
      bg="corp-warehouse-aisle"
      tab="shop"
      backTo="/shop/tools"
      headline={['Batches', 'and expiry.']}
      ctaLabel="Stock in batch"
      onCtaPress={openBatch}
    >
      <PillTray
        items={[
          { label: 'All', selected: filter === 'all', onPress: () => setFilter('all') },
          { label: 'Expired', selected: filter === 'expired', onPress: () => setFilter('expired') },
          { label: 'Under 30 days', selected: filter === '30', onPress: () => setFilter('30') },
          { label: 'Under 90 days', selected: filter === '90', onPress: () => setFilter('90') },
          { label: 'Safe', selected: filter === 'safe', onPress: () => setFilter('safe') },
        ]}
      />

      <AgCard title="Batch">
        {filtered.length > 0 ? (
          filtered.map((b, idx) => (
            <AgRow
              key={b.id}
              first={idx === 0}
              icon="box"
              title={b.product_name || b.product_id}
              sub={`Lot ${b.batch_code || '—'} · Expiry ${friendlyValue(b.expires_at, false) || 'not set'}`}
              value={`${b.qty_remaining ?? b.qty ?? 0} remaining`}
            />
          ))
        ) : (
          <AgRow first icon="box" title="No batches yet" sub="Add batches with expiry dates to get a warning before stock expires." />
        )}
      </AgCard>

      <AgCard>
        <AgRow first icon="tag" title="Create clearance promotion" chev onPress={openPromo} />
      </AgCard>
    </AgScreen>
  );
}
