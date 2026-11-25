// matches screens-final/S25-Stock.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, RefreshControl, Text, TextInput, View } from 'react-native';
import type { ShopProduct, StockMovement } from '@/api/shop';
import { NumberPad } from '@/features/numpad';
import {
  AgCard,
  AgRow,
  AgScreen,
  NAIRA,
  PillTray,
  SearchPill,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { GoButton, SmallButton, TipTarget, color as C, font } from '@/ui';
import { friendlyValue } from '@/ui/DatePick';

export default function StockScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'inv' | 'mov'>('inv');
  const [filter, setFilter] = useState<'cat' | 'all' | 'low' | 'out'>('all');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const loadAll = useCallback(() => Promise.all([
      shop.listProducts().catch(() => []),
      shop.listStockMovements().catch(() => []),
    ]).then(([p, m]) => {
    setProducts(p);
    setMovements(m);
  }), [shop]);
  const refresh = () => { setRefreshing(true); void loadAll().finally(() => setRefreshing(false)); };

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const categories = useMemo(
    () => Array.from(new Set(products.map((p) => (p.category || '').trim()).filter(Boolean))),
    [products],
  );

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      const qty = Number(p.stock_qty ?? p.quantity ?? 0);
      const low = p.reorder_level != null && qty <= Number(p.reorder_level);
      if (filter === 'low' && !low) return false;
      if (filter === 'out' && qty > 0) return false;
      if (filter === 'cat' && selectedCategory && (p.category || '').trim() !== selectedCategory) return false;
      return !q || (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q) || (p.barcode || '').toLowerCase().includes(q);
    });
  }, [products, query, filter, selectedCategory]);

  const openCategoryPicker = () => {
    if (!categories.length) {
      setSelectedCategory(null);
      setFilter('all');
      o.toast('No categories set on products yet');
      return;
    }
    o.sheet('Filter by category', (close) => (
      <View style={{ gap: 8, marginTop: 12 }}>
        <Pressable
          onPress={() => { setSelectedCategory(null); setFilter('all'); close(); }}
          accessibilityRole="button"
          style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 12, backgroundColor: '#fff' }}
        >
          <Text style={{ fontFamily: font.bodySemi, color: C.ink }}>All categories</Text>
        </Pressable>
        {categories.map((cat) => (
          <Pressable
            key={cat}
            onPress={() => { setSelectedCategory(cat); setFilter('cat'); close(); }}
            accessibilityRole="button"
            style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 12, backgroundColor: selectedCategory === cat ? 'rgba(255,91,18,0.15)' : '#fff' }}
          >
            <Text style={{ fontFamily: font.bodySemi, color: C.ink }}>{cat}</Text>
          </Pressable>
        ))}
      </View>
    ));
  };

  const openStockIn = () => {
    o.sheet('Stock in', (close) => (
      <StockInForm products={products} close={close} onSubmit={(product, quantity, reason) => {
        close();
        o.confirm({ title: 'Add this stock?', lines: [
          ['Product', product.name], ['Quantity added', String(quantity)], ['Note', reason || 'None'],
        ], confirm: 'Add stock', onConfirm: async () => {
          await shop.adjustStock({
            product_id: product.id,
            movement_type: 'purchase',
            quantity_delta: quantity,
            notes: reason || undefined,
          });
          void loadAll();
          return 'Stock updated';
        } });
      }} />
    ));
  };

  return (
    <AgScreen
      bg="corp-warehouse-aisle"
      tab="shop"
      backTo="/shop"
      headline={['Stock', 'and movements.']}
      ctaLabel="Add product"
      onCtaPress={() => router.navigate('/shop/product/new' as never)}
      scroll={false}
    >
      <TipTarget
        tip={{
          key: 's25-search',
          title: 'Find any item',
          text: 'Search products by name, SKU or barcode right here.',
        }}
      >
        <SearchPill value={query} onChangeText={setQuery} placeholder="Search products" icon="search" />
      </TipTarget>

      <PillTray
        items={[
          { label: 'Inventory', selected: tab === 'inv', onPress: () => setTab('inv') },
          { label: 'Movement log', selected: tab === 'mov', onPress: () => setTab('mov') },
        ]}
      />

      <PillTray
        title="Filters"
        items={[
          { label: selectedCategory ?? 'All categories', selected: filter === 'cat', onPress: openCategoryPicker },
          { label: 'All', selected: filter === 'all', onPress: () => { setSelectedCategory(null); setFilter('all'); } },
          { label: 'Low', selected: filter === 'low', onPress: () => setFilter('low') },
          { label: 'Out', selected: filter === 'out', onPress: () => setFilter('out') },
        ]}
      />

      <TipTarget
        tip={{
          key: 's25-stockin',
          title: 'Record deliveries',
          text: 'Log incoming stock quantities and update inventory counts.',
        }}
      >
        <PillTray
          items={[
            { label: 'Stock in', onPress: openStockIn },
            { label: 'Scan barcode', disabled: true, onPress: () => {} },
          ]}
        />
      </TipTarget>

      {tab === 'inv' ? (
        <AgCard title="Inventory" style={{ flex: 1 }}>
          <FlatList data={filteredProducts} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }}
            keyExtractor={(p) => p.id} initialNumToRender={12} maxToRenderPerBatch={8} windowSize={5}
            removeClippedSubviews={Platform.OS === 'android'} keyboardShouldPersistTaps="handled"
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
            ListEmptyComponent={
              <AgRow
                first
                icon="box"
                title="No products yet"
                sub={`Add your first product, like 'Rice 50kg - ${NAIRA}75,000'.`}
                right={<SmallButton label="Add product" tone="dark" onPress={() => router.navigate('/shop/product/new' as never)} />}
                onPress={() => router.navigate('/shop/product/new' as never)}
              />
            }
            renderItem={({ item: p, index: idx }) => {
              const qty = Number(p.stock_qty ?? p.quantity ?? 0);
              const st =
                qty <= 0
                  ? 'Out'
                  : p.reorder_level != null && qty <= Number(p.reorder_level)
                    ? 'Low'
                    : 'In stock';
              return (
                <AgRow
                  key={p.id}
                  first={idx === 0}
                  icon="box"
                  title={p.name}
                  sub={`SKU ${p.sku || '—'} · Stock ${qty} · Status ${st}`}
                  value={formatNairaCents(p.unit_price_cents ?? 0)}
                  onPress={() => router.navigate(`/shop/product/${encodeURIComponent(p.id)}` as never)}
                />
              );
            }} />
        </AgCard>
      ) : null}

      {tab === 'mov' ? <AgCard title="Movement log" style={{ flex: 1 }}>
        <FlatList data={movements} style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 16 }}
          keyExtractor={(m, idx) => m.id ?? String(idx)} initialNumToRender={12} maxToRenderPerBatch={8} windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'} keyboardShouldPersistTaps="handled"
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
          renderItem={({ item: m, index: idx }) => (
            <AgRow
              first={idx === 0}
              icon="history"
              title={m.product_name || m.notes || m.movement_type || m.reason || m.kind || 'Movement'}
              sub={[m.movement_type, m.notes, friendlyValue(m.created_at, true) || 'Recorded'].filter(Boolean).join(' · ')}
              value={String(m.qty_delta ?? m.delta ?? m.qty ?? 0)}
            />
          )}
          ListEmptyComponent={
          <AgRow
            first
            icon="history"
            title="No movements"
            sub="Stock in, sales, adjustments and waste."
          />}
        />
      </AgCard> : null}
    </AgScreen>
  );
}

function StockInForm({ products, close, onSubmit }: {
  products: ShopProduct[]; close: () => void;
  onSubmit: (product: ShopProduct, quantity: number, reason: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [product, setProduct] = useState<ShopProduct | null>(null);
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const matches = products.filter((item) => !search || `${item.name} ${item.sku ?? ''}`.toLowerCase().includes(search.toLowerCase())).slice(0, 8);
  return <View style={{ gap: 12 }}>
    <TextInput value={search} onChangeText={(text) => { setSearch(text); setProduct(null); }} placeholder="Find a product" accessibilityLabel="Find a product"
      style={{ minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#fff', color: C.ink, fontFamily: font.body }} />
    <View style={{ gap: 4 }}>
      {matches.map((item) => <Pressable key={item.id} onPress={() => setProduct(item)} accessibilityRole="button"
        accessibilityState={{ selected: product?.id === item.id }} style={{ minHeight: 48, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 12,
          backgroundColor: product?.id === item.id ? 'rgba(255,91,18,0.15)' : 'rgba(255,255,255,0.75)' }}>
        <Text style={{ fontFamily: font.bodySemi, color: C.ink }}>{item.name}</Text>
      </Pressable>)}
      {!matches.length ? <Text style={{ fontFamily: font.body, color: C.ink2 }}>No matching products</Text> : null}
    </View>
    <NumberPad kind="quantity" label="Units received" value={quantity} onChange={setQuantity} />
    <TextInput value={reason} onChangeText={setReason} placeholder="Note (optional)" accessibilityLabel="Stock note"
      style={{ minHeight: 48, paddingHorizontal: 14, borderRadius: 14, backgroundColor: '#fff', color: C.ink, fontFamily: font.body }} />
    <GoButton label="Review stock in" disabled={!product || !Number.isFinite(Number(quantity)) || Number(quantity) <= 0}
      onPress={() => { if (product) onSubmit(product, Number(quantity), reason.trim()); }} />
    <Pressable onPress={close} accessibilityRole="button" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: font.bodySemi, color: C.ink }}>Cancel</Text>
    </Pressable>
  </View>;
}
