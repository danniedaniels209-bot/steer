// matches screens-final/S84-Shop-tools-hub.jpg
import { router } from 'expo-router';
import {
  AgScreen,
  FormSheetBody,
  Grid2Tiles,
  PillTray,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';

export default function ShopToolsScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();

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
          { name: 'closing_cash', label: 'Counted cash (₦)', required: true, keyboardType: 'numeric', placeholder: 'Cash at close' },
        ]}
        submitLabel="Close shift"
        close={close}
        onSubmit={async (vals) => {
          await shop.closeShift(Number(vals.closing_cash));
          o.toast('Shift closed');
        }}
      />
    ));

  const logShopExpense = () =>
    o.sheet('Log shop expense', (close) => (
      <FormSheetBody
        fields={[
          { name: 'merchant', label: 'Paid to', required: true, placeholder: 'Supplier or merchant name' },
          { name: 'category', label: 'Category', required: true, placeholder: 'Expense category' },
          { name: 'amount', label: 'Amount (₦)', required: true, keyboardType: 'numeric', placeholder: 'Amount spent' },
          { name: 'description', label: 'Notes', placeholder: 'Optional receipt description' },
        ]}
        submitLabel="Save expense"
        close={close}
        onSubmit={async (vals) => {
          await shop.logExpense({
            merchant: vals.merchant ?? '',
            category: vals.category ?? '',
            amount: Number(vals.amount),
            description: vals.description || undefined,
          });
          o.toast('Shop expense logged');
        }}
      />
    ));

  return (
    <AgScreen
      bg="shop-home"
      tab="shop"
      backTo="/shop"
      headline={['Shop', 'tools.']}
      ctaLabel="Log shop expense"
      onCtaPress={logShopExpense}
    >
      <Grid2Tiles
        items={[
          { icon: 'boxes', label: 'Batches and expiry', onPress: () => router.navigate('/shop/batches' as never) },
          { icon: 'tasks', label: 'Count my stock', onPress: () => router.navigate('/shop/stocktake' as never) },
          { icon: 'undo', label: 'Returns', onPress: () => router.navigate('/shop/returns' as never) },
          { icon: 'cart', label: 'Held carts', onPress: () => router.navigate('/shop/carts' as never) },
          { icon: 'truck', label: 'Suppliers and orders', onPress: () => router.navigate('/shop/suppliers' as never) },
          { icon: 'bag', label: 'Catalogue orders', onPress: () => router.navigate('/shop/orders' as never) },
          { icon: 'tag', label: 'Price labels', onPress: () => router.navigate('/shop/config' as never) },
          { icon: 'percent', label: 'Promotions', onPress: () => router.navigate('/shop/config' as never) },
        ]}
      />

      <PillTray
        title="Register controls"
        items={[
          { label: 'Open shift', onPress: openShift },
          { label: 'Close shift', onPress: closeShift },
          { label: 'Count cash', disabled: true, onPress: () => {} },
          { label: 'End-of-day report', onPress: () => router.navigate('/shop/reports' as never) },
        ]}
      />
    </AgScreen>
  );
}
