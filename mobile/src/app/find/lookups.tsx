// matches screens-final/S64-Look-ups.jpg
import { useState } from 'react';
import { Text, View } from 'react-native';
import type { ShopProduct } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  NAIRA,
  PillTray,
  SearchPill,
  describeDataError,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { color as C, font } from '@/ui';

const TABS = [
  { id: 'prod', label: 'Product' },
  { id: 'hours', label: 'Opening hours' },
  { id: 'cit', label: 'Citations' },
] as const;

const CIT_STYLES = ['APA', 'MLA', 'Harvard'] as const;

export default function LookupsScreen() {
  const { find } = useSteerApis();
  const o = useOverlay();

  const [tab, setTab] = useState<'prod' | 'hours' | 'cit'>('prod');
  const [prodQuery, setProdQuery] = useState('');
  const [doiQuery, setDoiQuery] = useState('');
  const [style, setStyle] = useState<(typeof CIT_STYLES)[number]>('APA');

  const [productName, setProductName] = useState('Product');
  const [productStock, setProductStock] = useState('Stock status —');
  const [productPrice, setProductPrice] = useState(`${NAIRA}0`);
  const [hoursText, setHoursText] = useState('Hours — · Open / Closed — · Phone —');

  const checkHours = async () => {
    try {
      const res = await find.lookupSupportHours();
      setHoursText(typeof res === 'string' ? res : JSON.stringify(res).slice(0, 96));
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const runSearch = async () => {
    if (tab === 'hours') {
      await checkHours();
      return;
    }
    const dq = doiQuery.trim();
    if (tab === 'cit' || dq) {
      if (!dq) {
        o.toast('Enter a DOI or title');
        return;
      }
      try {
        const res = await find.verifyDoi(dq, style.toLowerCase());
        o.sheet(`Citation (${style})`, () => (
          <View style={{ marginTop: 12 }}>
            <Text style={{ fontFamily: font.body, fontSize: 14, color: C.ink }}>
              {JSON.stringify(res, null, 2)}
            </Text>
          </View>
        ));
      } catch (e) {
        o.toast(describeDataError(e).message);
      }
      return;
    }
    const pq = prodQuery.trim();
    if (!pq) {
      o.toast('Enter a product name or barcode');
      return;
    }
    try {
      const raw = await find.lookupProductStock(pq);
      const prod: ShopProduct | null =
        'best_match' in raw
          ? (raw.best_match ?? raw.matches?.[0] ?? null)
          : 'product' in raw
            ? (raw.product ?? null)
            : (raw as ShopProduct);
      if (prod && prod.name) {
        setProductName(prod.name);
        setProductStock(`Stock status: ${prod.stock_qty ?? 0} in stock`);
        setProductPrice(formatNairaCents(prod.unit_price_cents ?? 0));
      } else {
        o.toast('No matching product found');
      }
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="corp-executive-glass"
      backTo="/find"
      headline={['Look up', 'what you need.']}
      ctaLabel="Search"
      onCtaPress={runSearch}
    >
      <PillTray
        items={TABS.map((t) => ({
          label: t.label,
          selected: tab === t.id,
          onPress: () => setTab(t.id),
        }))}
      />

      <SearchPill
        icon="scan"
        value={prodQuery}
        onChangeText={setProdQuery}
        placeholder="Scan barcode or search product"
        onSubmitEditing={() => void runSearch()}
      />

      <AgCard title="Product availability">
        <AgRow first icon="box" title={productName} sub={productStock} value={productPrice} />
      </AgCard>

      <AgCard title="Opening hours">
        <AgRow first icon="pin" title="Place" sub={hoursText} chev onPress={() => void checkHours()} />
      </AgCard>

      <SearchPill
        icon="search"
        value={doiQuery}
        onChangeText={setDoiQuery}
        placeholder="Search DOI or title"
        onSubmitEditing={() => void runSearch()}
      />

      <PillTray
        title="Citation style"
        items={CIT_STYLES.map((s) => ({
          label: s,
          selected: style === s,
          onPress: () => setStyle(s),
        }))}
      />
    </AgScreen>
  );
}
