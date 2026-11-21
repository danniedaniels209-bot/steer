// matches screens-final/S90-Shop-reports.jpg
import { useEffect, useState } from 'react';
import type { ShopReportSummary } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  MetricsCard,
  PillTray,
  describeDataError,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';

export default function ShopReportsScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [period, setPeriod] = useState<'today' | 'yesterday' | '7d' | 'month' | 'year'>('today');
  const [report, setReport] = useState<ShopReportSummary | null>(null);
  const [topProducts, setTopProducts] = useState<
    { product_id?: string; name?: string; qty_sold?: number; revenue_cents?: number }[]
  >([]);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      shop.reports(period).catch(() => null),
      shop.productReports(period).catch(() => []),
    ]).then(([r, p]) => {
      if (cancelled) return;
      setReport(r);
      setTopProducts(p);
    });
    return () => {
      cancelled = true;
    };
  }, [shop, period]);

  const grossRev = formatNairaCents(report?.gross_revenue_cents ?? report?.revenue_cents ?? 0);
  const cogs = formatNairaCents(report?.cogs_cents ?? 0);
  const grossProf = formatNairaCents(report?.gross_profit_cents ?? 0);
  const netProf = formatNairaCents(report?.net_profit_cents ?? report?.gross_profit_cents ?? 0);
  const margin =
    report?.gross_margin_pct != null ? `${Math.round(Number(report.gross_margin_pct))}%` : '—';
  const invCost = formatNairaCents(report?.inventory_cost_cents ?? 0);
  const invRetail = formatNairaCents(report?.inventory_retail_cents ?? 0);

  const exportCatalog = async () => {
    try {
      await shop.exportProductsCsv();
      o.toast('Catalog CSV ready');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const exportSales = async () => {
    try {
      await shop.exportSalesCsv();
      o.toast('Sales CSV ready');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="corp-treasury-columns"
      tab="shop"
      backTo="/shop"
      headline={['Shop', 'reports.']}
      ctaLabel="Export sales CSV"
      onCtaPress={() => void exportSales()}
    >
      <PillTray
        items={[
          { label: 'Today', selected: period === 'today', onPress: () => setPeriod('today') },
          { label: 'Yesterday', selected: period === 'yesterday', onPress: () => setPeriod('yesterday') },
          { label: 'Last 7 days', selected: period === '7d', onPress: () => setPeriod('7d') },
          { label: 'Month', selected: period === 'month', onPress: () => setPeriod('month') },
          { label: 'Year', selected: period === 'year', onPress: () => setPeriod('year') },
          { label: 'Custom', disabled: true, onPress: () => {} },
        ]}
      />

      <MetricsCard
        items={[
          { label: 'Gross revenue', value: grossRev },
          { label: 'Cost of goods', value: cogs },
          { label: 'Gross profit', value: grossProf },
        ]}
      />

      <MetricsCard
        items={[
          { label: 'Margin', value: margin },
          { label: 'Net profit', value: netProf },
        ]}
      />

      <AgCard title="Inventory valuation">
        <AgRow
          first
          icon="boxes"
          title="At cost"
          sub={`Retail potential ${invRetail}`}
          value={invCost}
        />
      </AgCard>

      <AgCard>
        {topProducts.length > 0 ? (
          topProducts.slice(0, 5).map((p, idx) => (
            <AgRow
              key={p.product_id ?? String(idx)}
              first={idx === 0}
              icon="chart"
              title={p.name || p.product_id || 'Product'}
              sub={`${p.qty_sold ?? 0} units`}
              value={formatNairaCents(p.revenue_cents ?? 0)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="chart"
            title="No sales yet"
            sub="Top products, revenue and units appear here."
          />
        )}
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="upload"
          title="Export catalog CSV"
          chev
          onPress={() => void exportCatalog()}
        />
      </AgCard>
    </AgScreen>
  );
}
