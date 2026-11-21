// matches screens-final/S25-Stock.jpg
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, RefreshControl } from 'react-native';
import type { ShopProduct, StockMovement } from '@/api/shop';
import {
  AgCard,
  AgRow,
  AgScreen,
  FormSheetBody,
  NAIRA,
  PillTray,
  SearchPill,
  formatNairaCents,
  useOverlay,
  useSteerApis,
} from '@/lib/ag-ui';
import { TipTarget } from '@/ui';

export default function StockScreen() {
  const { shop } = useSteerApis();
  const o = useOverlay();
  const [products, setProducts] = useState<ShopProduct[]>([]);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'inv' | 'mov'>('inv');
  const [filter, setFilter] = useState<'cat' | 'all' | 'low' | 'out'>('all');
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

  const filteredProducts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      const qty = Number(p.stock_qty ?? p.quantity ?? 0);
      const low = p.reorder_level != null && qty <= Number(p.reorder_level);
      if (filter === 'low' && !low) return false;
      if (filter === 'out' && qty > 0) return false;
      return !q || (p.name || '').toLowerCase().includes(q) || (p.sku || '').toLowerCase().includes(q);
    });
  }, [products, query, filter]);

  const openStockIn = () => {
    o.sheet('Stock in', (close) => (
      <FormSheetBody
        fields={[
          { name: 'product_id', label: 'Product ID', required: true, placeholder: 'Enter product identifier' },
          { name: 'delta', label: 'Quantity added', required: true, keyboardType: 'numeric', placeholder: 'Enter units received' },
          { name: 'reason', label: 'Notes', placeholder: 'Restock or delivery note' },
        ]}
        submitLabel="Record stock in"
        close={close}
        onSubmit={async (vals) => {
          await shop.adjustStock({
            product_id: vals.product_id ?? '',
            delta: Number(vals.delta),
            reason: vals.reason || undefined,
          });
          o.toast('Stock updated');
          loadAll();
        }}
      />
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
          { label: 'All categories', selected: filter === 'cat', onPress: () => setFilter('cat') },
          { label: 'All', selected: filter === 'all', onPress: () => setFilter('all') },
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
            ListEmptyComponent={<AgRow first icon="box" title="Product" sub="SKU — · Stock 0 · Status —" value={`${NAIRA}0`} />}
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
              title={m.product_name || m.reason || m.kind || 'Movement'}
              sub={m.created_at || 'Recorded'}
              value={String(m.delta ?? m.qty ?? 0)}
            />
          )}
          ListEmptyComponent={
          <AgRow
            first
            icon="history"
            title="No movements"
            sub="Stock in, sales, adjustments and waste."
            chev
          />}
        />
      </AgCard> : null}
    </AgScreen>
  );
}
