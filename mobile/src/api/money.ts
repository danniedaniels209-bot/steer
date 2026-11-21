import { NetworkUnavailable, type ApiClient } from './client';
import type { OfflineStore } from '../offline/store';
import type { GeneratedFile, JsonObject } from './types';

export interface OfflineContext {
  store: OfflineStore;
  scope: string | null;
}

export interface FinanceReport {
  year?: number;
  month?: number;
  income_cents?: number;
  total_income_cents?: number;
  expense_cents?: number;
  total_expense_cents?: number;
  net_savings_cents?: number;
  savings_rate_pct?: number;
  by_category?: Record<string, number>;
}

export interface ExpenseRecord {
  id: string;
  amount?: number;
  amount_cents?: number;
  currency?: 'NGN' | string;
  merchant?: string;
  category?: string | null;
  entry_type?: 'expense' | 'income';
  description?: string | null;
  spent_at?: string | null;
  created_at?: string;
}

export interface LogExpenseInput {
  id?: string;
  amount: number;
  merchant: string;
  entry_type?: 'expense' | 'income';
  category?: string;
  spent_at?: string;
  description?: string;
}

export interface FinanceBudget {
  id?: string;
  category: string;
  limit_cents?: number;
  monthly_limit?: number;
  spent_cents?: number;
  currency?: 'NGN' | string;
}

export interface SetBudgetInput {
  id?: string;
  category: string;
  monthly_limit: number;
}

export interface FinanceBill {
  id: string;
  name: string;
  amount?: number;
  amount_cents?: number;
  next_due_at?: string | null;
  cadence?: 'monthly' | 'weekly' | 'yearly' | string;
  currency?: 'NGN' | string;
}

export interface CreateBillInput {
  id?: string;
  name: string;
  amount: number;
  next_due_at: string;
  cadence?: 'monthly' | 'weekly' | 'yearly';
}

export interface LoanInput {
  principal: number;
  annual_rate_pct: number;
  months: number;
}

export interface SavingsGoalInput {
  target: number;
  current?: number;
  monthly_contribution: number;
}

export interface BreakEvenInput {
  fixed_costs: number;
  price_per_unit: number;
  variable_cost_per_unit: number;
}

export interface RentVsBuyInput {
  monthly_rent: number;
  home_price: number;
  years: number;
}

export interface QuotationInput {
  subtotal: number;
  tax_pct?: number;
  discount_pct?: number;
}

export interface ShiftPayInput {
  hours: number;
  hourly_rate: number;
}

export interface SplitBillInput {
  total: number;
  people: number;
  tip_pct?: number;
}

export interface FeatureToolResponse<T = JsonObject> {
  tool?: string;
  ok?: boolean;
  result?: T;
  [key: string]: unknown;
}

/** Data layer for Area 2: Money & Calculators (S32, S33, S65, S66) with OfflineStore integration for finance, finance_budgets, finance_bills. */
export class MoneyApi {
  constructor(
    private readonly api: ApiClient,
    private readonly offline?: OfflineContext,
  ) {}

  private activeOffline(override?: OfflineContext): { store: OfflineStore; scope: string } | null {
    const ctx = override ?? this.offline;
    const scope = ctx?.scope ?? this.api.scope;
    return ctx?.store && scope ? { store: ctx.store, scope } : null;
  }

  report(year?: number, month?: number): Promise<FinanceReport> {
    const now = new Date();
    const y = year ?? now.getFullYear();
    const m = month ?? now.getMonth() + 1;
    return this.api.request(`/v1/finance/report?year=${encodeURIComponent(String(y))}&month=${encodeURIComponent(String(m))}`);
  }

  async cachedExpenses(override?: OfflineContext): Promise<ExpenseRecord[]> {
    const off = this.activeOffline(override);
    if (!off) return [];
    const rows = await off.store.rows(off.scope, 'finance');
    return rows.map((r) => r.payload as unknown as ExpenseRecord);
  }

  async listExpenses(override?: OfflineContext): Promise<ExpenseRecord[]> {
    try {
      const res = await this.api.request<{ expenses?: ExpenseRecord[] } | ExpenseRecord[]>('/v1/finance/expenses');
      return Array.isArray(res) ? res : (res.expenses ?? []);
    } catch (error) {
      if (error instanceof NetworkUnavailable && this.activeOffline(override)) {
        return this.cachedExpenses(override);
      }
      throw error;
    }
  }

  async logExpense(input: LogExpenseInput, override?: OfflineContext): Promise<ExpenseRecord> {
    const body = { ...input, entry_type: input.entry_type ?? 'expense', currency: 'NGN' as const };
    try {
      return await this.api.request<ExpenseRecord>('/v1/finance/expenses', { method: 'POST', body });
    } catch (error) {
      const off = this.activeOffline(override);
      if (error instanceof NetworkUnavailable && off && input.id) {
        const queued = await off.store.queue(off.scope, {
          table: 'finance',
          rowId: input.id,
          op: 'upsert',
          payload: { ...body, id: input.id, amount_cents: Math.round(input.amount * 100) },
        });
        return queued.payload as unknown as ExpenseRecord;
      }
      throw error;
    }
  }

  async cachedBudgets(override?: OfflineContext): Promise<FinanceBudget[]> {
    const off = this.activeOffline(override);
    if (!off) return [];
    const rows = await off.store.rows(off.scope, 'finance_budgets');
    return rows.map((r) => r.payload as unknown as FinanceBudget);
  }

  async listBudgets(override?: OfflineContext): Promise<FinanceBudget[]> {
    try {
      const res = await this.api.request<{ budgets?: FinanceBudget[] } | FinanceBudget[]>('/v1/finance/budgets');
      return Array.isArray(res) ? res : (res.budgets ?? []);
    } catch (error) {
      if (error instanceof NetworkUnavailable && this.activeOffline(override)) {
        return this.cachedBudgets(override);
      }
      throw error;
    }
  }

  async setBudget(input: SetBudgetInput, override?: OfflineContext): Promise<FinanceBudget> {
    const body = { category: input.category, monthly_limit: input.monthly_limit, currency: 'NGN' as const };
    try {
      return await this.api.request<FinanceBudget>('/v1/finance/budgets', { method: 'POST', body });
    } catch (error) {
      const off = this.activeOffline(override);
      const rowId = input.id ?? input.category.toLowerCase().replace(/\s+/g, '_');
      if (error instanceof NetworkUnavailable && off && rowId) {
        const queued = await off.store.queue(off.scope, {
          table: 'finance_budgets',
          rowId,
          op: 'upsert',
          payload: { ...body, id: rowId, limit_cents: Math.round(input.monthly_limit * 100) },
        });
        return queued.payload as unknown as FinanceBudget;
      }
      throw error;
    }
  }

  async cachedBills(override?: OfflineContext): Promise<FinanceBill[]> {
    const off = this.activeOffline(override);
    if (!off) return [];
    const rows = await off.store.rows(off.scope, 'finance_bills');
    return rows.map((r) => r.payload as unknown as FinanceBill);
  }

  async listBills(override?: OfflineContext): Promise<FinanceBill[]> {
    try {
      const res = await this.api.request<{ bills?: FinanceBill[] } | FinanceBill[]>('/v1/finance/bills');
      return Array.isArray(res) ? res : (res.bills ?? []);
    } catch (error) {
      if (error instanceof NetworkUnavailable && this.activeOffline(override)) {
        return this.cachedBills(override);
      }
      throw error;
    }
  }

  async createBill(input: CreateBillInput, override?: OfflineContext): Promise<FinanceBill> {
    const body = { ...input, cadence: input.cadence ?? 'monthly', currency: 'NGN' as const };
    try {
      return await this.api.request<FinanceBill>('/v1/finance/bills', { method: 'POST', body });
    } catch (error) {
      const off = this.activeOffline(override);
      if (error instanceof NetworkUnavailable && off && input.id) {
        const queued = await off.store.queue(off.scope, {
          table: 'finance_bills',
          rowId: input.id,
          op: 'upsert',
          payload: { ...body, id: input.id, amount_cents: Math.round(input.amount * 100) },
        });
        return queued.payload as unknown as FinanceBill;
      }
      throw error;
    }
  }

  calcLoan(input: LoanInput): Promise<FeatureToolResponse> {
    return this.api.request('/v1/money/loan', { method: 'POST', body: input });
  }

  calcSavingsGoal(input: SavingsGoalInput): Promise<FeatureToolResponse> {
    return this.api.request('/v1/money/savings-goal', { method: 'POST', body: input });
  }

  calcBreakEven(input: BreakEvenInput): Promise<FeatureToolResponse> {
    return this.api.request('/v1/money/break-even', { method: 'POST', body: input });
  }

  calcRentVsBuy(input: RentVsBuyInput): Promise<FeatureToolResponse> {
    return this.api.request('/v1/money/rent-vs-buy', { method: 'POST', body: input });
  }

  calcQuotation(input: QuotationInput): Promise<FeatureToolResponse> {
    return this.api.request('/v1/calc/quotation', { method: 'POST', body: input });
  }

  calcShiftPay(input: ShiftPayInput): Promise<FeatureToolResponse> {
    return this.api.request('/v1/calc/shift-pay', { method: 'POST', body: input });
  }

  calcSplitBill(input: SplitBillInput): Promise<FeatureToolResponse> {
    return this.api.request('/v1/calc/split-bill', { method: 'POST', body: input });
  }

  exportCalculationPdf(title: string, calculation: unknown): Promise<GeneratedFile> {
    return this.api.createDocument({
      title,
      format: 'pdf',
      markdown: JSON.stringify(calculation, null, 2),
    });
  }

  exportCalculationSpreadsheet(title: string, calculation: unknown): Promise<GeneratedFile> {
    return this.api.createSpreadsheet({
      title,
      sheets: [{ name: 'Breakdown', headers: ['Field', 'Value'], rows: [['Result', JSON.stringify(calculation)]] }],
    });
  }
}
