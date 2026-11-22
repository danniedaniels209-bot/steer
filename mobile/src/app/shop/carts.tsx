// matches screens-final/S88-Held-carts.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { HeldCart, ShopProduct } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  NAIRA,
  PillTray,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';

export default function HeldCartsScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [carts, setCarts] = useState<HeldCart[]>([]);
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(() => {
    void Promise.all([
      shop.listCarts().catch(() => []),
      shop.listProducts().catch(() => []),
    ]).then(([c, p]) => {
      setCarts(c);
      setProducts(p);
    });
  }, [shop]);

  useEffect(() => {
    load();
  }, [load]);

  const active = carts.find((c) => c.id === selectedId) ?? carts[0] ?? null;

  const estimateCartTotalCents = useCallback(
    (c: HeldCart) => {
      if (c.total_cents != null) return c.total_cents;
      return (c.items ?? []).reduce((sum, it) => {
        const prod = products.find((p) => p.id === it.product_id);
        return sum + Number(prod?.unit_price_cents ?? it.unit_price_cents ?? 0) * Number(it.qty ?? 0);
      }, 0);
    },
    [products],
  );

  const handleCancel = () => {
    if (!active) {
      o.toast('No held cart selected');
      return;
    }
    o.confirm({
      title: 'Cancel held cart?',
      note: 'This removes the held cart without charging the customer.',
      lines: [
        ['Cart', active.hold_code || active.id],
        ['Total', formatNairaCents(estimateCartTotalCents(active))],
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
    if (!active.customer_id) {
      o.toast('Assign a customer before drafting a quotation');
      return;
    }
    const total = formatNairaCents(estimateCartTotalCents(active));
    o.confirm({
      title: 'Draft quotation message?',
      note: 'Creates a draft quotation for review before sending.',
      lines: [
        ['Cart', active.hold_code || active.id],
        ['Total', total],
      ],
      confirm: 'Create draft',
      onConfirm: async () => {
        await shop.draftShopMessage({
          recipient_type: 'customer',
          recipient_id: active.customer_id!,
          body_text: `Quotation for held cart ${active.hold_code || active.id} totaling ${total}.`,
        });
        return 'Quotation drafted';
      },
    });
  };

  const handleResume = () => {
    if (!active) {
      router.navigate('/shop/sale' as never);
      return;
    }
    const total = formatNairaCents(estimateCartTotalCents(active));
    o.confirm({
      title: 'Complete held cart as sale?',
      note: 'This records a completed cash sale and deducts inventory immediately.',
      lines: [
        ['Cart', active.hold_code || active.id],
        ['Items', `${(active.items ?? []).length} line(s)`],
        ['Total', total],
      ],
      confirm: 'Complete sale',
      onConfirm: async () => {
        const res = await shop.resumeCart(active.id);
        load();
        const saleId = (res as { sale?: { id?: string }; id?: string }).sale?.id ?? (res as { id?: string }).id;
        if (saleId) router.navigate(`/shop/sale/${encodeURIComponent(saleId)}` as never);
        else router.navigate('/shop/sale' as never);
        return 'Held cart completed';
      },
    });
  };

  return (
    <AgScreen
      bg="pos-steel-tray"
      tab="shop"
      backTo="/shop"
      headline={['Held', 'carts.']}
      ctaLabel={active ? 'Complete held cart' : 'New sale'}
      onCtaPress={handleResume}
    >
      <AgCard title="Waiting">
        {carts.length > 0 ? (
          carts.map((c, idx) => (
            <AgRow
              key={c.id}
              first={idx === 0}
              icon="cart"
              title={c.customer_name || c.hold_code || 'Walk-in customer'}
              sub={`${(c.items || []).length} items · Held ${c.created_at ? new Date(c.created_at).toLocaleString() : 'recently'}${active?.id === c.id ? ' · Selected' : ''}`}
              value={formatNairaCents(estimateCartTotalCents(c))}
              onPress={() => setSelectedId(c.id)}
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
          (active.items ?? []).map((it, idx) => {
            const prod = products.find((p) => p.id === it.product_id);
            const itemName = it.name || it.product_name || prod?.name || 'Item';
            const lineTotal = it.line_total_cents ?? Number(prod?.unit_price_cents ?? it.unit_price_cents ?? 0) * Number(it.qty ?? 0);
            return (
              <AgRow
                key={it.product_id ?? String(idx)}
                first={idx === 0}
                icon="box"
                title={itemName}
                sub={`Quantity ${it.qty ?? 0}`}
                value={formatNairaCents(lineTotal)}
              />
            );
          })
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
