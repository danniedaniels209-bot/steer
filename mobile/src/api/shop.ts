import {
  ApiError,
  AuthenticationRequired,
  NetworkUnavailable,
  SessionChanged,
  type ApiClient,
} from './client';
import type { JsonObject } from './types';

export const NAIRA = '\u20A6';

export type DataErrorKind = 'offline' | 'not_found' | 'auth' | 'confirmation_required' | 'failed';

export interface HonestDataError {
  kind: DataErrorKind;
  message: string;
  status?: number;
}

/** Classifies API and transport failures into honest user-facing states without inventing data. */
export function describeDataError(error: unknown): HonestDataError {
  if (error instanceof NetworkUnavailable) {
    return { kind: 'offline', message: error.message };
  }
  if (error instanceof AuthenticationRequired || error instanceof SessionChanged) {
    return { kind: 'auth', message: error.message };
  }
  if (error instanceof ApiError) {
    if (error.status === 404 || error.code === 'not_found') {
      return { kind: 'not_found', message: 'Record not found', status: 404 };
    }
    if (error.needsConfirmation || error.status === 428) {
      return {
        kind: 'confirmation_required',
        message: 'Confirm this action before STEER executes it.',
        status: error.status,
      };
    }
    return { kind: 'failed', message: error.message, status: error.status };
  }
  return {
    kind: 'failed',
    message: error instanceof Error ? error.message : 'Could not complete this request',
  };
}

/** Formats kobo/cents into Naira (₦, U+20A6). Never uses $. */
export function formatNairaCents(cents: number | null | undefined): string {
  if (cents == null || Number.isNaN(Number(cents))) return `${NAIRA}0`;
  const major = Math.round(Number(cents) / 100);
  const abs = Math.abs(major).toLocaleString('en-NG');
  return `${major < 0 ? `-${NAIRA}` : NAIRA}${abs}`;
}

/** Formats a major Naira amount into ₦ with Nigerian grouping. */
export function formatNairaMajor(major: number | null | undefined): string {
  if (major == null || Number.isNaN(Number(major))) return `${NAIRA}0`;
  const rounded = Math.round(Number(major));
  return `${rounded < 0 ? `-${NAIRA}` : NAIRA}${Math.abs(rounded).toLocaleString('en-NG')}`;
}

export interface ShopTodaySummary {
  shop_name?: string;
  active_shift?: { id: string; opened_at?: string; opening_cash_cents?: number } | null;
  revenue_cents?: number;
  sales_count?: number;
  low_stock_count?: number;
  out_of_stock_count?: number;
}

export interface ShopProduct {
  id: string;
  name: string;
  sku?: string | null;
  barcode?: string | null;
  category?: string | null;
  unit?: string | null;
  cost_cents?: number | null;
  unit_price_cents?: number | null;
  pack_price_cents?: number | null;
  stock_qty?: number | null;
  quantity?: number | null;
  reorder_level?: number | null;
}

export interface ShopProductInput {
  product_id?: string;
  name: string;
  sku?: string;
  barcode?: string;
  category?: string;
  unit?: string;
  cost?: number;
  unit_price?: number;
  pack_price?: number;
  initial_stock?: number;
  reorder_level?: number;
}

export interface StockAdjustmentInput {
  product_id: string;
  delta: number;
  reason?: string;
}

export interface StockMovement {
  id?: string;
  product_id?: string;
  product_name?: string;
  delta?: number;
  qty?: number;
  reason?: string;
  kind?: string;
  created_at?: string;
}

export interface SaleLineInput {
  product_id: string;
  qty: number;
}

export interface RecordSaleInput {
  items: SaleLineInput[];
  payment_method: 'cash' | 'card' | 'credit' | 'transfer';
  customer_id?: string;
  promo_code?: string;
  auto_apply_promos?: boolean;
}

export interface ShopSaleItem {
  product_id?: string;
  name?: string;
  product_name?: string;
  qty: number;
  unit_price_cents?: number;
  discount_cents?: number;
  line_total_cents?: number;
}

export interface ShopSale {
  id: string;
  sale_number?: string;
  payment_method?: string;
  subtotal_cents?: number;
  tax_cents?: number;
  total_cents?: number;
  cashier_name?: string;
  status?: string;
  items?: ShopSaleItem[];
  created_at?: string;
}

export interface HeldCart {
  id: string;
  customer_id?: string | null;
  customer_name?: string | null;
  items?: ShopSaleItem[];
  total_cents?: number;
  created_at?: string;
}

export interface ShopBatch {
  id: string;
  product_id: string;
  product_name?: string;
  qty: number;
  batch_code?: string | null;
  expires_at?: string | null;
}

export interface ShopBatchInput {
  product_id: string;
  qty: number;
  batch_code?: string;
  expires_at?: string;
}

export interface StocktakeCountInput {
  product_id: string;
  counted_qty: number;
}

export interface ShopStocktake {
  id: string;
  created_at?: string;
  counts?: StocktakeCountInput[];
  net_shrinkage_cents?: number;
}

export interface ShopSupplier {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  lead_time_days?: number | null;
}

export interface ShopSupplierInput {
  name: string;
  phone?: string;
  email?: string;
  lead_time_days?: number;
}

export interface PurchaseOrder {
  id: string;
  po_number?: string;
  supplier_id: string;
  status?: string;
  total_cents?: number;
  items?: { product_id: string; qty: number }[];
  notes?: string | null;
}

export interface PurchaseOrderInput {
  supplier_id: string;
  items: { product_id: string; qty: number }[];
  notes?: string;
}

export interface ShopDebtor {
  id: string;
  name: string;
  phone?: string | null;
  email?: string | null;
  balance_cents?: number;
  owed_cents?: number;
  days_overdue?: number;
  over_limit?: boolean;
}

export interface ShopCustomerInput {
  name: string;
  phone?: string;
  email?: string;
}

export interface CustomerRepaymentInput {
  amount: number;
  payment_method?: 'cash' | 'transfer' | 'card';
}

export interface ShopReportSummary {
  gross_revenue_cents?: number;
  revenue_cents?: number;
  cogs_cents?: number;
  gross_profit_cents?: number;
  net_profit_cents?: number;
  gross_margin_pct?: number;
  inventory_cost_cents?: number;
  inventory_retail_cents?: number;
}

export interface CatalogOrder {
  id: string;
  order_number?: string;
  customer_name?: string;
  status?: string;
  total_cents?: number;
  items?: ShopSaleItem[];
  created_at?: string;
}

export interface ShopReturn {
  id: string;
  sale_id: string;
  amount_cents?: number;
  restock?: boolean;
  payment_method?: string;
  created_at?: string;
}

export interface ShopProfile {
  shop_name?: string;
  currency?: string;
  tax_rate_bps?: number;
}

export interface ShopPromotionInput {
  name: string;
  discount_pct: number;
}

export interface ShopExpenseInput {
  category: string;
  amount: number;
  description?: string;
}

/** Data layer for Area 1: Shop (15 screens: S23, S24, N30, S25, S85, S86, N33, S26, S90, S88, S89, S87, N31, N32, S84). */
export class ShopApi {
  constructor(private readonly api: ApiClient) {}

  today(): Promise<ShopTodaySummary> {
    return this.api.request('/v1/shop/today');
  }

  async listProducts(): Promise<ShopProduct[]> {
    const res = await this.api.request<{ products?: ShopProduct[] } | ShopProduct[]>('/v1/shop/products');
    return Array.isArray(res) ? res : (res.products ?? []);
  }

  lookupProduct(query: string): Promise<ShopProduct | { product?: ShopProduct | null }> {
    return this.api.request(`/v1/shop/products/lookup?q=${encodeURIComponent(query.trim())}`);
  }

  saveProduct(input: ShopProductInput): Promise<ShopProduct> {
    return this.api.request('/v1/shop/products', { method: 'POST', body: input });
  }

  updateProductPrice(productId: string, body: { unit_price?: number; cost?: number; pack_price?: number }): Promise<ShopProduct> {
    return this.api.request(`/v1/shop/products/${encodeURIComponent(productId)}/price`, { method: 'POST', body });
  }

  adjustStock(input: StockAdjustmentInput): Promise<JsonObject> {
    return this.api.request('/v1/shop/products/stock', { method: 'POST', body: input });
  }

  async listStockMovements(): Promise<StockMovement[]> {
    const res = await this.api.request<{ movements?: StockMovement[] } | StockMovement[]>('/v1/shop/stock-movements');
    return Array.isArray(res) ? res : (res.movements ?? []);
  }

  draftProductPromoPost(productId: string): Promise<JsonObject> {
    return this.api.request(`/v1/shop/products/${encodeURIComponent(productId)}/post`, { method: 'POST', body: {} });
  }

  exportProductsCsv(): Promise<JsonObject | string> {
    return this.api.request('/v1/shop/products/export-csv');
  }

  recordSale(input: RecordSaleInput): Promise<ShopSale> {
    return this.api.request('/v1/shop/sales', { method: 'POST', body: input });
  }

  async listSales(): Promise<ShopSale[]> {
    const res = await this.api.request<{ sales?: ShopSale[] } | ShopSale[]>('/v1/shop/sales');
    return Array.isArray(res) ? res : (res.sales ?? []);
  }

  getSale(saleId: string): Promise<ShopSale> {
    return this.api.request(`/v1/shop/sales/${encodeURIComponent(saleId)}`);
  }

  getSaleReceipt(saleId: string): Promise<JsonObject> {
    return this.api.request(`/v1/shop/sales/${encodeURIComponent(saleId)}/receipt`);
  }

  refundSale(saleId: string, body: { restock?: boolean; payment_method?: string } = {}): Promise<JsonObject> {
    return this.api.request(`/v1/shop/sales/${encodeURIComponent(saleId)}/refund`, { method: 'POST', body });
  }

  voidSale(saleId: string, body: { reason?: string } = {}): Promise<JsonObject> {
    return this.api.request(`/v1/shop/sales/${encodeURIComponent(saleId)}/void`, { method: 'POST', body });
  }

  exportSalesCsv(): Promise<JsonObject | string> {
    return this.api.request('/v1/shop/sales/export-csv');
  }

  async listReturns(): Promise<ShopReturn[]> {
    const res = await this.api.request<{ returns?: ShopReturn[] } | ShopReturn[]>('/v1/shop/returns');
    return Array.isArray(res) ? res : (res.returns ?? []);
  }

  async listCarts(): Promise<HeldCart[]> {
    const res = await this.api.request<{ carts?: HeldCart[] } | HeldCart[]>('/v1/shop/carts');
    return Array.isArray(res) ? res : (res.carts ?? []);
  }

  holdCart(input: { items: SaleLineInput[]; customer_id?: string }): Promise<HeldCart> {
    return this.api.request('/v1/shop/carts/hold', { method: 'POST', body: input });
  }

  resumeCart(cartId: string): Promise<HeldCart> {
    return this.api.request(`/v1/shop/carts/${encodeURIComponent(cartId)}/resume`, { method: 'POST' });
  }

  cancelCart(cartId: string): Promise<JsonObject> {
    return this.api.request(`/v1/shop/carts/${encodeURIComponent(cartId)}/cancel`, { method: 'POST' });
  }

  async listBatches(): Promise<ShopBatch[]> {
    const res = await this.api.request<{ batches?: ShopBatch[] } | ShopBatch[]>('/v1/shop/batches');
    return Array.isArray(res) ? res : (res.batches ?? []);
  }

  createBatch(input: ShopBatchInput): Promise<ShopBatch> {
    return this.api.request('/v1/shop/batches', { method: 'POST', body: input });
  }

  async listStocktakes(): Promise<ShopStocktake[]> {
    const res = await this.api.request<{ stocktakes?: ShopStocktake[] } | ShopStocktake[]>('/v1/shop/stocktakes');
    return Array.isArray(res) ? res : (res.stocktakes ?? []);
  }

  postStocktake(counts: StocktakeCountInput[]): Promise<ShopStocktake> {
    return this.api.request('/v1/shop/stocktakes', { method: 'POST', body: { counts } });
  }

  async listSuppliers(): Promise<ShopSupplier[]> {
    const res = await this.api.request<{ suppliers?: ShopSupplier[] } | ShopSupplier[]>('/v1/shop/suppliers');
    return Array.isArray(res) ? res : (res.suppliers ?? []);
  }

  createSupplier(input: ShopSupplierInput): Promise<ShopSupplier> {
    return this.api.request('/v1/shop/suppliers', { method: 'POST', body: input });
  }

  async listPurchaseOrders(): Promise<PurchaseOrder[]> {
    const res = await this.api.request<{ purchase_orders?: PurchaseOrder[] } | PurchaseOrder[]>('/v1/shop/purchase-orders');
    return Array.isArray(res) ? res : (res.purchase_orders ?? []);
  }

  createPurchaseOrder(input: PurchaseOrderInput): Promise<PurchaseOrder> {
    return this.api.request('/v1/shop/purchase-orders', { method: 'POST', body: input });
  }

  submitPurchaseOrder(poId: string): Promise<PurchaseOrder> {
    return this.api.request(`/v1/shop/purchase-orders/${encodeURIComponent(poId)}/submit`, { method: 'POST' });
  }

  suggestReorder(): Promise<JsonObject> {
    return this.api.request('/v1/shop/purchase-orders/suggest-reorder', { method: 'POST', body: {} });
  }

  async listDebtors(): Promise<ShopDebtor[]> {
    const res = await this.api.request<{ debtors?: ShopDebtor[] } | ShopDebtor[]>('/v1/shop/debtors');
    return Array.isArray(res) ? res : (res.debtors ?? []);
  }

  async listCustomers(): Promise<ShopDebtor[]> {
    const res = await this.api.request<{ customers?: ShopDebtor[] } | ShopDebtor[]>('/v1/shop/customers');
    return Array.isArray(res) ? res : (res.customers ?? []);
  }

  createCustomer(input: ShopCustomerInput): Promise<ShopDebtor> {
    return this.api.request('/v1/shop/customers', { method: 'POST', body: input });
  }

  recordCustomerPayment(customerId: string, input: CustomerRepaymentInput): Promise<JsonObject> {
    return this.api.request(`/v1/shop/customers/${encodeURIComponent(customerId)}/pay`, { method: 'POST', body: input });
  }

  draftShopMessage(input: { customer_id?: string; cart_id?: string; order_id?: string; message?: string }): Promise<JsonObject> {
    return this.api.request('/v1/shop/messages/draft', { method: 'POST', body: input });
  }

  reports(period = 'today'): Promise<ShopReportSummary> {
    return this.api.request(`/v1/shop/reports?period=${encodeURIComponent(period)}`);
  }

  async productReports(period = 'today'): Promise<{ product_id?: string; name?: string; qty_sold?: number; revenue_cents?: number }[]> {
    const res = await this.api.request<{ products?: { product_id?: string; name?: string; qty_sold?: number; revenue_cents?: number }[] }>(
      `/v1/shop/reports/products?period=${encodeURIComponent(period)}`,
    );
    return res.products ?? [];
  }

  async listCatalogOrders(): Promise<CatalogOrder[]> {
    const res = await this.api.request<{ orders?: CatalogOrder[] } | CatalogOrder[]>('/v1/shop/catalog-orders');
    return Array.isArray(res) ? res : (res.orders ?? []);
  }

  fulfillCatalogOrder(orderId: string): Promise<CatalogOrder> {
    return this.api.request(`/v1/shop/catalog-orders/${encodeURIComponent(orderId)}/fulfill`, { method: 'POST' });
  }

  cancelCatalogOrder(orderId: string): Promise<CatalogOrder> {
    return this.api.request(`/v1/shop/catalog-orders/${encodeURIComponent(orderId)}/cancel`, { method: 'POST' });
  }

  getProfile(): Promise<ShopProfile> {
    return this.api.request('/v1/shop/profile');
  }

  updateProfile(input: ShopProfile): Promise<ShopProfile> {
    return this.api.request('/v1/shop/profile', { method: 'PUT', body: { currency: 'NGN', ...input } });
  }

  openShift(opening_cash: number): Promise<JsonObject> {
    return this.api.request('/v1/shop/shifts/open', { method: 'POST', body: { opening_cash } });
  }

  closeShift(closing_cash: number): Promise<JsonObject> {
    return this.api.request('/v1/shop/shifts/close', { method: 'POST', body: { closing_cash } });
  }

  async listPromotions(): Promise<JsonObject[]> {
    const res = await this.api.request<{ promotions?: JsonObject[] } | JsonObject[]>('/v1/shop/promotions');
    return Array.isArray(res) ? res : (res.promotions ?? []);
  }

  createPromotion(input: ShopPromotionInput): Promise<JsonObject> {
    return this.api.request('/v1/shop/promotions', { method: 'POST', body: input });
  }

  listShelfLabels(): Promise<JsonObject> {
    return this.api.request('/v1/shop/labels');
  }

  logExpense(input: ShopExpenseInput): Promise<JsonObject> {
    return this.api.request('/v1/shop/expenses', { method: 'POST', body: input });
  }
}
