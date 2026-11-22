// matches screens-final/S66-Calculator-result.jpg
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import type { FeatureToolResponse } from '@/api/money';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  MetricsCard,
  NAIRA,
  PillTray,
  describeDataError,
  formatNairaCents,
  useOverlay,
  useSteerApis,
  type SheetFieldSpec,
} from '@/lib/ag-ui';

interface CalcDef {
  title: string;
  fields: SheetFieldSpec[];
}

const CALC_DEFS: Record<string, CalcDef> = {
  quotation: {
    title: 'Quotation and tax',
    fields: [
      { name: 'subtotal', label: 'Subtotal (₦)', required: true, keyboardType: 'numeric', placeholder: 'Enter subtotal' },
      { name: 'tax_pct', label: 'Tax (%)', keyboardType: 'numeric', placeholder: 'Tax percentage' },
      { name: 'discount_pct', label: 'Discount (%)', keyboardType: 'numeric', placeholder: 'Discount percentage' },
    ],
  },
  shift: {
    title: 'Shift pay',
    fields: [
      { name: 'hours', label: 'Hours worked', required: true, keyboardType: 'numeric', placeholder: 'Total hours' },
      { name: 'hourly_rate', label: 'Hourly rate (₦)', required: true, keyboardType: 'numeric', placeholder: 'Rate per hour' },
    ],
  },
  split: {
    title: 'Split a bill',
    fields: [
      { name: 'total', label: 'Total bill (₦)', required: true, keyboardType: 'numeric', placeholder: 'Bill amount' },
      { name: 'people', label: 'People', required: true, keyboardType: 'numeric', placeholder: 'How many ways' },
      { name: 'tip_pct', label: 'Tip (%)', keyboardType: 'numeric', placeholder: 'Optional tip percentage' },
    ],
  },
  loan: {
    title: 'Loan repayment',
    fields: [
      { name: 'principal', label: 'Principal (₦)', required: true, keyboardType: 'numeric', placeholder: 'Loan amount' },
      { name: 'annual_rate_pct', label: 'Annual rate (%)', required: true, keyboardType: 'numeric', placeholder: 'Interest rate' },
      { name: 'months', label: 'Term (months)', required: true, keyboardType: 'numeric', placeholder: 'Number of months' },
    ],
  },
  breakeven: {
    title: 'Break-even',
    fields: [
      { name: 'fixed_cost', label: 'Fixed costs (₦)', required: true, keyboardType: 'numeric', placeholder: 'Overhead total' },
      { name: 'unit_price', label: 'Price per unit (₦)', required: true, keyboardType: 'numeric', placeholder: 'Unit price' },
      { name: 'unit_cost', label: 'Cost per unit (₦)', required: true, keyboardType: 'numeric', placeholder: 'Direct unit cost' },
    ],
  },
  rentbuy: {
    title: 'Rent or buy',
    fields: [
      { name: 'monthly_rent', label: 'Monthly rent (₦)', required: true, keyboardType: 'numeric', placeholder: 'Monthly rent' },
      { name: 'price', label: 'Purchase price (₦)', required: true, keyboardType: 'numeric', placeholder: 'Property price' },
      { name: 'deposit', label: 'Deposit you can pay (₦)', required: true, keyboardType: 'numeric', placeholder: 'Down payment' },
      { name: 'annual_rate_pct', label: 'Mortgage rate (%)', required: true, keyboardType: 'numeric', placeholder: 'Yearly interest' },
      { name: 'years', label: 'Years', required: true, keyboardType: 'numeric', placeholder: 'Years to compare' },
    ],
  },
  savings: {
    title: 'Savings target',
    fields: [
      { name: 'target', label: 'Target (₦)', required: true, keyboardType: 'numeric', placeholder: 'Goal amount' },
      { name: 'current', label: 'Saved so far (₦)', keyboardType: 'numeric', placeholder: 'Current savings' },
      { name: 'months', label: 'In how many months?', required: true, keyboardType: 'numeric', placeholder: 'For example 12' },
    ],
  },
};

/** The calculator's own answer as readable rows: top-level numbers and words, money with two decimals. */
export function resultRows(payload: Record<string, unknown>): [string, string][] {
  const label = (k: string) => k.replace(/_/g, ' ').replace(/(pct|percent)/g, '%').replace(/^./, (c) => c.toUpperCase());
  const rows: [string, string][] = [];
  for (const [k, v] of Object.entries(payload)) {
    if (typeof v === 'number' && Number.isFinite(v)) rows.push([label(k), Number.isInteger(v) ? v.toLocaleString('en-NG') : v.toLocaleString('en-NG', { maximumFractionDigits: 2 })]);
    else if (typeof v === 'string' && v.length <= 60) rows.push([label(k), v]);
  }
  return rows.slice(0, 14);
}

export default function CalculatorResultScreen() {
  const { type } = useLocalSearchParams<{ type: string }>();
  const { money } = useSteerApis();
  const o = useOverlay();
  const key = type && CALC_DEFS[type] ? type : 'loan';
  const cfg = CALC_DEFS[key] ?? CALC_DEFS.loan!;

  const [tab, setTab] = useState<'sched' | 'sum'>('sched');
  const [result, setResult] = useState<FeatureToolResponse | null>(null);

  const payload = (result?.result ?? result ?? {}) as Record<string, unknown>;
  const principalVal =
    payload.principal != null
      ? formatNairaCents(Math.round(Number(payload.principal) * 100))
      : `${NAIRA}0`;
  const interestVal =
    payload.total_interest != null
      ? formatNairaCents(Math.round(Number(payload.total_interest) * 100))
      : `${NAIRA}0`;
  const totalVal =
    payload.total_payment != null || payload.total != null
      ? formatNairaCents(Math.round(Number(payload.total_payment ?? payload.total) * 100))
      : `${NAIRA}0`;

  const openParams = () =>
    o.sheet(cfg.title, (close) => (
      <FormSheetBody
        fields={cfg.fields}
        submitLabel="Calculate"
        close={close}
        onSubmit={async (vals) => {
          let res: FeatureToolResponse;
          const n = (k: string) => Number(vals[k]);
          const opt = (k: string) => (vals[k] ? Number(vals[k]) : undefined);
          if (key === 'quotation') {
            res = await money.calcQuotation({
              items: [{ description: 'Items', quantity: 1, unit_price: n('subtotal') }],
              tax_percent: opt('tax_pct'), discount_percent: opt('discount_pct'), currency: 'NGN',
            });
          } else if (key === 'shift') {
            res = await money.calcShiftPay({ shifts: [{ hours: n('hours') }], hourly_rate: n('hourly_rate') });
          } else if (key === 'split') {
            // the engine splits between named people; plain numbered labels keep it simple (no real names)
            const count = Math.max(1, Math.min(50, Math.round(n('people'))));
            const tip = opt('tip_pct') ?? 0;
            res = await money.calcSplitBill({
              total: Math.round(n('total') * (1 + tip / 100) * 100) / 100,
              people: Array.from({ length: count }, (_, i) => `Person ${i + 1}`),
            });
          } else if (key === 'breakeven') {
            res = await money.calcBreakEven({ fixed_cost: n('fixed_cost'), unit_price: n('unit_price'), unit_cost: n('unit_cost') });
          } else if (key === 'rentbuy') {
            res = await money.calcRentVsBuy({ monthly_rent: n('monthly_rent'), price: n('price'), deposit: n('deposit'), annual_rate_pct: n('annual_rate_pct'), years: n('years') });
          } else if (key === 'savings') {
            res = await money.calcSavingsGoal({ target: n('target'), current: opt('current'), months: n('months') });
          } else {
            res = await money.calcLoan({ principal: n('principal'), annual_rate_pct: n('annual_rate_pct'), months: n('months') });
          }
          setResult(res);
          o.toast('Calculation updated');
        }}
      />
    ));

  const exportPdf = async () => {
    if (!result) {
      o.toast('Tap Adjust parameters to calculate first');
      return;
    }
    try {
      await money.exportCalculationPdf(cfg.title, result);
      o.toast('PDF saved to Files');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const exportSpreadsheet = async () => {
    if (!result) {
      o.toast('Tap Adjust parameters to calculate first');
      return;
    }
    try {
      await money.exportCalculationSpreadsheet(cfg.title, result);
      o.toast('Spreadsheet exported to Files');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const shareBreakdown = () => {
    if (!result) {
      o.toast('Tap Adjust parameters to calculate first');
      return;
    }
    o.confirm({
      title: 'Share calculation breakdown?',
      note: 'This leaves STEER. Verify numbers before sharing.',
      lines: [
        ['Calculation', cfg.title],
        ['Total', totalVal],
      ],
      confirm: 'Share',
      onConfirm: () => 'Breakdown ready to share',
    });
  };

  return (
    <AgScreen
      bg="corp-fin-desk-edge"
      tab="today"
      backTo="/calculators"
      headline={['Calculation', 'breakdown.']}
      ctaLabel="Export spreadsheet"
      onCtaPress={() => void exportSpreadsheet()}
    >
      <AgCard>
        <AgRow
          first
          icon="calc"
          title={result ? cfg.title : 'Calculation result'}
          sub={result ? `${new Date().toLocaleDateString()} · Computed` : 'Date — · No calculation yet'}
        />
      </AgCard>

      <MetricsCard
        items={[
          { label: 'Principal', value: principalVal },
          { label: 'Total interest', value: interestVal },
          { label: 'Total', value: totalVal },
        ]}
      />

      <PillTray
        items={[
          { label: 'Schedule', selected: tab === 'sched', onPress: () => setTab('sched') },
          { label: 'Summary', selected: tab === 'sum', onPress: () => setTab('sum') },
        ]}
      />

      <AgCard title={tab === 'sched' ? 'Repayment schedule' : 'Summary'}>
        {result ? (
          <>
            {resultRows(payload).map(([label, value], i) => (
              <AgRow key={label} first={i === 0} icon="calc" title={label} value={value} />
            ))}
          </>
        ) : (
          <AgRow
            first
            icon="receipt"
            title="Payment"
            sub={`Principal ${NAIRA}0 · Interest ${NAIRA}0 · Balance ${NAIRA}0`}
            value={`${NAIRA}0`}
          />
        )}
      </AgCard>

      <PillTray
        items={[
          { label: 'Save PDF', onPress: () => void exportPdf() },
          { label: 'Share breakdown', onPress: shareBreakdown },
          { label: 'Adjust parameters', onPress: openParams },
        ]}
      />
    </AgScreen>
  );
}
