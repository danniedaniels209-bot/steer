import { ApiClient, NetworkUnavailable, sessionScope } from '../src/api/client';
import { MoneyApi } from '../src/api/money';
import { SQLiteStore } from '../src/offline/store';
import { MemoryVault, NodeSqlite, response, session } from './helpers';

type MockFetcher = jest.Mock<Promise<Response>, [string, RequestInit?]>;
const HEALTH = 'https://steer.example/v1/health';

async function setup(handler: (url: string, init?: RequestInit) => Response) {
  const fetcher: MockFetcher = jest.fn(async (url: string, init?: RequestInit) =>
    url === HEALTH ? response(200, { status: 'ok' }) : handler(url, init),
  );
  const client = new ApiClient(
    session.serverUrl,
    new MemoryVault(),
    fetcher as unknown as (input: string, init?: RequestInit) => Promise<Response>,
  );
  let seq = 0;
  const store = new SQLiteStore(new NodeSqlite(), () => `m_${++seq}`, () => '2026-11-19T12:00:00Z');
  await store.initialize();
  const scope = sessionScope(session);
  const money = new MoneyApi(client, { store, scope });
  return { money, store, scope, fetcher };
}

test('fetches monthly report, logs NGN expenses, and falls back to OfflineStore when offline', async () => {
  let online = true;
  const { money, store, scope } = await setup((url, init) => {
    if (!online) throw new NetworkUnavailable();
    if (url.includes('/v1/finance/report')) return response(200, { income_cents: 200000, expense_cents: 50000 });
    if (url.endsWith('/v1/finance/expenses') && init?.method === 'POST') {
      const body = JSON.parse(String(init.body));
      return response(201, { id: 'e1', ...body });
    }
    return response(200, { expenses: [{ id: 'e1', merchant: 'Fuel station', amount: 4500, currency: 'NGN' }] });
  });

  await expect(money.report(2026, 11)).resolves.toMatchObject({ income_cents: 200000 });
  const saved = await money.logExpense({ amount: 4500, merchant: 'Fuel station', category: 'Transport' });
  expect(saved.currency).toBe('NGN');

  // Seed offline cache and switch offline
  await store.queue(scope, {
    table: 'finance',
    rowId: 'e_local',
    op: 'upsert',
    payload: { id: 'e_local', merchant: 'Market', amount: 3200, currency: 'NGN' },
  });
  online = false;

  const cached = await money.listExpenses();
  expect(cached).toHaveLength(1);
  expect(cached[0]?.merchant).toBe('Market');

  const queuedOffline = await money.logExpense({ id: 'e_off2', amount: 1800, merchant: 'Bakery' });
  expect(queuedOffline).toMatchObject({ id: 'e_off2', currency: 'NGN' });
  await expect(money.cachedExpenses()).resolves.toHaveLength(2);
});

test('runs money decision models and commercial calculators and exports breakdowns', async () => {
  const { money } = await setup((url) => {
    if (url.endsWith('/v1/money/loan')) return response(200, { ok: true, result: { monthly_payment: 48000 } });
    if (url.endsWith('/v1/calc/quotation')) return response(200, { ok: true, result: { total: 107500 } });
    if (url.endsWith('/v1/files/document')) return response(201, { id: 'f_pdf', kind: 'pdf' });
    if (url.endsWith('/v1/files/spreadsheet')) return response(201, { id: 'f_xlsx', kind: 'xlsx' });
    return response(200, { ok: true });
  });

  await expect(money.calcLoan({ principal: 500000, annual_rate_pct: 24, months: 12 })).resolves.toMatchObject({
    ok: true,
  });
  await expect(money.calcQuotation({ subtotal: 100000, tax_pct: 7.5 })).resolves.toMatchObject({ ok: true });
  await expect(money.exportCalculationPdf('Loan breakdown', { total: 576000 })).resolves.toMatchObject({
    id: 'f_pdf',
  });
  await expect(money.exportCalculationSpreadsheet('Loan breakdown', { total: 576000 })).resolves.toMatchObject({
    id: 'f_xlsx',
  });
});
