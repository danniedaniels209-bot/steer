// matches screens-final/N31-Sale-history-receipt.jpg
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { ShopSale } from '@/api/shop';
import { ReceiptView } from '@/lib/ag-receipt';
import { AgCard, AgRow, AgScreen, describeDataError, formatNairaCents, useSteerApis } from '@/lib/ag-ui';
import { SmallButton } from '@/ui';

export default function SaleHistoryScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { shop } = useSteerApis();
  const [sales, setSales] = useState<ShopSale[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    void shop
      .listSales()
      .then((rows) => { setError(null); setSales(rows); })
      .catch((e: unknown) => setError(describeDataError(e).message));
  }, [shop]);

  useEffect(() => {
    if (!id) load();
  }, [id, load]);

  if (id) return <ReceiptView saleId={id} />;

  return (
    <AgScreen
      bg="corp-invoice-folio"
      tab="shop"
      backTo="/shop"
      headline={['Sales', 'history.']}
      sub={error ?? undefined}
      ctaLabel="New sale"
      onCtaPress={() => router.navigate('/shop/sale' as never)}
    >
      <AgCard title="Recent sales">
        {sales.length > 0 ? (
          sales.map((s, idx) => (
            <AgRow
              key={s.id}
              first={idx === 0}
              icon="receipt"
              title={s.sale_number || s.id}
              sub={`${s.payment_method || 'cash'} · ${s.status || 'completed'}${s.created_at ? ` · ${new Date(s.created_at).toLocaleString()}` : ''}`}
              value={formatNairaCents(s.total_cents ?? 0)}
              chev
              onPress={() => router.navigate(`/shop/sale/${encodeURIComponent(s.id)}` as never)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="receipt"
            title={error ? 'Could not load sales' : 'No sales recorded yet'}
            sub={error ?? 'Completed sales appear here with printable receipts.'}
            right={error ? <SmallButton label="Retry" tone="dark" onPress={load} /> : undefined}
          />
        )}
      </AgCard>
    </AgScreen>
  );
}
