// matches screens-final/S33-Expense-sheet.jpg
import { router } from 'expo-router';
import { useState } from 'react';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  NAIRA,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';

const CATEGORIES = ['Groceries', 'Transport', 'Utilities', 'Dining', 'Health', 'Business'] as const;

export default function LogExpenseScreen() {
  const { money } = useSteerApis();
  const o = useOverlay();
  const [entryType, setEntryType] = useState<'expense' | 'income'>('expense');
  const [amount, setAmount] = useState('');
  const [merchant, setMerchant] = useState('');
  const [spentAt, setSpentAt] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('');
  const [category, setCategory] = useState('');

  const handleSave = async () => {
    if (!amount.trim() || !merchant.trim()) {
      o.toast('Enter amount and payee');
      return;
    }
    try {
      await money.logExpense({
        amount: Number(amount),
        merchant: merchant.trim(),
        entry_type: entryType,
        category: category || undefined,
        spent_at: spentAt.trim() || undefined,
        description: paymentMethod.trim() || undefined,
      });
      o.toast('Transaction saved');
      router.navigate('/money' as never);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="corp-fin-desk-edge"
      tab="today"
      backTo="/money"
      headline={['Log a', 'transaction.']}
      ctaLabel="Save transaction"
      onCtaPress={() => void handleSave()}
    >
      <PillTray
        items={[
          { label: 'Expense', selected: entryType === 'expense', onPress: () => setEntryType('expense') },
          { label: 'Income', selected: entryType === 'income', onPress: () => setEntryType('income') },
        ]}
      />

      <FieldsCard
        title="Transaction"
        fields={[
          {
            name: 'amount',
            label: 'Amount',
            placeholder: `${NAIRA}0`,
            value: amount,
            onChangeText: setAmount,
            keyboardType: 'numeric',
          },
          {
            name: 'merchant',
            label: 'Payee',
            placeholder: 'Merchant',
            value: merchant,
            onChangeText: setMerchant,
          },
          {
            name: 'spent_at',
            label: 'Date',
            placeholder: 'Choose date',
            value: spentAt,
            onChangeText: setSpentAt,
            rightIcon: 'cal',
          },
          {
            name: 'pm',
            label: 'Payment method',
            placeholder: 'Card / Cash / Bank',
            value: paymentMethod,
            onChangeText: setPaymentMethod,
          },
        ]}
      />

      <PillTray
        title="Category"
        items={CATEGORIES.map((c) => ({
          label: c,
          selected: category === c,
          onPress: () => setCategory((prev) => (prev === c ? '' : c)),
        }))}
      />

      <AgCard title="Receipt">
        <AgRow
          first
          icon="camera"
          title="Attach receipt"
          sub="Camera or file · No attachment"
          chev
          onPress={() => router.navigate('/scans' as never)}
        />
      </AgCard>

      <PillTray
        items={[
          {
            label: 'Split with others',
            onPress: () => router.navigate('/calculators/split' as never),
          },
          { label: 'Delete transaction', disabled: true, onPress: () => {} },
        ]}
      />
    </AgScreen>
  );
}
