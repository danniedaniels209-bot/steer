// matches screens-final/S87-Return-refund.jpg
import { useEffect, useMemo, useState } from 'react';
import type { ShopReturn, ShopSale } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  NAIRA,
  PillTray,
  SearchPill,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';

export default function ReturnsScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [sales, setSales] = useState<ShopSale[]>([]);
  const [returnsLog, setReturnsLog] = useState<ShopReturn[]>([]);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'return' | 'void'>('return');
  const [disp, setDisp] = useState<'restock' | 'damaged'>('restock');
  const [method, setMethod] = useState<'cash' | 'credit' | 'exchange'>('cash');

  useEffect(() => {
    void Promise.all([
      shop.listSales().catch(() => []),
      shop.listReturns().catch(() => []),
    ]).then(([s, r]) => {
      setSales(s);
      setReturnsLog(r);
    });
  }, [shop]);

  const activeSale = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return (
      sales.find((s) => (s.sale_number || s.id || '').toLowerCase().includes(q)) ?? null
    );
  }, [sales, query]);

  const handleVoid = () => {
    if (!activeSale) {
      o.toast('Enter a sale reference first');
      return;
    }
    o.confirm({
      title: 'Void entire transaction?',
      note: 'This reverses the sale and restores inventory.',
      lines: [
        ['Sale', activeSale.sale_number || activeSale.id],
        ['Total', formatNairaCents(activeSale.total_cents ?? 0)],
      ],
      confirm: 'Void transaction',
      onConfirm: async () => {
        await shop.voidSale(activeSale.id);
        return 'Transaction voided';
      },
    });
  };

  const handleRefund = () => {
    if (!activeSale) {
      o.toast('Enter a sale reference first');
      return;
    }
    o.confirm({
      title: 'Confirm refund?',
      note: 'Review sale reference, disposition and refund method.',
      lines: [
        ['Sale', activeSale.sale_number || activeSale.id],
        ['Disposition', disp],
        ['Refund method', method],
        ['Amount', formatNairaCents(activeSale.total_cents ?? 0)],
      ],
      confirm: 'Process refund',
      onConfirm: async () => {
        await shop.refundSale(activeSale.id, {
          restock: disp === 'restock',
          payment_method: method,
        });
        return 'Refund recorded';
      },
    });
  };

  return (
    <AgScreen
      bg="pos-steel-tray"
      tab="shop"
      backTo="/shop/tools"
      headline={['Return', 'or refund.']}
      ctaLabel="Review refund"
      onCtaPress={handleRefund}
    >
      <PillTray
        items={[
          { label: 'Return items', selected: mode === 'return', onPress: () => setMode('return') },
          { label: 'Void sale', selected: mode === 'void', onPress: () => setMode('void') },
        ]}
      />

      <SearchPill
        value={query}
        onChangeText={setQuery}
        placeholder="Find sale by receipt or barcode"
        icon="search"
      />

      <AgCard title="Items to return">
        {activeSale ? (
          <AgRow
            first
            icon="checkbox"
            title={activeSale.sale_number || activeSale.id}
            sub={`Recorded sale · ${activeSale.payment_method || ''}`}
            value={formatNairaCents(activeSale.total_cents ?? 0)}
          />
        ) : (
          <AgRow
            first
            icon="checkbox"
            title="Item"
            sub="Return quantity —"
            value={`${NAIRA}0`}
          />
        )}
      </AgCard>

      <PillTray
        title="Stock disposition"
        items={[
          { label: 'Restock', selected: disp === 'restock', onPress: () => setDisp('restock') },
          { label: 'Damaged or waste', selected: disp === 'damaged', onPress: () => setDisp('damaged') },
        ]}
      />

      <PillTray
        title="Refund method"
        items={[
          { label: 'Cash', selected: method === 'cash', onPress: () => setMethod('cash') },
          { label: 'Store credit', selected: method === 'credit', onPress: () => setMethod('credit') },
          { label: 'Exchange', selected: method === 'exchange', onPress: () => setMethod('exchange') },
        ]}
      />

      <AgCard>
        <AgRow
          first
          icon="history"
          title="Returns log"
          sub={
            returnsLog.length > 0
              ? `${returnsLog.length} return(s) recorded`
              : 'No refunds, exchanges or voids yet.'
          }
        />
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="xcircle"
          title="Void entire transaction"
          chev
          onPress={handleVoid}
        />
      </AgCard>
    </AgScreen>
  );
}
