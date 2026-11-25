// matches screens-final/S32-Money-root.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ExpenseRecord, FinanceBill, FinanceBudget, FinanceReport } from '@/api/money';
import { HubTiles } from '@/features/hubs/HubTiles';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  MetricsCard,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { friendlyValue } from '@/ui/DatePick';

export default function MoneyRootScreen() {
  const { money } = useSteerApis();
  const o = useOverlay();
  const [report, setReport] = useState<FinanceReport | null>(null);
  const [budgets, setBudgets] = useState<FinanceBudget[]>([]);
  const [bills, setBills] = useState<FinanceBill[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [available, setAvailable] = useState({ budgets: false, bills: false, expenses: false });

  const loadAll = useCallback(() => {
    void Promise.allSettled([
      money.report(), money.listBudgets(), money.listBills(), money.listExpenses(),
    ]).then(([r, bu, bi, ex]) => {
      if (r.status === 'fulfilled') setReport(r.value);
      if (bu.status === 'fulfilled') setBudgets(bu.value);
      if (bi.status === 'fulfilled') setBills(bi.value);
      if (ex.status === 'fulfilled') setExpenses(ex.value);
      setAvailable({ budgets: bu.status === 'fulfilled', bills: bi.status === 'fulfilled', expenses: ex.status === 'fulfilled' });
    });
  }, [money]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const incomeCents = report ? report.income_cents ?? report.total_income_cents ?? 0 : null;
  const expenseCents = report ? report.expense_cents ?? report.total_expense_cents ?? 0 : null;
  const netCents = report ? report.net_savings_cents ?? (incomeCents ?? 0) - (expenseCents ?? 0) : null;
  const moneyValue = (cents: number | null) => cents == null ? '—' : formatNairaCents(cents);
  const rateText =
    report?.savings_rate_pct != null
      ? `${Math.round(Number(report.savings_rate_pct))}%`
      : incomeCents != null && incomeCents > 0 && netCents != null
        ? `${Math.round((netCents / incomeCents) * 100)}%`
        : '—';

  const budgetTotalCents = useMemo(
    () =>
      budgets.reduce(
        (acc, b) => acc + Number(b.limit_cents ?? Math.round((b.monthly_limit ?? 0) * 100)),
        0,
      ),
    [budgets],
  );

  const openBudgetSheet = () =>
    o.sheet('Set monthly budget', (close) => (
      <FormSheetBody
        fields={[
          { name: 'category', label: 'Category', required: true, placeholder: 'Groceries, Rent or Fuel' },
          { name: 'monthly_limit', label: 'Monthly limit (₦)', required: true, keyboardType: 'numeric', placeholder: 'Enter limit in Naira' },
        ]}
        submitLabel="Save budget"
        close={close}
        onSubmit={async (vals) => {
          await money.setBudget({
            category: vals.category ?? '',
            monthly_limit: Number(vals.monthly_limit),
          });
          o.toast('Budget saved');
          loadAll();
        }}
      />
    ));

  const openBillSheet = () =>
    o.sheet('Add recurring bill', (close) => (
      <FormSheetBody
        fields={[
          { name: 'name', label: 'Bill name', required: true, placeholder: 'Utility, rent or subscription' },
          { name: 'amount', label: 'Amount (₦)', required: true, keyboardType: 'numeric', placeholder: 'Enter amount in Naira' },
          { name: 'next_due_at', label: 'Due date', required: true, kind: 'date' },
        ]}
        submitLabel="Save bill"
        close={close}
        onSubmit={async (vals) => {
          await money.createBill({
            name: vals.name ?? '',
            amount: Number(vals.amount),
            next_due_at: vals.next_due_at ?? '',
            cadence: 'monthly',
          });
          o.toast('Bill saved');
          loadAll();
        }}
      />
    ));

  return (
    <AgScreen
      bg="corp-treasury-columns"
      tab="today"
      backTo="/"
      headline={['Money', 'this month.']}
    >
      <HubTiles items={[
        { icon: 'plus', label: 'Add expense or income', onPress: () => router.navigate('/money/expense' as never) },
        { icon: 'chart', label: 'This month', onPress: () => o.sheet('This month', () => <MetricsCard items={[
          { label: 'Income', value: moneyValue(incomeCents) },
          { label: 'Expenses', value: moneyValue(expenseCents) },
          { label: 'Net savings', value: moneyValue(netCents) },
        ]} />) },
        { icon: 'wallet', label: 'Budget', onPress: openBudgetSheet },
        { icon: 'calc', label: 'Calculators', onPress: () => router.navigate('/calculators' as never) },
      ]} />

      <MetricsCard items={[
        { label: 'Income', value: moneyValue(incomeCents) },
        { label: 'Expenses', value: moneyValue(expenseCents) },
        { label: 'Net savings', value: moneyValue(netCents) },
        { label: 'Savings rate', value: rateText },
      ]} />

      <AgCard title="More">
        <AgRow first icon="wallet" title="Monthly budgets"
          sub={!available.budgets ? 'Budgets unavailable right now' : budgets.length ? `${budgets.length} set · ${formatNairaCents(budgetTotalCents)} total limit` : 'No budgets set yet'}
          onPress={openBudgetSheet} />
        <AgRow icon="cal" title="Add a recurring bill"
          sub={!available.bills ? 'Bills unavailable right now' : bills.length ? `${bills.length} bills saved` : 'No bills saved yet'} onPress={openBillSheet} />
        <AgRow icon="receipt" title="Recent transactions"
          sub={!available.expenses ? 'Transactions unavailable right now' : expenses.length ? `${expenses.length} recorded` : 'No transactions yet'}
          onPress={() => o.sheet('Recent transactions', () => <AgCard>
            {expenses.length ? expenses.slice(0, 8).map((tx, index) => <AgRow key={tx.id}
              first={index === 0} icon="receipt" title={tx.merchant || tx.category || 'Transaction'}
              sub={`${tx.category || 'General'} · ${friendlyValue(tx.spent_at || tx.created_at, false) || 'No date'}`}
              value={formatNairaCents(tx.amount_cents ?? Math.round((tx.amount ?? 0) * 100))} />)
              : <AgRow first icon="receipt" title={available.expenses ? 'No transactions yet' : 'Transactions unavailable right now'}
                sub={available.expenses ? 'Add an expense or income to begin.' : 'Try again when STEER is connected.'} />}
          </AgCard>)} />
      </AgCard>    </AgScreen>
  );
}
