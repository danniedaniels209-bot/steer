// matches screens-final/S89-Catalogue-orders.jpg
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { CatalogOrder } from '@/api/shop';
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

export default function CatalogueOrdersScreen() {
  const { api, shop } = useSteerApis();
  const o = useOverlay();
  const [orders, setOrders] = useState<CatalogOrder[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'fulfilled' | 'cancelled'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(() => {
    void shop.listCatalogOrders().then(setOrders).catch(() => {});
  }, [shop]);

  useEffect(() => {
    load();
  }, [load]);

  const filtered = useMemo(
    () =>
      orders.filter(
        (ord) => filter === 'all' || (ord.status || 'pending').toLowerCase() === filter,
      ),
    [orders, filter],
  );
  const selected = filtered.find((ord) => ord.id === selectedId) ?? filtered[0] ?? null;

  const handleReply = () => {
    if (!selected) {
      o.toast('No order selected');
      return;
    }
    const orderRef = selected.order_code || selected.order_number || selected.id;
    const recipient = selected.customer_email || selected.customer_phone || '';
    if (!selected.customer_id && !recipient) {
      o.toast('No customer contact on this order');
      return;
    }
    o.confirm({
      title: 'Draft customer reply?',
      note: 'Drafts a message for review before anything is sent.',
      lines: [
        ['Order', orderRef],
        ['Customer', selected.customer_name || 'Customer'],
      ],
      confirm: 'Create draft',
      onConfirm: async () => {
        if (selected.customer_id) {
          await shop.draftShopMessage({ recipient_type: 'customer', recipient_id: selected.customer_id });
        } else {
          await api.request('/v1/tools/message_draft/run', {
            method: 'POST',
            body: {
              channel: selected.customer_email ? 'email' : 'telegram',
              recipient,
              subject: `Order ${orderRef}`,
              body: `Hi ${selected.customer_name || 'there'}, an update regarding your catalogue order ${orderRef}.`,
            },
          });
        }
        return 'Reply drafted';
      },
    });
  };

  const handleCancel = () => {
    if (!selected) {
      o.toast('No order selected');
      return;
    }
    o.confirm({
      title: 'Cancel order?',
      note: 'This marks the catalogue order cancelled.',
      lines: [['Order', selected.order_code || selected.order_number || selected.id]],
      confirm: 'Cancel order',
      onConfirm: async () => {
        await shop.cancelCatalogOrder(selected.id);
        load();
        return 'Order cancelled';
      },
    });
  };

  const handleFulfill = () => {
    if (!selected) {
      o.toast('No pending order to fulfill');
      return;
    }
    o.confirm({
      title: 'Fulfill order?',
      note: 'Marks this catalogue order fulfilled and deducts stock.',
      lines: [
        ['Order', selected.order_code || selected.order_number || selected.id],
        ['Total', formatNairaCents(selected.estimated_total_cents ?? selected.total_cents ?? 0)],
      ],
      confirm: 'Fulfill order',
      onConfirm: async () => {
        await shop.fulfillCatalogOrder(selected.id);
        load();
        return 'Order fulfilled';
      },
    });
  };

  return (
    <AgScreen
      bg="shop-home"
      tab="shop"
      backTo="/shop"
      headline={['Catalogue', 'orders.']}
      ctaLabel="Fulfill order"
      onCtaPress={handleFulfill}
    >
      <PillTray
        items={[
          { label: 'All', selected: filter === 'all', onPress: () => setFilter('all') },
          { label: 'Pending', selected: filter === 'pending', onPress: () => setFilter('pending') },
          { label: 'Fulfilled', selected: filter === 'fulfilled', onPress: () => setFilter('fulfilled') },
          { label: 'Cancelled', selected: filter === 'cancelled', onPress: () => setFilter('cancelled') },
        ]}
      />

      <AgCard title="Orders">
        {filtered.length > 0 ? (
          filtered.map((ord, idx) => (
            <AgRow
              key={ord.id}
              first={idx === 0}
              icon="bag"
              title={ord.order_code || ord.order_number || ord.id}
              sub={`${ord.customer_name || 'Customer'} · ${(ord.items || []).length} items · ${ord.status || 'Pending'}${selected?.id === ord.id ? ' · Selected' : ''}`}
              value={formatNairaCents(ord.estimated_total_cents ?? ord.total_cents ?? 0)}
              onPress={() => setSelectedId(ord.id)}
            />
          ))
        ) : (
          <AgRow
            first
            icon="bag"
            title="Order"
            sub="Reference — · Customer · 0 items · Pending"
            value={`${NAIRA}0`}
          />
        )}
      </AgCard>

      <AgCard title="Order details">
        {selected && (selected.items || []).length > 0 ? (
          (selected.items ?? []).map((it, idx) => (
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
          <>
            <AgRow first icon="box" title="Line items" sub="Select an order to inspect items" chev />
            <AgRow icon="pin" title="Delivery notes" sub="Address and contact details" chev />
          </>
        )}
      </AgCard>

      <PillTray
        title="Customer contact"
        items={[
          { label: 'Reply in chat', onPress: handleReply },
          { label: 'Send SMS', disabled: true, onPress: () => {} },
          { label: 'Cancel order', onPress: handleCancel },
        ]}
      />
    </AgScreen>
  );
}
