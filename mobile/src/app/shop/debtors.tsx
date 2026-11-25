// matches screens-final/S26-Debtors.jpg
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import type { ShopDebtor } from '@/api/shop';
import { NumberPad } from '@/features/numpad';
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
import { GoButton, OverdueChip, SmallButton, color as C, font } from '@/ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

export default function DebtorsScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [debtors, setDebtors] = useState<ShopDebtor[]>([]);
  const [filter, setFilter] = useState<'all' | 'overdue' | 'limit'>('all');

  const load = useCallback(() => {
    void shop.listDebtors().then(setDebtors).catch(reportLoadError);
  }, [shop]);

  useEffect(() => {
    load();
  }, [load]);

  const totalOwedCents = useMemo(
    () => debtors.reduce((a, d) => a + Number(d.credit_balance_cents ?? d.balance_cents ?? d.owed_cents ?? 0), 0),
    [debtors],
  );
  const isDebtorOverdue = (d: ShopDebtor) => Boolean(d.overdue) || Number(d.days_overdue ?? 0) > 0;
  const isDebtorOverLimit = (d: ShopDebtor) =>
    Boolean(d.over_limit) ||
    (Number(d.credit_limit_cents ?? 0) > 0 &&
      Number(d.credit_balance_cents ?? d.balance_cents ?? d.owed_cents ?? 0) > Number(d.credit_limit_cents ?? 0));
  const overdueCount = useMemo(
    () => debtors.filter(isDebtorOverdue).length,
    [debtors],
  );

  const filtered = useMemo(
    () =>
      debtors.filter(
        (d) =>
          filter === 'all' ||
          (filter === 'overdue' && isDebtorOverdue(d)) ||
          (filter === 'limit' && isDebtorOverLimit(d)),
      ),
    [debtors, filter],
  );

  const openRepay = () =>
    o.sheet('Record repayment', (close) => (
      <RepaymentForm debtors={debtors} close={close} onSubmit={(customer, amount) => {
        close();
        o.confirm({ title: 'Record this repayment?', lines: [
          ['Customer', customer.name], ['Amount', formatNairaCents(Math.round(amount * 100))], ['Method', 'Cash'],
        ], confirm: 'Record repayment', onConfirm: async () => {
          await shop.recordCustomerPayment(customer.id, { amount, payment_method: 'cash' });
          void load();
          return 'Repayment recorded';
        } });
      }} />
    ));

  const openReminder = () => {
    if (!debtors.length) {
      o.sheet('Draft payment reminder', (close) => (
        <FormSheetBody
          fields={[
            { name: 'customer_id', label: 'Customer ID', required: true, placeholder: 'Enter customer identifier' },
            { name: 'message', label: 'Reminder note', placeholder: 'Optional reminder note' },
          ]}
          submitLabel="Create draft"
          close={close}
          onSubmit={async (vals) => {
            await shop.draftShopMessage({
              recipient_type: 'customer',
              recipient_id: vals.customer_id ?? '',
              body_text: vals.message?.trim() || undefined,
            });
            o.toast('Reminder drafted');
          }}
        />
      ));
      return;
    }
    o.sheet('Draft payment reminder', (close) => (
      <ReminderForm
        debtors={debtors}
        close={close}
        onSubmit={async (customer, message) => {
          await shop.draftShopMessage({
            recipient_type: 'customer',
            recipient_id: customer.id,
            body_text: message || undefined,
          });
          close();
          o.toast('Reminder drafted');
        }}
      />
    ));
  };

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
      headline={['Who owes', 'me.']}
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

      <AgCard title="Who owes me">
        {filtered.length > 0 ? (
          filtered.map((c, idx) => {
            const isOverdue = isDebtorOverdue(c);
            const amountText = formatNairaCents(c.credit_balance_cents ?? c.balance_cents ?? c.owed_cents ?? 0);
            const subDetail = c.days_overdue != null
              ? `Days overdue ${c.days_overdue}`
              : c.last_credit_at
                ? `Last credit ${c.last_credit_at.slice(0, 10)}`
                : isOverdue
                  ? 'Overdue'
                  : 'Up to date';
            return (
              <AgRow
                key={c.id}
                first={idx === 0}
                icon="userc"
                title={c.name || 'Customer'}
                sub={`Phone ${c.phone || '—'} · ${subDetail}`}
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
            title="Nobody owes you right now"
            sub={`Add a customer who buys on credit, like 'Provision store customer - ${NAIRA}15,000'.`}
            right={<SmallButton label="Add customer" tone="dark" onPress={openAddCustomer} />}
            onPress={openAddCustomer}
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

function RepaymentForm({ debtors, close, onSubmit }: {
  debtors: ShopDebtor[]; close: () => void; onSubmit: (debtor: ShopDebtor, amount: number) => void;
}) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<ShopDebtor | null>(null);
  const [amount, setAmount] = useState('');
  const matches = debtors.filter((debtor) => !search || debtor.name.toLowerCase().includes(search.toLowerCase())).slice(0, 8);
  return <View style={{ gap: 12 }}>
    <TextInput value={search} onChangeText={(text) => { setSearch(text); setSelected(null); }} placeholder="Find a customer" accessibilityLabel="Find a customer"
      style={{ minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#fff', color: C.ink, fontFamily: font.body }} />
    <View style={{ gap: 4 }}>
      {matches.map((debtor) => <Pressable key={debtor.id} onPress={() => setSelected(debtor)} accessibilityRole="button"
        accessibilityState={{ selected: selected?.id === debtor.id }} style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 12,
          backgroundColor: selected?.id === debtor.id ? 'rgba(255,91,18,0.15)' : 'rgba(255,255,255,0.75)' }}>
        <Text style={{ fontFamily: font.bodySemi, color: C.ink }}>{debtor.name}</Text>
      </Pressable>)}
      {!matches.length ? <Text style={{ fontFamily: font.body, color: C.ink2 }}>No matching customers</Text> : null}
    </View>
    <NumberPad kind="naira" label="Amount paid" value={amount} onChange={setAmount} />
    <GoButton label="Review repayment" disabled={!selected || !Number.isFinite(Number(amount)) || Number(amount) <= 0}
      onPress={() => { if (selected) onSubmit(selected, Number(amount)); }} />
    <Pressable onPress={close} accessibilityRole="button" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.bodySemi, color: C.ink }}>Cancel</Text>
    </Pressable>
  </View>;
}

function ReminderForm({ debtors, close, onSubmit }: {
  debtors: ShopDebtor[]; close: () => void; onSubmit: (debtor: ShopDebtor, message: string) => Promise<void>;
}) {
  const [selected, setSelected] = useState<ShopDebtor | null>(debtors[0] ?? null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  return <View style={{ gap: 12 }}>
    <View style={{ gap: 4 }}>
      {debtors.slice(0, 8).map((debtor) => <Pressable key={debtor.id} onPress={() => setSelected(debtor)} accessibilityRole="button"
        accessibilityState={{ selected: selected?.id === debtor.id }} style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 12,
          backgroundColor: selected?.id === debtor.id ? 'rgba(255,91,18,0.15)' : 'rgba(255,255,255,0.75)' }}>
        <Text style={{ fontFamily: font.bodySemi, color: C.ink }}>{debtor.name} · {formatNairaCents(debtor.credit_balance_cents ?? debtor.balance_cents ?? debtor.owed_cents ?? 0)}</Text>
      </Pressable>)}
    </View>
    <TextInput value={message} onChangeText={setMessage} placeholder="Optional custom reminder note" accessibilityLabel="Reminder note"
      style={{ minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#fff', color: C.ink, fontFamily: font.body }} />
    <GoButton label={busy ? 'Creating…' : 'Create draft'} disabled={!selected || busy}
      onPress={async () => {
        if (!selected) return;
        setBusy(true);
        try { await onSubmit(selected, message.trim()); } finally { setBusy(false); }
      }} />
    <Pressable onPress={close} accessibilityRole="button" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.bodySemi, color: C.ink }}>Cancel</Text>
    </Pressable>
  </View>;
}
