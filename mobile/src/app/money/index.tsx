// matches screens-final/S32-Money-root.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { ExpenseRecord, FinanceBill, FinanceBudget, FinanceReport } from '@/api/money';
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
import { TipTarget } from '@/ui';

export default function MoneyRootScreen() {
  const { money } = useSteerApis();
  const o = useOverlay();
  const [report, setReport] = useState<FinanceReport | null>(null);
  const [budgets, setBudgets] = useState<FinanceBudget[]>([]);
  const [bills, setBills] = useState<FinanceBill[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);

  const loadAll = useCallback(() => {
    void Promise.all([
      money.report().catch(() => null),
      money.listBudgets().catch(() => []),
      money.listBills().catch(() => []),
      money.listExpenses().catch(() => []),
    ]).then(([r, bu, bi, ex]) => {
      setReport(r);
      setBudgets(bu);
      setBills(bi);
      setExpenses(ex);
    });
  }, [money]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const incomeCents = report?.income_cents ?? report?.total_income_cents ?? 0;
  const expenseCents = report?.expense_cents ?? report?.total_expense_cents ?? 0;
  const netCents = report?.net_savings_cents ?? incomeCents - expenseCents;
  const rateText =
    report?.savings_rate_pct != null
      ? `${Math.round(Number(report.savings_rate_pct))}%`
      : incomeCents > 0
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
          { name: 'next_due_at', label: 'Due date (YYYY-MM-DD)', required: true, placeholder: 'Choose date' },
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
      ctaLabel="Log expense"
      onCtaPress={() => router.navigate('/money/expense' as never)}
    >
      <MetricsCard
        items={[
          { label: 'Income', value: formatNairaCents(incomeCents) },
          { label: 'Expenses', value: formatNairaCents(expenseCents) },
        ]}
      />

      <MetricsCard
        items={[
          { label: 'Net savings', value: formatNairaCents(netCents) },
          { label: 'Savings rate', value: rateText },
        ]}
      />

      <TipTarget
        tip={{
          key: 's32-budgets',
          title: 'Set monthly limits',
          text: 'Track spending against category budgets in Naira.',
        }}
      >
        <AgCard title="Budgets">
          {budgets.length > 0 ? (
            budgets.slice(0, 3).map((b, idx) => (
              <AgRow
                key={b.id ?? b.category ?? String(idx)}
                first={idx === 0}
                icon="wallet"
                title={b.category}
                sub="Monthly limit"
                value={formatNairaCents(b.limit_cents ?? Math.round((b.monthly_limit ?? 0) * 100))}
                onPress={openBudgetSheet}
              />
            ))
          ) : (
            <AgRow
              first
              icon="wallet"
              title="Groceries · Rent · Fuel"
              sub="Set category budgets"
              value={`${NAIRA}0`}
              onPress={openBudgetSheet}
            />
          )}
          <AgRow
            icon="piggy"
            title="Total"
            sub={budgets.length > 0 ? `${budgets.length} category budget(s)` : 'No budgets set'}
            value={formatNairaCents(budgetTotalCents)}
          />
        </AgCard>
      </TipTarget>

      <AgCard>
        {bills.length > 0 ? (
          bills.slice(0, 3).map((bi, idx) => (
            <AgRow
              key={bi.id}
              first={idx === 0}
              icon="cal"
              title={bi.name}
              sub={`Due ${bi.next_due_at || '—'} · ${bi.cadence || 'monthly'}`}
              value={formatNairaCents(bi.amount_cents ?? Math.round((bi.amount ?? 0) * 100))}
              onPress={openBillSheet}
            />
          ))
        ) : (
          <AgRow
            first
            icon="cal"
            title="No bills due"
            sub="Upcoming subscriptions appear here."
            onPress={openBillSheet}
          />
        )}
      </AgCard>

      <AgCard>
        {expenses.length > 0 ? (
          expenses.slice(0, 4).map((tx, idx) => (
            <AgRow
              key={tx.id}
              first={idx === 0}
              icon="receipt"
              title={tx.merchant || tx.category || 'Transaction'}
              sub={`${tx.category || 'General'} · ${tx.spent_at || tx.created_at || '—'}`}
              value={formatNairaCents(tx.amount_cents ?? Math.round((tx.amount ?? 0) * 100))}
            />
          ))
        ) : (
          <AgRow
            first
            icon="receipt"
            title="No transactions"
            sub="Income and expenses appear here."
          />
        )}
      </AgCard>

      <PillTray
        items={[
          { label: 'Import bank CSV', disabled: true, onPress: () => {} },
          {
            label: 'Calculators and decisions',
            onPress: () => router.navigate('/calculators' as never),
          },
        ]}
      />
    </AgScreen>
  );
}
