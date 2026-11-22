// matches screens-final/N33-Suppliers-PO.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import type { PurchaseOrder, ShopSupplier, ShopTodaySummary } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  NAIRA,
  PillTray,
  describeDataError,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { SmallButton } from '@/ui';

export default function SuppliersScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [tab, setTab] = useState<'orders' | 'suppliers'>('orders');
  const [today, setToday] = useState<ShopTodaySummary | null>(null);
  const [orders, setOrders] = useState<PurchaseOrder[]>([]);
  const [suppliers, setSuppliers] = useState<ShopSupplier[]>([]);

  const loadAll = useCallback(() => {
    void Promise.all([
      shop.today().catch(() => null),
      shop.listPurchaseOrders().catch(() => []),
      shop.listSuppliers().catch(() => []),
    ]).then(([t, po, sup]) => {
      if (t) setToday(t);
      setOrders(po);
      setSuppliers(sup);
    });
  }, [shop]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const lowCount = Number(today?.low_stock_count ?? 0) + Number(today?.out_of_stock_count ?? 0);

  const openAddSupplier = () =>
    o.sheet('Add supplier', (close) => (
      <FormSheetBody
        fields={[
          { name: 'name', label: 'Business name', required: true, placeholder: 'Supplier business name' },
          { name: 'phone', label: 'Phone', placeholder: 'Phone number' },
          { name: 'email', label: 'Email', placeholder: 'Email address' },
          { name: 'lead_time_days', label: 'Lead time (days)', keyboardType: 'numeric', placeholder: 'Delivery lead days' },
        ]}
        submitLabel="Save supplier"
        close={close}
        onSubmit={async (vals) => {
          await shop.createSupplier({
            name: vals.name ?? '',
            phone: vals.phone || undefined,
            email: vals.email || undefined,
            lead_time_days: vals.lead_time_days ? Number(vals.lead_time_days) : undefined,
          });
          o.toast('Supplier saved');
          loadAll();
        }}
      />
    ));

  const openDraftPo = () =>
    o.sheet('Draft purchase order', (close) => (
      <FormSheetBody
        fields={[
          { name: 'supplier_id', label: 'Supplier ID', required: true, placeholder: 'Enter supplier identifier' },
          { name: 'product_id', label: 'Product ID', required: true, placeholder: 'Enter product identifier' },
          { name: 'qty', label: 'Quantity', required: true, keyboardType: 'numeric', placeholder: 'Units to order' },
          { name: 'notes', label: 'Notes', placeholder: 'Optional order notes' },
        ]}
        submitLabel="Create draft PO"
        close={close}
        onSubmit={async (vals) => {
          await shop.createPurchaseOrder({
            supplier_id: vals.supplier_id ?? '',
            items: [{ product_id: vals.product_id ?? '', qty: Number(vals.qty) }],
            notes: vals.notes || undefined,
          });
          o.toast('Purchase order drafted');
          loadAll();
        }}
      />
    ));

  const runReorderCheck = async () => {
    try {
      const res = await shop.suggestReorder();
      const items = (res as { suggestions?: { name?: string; product_id?: string; suggested_qty?: number }[]; items?: { name?: string; product_id?: string; suggested_qty?: number }[] }).suggestions
        ?? (res as { items?: { name?: string; product_id?: string; suggested_qty?: number }[] }).items
        ?? [];
      if (!items.length) {
        o.toast('All stocked products look healthy');
        return;
      }
      o.sheet('Reorder suggestions', () => (
        <>
          {items.slice(0, 12).map((it, idx) => (
            <AgRow
              key={it.product_id ?? String(idx)}
              first={idx === 0}
              icon="box"
              title={it.name || it.product_id || 'Product'}
              value={`+${it.suggested_qty ?? 0}`}
            />
          ))}
        </>
      ));
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="corp-warehouse-aisle"
      tab="shop"
      backTo="/shop/tools"
      headline={['Suppliers', 'and purchase orders.']}
      ctaLabel="Draft purchase order"
      onCtaPress={openDraftPo}
    >
      <PillTray
        items={[
          { label: 'Orders', selected: tab === 'orders', onPress: () => setTab('orders') },
          { label: 'Suppliers', selected: tab === 'suppliers', onPress: () => setTab('suppliers') },
        ]}
      />

      <AgCard>
        <AgRow
          first
          icon="listcheck"
          title="Reorder plan"
          sub={lowCount > 0 ? `${lowCount} low-stock item(s) ready to reorder` : 'No low-stock items'}
          onPress={() => void runReorderCheck()}
        />
      </AgCard>

      {tab === 'orders' ? (
        <AgCard title="Purchase orders">
          {orders.length > 0 ? (
            orders.map((po, idx) => (
              <AgRow
                key={po.id}
                first={idx === 0}
                icon="tasks"
                title={po.po_number || po.id}
                sub={po.status || 'Draft'}
                value={formatNairaCents(po.total_cents ?? 0)}
                onPress={
                  po.status === 'draft'
                    ? () =>
                        o.confirm({
                          title: 'Submit purchase order?',
                          note: 'This marks the purchase order submitted to your supplier.',
                          lines: [['Purchase order', po.po_number || po.id]],
                          confirm: 'Submit order',
                          onConfirm: async () => {
                            await shop.submitPurchaseOrder(po.id);
                            loadAll();
                            return 'Submitted';
                          },
                        })
                    : undefined
                }
              />
            ))
          ) : (
            <>
              <AgRow
                first
                icon="tasks"
                title="Purchase order"
                sub="Reference — · Supplier · 0 items"
                value={`${NAIRA}0`}
              />
              <AgRow icon="target" title="Status" sub="Draft / Submitted / Received" chev />
              <AgRow icon="box" title="Receive stock" sub="Available on submitted orders" chev />
            </>
          )}
        </AgCard>
      ) : null}

      <AgCard title="Suppliers">
        {suppliers.length > 0 ? (
          suppliers.map((s, idx) => (
            <AgRow
              key={s.id}
              first={idx === 0}
              icon="building"
              title={s.name}
              sub={`Phone ${s.phone || '—'} · Email ${s.email || '—'} · Lead time ${s.lead_time_days ? `${s.lead_time_days}d` : '—'}`}
              chev
              onPress={openAddSupplier}
            />
          ))
        ) : (
          <AgRow
            first
            icon="building"
            title="No suppliers yet"
            sub="Add who you buy goods from, like 'Flour supplier - 0802 000 0000'."
            right={<SmallButton label="Add supplier" tone="dark" onPress={openAddSupplier} />}
            onPress={openAddSupplier}
          />
        )}
      </AgCard>

      <PillTray
        items={[
          {
            label: 'Scan supplier receipt or invoice',
            onPress: () => router.navigate('/scans' as never),
          },
        ]}
      />
    </AgScreen>
  );
}
