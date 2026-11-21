/* Design kit preview (development): every shared component on one screen, to compare with the prototype.
   Nothing here is data; it shows the parts screens are built from. */
import { useState } from 'react';
import { View } from 'react-native';
import { Card, Chip, Chips, EmptyState, GoButton, Headline, Page, Row, Screen, Skeleton, StTop, Sub, TipTarget, useOverlay } from '@/ui';

export default function KitPreview() {
  const o = useOverlay();
  const [sel, setSel] = useState('all');
  return (
    <Screen bg="horizon-motion-field" nav={false} mistTop
      dock={<GoButton label="Primary action" sub="Black pill, orange knob" onPress={() => o.confirm({ title: 'Send this message?', note: 'This is exactly what will be sent.',
        lines: [['To', 'Recipient'], ['Message', 'The exact text appears here.']], confirm: 'Send', onConfirm: () => 'Confirm sheet works' })} />}>
      <StTop />
      <Page>
        <Headline lines={[['Design', 'k'], ['kit.', 'g']]} />
        <Sub>Every part of the STEER theme, shared by all screens.</Sub>
        <Card>
          <TipTarget tip={{ key: 'kit-chips', title: 'Tips point at real controls', text: 'One short tip per screen, the first time you open it.' }}>
            <Chips>{['all', 'needs', 'done', 'failed'].map((k) => <Chip key={k} label={k === 'all' ? 'All' : k === 'needs' ? 'Needs you' : k === 'done' ? 'Done' : 'Failed'} selected={sel === k} onPress={() => setSel(k)} />)}</Chips>
          </TipTarget>
        </Card>
        <Card title="Rows">
          <Row first icon="todo" title="Row with a link" sub="Second line" onPress={() => o.toast('Toasts never block taps')} />
          <Row icon="wallet" title="Row with a value" value="₦0" />
          <Row icon="grid" title="Opens a sheet" sub="Slides up from the bottom" onPress={() => o.sheet('A sheet', () => <Sub>Sheets hold secondary actions and forms.</Sub>)} />
        </Card>
        <Skeleton />
        <EmptyState icon="check" title="Nothing waiting" text="An honest empty state: one sentence and one action." />
        <View style={{ height: 12 }} />
      </Page>
    </Screen>
  );
}
