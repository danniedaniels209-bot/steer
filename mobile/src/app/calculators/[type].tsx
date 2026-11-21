// matches screens-final/S66-Calculator-result.jpg
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Text } from 'react-native';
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
import { color as C, font } from '@/ui';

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
      { name: 'fixed_costs', label: 'Fixed costs (₦)', required: true, keyboardType: 'numeric', placeholder: 'Overhead total' },
      { name: 'price_per_unit', label: 'Price per unit (₦)', required: true, keyboardType: 'numeric', placeholder: 'Unit price' },
      { name: 'variable_cost_per_unit', label: 'Variable cost (₦)', required: true, keyboardType: 'numeric', placeholder: 'Direct unit cost' },
    ],
  },
  rentbuy: {
    title: 'Rent or buy',
    fields: [
      { name: 'monthly_rent', label: 'Monthly rent (₦)', required: true, keyboardType: 'numeric', placeholder: 'Monthly rent' },
      { name: 'home_price', label: 'Purchase price (₦)', required: true, keyboardType: 'numeric', placeholder: 'Property price' },
      { name: 'years', label: 'Years', required: true, keyboardType: 'numeric', placeholder: 'Years to compare' },
    ],
  },
  savings: {
    title: 'Savings target',
    fields: [
      { name: 'target', label: 'Target (₦)', required: true, keyboardType: 'numeric', placeholder: 'Goal amount' },
      { name: 'current', label: 'Saved so far (₦)', keyboardType: 'numeric', placeholder: 'Current savings' },
      { name: 'monthly_contribution', label: 'Monthly deposit (₦)', required: true, keyboardType: 'numeric', placeholder: 'Monthly savings' },
    ],
  },
};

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
          if (key === 'quotation') {
            res = await money.calcQuotation({
              subtotal: Number(vals.subtotal),
              tax_pct: vals.tax_pct ? Number(vals.tax_pct) : undefined,
              discount_pct: vals.discount_pct ? Number(vals.discount_pct) : undefined,
            });
          } else if (key === 'shift') {
            res = await money.calcShiftPay({
              hours: Number(vals.hours),
              hourly_rate: Number(vals.hourly_rate),
            });
          } else if (key === 'split') {
            res = await money.calcSplitBill({
              total: Number(vals.total),
              people: Number(vals.people),
              tip_pct: vals.tip_pct ? Number(vals.tip_pct) : undefined,
            });
          } else if (key === 'breakeven') {
            res = await money.calcBreakEven({
              fixed_costs: Number(vals.fixed_costs),
              price_per_unit: Number(vals.price_per_unit),
              variable_cost_per_unit: Number(vals.variable_cost_per_unit),
            });
          } else if (key === 'rentbuy') {
            res = await money.calcRentVsBuy({
              monthly_rent: Number(vals.monthly_rent),
              home_price: Number(vals.home_price),
              years: Number(vals.years),
            });
          } else if (key === 'savings') {
            res = await money.calcSavingsGoal({
              target: Number(vals.target),
              current: vals.current ? Number(vals.current) : undefined,
              monthly_contribution: Number(vals.monthly_contribution),
            });
          } else {
            res = await money.calcLoan({
              principal: Number(vals.principal),
              annual_rate_pct: Number(vals.annual_rate_pct),
              months: Number(vals.months),
            });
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
          <Text style={{ fontFamily: font.body, fontSize: 13.5, lineHeight: 20, color: C.ink }}>
            {JSON.stringify(payload, null, 2)}
          </Text>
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
