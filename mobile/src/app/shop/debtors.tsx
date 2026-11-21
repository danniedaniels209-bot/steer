// matches screens-final/S26-Debtors.jpg
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import type { ShopDebtor } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  MetricsCard,
  NAIRA,
  PillTray,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { OverdueChip, color as C, font } from '@/ui';

export default function DebtorsScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [debtors, setDebtors] = useState<ShopDebtor[]>([]);
  const [filter, setFilter] = useState<'all' | 'overdue' | 'limit'>('all');

  const load = useCallback(() => {
    void shop.listDebtors().then(setDebtors).catch(() => {});
  }, [shop]);

  useEffect(() => {
    load();
  }, [load]);

  const totalOwedCents = useMemo(
    () => debtors.reduce((a, d) => a + Number(d.balance_cents ?? d.owed_cents ?? 0), 0),
    [debtors],
  );
  const overdueCount = useMemo(
    () => debtors.filter((d) => Number(d.days_overdue ?? 0) > 0).length,
    [debtors],
  );

  const filtered = useMemo(
    () =>
      debtors.filter(
        (d) =>
          filter === 'all' ||
          (filter === 'overdue' && Number(d.days_overdue ?? 0) > 0) ||
          (filter === 'limit' && d.over_limit),
      ),
    [debtors, filter],
  );

  const openRepay = () =>
    o.sheet('Record repayment', (close) => (
      <FormSheetBody
        fields={[
          { name: 'customer_id', label: 'Customer ID', required: true, placeholder: 'Enter customer identifier' },
          { name: 'amount', label: 'Amount (₦)', required: true, keyboardType: 'numeric', placeholder: 'Amount repaid' },
        ]}
        submitLabel="Save repayment"
        close={close}
        onSubmit={async (vals) => {
          await shop.recordCustomerPayment(vals.customer_id ?? '', {
            amount: Number(vals.amount),
            payment_method: 'cash',
          });
          o.toast('Repayment recorded');
          load();
        }}
      />
    ));

  const openReminder = () =>
    o.sheet('Draft payment reminder', (close) => (
      <FormSheetBody
        fields={[
          { name: 'customer_id', label: 'Customer ID', required: true, placeholder: 'Enter customer identifier' },
          { name: 'message', label: 'Reminder note', required: true, placeholder: 'Write reminder details' },
        ]}
        submitLabel="Create draft"
        close={close}
        onSubmit={async (vals) => {
          await shop.draftShopMessage({
            customer_id: vals.customer_id,
            message: vals.message,
          });
          o.toast('Reminder drafted');
        }}
      />
    ));

  const openAddCustomer = () =>
    o.sheet('Add customer', (close) => (
      <FormSheetBody
        fields={[
          { name: 'name', label: 'Customer name', required: true, placeholder: 'Full name or business' },
          { name: 'phone', label: 'Phone', placeholder: 'Phone number' },
          { name: 'email', label: 'Email', placeholder: 'Email address' },
        ]}
        submitLabel="Save customer"
        close={close}
        onSubmit={async (vals) => {
          await shop.createCustomer({
            name: vals.name ?? '',
            phone: vals.phone || undefined,
            email: vals.email || undefined,
          });
          o.toast('Customer saved');
          load();
        }}
      />
    ));

  return (
    <AgScreen
      bg="corp-treasury-columns"
      tab="shop"
      backTo="/shop"
      headline={['Customer', 'credit.']}
      ctaLabel="Add customer"
      onCtaPress={openAddCustomer}
    >
      <MetricsCard
        items={[
          { label: 'Credit owed', value: formatNairaCents(totalOwedCents) },
          { label: 'Overdue', value: String(overdueCount) },
        ]}
      />

      <PillTray
        items={[
          { label: 'All', selected: filter === 'all', onPress: () => setFilter('all') },
          { label: 'Overdue', selected: filter === 'overdue', onPress: () => setFilter('overdue') },
          { label: 'Credit limit exceeded', selected: filter === 'limit', onPress: () => setFilter('limit') },
        ]}
      />

      <AgCard title="Debtors">
        {filtered.length > 0 ? (
          filtered.map((c, idx) => {
            const isOverdue = Number(c.days_overdue ?? 0) > 0;
            const amountText = formatNairaCents(c.balance_cents ?? c.owed_cents ?? 0);
            return (
              <AgRow
                key={c.id}
                first={idx === 0}
                icon="userc"
                title={c.name || 'Customer'}
                sub={`Phone ${c.phone || '—'} · Days overdue ${c.days_overdue ?? '—'}`}
                right={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    {isOverdue ? <OverdueChip /> : null}
                    <Text
                      style={{
                        fontFamily: font.bodySemi,
                        fontSize: 13,
                        color: isOverdue ? C.orangeInk : C.ink2,
                      }}
                    >
                      {amountText}
                    </Text>
                  </View>
                }
              />
            );
          })
        ) : (
          <AgRow
            first
            icon="userc"
            title="Customer"
            sub="Phone — · Days overdue —"
            value={`${NAIRA}0`}
          />
        )}
      </AgCard>

      <PillTray
        items={[
          { label: 'Record repayment', onPress: openRepay },
          { label: 'Draft reminder', onPress: openReminder },
        ]}
      />
    </AgScreen>
  );
}
