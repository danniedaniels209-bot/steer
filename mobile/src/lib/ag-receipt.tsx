import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Linking, Share, Text, View } from 'react-native';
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
import { friendlyValue } from '@/ui/DatePick';

export function ReceiptView({ saleId }: { saleId?: string }) {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [sale, setSale] = useState<ShopSale | null>(null);
  const [loadErr, setLoadErr] = useState<string | null>(null);
  useEffect(() => {
    if (sale?.created_at && Date.now() - new Date(sale.created_at).getTime() < 2 * 60_000) haptic.success();
  }, [sale?.id, sale?.created_at]);

  const loadSale = useCallback(() => {
    let cancelled = false;
    const promise = saleId
      ? shop.getSale(saleId)
      : shop.listSales().then((list) => list[0] ?? null);
    void promise
      .then((s) => {
        if (!cancelled) { setLoadErr(null); setSale(s); }
      })
      .catch((e: unknown) => {
        if (!cancelled) setLoadErr(describeDataError(e).message);
      });
    return () => {
      cancelled = true;
    };
  }, [shop, saleId]);

  useEffect(() => loadSale(), [loadSale]);

  const saleLines = sale ? (sale.lines ?? sale.items ?? []) : [];

  const handleShare = () => {
    if (!sale) {
      o.toast('No receipt loaded');
      return;
    }
    const itemsSummary = saleLines.map((it) => `${it.name || it.product_name || 'Item'} x${it.qty ?? 0}`).join(', ');
    const summaryText = `Receipt ${sale.sale_number || sale.id}\nTotal: ${formatNairaCents(sale.total_cents ?? 0)}\nMethod: ${sale.payment_method || 'cash'}${itemsSummary ? `\nItems: ${itemsSummary}` : ''}`;
    o.confirm({
      title: 'Share receipt?',
      note: 'This leaves STEER. Check the receipt details.',
      lines: [
        ['Receipt', sale.sale_number || sale.id],
        ['Items', itemsSummary || '—'],
        ['Total', formatNairaCents(sale.total_cents ?? 0)],
      ],
      confirm: 'Share receipt',
      onConfirm: async () => {
        await Share.share({ message: summaryText, title: `Receipt ${sale.sale_number || sale.id}` });
        return 'Receipt shared';
      },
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
        await shop.refundSale(sale.id, { restock: true, refund_method: sale.payment_method || 'cash' });
        loadSale();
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
      const formatted = String((rec as { text_receipt?: string }).text_receipt ?? JSON.stringify(rec, null, 2));
      o.sheet('Thermal receipt', () => (
        <View style={{ marginTop: 12, gap: 8 }}>
          <Text style={{ fontFamily: font.body, fontSize: 13, lineHeight: 19, color: C.ink }}>
            {formatted}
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
      sub={loadErr ?? undefined}
      ctaLabel="Print thermal receipt"
      onCtaPress={handlePrint}
    >
      <PrintIn ready={!!sale}>
      <AgCard>
        <AgRow
          first
          icon="receipt"
          title="Receipt"
          sub={
            sale
              ? `Sale reference ${sale.sale_number || sale.id} · Date ${friendlyValue(sale.created_at, true) || '—'} · Cashier ${sale.cashier_name || '—'} · Status ${sale.status || 'Completed'}`
              : 'Sale reference — · Date — · Cashier — · Status —'
          }
        />
      </AgCard>

      <AgCard title="Items">
        {sale && saleLines.length > 0 ? (
          saleLines.map((it, idx) => (
            <AgRow
              key={it.product_id ?? String(idx)}
              first={idx === 0}
              icon="box"
              title={it.name || it.product_name || 'Item'}
              sub={`Quantity ${it.qty ?? 0} · Unit price ${formatNairaCents(it.unit_price_cents ?? 0)} · Discount ${formatNairaCents(it.line_discount_cents ?? it.discount_cents ?? 0)}`}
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
          { label: 'Send by SMS', onPress: () => {
            if (!sale) { o.toast('No receipt to send'); return; }
            const text = `Receipt ${sale.sale_number || sale.id}
Total: ${formatNairaCents(sale.total_cents ?? 0)}`;
            void Linking.openURL(`sms:?body=${encodeURIComponent(text)}`).catch(() => o.toast('No SMS app found on this phone'));
          } },
          { label: 'Return items', onPress: () => router.navigate('/shop/returns' as never) },
          { label: 'Refund', onPress: handleRefund },
        ]}
      />
    </AgScreen>
  );
}
