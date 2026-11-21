// matches screens-final/S88-Held-carts.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { HeldCart } from '@/api/shop';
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

export default function HeldCartsScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [carts, setCarts] = useState<HeldCart[]>([]);

  const load = useCallback(() => {
    void shop.listCarts().then(setCarts).catch(() => {});
  }, [shop]);

  useEffect(() => {
    load();
  }, [load]);

  const active = carts[0] ?? null;

  const handleCancel = () => {
    if (!active) {
      o.toast('No held cart selected');
      return;
    }
    o.confirm({
      title: 'Cancel held cart?',
      note: 'This removes the held cart without charging the customer.',
      lines: [
        ['Cart', active.id],
        ['Total', formatNairaCents(active.total_cents ?? 0)],
      ],
      confirm: 'Cancel cart',
      onConfirm: async () => {
        await shop.cancelCart(active.id);
        load();
        return 'Cart cancelled';
      },
    });
  };

  const handleQuote = () => {
    if (!active) {
      o.toast('No held cart selected');
      return;
    }
    o.confirm({
      title: 'Draft quotation message?',
      note: 'Creates a draft quotation for review before sending.',
      lines: [
        ['Cart', active.id],
        ['Total', formatNairaCents(active.total_cents ?? 0)],
      ],
      confirm: 'Create draft',
      onConfirm: async () => {
        await shop.draftShopMessage({ cart_id: active.id });
        return 'Quotation drafted';
      },
    });
  };

  const handleResume = async () => {
    if (!active) {
      router.navigate('/shop/sale' as never);
      return;
    }
    try {
      await shop.resumeCart(active.id);
      router.navigate('/shop/sale' as never);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="pos-steel-tray"
      tab="shop"
      backTo="/shop"
      headline={['Held', 'carts.']}
      ctaLabel="Resume cart"
      onCtaPress={() => void handleResume()}
    >
      <AgCard title="Waiting">
        {carts.length > 0 ? (
          carts.map((c, idx) => (
            <AgRow
              key={c.id}
              first={idx === 0}
              icon="cart"
              title={c.customer_name || 'Walk-in customer'}
              sub={`${(c.items || []).length} items · Held ${c.created_at || 'recently'}`}
              value={formatNairaCents(c.total_cents ?? 0)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="cart"
            title="Walk-in customer"
            sub="0 items · Held —"
            value={`${NAIRA}0`}
          />
        )}
      </AgCard>

      <AgCard title="Items">
        {active && (active.items || []).length > 0 ? (
          (active.items ?? []).map((it, idx) => (
            <AgRow
              key={it.product_id ?? String(idx)}
              first={idx === 0}
              icon="box"
              title={it.name || it.product_name || 'Item'}
              sub={`Quantity ${it.qty ?? 0}`}
              value={formatNairaCents(it.line_total_cents ?? 0)}
            />
          ))
        ) : (
          <AgRow first icon="box" title="Item" sub="Quantity 0" value={`${NAIRA}0`} />
        )}
      </AgCard>

      <PillTray
        items={[
          { label: 'Send as quotation', onPress: handleQuote },
          { label: 'Cancel cart', onPress: handleCancel },
        ]}
      />
    </AgScreen>
  );
}
