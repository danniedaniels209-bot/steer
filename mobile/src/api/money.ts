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

/** What the engine's GET /v1/finance/report actually returns (finance/service.py generate_monthly_report). */
export interface EngineFinanceReport extends FinanceReport {
  total_spent_cents?: number | null;
  net_cents?: number | null;
  by_category_cents?: Record<string, number>;
  currency?: string | null;
}

/** Map the engine's field names onto the ones the Money screen reads (spent used to always show ₦0). */
export function normalizeReport(r: EngineFinanceReport): FinanceReport {
  const income = r.total_income_cents ?? r.income_cents ?? undefined;
  const spent = r.total_spent_cents ?? r.expense_cents ?? r.total_expense_cents ?? undefined;
  const net = r.net_cents ?? r.net_savings_cents ?? (income != null && spent != null ? income - spent : undefined);
  const rate = r.savings_rate_pct ?? (income && income > 0 && net != null ? Math.round((net / income) * 100) : undefined);
  return { ...r, income_cents: income ?? undefined, total_income_cents: income ?? undefined, expense_cents: spent ?? undefined,
    total_expense_cents: spent ?? undefined, net_savings_cents: net ?? undefined, savings_rate_pct: rate,
    by_category: r.by_category_cents ?? r.by_category };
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

/* Calculator inputs match the engine's tool schemas exactly (tools/calculators.py and the money routes). */
export interface SavingsGoalInput {
  target: number;
  months: number;
  current?: number;
  annual_rate_pct?: number;
}

export interface BreakEvenInput {
  fixed_cost: number;
  unit_price: number;
  unit_cost: number;
}

export interface RentVsBuyInput {
  monthly_rent: number;
  price: number;
  deposit: number;
  annual_rate_pct: number;
  years: number;
  annual_costs?: number;
}

export interface QuotationInput {
  items: { description: string; quantity: number; unit_price: number }[];
  discount_percent?: number;
  tax_percent?: number;
  currency?: string;
}

export interface ShiftPayInput {
  shifts: { hours: number }[];
  hourly_rate: number;
  overtime_after_hours?: number;
  overtime_multiplier?: number;
}

export interface SplitBillInput {
  total: number;
  people: string[];
  paid_by?: Record<string, number>;
  shares?: Record<string, number>;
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

  async report(year?: number, month?: number): Promise<FinanceReport> {
    const now = new Date();
    const y = year ?? now.getFullYear();
    const m = month ?? now.getMonth() + 1;
    // Ask for Naira: with more than one currency on file the engine leaves the combined totals empty.
    const raw = await this.api.request<EngineFinanceReport>(`/v1/finance/report?year=${encodeURIComponent(String(y))}&month=${encodeURIComponent(String(m))}&currency=NGN`);
    return normalizeReport(raw);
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
    // The engine upserts budgets with PUT and reads the limit from `amount` (Naira) or `monthly_limit_cents`.
    const body = { category: input.category, amount: input.monthly_limit, currency: 'NGN' as const };
    try {
      return await this.api.request<FinanceBudget>('/v1/finance/budgets', { method: 'PUT', body });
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
