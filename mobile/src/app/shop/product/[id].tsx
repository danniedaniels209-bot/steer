// matches screens-final/N30-Product-detail-editor.jpg
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { NumberPad } from '@/features/numpad';
import { GoButton } from '@/ui';
import {
  AgCard,
  AgRow,
  AgScreen,
  FieldsCard,
  MetricsCard,
  NAIRA,
  PillTray,
  describeDataError,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { reportLoadError } from '@/features/loadproblem/LoadProblem';

export default function ProductDetailScreen() {
  const { id, barcode: initialBarcode } = useLocalSearchParams<{ id: string; barcode?: string }>();
  const { shop } = useSteerApis();
  const o = useOverlay();

  const [existingId, setExistingId] = useState<string | null>(null);
  const [initialRetailCents, setInitialRetailCents] = useState<number | null>(null);
  const [initialStockQty, setInitialStockQty] = useState<number | null>(null);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState(initialBarcode ?? '');
  const [catUnit, setCatUnit] = useState('');
  const [costNaira, setCostNaira] = useState<number | null>(null);
  const [retailNaira, setRetailNaira] = useState<number | null>(null);
  const [wholeNaira, setWholeNaira] = useState<number | null>(null);
  const [stock, setStock] = useState('');
  const [reorder, setReorder] = useState('');
  const [statusLabel, setStatusLabel] = useState('Draft');

  useEffect(() => {
    if (!id || id === 'new') return;
    let cancelled = false;
    void shop
      .listProducts()
      .then((list) => {
        if (cancelled) return;
        const p = list.find((x) => String(x.id) === String(id));
        if (!p) return;
        setExistingId(p.id);
        setName(p.name || '');
        setSku(p.sku || '');
        setBarcode(p.barcode || '');
        setCatUnit([p.category, p.unit].filter(Boolean).join(' · '));
        if (p.cost_cents != null) setCostNaira(p.cost_cents / 100);
        if (p.unit_price_cents != null) {
          setRetailNaira(p.unit_price_cents / 100);
          setInitialRetailCents(Number(p.unit_price_cents));
        }
        if (p.pack_price_cents != null) setWholeNaira(p.pack_price_cents / 100);
        const qtyVal = p.stock_qty ?? p.quantity;
        if (qtyVal != null) {
          setStock(String(qtyVal));
          setInitialStockQty(Number(qtyVal));
        }
        if (p.reorder_level != null) setReorder(String(p.reorder_level));
        setStatusLabel(
          Number(p.stock_qty ?? 0) <= Number(p.reorder_level ?? 0) ? 'Low stock' : 'Active',
        );
      })
      .catch(reportLoadError);
    return () => {
      cancelled = true;
    };
  }, [id, shop]);

  const marginText =
    retailNaira && retailNaira > 0 && costNaira != null
      ? `${Math.round(((retailNaira - costNaira) / retailNaira) * 100)}%`
      : '—';

  const askAmount = (title: string, label: string, onSet: (val: number) => void, initial: number | null) => {
    o.sheet(title, (close) => (
      <PricePad label={label} initial={initial} onSave={onSet} close={close} />
    ));
  };

  const handleSave = async () => {
    if (!name.trim()) {
      o.toast('Enter a product name');
      return;
    }
    const parts = catUnit
      .split('·')
      .map((s) => s.trim())
      .filter(Boolean);
    try {
      const nextStock = stock.trim() !== '' ? Number(stock) : undefined;
      await shop.saveProduct({
        product_id: existingId ?? undefined,
        name: name.trim(),
        sku: sku.trim() || undefined,
        barcode: barcode.trim() || undefined,
        category: parts[0] || undefined,
        unit: parts[1] || undefined,
        cost: costNaira ?? undefined,
        unit_price: retailNaira ?? undefined,
        pack_price: wholeNaira ?? undefined,
        initial_stock: !existingId ? nextStock : undefined,
        reorder_level: reorder.trim() !== '' ? Number(reorder) : undefined,
      });
      if (existingId && retailNaira != null) {
        const nextRetailCents = Math.round(retailNaira * 100);
        if (initialRetailCents == null || nextRetailCents !== initialRetailCents) {
          await shop.updateProductPrice(existingId, {
            new_price: retailNaira,
            reason: 'Updated on product details',
          });
        }
      }
      if (existingId && nextStock != null && Number.isFinite(nextStock) && initialStockQty != null) {
        const delta = nextStock - initialStockQty;
        if (delta !== 0) {
          await shop.adjustStock({
            product_id: existingId,
            movement_type: 'adjustment',
            quantity_delta: delta,
            notes: 'Stock level adjusted from product editor',
          });
        }
      }
      o.toast('Product saved');
      router.navigate('/shop/stock' as never);
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const handlePromo = async () => {
    if (!existingId) {
      o.toast('Save the product first to draft a promo card');
      return;
    }
    try {
      const res = await shop.draftProductPromoPost(existingId);
      const copy = String((res as { post_text?: string; caption?: string; message?: string }).post_text
        ?? (res as { caption?: string }).caption
        ?? (res as { message?: string }).message
        ?? '');
      o.toast(copy ? `Promo drafted: ${copy.slice(0, 60)}` : 'Promo card drafted');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  return (
    <AgScreen
      bg="product-studio-plinth"
      tab="shop"
      backTo="/shop/stock"
      headline={['Product', 'details.']}
      ctaLabel="Save product"
      onCtaPress={handleSave}
    >
      <FieldsCard
        title="Product"
        fields={[
          { name: 'name', label: 'Name', placeholder: 'Product', value: name, onChangeText: setName },
          { name: 'sku', label: 'SKU', placeholder: 'Enter code', value: sku, onChangeText: setSku },
          {
            name: 'barcode',
            label: 'Barcode',
            placeholder: 'Scan or enter',
            value: barcode,
            onChangeText: setBarcode,
            rightIcon: 'scan',
          },
          {
            name: 'cat',
            label: 'Category and unit',
            placeholder: 'Select · pcs / kg',
            value: catUnit,
            onChangeText: setCatUnit,
          },
        ]}
      />

      <MetricsCard
        items={[
          {
            label: 'Cost',
            value: costNaira != null ? formatNairaCents(Math.round(costNaira * 100)) : `${NAIRA}0`,
            onPress: () => askAmount('Cost price', 'Cost (₦)', setCostNaira, costNaira),
          },
          {
            label: 'Retail',
            value: retailNaira != null ? formatNairaCents(Math.round(retailNaira * 100)) : `${NAIRA}0`,
            onPress: () => askAmount('Retail price', 'Retail price (₦)', setRetailNaira, retailNaira),
          },
          { label: 'Margin', value: marginText },
          {
            label: 'Wholesale',
            value: wholeNaira != null ? formatNairaCents(Math.round(wholeNaira * 100)) : `${NAIRA}0`,
            onPress: () => askAmount('Wholesale price', 'Pack or wholesale price (₦)', setWholeNaira, wholeNaira),
          },
        ]}
      />

      <FieldsCard
        title="Inventory"
        fields={[
          {
            name: 'stock',
            label: 'Stock',
            placeholder: '0',
            value: stock,
            onChangeText: setStock,
            keyboardType: 'numeric',
          },
          {
            name: 'low',
            label: 'Low-stock alert',
            placeholder: 'Set threshold',
            value: reorder,
            onChangeText: setReorder,
            keyboardType: 'numeric',
          },
        ]}
      />

      <AgCard>
        <AgRow first icon="target" title="Status" sub={statusLabel} />
      </AgCard>

      <PillTray
        title="More"
        items={[
          { label: 'Draft promo card', onPress: () => void handlePromo() },
          { label: 'Print price and barcode label', disabled: true, onPress: () => {} },
        ]}
      />
    </AgScreen>
  );
}

function PricePad({ label, initial, onSave, close }: { label: string; initial: number | null; onSave: (amount: number) => void; close: () => void }) {
  const [value, setValue] = useState(initial == null ? '' : String(initial));
  return <NumberPadWithSave label={label} value={value} onChange={setValue} onSave={() => {
    const amount = Number(value);
    if (value && Number.isFinite(amount) && amount >= 0) { onSave(amount); close(); }
  }} />;
}

function NumberPadWithSave({ label, value, onChange, onSave }: {
  label: string; value: string; onChange: (value: string) => void; onSave: () => void;
}) {
  return <><NumberPad kind="naira" label={label} value={value} onChange={onChange} />
    <GoButton label="Set amount" onPress={onSave} disabled={!value} /></>;
}
