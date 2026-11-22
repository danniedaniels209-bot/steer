// matches screens-final/S24-Sale-POS.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, RefreshControl, Text, View } from 'react-native';
import type { ShopProduct, ShopSale } from '@/api/shop';
import { NumberPad } from '@/features/numpad';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  MetricsCard,
  NAIRA,
  PillTray,
  SearchPill,
  describeDataError,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { GoButton, TipTarget, color as C, font } from '@/ui';
import { checkoutDockState } from '@/shop/checkoutDock';
import { cartFromSale } from '@/shop/repeatSale';

export default function SalePosScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [lastSale, setLastSale] = useState<ShopSale | null>(null);
  const [taxBps, setTaxBps] = useState(0);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [payMethod, setPayMethod] = useState<'cash' | 'card' | 'credit' | 'transfer'>('cash');
  const [customerId, setCustomerId] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [autoPromo, setAutoPromo] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      shop.listProducts().catch(() => []),
      shop.getProfile().catch(() => null),
      shop.listSales().catch(() => []),
    ]).then(([prods, prof, sales]) => {
      if (cancelled) return;
      setProducts(prods);
      if (prof?.tax_rate_bps) setTaxBps(Number(prof.tax_rate_bps));
      setLastSale([...sales].filter((sale) => sale.status === 'completed')
        .sort((a, b) => (b.created_at ?? '').localeCompare(a.created_at ?? ''))[0] ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, [shop]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.barcode || '').toLowerCase().includes(q) ||
        (p.sku || '').toLowerCase().includes(q),
    );
  }, [products, query]);

  const setQty = useCallback((id: string, delta: number) => {
    setCart((prev) => {
      const next = { ...prev };
      const q = Math.max(0, (next[id] ?? 0) + delta);
      if (q === 0) delete next[id];
      else next[id] = q;
      return next;
    });
  }, []);

  const subtotalCents = useMemo(() => {
    let sub = 0;
    for (const [id, qty] of Object.entries(cart)) {
      const p = products.find((x) => x.id === id);
      if (p && qty > 0) sub += Number(p.unit_price_cents ?? 0) * qty;
    }
    return sub;
  }, [cart, products]);

  const taxCents = Math.round((subtotalCents * taxBps) / 10000);
  const totalCents = subtotalCents + taxCents;
  const checkout = checkoutDockState(cart, totalCents);
  const refreshProducts = () => {
    setRefreshing(true);
    void Promise.all([shop.listProducts(), shop.getProfile()]).then(([prods, profile]) => {
      setProducts(prods);
      setTaxBps(Number(profile?.tax_rate_bps ?? 0));
    }).catch((error: unknown) => o.toast(describeDataError(error).message))
      .finally(() => setRefreshing(false));
  };

  const restoreLastSale = () => {
    const previousCart = cartFromSale(lastSale, products);
    const count = Object.keys(previousCart).length;
    if (!count) return o.toast('The last sale has no items available in stock');
    setCart(previousCart);
    o.toast(`${count} ${count === 1 ? 'product' : 'products'} added from the last sale`);
  };

  const editQuantity = (product: ShopProduct, quantity: number) => {
    o.sheet(`${product.name} quantity`, (close) => <QuantityPad initial={quantity} close={close}
      onSave={(next) => setCart((current) => {
        const updated = { ...current };
        if (next > 0) updated[product.id] = next;
        else delete updated[product.id];
        return updated;
      })} />);
  };

  const handleBarcodeSubmit = () => {
    const q = query.trim().toLowerCase();
    if (!q) return;
    const exact = products.find(
      (p) =>
        (p.barcode || '').toLowerCase() === q ||
        (p.sku || '').toLowerCase() === q ||
        (p.name || '').toLowerCase() === q,
    );
    const match = exact ?? (filtered.length === 1 ? filtered[0] : undefined);
    if (match) {
      setQty(match.id, 1);
      setQuery('');
      o.toast(`Added ${match.name}`);
      return;
    }
    if (filtered.length === 0) {
      o.toast('No product with that barcode');
    }
  };

  const buildItems = () =>
    Object.entries(cart)
      .filter(([, q]) => q > 0)
      .map(([product_id, qty]) => ({ product_id, qty }));

  const holdCurrentCart = async () => {
    const items = buildItems();
    if (!items.length) {
      o.toast('Add items to the cart first');
      return;
    }
    try {
      await shop.holdCart({ items, customer_id: customerId || undefined });
      setCart({});
      o.toast('Cart held');
    } catch (e) {
      o.toast(describeDataError(e).message);
    }
  };

  const reviewPayment = () => {
    const items = buildItems();
    if (!items.length) {
      o.toast('Add at least one product to review payment');
      return;
    }
    const totalUnits = items.reduce((a, b) => a + b.qty, 0);
    o.confirm({
      title: 'Record this sale?',
      note: 'Confirm items, payment method and total before completing checkout.',
      lines: [
        ['Items', `${totalUnits} unit(s)`],
        ['Payment method', payMethod],
        ['Total due', formatNairaCents(totalCents)],
      ],
      confirm: 'Complete sale',
      onConfirm: async () => {
        const res = await shop.recordSale({
          items,
          payment_method: payMethod,
          customer_id: customerId || undefined,
          promo_code: promoCode || undefined,
          auto_apply_promos: autoPromo,
        });
        setCart({});
        if (res?.id) {
          router.navigate(`/shop/sale/${encodeURIComponent(res.id)}` as never);
        }
        return 'Sale recorded';
      },
    });
  };

  return (
    <AgScreen
      bg="pos-steel-tray"
      tab="shop"
      backTo="/shop"
      headline={['New sale', 'at the counter.']}
      scroll={false}
      dock={<View style={{ gap: 8 }}>
        <Text style={{ fontFamily: font.bodySemi, fontSize: 14, color: C.ink, textAlign: 'center' }}>{checkout.summary}</Text>
        <GoButton label={checkout.action} onPress={reviewPayment} disabled={checkout.disabled} />
      </View>}
    >
      <FlatList data={filtered} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 18 }}
        keyExtractor={(p) => p.id} initialNumToRender={12} maxToRenderPerBatch={8} windowSize={5}
        removeClippedSubviews={Platform.OS === 'android'} keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshProducts} colors={[C.orange]} tintColor={C.orange} />}
        ListHeaderComponent={<View style={{ gap: 6 }}>
      <AgCard>
        <AgRow first icon="store" title="Register" sub="Shift —" />
      </AgCard>

      <TipTarget
        tip={{
          key: 's24-hold',
          title: 'Pause a basket',
          text: 'Hold this cart and resume it later without losing items.',
        }}
      >
        <PillTray
          items={[
            { label: 'Same as last time', disabled: !(lastSale?.lines?.length || lastSale?.items?.length), onPress: restoreLastSale },
            { label: 'Hold cart', onPress: () => void holdCurrentCart() },
            {
              label: 'More',
              onPress: () =>
                o.sheet('Counter actions', (close) => (
                  <View style={{ gap: 6, marginTop: 10 }}>
                    <AgRow
                      first
                      icon="receipt"
                      title="Sale history"
                      sub="Inspect past receipts"
                      onPress={() => {
                        close();
                        router.navigate('/shop/sales' as never);
                      }}
                    />
                    <AgRow
                      icon="undo"
                      title="Return or refund"
                      sub="Process return or void"
                      onPress={() => {
                        close();
                        router.navigate('/shop/returns' as never);
                      }}
                    />
                    <AgRow
                      icon="cart"
                      title="Held carts"
                      sub="Resume paused sales"
                      onPress={() => {
                        close();
                        router.navigate('/shop/carts' as never);
                      }}
                    />
                  </View>
                )),
            },
          ]}
        />
      </TipTarget>

      <TipTarget
        tip={{
          key: 's24-scan',
          title: 'Add items fast',
          text: 'Scan a barcode or search any product to add to cart.',
        }}
      >
        <SearchPill
          value={query}
          onChangeText={setQuery}
          placeholder="Scan or enter barcode"
          icon="scan"
          onSubmitEditing={handleBarcodeSubmit}
        />
      </TipTarget>

      <AgCard title="Cart">
        {query.trim().length > 0 && filtered.length === 0 ? (
          <AgRow
            first
            icon="box"
            title="No product with that barcode"
            sub={`No match for "${query.trim()}" in stock.`}
            right={
              <Pressable
                onPress={() =>
                  router.navigate(
                    `/shop/product/new?barcode=${encodeURIComponent(query.trim())}` as never,
                  )
                }
                accessibilityRole="button"
                accessibilityLabel="Add product"
                style={{
                  minHeight: 44,
                  paddingHorizontal: 12,
                  borderRadius: 12,
                  justifyContent: 'center',
                  backgroundColor: C.ink,
                }}
              >
                <Text style={{ fontFamily: font.bodySemi, fontSize: 12.5, color: '#fff' }}>
                  Add product
                </Text>
              </Pressable>
            }
          />
        ) : Object.keys(cart).length > 0 ? (
          products.filter((p) => (cart[p.id] ?? 0) > 0).map((p, idx) => {
            const qty = cart[p.id] ?? 0;
            return (
              <AgRow
                key={p.id}
                first={idx === 0}
                icon="box"
                title={p.name}
                sub={`${p.unit || 'Unit'} · Unit ${formatNairaCents(p.unit_price_cents ?? 0)}`}
                right={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Pressable
                      onPress={() => setQty(p.id, -1)}
                      accessibilityRole="button"
                      accessibilityLabel={`Decrease ${p.name}`}
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: 'rgba(255,255,255,0.75)',
                      }}
                    >
                      <Text style={{ fontFamily: font.bodyBold, fontSize: 16, color: C.ink }}>−</Text>
                    </Pressable>
                    <Pressable onPress={() => editQuantity(p, qty)} accessibilityRole="button"
                      accessibilityLabel={`Set quantity for ${p.name}`} style={{ minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
                      <Text style={{ fontFamily: font.bodyBold, fontSize: 15, textAlign: 'center', color: C.ink }}>{qty}</Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setQty(p.id, 1)}
                      accessibilityRole="button"
                      accessibilityLabel={`Increase ${p.name}`}
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 10,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: 'rgba(255,255,255,0.75)',
                      }}
                    >
                      <Text style={{ fontFamily: font.bodyBold, fontSize: 16, color: C.ink }}>+</Text>
                    </Pressable>
                  </View>
                }
              />
            );
          })
        ) : (
          <AgRow
            first
            icon="box"
            title="Item"
            sub={`Variant — · Unit ${NAIRA}0`}
            value="− 0 +"
          />
        )}
        <AgRow
          icon="receipt"
          title="Subtotal"
          sub="Item total"
          value={formatNairaCents(subtotalCents)}
        />
      </AgCard>
      </View>}
        renderItem={({ item: p }) => <AgCard tight style={{ marginTop: 6 }}>
          <AgRow first icon="box" title={p.name}
            sub={`${p.unit || 'Unit'} · Unit ${formatNairaCents(p.unit_price_cents ?? 0)}`}
            right={<Pressable onPress={() => setQty(p.id, 1)} accessibilityRole="button"
              accessibilityLabel={`Add ${p.name} to cart`}
              style={{ minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center',
                borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.75)' }}>
              <Text style={{ fontFamily: font.bodyBold, fontSize: 20, color: C.ink }}>+</Text>
            </Pressable>} />
        </AgCard>}
        ListFooterComponent={<View style={{ gap: 6, paddingTop: 6 }}>

      <PillTray
        title="Customer and discounts"
        items={[
          {
            label: 'Walk-in customer',
            selected: !customerId,
            onPress: () => setCustomerId(''),
          },
          {
            label: 'Assign customer',
            selected: Boolean(customerId),
            onPress: () =>
              o.sheet('Assign customer', (close) => (
                <FormSheetBody
                  fields={[
                    {
                      name: 'customer_id',
                      label: 'Customer ID',
                      required: true,
                      placeholder: 'Enter customer identifier',
                    },
                  ]}
                  submitLabel="Assign"
                  close={close}
                  onSubmit={(vals) => {
                    setCustomerId(vals.customer_id ?? '');
                    o.toast('Customer assigned');
                  }}
                />
              )),
          },
          {
            label: 'Promo code',
            selected: Boolean(promoCode),
            onPress: () =>
              o.sheet('Promo code', (close) => (
                <FormSheetBody
                  fields={[
                    {
                      name: 'code',
                      label: 'Code',
                      required: true,
                      placeholder: 'Enter promotion code',
                    },
                  ]}
                  submitLabel="Apply code"
                  close={close}
                  onSubmit={(vals) => {
                    setPromoCode(vals.code ?? '');
                    o.toast('Promo code ready');
                  }}
                />
              )),
          },
          {
            label: 'Auto-promo',
            selected: autoPromo,
            onPress: () => setAutoPromo((v) => !v),
          },
        ]}
      />

      <MetricsCard
        items={[
          { label: 'Subtotal', value: formatNairaCents(subtotalCents) },
          { label: 'Tax', value: formatNairaCents(taxCents) },
          { label: 'Total due', value: formatNairaCents(totalCents) },
        ]}
      />

      <PillTray
        title="Payment method"
        items={[
          { label: 'Cash', selected: payMethod === 'cash', onPress: () => setPayMethod('cash') },
          { label: 'Card', selected: payMethod === 'card', onPress: () => setPayMethod('card') },
          { label: 'Debtor credit', selected: payMethod === 'credit', onPress: () => setPayMethod('credit') },
          { label: 'Transfer', selected: payMethod === 'transfer', onPress: () => setPayMethod('transfer') },
          { label: 'Split', disabled: true, onPress: () => {} },
        ]}
      />
      </View>}
      />
    </AgScreen>
  );
}

function QuantityPad({ initial, onSave, close }: { initial: number; onSave: (quantity: number) => void; close: () => void }) {
  const [value, setValue] = useState(String(initial));
  return <View style={{ gap: 12 }}>
    <NumberPad kind="quantity" label="Quantity" value={value} onChange={setValue} />
    <GoButton label="Set quantity" onPress={() => {
      const quantity = Number(value);
      if (Number.isFinite(quantity) && quantity >= 0) { onSave(quantity); close(); }
    }} disabled={!value} />
  </View>;
}
