// matches screens-final/S23-Shop-root.jpg
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import type { HeldCart, ShopReportSummary, ShopSale, ShopTodaySummary } from '@/api/shop';
import { HubTiles } from '@/features/hubs/HubTiles';
import {
  AgCard,
  AgRow,
  AgScreen,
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
  const [loaded, setLoaded] = useState(false);
  const [available, setAvailable] = useState({ sales: false, carts: false });

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      void Promise.allSettled([
        shop.today(), shop.reports('day'), shop.listSales(), shop.listCarts(),
      ]).then(([t, r, s, c]) => {
        if (cancelled) return;
        if (t.status === 'fulfilled') setToday(t.value);
        if (r.status === 'fulfilled') setReport(r.value);
        if (s.status === 'fulfilled') setSales(s.value);
        if (c.status === 'fulfilled') setCarts(c.value);
        setAvailable({ sales: s.status === 'fulfilled', carts: c.status === 'fulfilled' });
        setLoaded(true);
      });
      return () => {
        cancelled = true;
      };
    }, [shop]),
  );

  const shopName =
    today?.shop_name && today.shop_name !== 'My Shop' ? today.shop_name : 'Your shop';
  const shiftLabel = !loaded ? 'Checking shift…' : today ? today.active_shift ? 'Shift open' : 'No active shift' : 'Shift unavailable';
  const revenueCents = today?.revenue_cents ?? report?.revenue_cents ?? report?.gross_revenue_cents;
  const revenue = revenueCents == null ? '—' : formatNairaCents(revenueCents);
  const marginPct = report?.gross_margin_pct ?? (report?.gross_margin_bps != null ? Number(report.gross_margin_bps) / 100 : null);
  const margin = marginPct != null ? `${Math.round(Number(marginPct))}%` : '—';
  const salesCount = !loaded ? '—' : today?.sales_count != null ? String(today.sales_count) : available.sales ? String(sales.length) : '—';
  const lowStock = today ? String(Number(today.low_stock_count ?? 0) + Number(today.out_of_stock_count ?? 0)) : '—';

  return (
    <AgScreen
      bg="shop-home"
      tab="shop"
      inTabs
      backTo="/"
      headline={['Your shop', 'at a glance.']}
    >
      <TipTarget tip={{ key: 's23-stock', title: 'Your main shop jobs', text: 'Start a sale, check stock, see who owes you, or see today’s money.' }}>
        <HubTiles items={[
          { icon: 'cart', label: 'New sale', onPress: () => router.navigate('/shop/sale' as never) },
          { icon: 'box', label: 'Stock', onPress: () => router.navigate('/shop/stock' as never) },
          { icon: 'userc', label: 'Who owes me', onPress: () => router.navigate('/shop/debtors' as never) },
          { icon: 'chart', label: "Today's money", onPress: () => router.navigate('/shop/reports' as never) },
        ]} />
      </TipTarget>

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

      <AgCard title="More">
        <AgRow first icon="receipt" title="Sales history" sub={!available.sales ? 'Sales unavailable right now' : sales.length ? `${sales.length} recorded` : 'No sales yet'} onPress={() => router.navigate('/shop/sales' as never)} />
        <AgRow
          icon="cart"
          title="Held carts"
          sub={available.carts ? `${carts.length} waiting` : 'Held carts unavailable right now'}
          onPress={() => router.navigate('/shop/carts' as never)}
        />
        <AgRow icon="bag" title="Catalogue orders" onPress={() => router.navigate('/shop/orders' as never)} />
        <AgRow icon="truck" title="Suppliers" onPress={() => router.navigate('/shop/suppliers' as never)} />
        <AgRow icon="undo" title="Returns" onPress={() => router.navigate('/shop/returns' as never)} />
        <AgRow icon="wrench" title="Shop tools" onPress={() => router.navigate('/shop/tools' as never)} />
      </AgCard>
    </AgScreen>
  );
}
