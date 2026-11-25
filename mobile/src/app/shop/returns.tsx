// matches screens-final/S87-Return-refund.jpg
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ShopReturn, ShopSale } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  PillTray,
  SearchPill,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { SmallButton } from '@/ui';

export default function ReturnsScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [sales, setSales] = useState<ShopSale[]>([]);
  const [returnsLog, setReturnsLog] = useState<ShopReturn[]>([]);
  const [query, setQuery] = useState('');
  const [mode, setMode] = useState<'return' | 'void'>('return');
  const [disp, setDisp] = useState<'restock' | 'damaged'>('restock');
  const [method, setMethod] = useState<'cash' | 'credit' | 'exchange'>('cash');
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadedAt, setLoadedAt] = useState<Date | null>(null);

  const loadData = useCallback(() => {
    let cancelled = false;
    setLoadState('loading');
    void Promise.all([shop.listSales(), shop.listReturns()]).then(([s, r]) => {
      if (cancelled) return;
      setSales(s); setReturnsLog(r); setLoadedAt(new Date()); setLoadState('ready');
    }).catch(() => { if (!cancelled) setLoadState('error'); });
    return () => { cancelled = true; };
  }, [shop]);

  useEffect(() => {
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    void Promise.resolve().then(() => { if (!cancelled) cleanup = loadData(); });
    return () => { cancelled = true; cleanup?.(); };
  }, [loadData]);

  const activeSale = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return null;
    return (
      sales.find((s) => (s.sale_number || s.id || '').toLowerCase().includes(q)) ?? null
    );
  }, [sales, query]);

  const handleVoid = () => {
    if (loadState !== 'ready') { o.toast(loadState === 'loading' ? 'Still loading sales. Try again in a moment.' : 'Sales could not be loaded. Retry before voiding.'); return; }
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
    if (loadState !== 'ready') { o.toast(loadState === 'loading' ? 'Still loading sales. Try again in a moment.' : 'Sales could not be loaded. Retry before refunding.'); return; }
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
      ctaLabel={mode === 'void' ? 'Review void' : 'Review refund'}
      onCtaPress={mode === 'void' ? handleVoid : handleRefund}
      onRefresh={loadData}
    >
      {loadState === 'error' && (sales.length > 0 || returnsLog.length > 0) ? <AgCard><AgRow first icon="alert" title="Could not refresh" sub={`Showing what was loaded${loadedAt ? ` at ${loadedAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : ''}.`} right={<SmallButton label="Retry" tone="dark" onPress={loadData} />} /></AgCard> : null}
      {loadState === 'error' && sales.length === 0 && returnsLog.length === 0 ? <AgCard><AgRow first icon="alert" title="Could not load sales" sub="Check your connection and try again." right={<SmallButton label="Retry" tone="dark" onPress={loadData} />} onPress={loadData} /></AgCard> : null}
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
            title="Pick a sale first"
            sub="Find the sale above, then choose what is coming back"
          />
        )}
      </AgCard>

      {mode === 'return' ? <>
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
      </> : null}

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
