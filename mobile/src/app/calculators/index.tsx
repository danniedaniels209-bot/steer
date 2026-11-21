// matches screens-final/S65-Calculators.jpg
import { router } from 'expo-router';
import { AgCard, AgRow, AgScreen, useOverlay } from '@/lib/ag-ui';

export default function CalculatorsHubScreen() {
  const o = useOverlay();

  return (
    <AgScreen
      bg="corp-fin-desk-edge"
      tab="today"
      backTo="/money"
      headline={['Calculators', 'and decisions.']}
      ctaLabel="Save scenario"
      onCtaPress={() => o.toast('Open a calculator and compute a breakdown to save it')}
    >
      <AgCard title="Commercial">
        <AgRow
          first
          icon="calc"
          title="Quotation and tax"
          sub="Shift pay"
          chev
          onPress={() => router.navigate('/calculators/quotation' as never)}
        />
      </AgCard>

      <AgCard title="Personal">
        <AgRow
          first
          icon="receipt"
          title="Split a bill"
          sub="Loan repayment · Break-even"
          chev
          onPress={() => router.navigate('/calculators/loan' as never)}
        />
        <AgRow
          icon="piggy"
          title="Rent or buy"
          sub="Savings target"
          chev
          onPress={() => router.navigate('/calculators/rentbuy' as never)}
        />
      </AgCard>

      <AgCard title="Decision models">
        <AgRow
          first
          icon="listcheck"
          title="Compare criteria"
          sub="Pros and cons"
          chev
          onPress={() => router.navigate('/tools' as never)}
        />
      </AgCard>

      <AgCard>
        <AgRow
          first
          icon="doc"
          title="Save to documents"
          sub="Calculation scenario"
          onPress={() => o.toast('Open a calculator and compute a breakdown to save it')}
        />
      </AgCard>
    </AgScreen>
  );
}
