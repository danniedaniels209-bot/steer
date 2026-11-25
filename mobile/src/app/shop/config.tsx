// matches screens-final/N32-Shop-configuration.jpg
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  FormSheetBody,
  NAIRA,
  PillTray,
  describeDataError,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { EmptyState, color as C, font } from '@/ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

export default function ShopConfigScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [tab, setTab] = useState<'profile' | 'shifts' | 'promos' | 'labels' | 'catalog'>('profile');
  const [shopName, setShopName] = useState('');
  const [currency, setCurrency] = useState('');
  const [taxRate, setTaxRate] = useState('');

  useEffect(() => {
    void shop
      .getProfile()
      .then((p) => {
        if (p.shop_name && p.shop_name !== 'My Shop') setShopName(p.shop_name);
        if (p.currency) setCurrency(p.currency);
        if (p.tax_rate_bps != null) setTaxRate(String(p.tax_rate_bps / 100));
      })
      .catch(reportLoadError);
  }, [shop]);

  const openShift = () =>
    o.sheet('Open register shift', (close) => (
      <FormSheetBody
        fields={[
          { name: 'opening_cash', label: 'Opening cash float (₦)', required: true, keyboardType: 'numeric', placeholder: 'Cash in drawer' },
        ]}
        submitLabel="Open shift"
        close={close}
        onSubmit={async (vals) => {
          await shop.openShift(Number(vals.opening_cash));
          o.toast('Shift opened');
        }}
      />
    ));

  const closeShift = () =>
    o.sheet('Close register shift', (close) => (
      <FormSheetBody
        fields={[
          { name: 'closing_cash', label: 'Counted cash (₦)', required: true, keyboardType: 'numeric', placeholder: 'Cash counted at close' },
        ]}
        submitLabel="Close shift"
        close={close}
        onSubmit={async (vals) => {
          await shop.closeShift(Number(vals.closing_cash));
          o.toast('Shift closed');
        }}
      />
    ));

  const saveSettings = async () => {
    try {
      await shop.updateProfile({
        shop_name: shopName.trim() || undefined,
        currency: currency.trim().toUpperCase() || 'NGN',
        tax_rate_bps: taxRate.trim() !== '' ? Math.round(Number(taxRate) * 100) : undefined,
      });
      o.toast('Shop settings saved');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="shop-home"
      tab="shop"
      backTo="/shop"
      headline={['Shop', 'settings.']}
      ctaLabel="Save shop settings"
      onCtaPress={saveSettings}
    >
      <PillTray
        items={[
          { label: 'Profile', selected: tab === 'profile', onPress: () => setTab('profile') },
          { label: 'Shifts', selected: tab === 'shifts', onPress: () => setTab('shifts') },
          { label: 'Promotions', selected: tab === 'promos', onPress: () => setTab('promos') },
          { label: 'Labels', selected: tab === 'labels', onPress: () => setTab('labels') },
          { label: 'Catalog', selected: tab === 'catalog', onPress: () => setTab('catalog') },
        ]}
      />

      <FieldsCard
        title="Store profile"
        fields={[
          { name: 'shop_name', label: 'Shop name', placeholder: 'Your shop', value: shopName, onChangeText: setShopName },
          { name: 'currency', label: 'Currency', placeholder: `Naira (${NAIRA})`, value: currency, onChangeText: setCurrency },
          { name: 'tax', label: 'Tax rate', placeholder: 'Set rate', value: taxRate, onChangeText: setTaxRate, keyboardType: 'numeric' },
        ]}
      />

      <PillTray
        title="Register"
        items={[
          { label: 'Open shift', onPress: openShift },
          { label: 'Close shift', onPress: closeShift },
          { label: 'Opening cash float', onPress: openShift },
          { label: 'Z-report', onPress: () => router.navigate('/shop/reports' as never) },
        ]}
      />

      <AgCard title="Commercial controls">
        <AgRow
          first
          icon="tag"
          title="Promotions"
          sub="Manage discounts and offers"
          chev
          onPress={async () => {
            const list = await shop.listPromotions().catch(() => []);
            o.sheet('Promotions', () =>
              list.length > 0 ? (
                <View style={{ marginTop: 12 }}>
                  <Text style={{ fontFamily: font.body, fontSize: 14, color: C.ink }}>
                    {JSON.stringify(list, null, 2)}
                  </Text>
                </View>
              ) : (
                <EmptyState
                  icon="spark"
                  title="No active promotions"
                  text="Create discounts and clearance offers from Batches or Tools."
                />
              ),
            );
          }}
        />
        <AgRow
          icon="printer"
          title="Shelf labels"
          sub="Choose category or price changes"
          chev
          onPress={async () => {
            const labels = await shop.listShelfLabels().catch(() => null);
            o.sheet('Shelf labels', () =>
              labels ? (
                <View style={{ marginTop: 12 }}>
                  <Text style={{ fontFamily: font.body, fontSize: 14, color: C.ink }}>
                    {JSON.stringify(labels, null, 2)}
                  </Text>
                </View>
              ) : (
                <EmptyState
                  icon="doc"
                  title="No labels queued"
                  text="Add products first to generate price and barcode labels."
                />
              ),
            );
          }}
        />
      </AgCard>

      <PillTray
        items={[
          { label: 'Import products CSV', disabled: true, onPress: () => {} },
          {
            label: 'Export catalog CSV',
            onPress: async () => {
              try {
                await shop.exportProductsCsv();
                o.toast('Catalog CSV ready');
              } catch (e) {
                o.toast(describeDataError(e).message);
              }
            },
          },
        ]}
      />
    </AgScreen>
  );
}
