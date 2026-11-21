// matches screens-final/S23-Shop-root.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import type { HeldCart, ShopReportSummary, ShopSale, ShopTodaySummary } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  AskSteerPill,
  Grid2Tiles,
  MetricsCard,
  formatNairaCents,
  useSteerApis,
} from '@/lib/ag-ui';
import { TipTarget } from '@/ui';

export default function ShopRootScreen() {
  const { shop } = useSteerApis();
  const [today, setToday] = useState<ShopTodaySummary | null>(null);
  const [report, setReport] = useState<ShopReportSummary | null>(null);
  const [sales, setSales] = useState<ShopSale[]>([]);
  const [carts, setCarts] = useState<HeldCart[]>([]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      shop.today().catch(() => null),
      shop.reports('today').catch(() => null),
      shop.listSales().catch(() => []),
      shop.listCarts().catch(() => []),
    ]).then(([t, r, s, c]) => {
      if (cancelled) return;
      if (t) setToday(t);
      if (r) setReport(r);
      setSales(s);
      setCarts(c);
    });
    return () => {
      cancelled = true;
    };
  }, [shop]);

  const shopName =
    today?.shop_name && today.shop_name !== 'My Shop' ? today.shop_name : 'Your shop';
  const shiftLabel = today?.active_shift ? 'Shift open' : 'No active shift';
  const revenue = formatNairaCents(today?.revenue_cents ?? report?.gross_revenue_cents ?? 0);
  const margin =
    report?.gross_margin_pct != null ? `${Math.round(Number(report.gross_margin_pct))}%` : '—';
  const salesCount = String(today?.sales_count ?? sales.length);
  const lowStock = String(
    Number(today?.low_stock_count ?? 0) + Number(today?.out_of_stock_count ?? 0),
  );

  return (
    <AgScreen
      bg="shop-home"
      tab="shop"
      inTabs
      backTo="/"
      headline={['Your shop', 'at a glance.']}
      ctaLabel="New sale"
      onCtaPress={() => router.navigate('/shop/sale' as never)}
    >
      <AgCard>
        <AgRow
          first
          icon="store"
          title={shopName}
          sub={shiftLabel}
          onPress={() => router.navigate('/shop/config' as never)}
        />
      </AgCard>

      <TipTarget
        tip={{
          key: 's23-totals',
          title: 'Live shop totals',
          text: 'Revenue, margin, sales and low stock update automatically.',
        }}
      >
        <MetricsCard
          items={[
            { label: 'Revenue', value: revenue },
            { label: 'Margin', value: margin },
            { label: 'Sales', value: salesCount },
            { label: 'Low stock', value: lowStock },
          ]}
        />
      </TipTarget>

      <TipTarget
        tip={{
          key: 's23-stock',
          title: 'Jump to stock',
          text: 'Check inventory, receive deliveries or adjust product prices.',
        }}
      >
        <Grid2Tiles
          items={[
            { icon: 'box', label: 'Stock', onPress: () => router.navigate('/shop/stock' as never) },
            { icon: 'wallet', label: 'Debtors', onPress: () => router.navigate('/shop/debtors' as never) },
            { icon: 'bag', label: 'Catalogue orders', onPress: () => router.navigate('/shop/orders' as never) },
            { icon: 'wrench', label: 'Shop tools', onPress: () => router.navigate('/shop/tools' as never) },
          ]}
        />
      </TipTarget>

      <AgCard>
        {sales.length > 0 ? (
          sales.slice(0, 3).map((s, idx) => (
            <AgRow
              key={s.id}
              first={idx === 0}
              icon="receipt"
              title={s.sale_number || s.id}
              sub={s.payment_method || 'Sale'}
              value={formatNairaCents(s.total_cents ?? 0)}
              onPress={() => router.navigate(`/shop/sale/${encodeURIComponent(s.id)}` as never)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="receipt"
            title="No sales yet"
            sub="Recent receipts appear here."
            onPress={() => router.navigate('/shop/sales' as never)}
          />
        )}
      </AgCard>

      <AskSteerPill />

      <AgCard>
        <AgRow
          first
          icon="cart"
          title="Held carts"
          sub={`${carts.length} waiting`}
          onPress={() => router.navigate('/shop/carts' as never)}
        />
      </AgCard>
    </AgScreen>
  );
}
