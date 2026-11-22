// matches screens-final/S90-Shop-reports.jpg
import { useEffect, useState } from 'react';
import { Share } from 'react-native';
import type { ShopInventoryReport, ShopReportSummary } from '@/api/shop';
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
  const [period, setPeriod] = useState<'day' | 'yesterday' | 'week' | 'month' | 'year'>('day');
  const [report, setReport] = useState<ShopReportSummary | null>(null);
  const [invReport, setInvReport] = useState<ShopInventoryReport | null>(null);
  const [topProducts, setTopProducts] = useState<
    { product_id?: string; name?: string; qty_sold?: number; revenue_cents?: number }[]
  >([]);
  const [loadErr, setLoadErr] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      shop.reports(period),
      shop.inventoryReport(period),
    ]).then(([r, inv]) => {
      if (cancelled) return;
      setLoadErr(null);
      setReport(r);
      setInvReport(inv);
      setTopProducts(inv.top_sellers ?? []);
    }).catch((e: unknown) => {
      if (!cancelled) setLoadErr(describeDataError(e).message);
    });
    return () => {
      cancelled = true;
    };
  }, [shop, period]);

  const grossRev = formatNairaCents(report?.revenue_cents ?? report?.gross_revenue_cents ?? 0);
  const cogs = formatNairaCents(report?.cost_of_goods_cents ?? report?.cogs_cents ?? 0);
  const grossProf = formatNairaCents(report?.gross_profit_cents ?? 0);
  const netProf = formatNairaCents(report?.net_profit_cents ?? report?.gross_profit_cents ?? 0);
  const marginPct = report?.gross_margin_pct ?? (report?.gross_margin_bps != null ? Number(report.gross_margin_bps) / 100 : null);
  const margin = marginPct != null ? `${Math.round(Number(marginPct))}%` : '—';
  const invCost = formatNairaCents(invReport?.inventory_valuation?.total_cost_value_cents ?? report?.inventory_cost_cents ?? 0);
  const invRetail = formatNairaCents(invReport?.inventory_valuation?.total_retail_value_cents ?? report?.inventory_retail_cents ?? 0);

  const shareCsv = (filename: string, csv: string) => {
    o.confirm({
      title: 'Share CSV export?',
      note: 'This leaves STEER. Check the export preview.',
      lines: [
        ['File', filename],
        ['Preview', csv.slice(0, 140) || '(empty)'],
      ],
      confirm: 'Share CSV',
      onConfirm: async () => {
        await Share.share({ message: csv, title: filename });
        return 'CSV shared';
      },
    });
  };

  const exportCatalog = async () => {
    try {
      const csv = await shop.exportProductsCsv();
      shareCsv('shop-products.csv', csv);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const exportSales = async () => {
    try {
      const csv = await shop.exportSalesCsv();
      shareCsv('shop-sales.csv', csv);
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
      sub={loadErr ?? undefined}
      ctaLabel="Export sales CSV"
      onCtaPress={exportSales}
    >
      <PillTray
        items={[
          { label: 'Today', selected: period === 'day', onPress: () => setPeriod('day') },
          { label: 'Yesterday', selected: period === 'yesterday', onPress: () => setPeriod('yesterday') },
          { label: 'Last 7 days', selected: period === 'week', onPress: () => setPeriod('week') },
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
