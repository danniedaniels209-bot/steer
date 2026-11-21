import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import type { ShopSale } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  NAIRA,
  PillTray,
  describeDataError,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { color as C, font } from '@/ui';
import { CountText, PrintIn, haptic } from '@/ui/Animations';

export function ReceiptView({ saleId }: { saleId?: string }) {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [sale, setSale] = useState<ShopSale | null>(null);
  useEffect(() => {
    if (sale?.created_at && Date.now() - new Date(sale.created_at).getTime() < 2 * 60_000) haptic.success();
  }, [sale?.id, sale?.created_at]);

  useEffect(() => {
    let cancelled = false;
    const promise = saleId
      ? shop.getSale(saleId).catch(() => null)
      : shop
          .listSales()
          .then((list) => list[0] ?? null)
          .catch(() => null);
    void promise.then((s) => {
      if (!cancelled) setSale(s);
    });
    return () => {
      cancelled = true;
    };
  }, [shop, saleId]);

  const handleShare = () => {
    if (!sale) {
      o.toast('No receipt loaded');
      return;
    }
    o.confirm({
      title: 'Share receipt?',
      note: 'This leaves STEER. Check the receipt details.',
      lines: [
        ['Receipt', sale.sale_number || sale.id],
        ['Total', formatNairaCents(sale.total_cents ?? 0)],
      ],
      confirm: 'Share receipt',
      onConfirm: () => 'Receipt ready to share',
    });
  };

  const handleRefund = () => {
    if (!sale) {
      o.toast('No receipt loaded');
      return;
    }
    o.confirm({
      title: 'Refund this receipt?',
      note: 'This reverses the sale total.',
      lines: [
        ['Receipt', sale.sale_number || sale.id],
        ['Total', formatNairaCents(sale.total_cents ?? 0)],
      ],
      confirm: 'Refund',
      onConfirm: async () => {
        await shop.refundSale(sale.id);
        return 'Refund recorded';
      },
    });
  };

  const handlePrint = async () => {
    if (!sale) {
      o.toast('Not available yet — no thermal printer connected');
      return;
    }
    try {
      const rec = await shop.getSaleReceipt(sale.id);
      o.sheet('Thermal receipt', () => (
        <View style={{ marginTop: 12, gap: 8 }}>
          <Text style={{ fontFamily: font.body, fontSize: 14, color: C.ink }}>
            {JSON.stringify(rec, null, 2)}
          </Text>
        </View>
      ));
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="corp-invoice-folio"
      tab="shop"
      backTo="/shop"
      headline={['Sale history', 'and receipt.']}
      ctaLabel="Print thermal receipt"
      onCtaPress={() => void handlePrint()}
    >
      <PrintIn ready={!!sale}>
      <AgCard>
        <AgRow
          first
          icon="receipt"
          title="Receipt"
          sub={
            sale
              ? `Sale reference ${sale.sale_number || sale.id} · Date ${sale.created_at || '—'} · Cashier ${sale.cashier_name || '—'} · Status ${sale.status || 'Completed'}`
              : 'Sale reference — · Date — · Cashier — · Status —'
          }
        />
      </AgCard>

      <AgCard title="Items">
        {sale && (sale.items || []).length > 0 ? (
          (sale.items ?? []).map((it, idx) => (
            <AgRow
              key={it.product_id ?? String(idx)}
              first={idx === 0}
              icon="box"
              title={it.name || it.product_name || 'Item'}
              sub={`Quantity ${it.qty ?? 0} · Unit price ${formatNairaCents(it.unit_price_cents ?? 0)} · Discount ${formatNairaCents(it.discount_cents ?? 0)}`}
              value={formatNairaCents(it.line_total_cents ?? 0)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="box"
            title="Item"
            sub={`Quantity 0 · Unit price ${NAIRA}0 · Discount ${NAIRA}0`}
            value={`${NAIRA}0`}
          />
        )}
      </AgCard>

      <AgCard title="Payment summary">
        <AgRow
          first
          icon="calc"
          title="Subtotal"
          sub={`Tax ${formatNairaCents(sale?.tax_cents ?? 0)}`}
          value={formatNairaCents(sale?.subtotal_cents ?? sale?.total_cents ?? 0)}
        />
        <AgRow
          icon="wallet"
          title="Total"
          sub={`Tender method ${sale?.payment_method || '—'}`}
          right={<CountText key={sale?.id ?? 'none'} text={formatNairaCents(sale?.total_cents ?? 0)} style={{ fontFamily: font.headBold, fontSize: 16, color: C.ink }} />}
        />
      </AgCard>
      </PrintIn>

      <PillTray
        title="Receipt actions"
        items={[
          { label: 'Share receipt', onPress: handleShare },
          { label: 'Send by SMS', disabled: true, onPress: () => {} },
          { label: 'Return items', onPress: () => router.navigate('/shop/returns' as never) },
          { label: 'Refund', onPress: handleRefund },
        ]}
      />
    </AgScreen>
  );
}
