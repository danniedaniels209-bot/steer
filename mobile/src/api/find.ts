import type { ApiClient } from './client';
import type { FeatureToolResponse } from './money';
import type { LibraryDocument } from './make';
import type { ShopProduct } from './shop';
import type { JsonObject } from './types';

export interface WebSearchResultItem {
  title: string;
  url: string;
  snippet?: string;
  source?: string;
}

export interface WebSearchResponse {
  query?: string;
  results?: WebSearchResultItem[];
}

export interface WebArticleContent {
  url: string;
  title?: string;
  text?: string;
  content?: string;
}

export interface WebDownloadEntry {
  id?: string;
  url: string;
  filename?: string;
  created_at?: string;
}

export interface ToolParameterProperty {
  type?: 'string' | 'number' | 'integer' | 'boolean' | 'array' | 'object' | string;
  description?: string;
  enum?: string[];
}

export interface DirectToolSpec {
  name: string;
  engine: string;
  description: string;
  needs_confirmation?: boolean;
  needs_approval?: boolean;
  inputs?: {
    type?: string;
    properties?: Record<string, ToolParameterProperty>;
    required?: string[];
  };
}

export interface TimeNowResult {
  timezone?: string;
  local?: string;
  iso?: string;
  time?: string;
}

export interface WorkingDaysResult {
  working_days?: number;
  days?: number;
  result?: string;
  date?: string;
}

/** Data layer for Area 6: Find & Tools (S75, S64, S67, S63, S63-tool). */
export class FindApi {
  constructor(private readonly api: ApiClient) {}

  async searchWeb(query: string, deep = false): Promise<WebSearchResultItem[]> {
    const q = encodeURIComponent(query.trim());
    const path = deep ? `/v1/search?q=${q}&deep=true` : `/v1/search?q=${q}`;
    const res = await this.api.request<WebSearchResponse | WebSearchResultItem[]>(path);
    return Array.isArray(res) ? res : (res.results ?? []);
  }

  readWebArticle(url: string): Promise<WebArticleContent> {
    return this.api.request(`/v1/search/read?url=${encodeURIComponent(url.trim())}`);
  }

  async listWebDownloads(): Promise<WebDownloadEntry[]> {
    const res = await this.api.request<{ downloads?: WebDownloadEntry[] } | WebDownloadEntry[]>('/v1/search/downloads');
    return Array.isArray(res) ? res : (res.downloads ?? []);
  }

  findDownloadableFiles(url: string): Promise<JsonObject> {
    return this.api.request(`/v1/search/page/files?url=${encodeURIComponent(url.trim())}`);
  }

  saveArticleToDocuments(article: { title?: string; text?: string; content?: string; url?: string }): Promise<LibraryDocument> {
    const filename = `${(article.title || 'Web save').trim()}.txt`;
    const content = article.text || article.content || article.url || '';
    return this.api.request('/v1/documents', {
      method: 'POST',
      body: { filename, content },
    });
  }

  lookupWeather(place: string): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/weather', { method: 'POST', body: { place } });
  }

  convertCurrency(input: { amount: number; from_currency: string; to_currency: string }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/currency', { method: 'POST', body: input });
  }

  lookupHolidays(input: { country_code?: string; country?: string; year?: number }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/holidays', {
      method: 'POST',
      body: {
        country_code: (input.country_code ?? input.country ?? '').trim(),
        year: input.year ?? new Date().getFullYear(),
      },
    });
  }

  lookupCountry(country: string): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/country', { method: 'POST', body: { name_or_code: country.trim() } });
  }

  lookupWikipedia(topic: string): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/wikipedia', { method: 'POST', body: { topic } });
  }

  searchBooks(query: string): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/books', { method: 'POST', body: { query } });
  }

  searchPapers(query: string): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/papers', { method: 'POST', body: { query } });
  }

  verifyDoi(doi: string, _style = 'apa'): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/doi', { method: 'POST', body: { doi: doi.trim() } });
  }

  lookupProductStock(query: string): Promise<ShopProduct | { product?: ShopProduct | null; best_match?: ShopProduct | null; matches?: ShopProduct[] }> {
    return this.api.request(`/v1/shop/products/lookup?query=${encodeURIComponent(query.trim())}`);
  }

  lookupSupportHours(): Promise<JsonObject | string> {
    return this.api.request('/v1/shop/support/hours');
  }

  async timeNow(timezone: string): Promise<TimeNowResult> {
    const res = await this.api.request<TimeNowResult | { result?: TimeNowResult }>('/v1/time/now', {
      method: 'POST',
      body: { timezone },
    });
    return res && typeof res === 'object' && 'result' in res && res.result && typeof res.result === 'object'
      ? res.result
      : (res as TimeNowResult);
  }

  convertTimezone(input: { datetime?: string; time?: string; from_timezone: string; to_timezone: string }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/convert', {
      method: 'POST',
      body: {
        datetime: input.datetime ?? input.time ?? '',
        from_timezone: input.from_timezone,
        to_timezone: input.to_timezone,
      },
    });
  }

  addTime(input: { datetime?: string; start?: string; hours?: number; minutes?: number; days?: number }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/add', {
      method: 'POST',
      body: {
        datetime: input.datetime ?? input.start ?? '',
        ...(input.hours != null ? { hours: input.hours } : {}),
        ...(input.minutes != null ? { minutes: input.minutes } : {}),
        ...(input.days != null ? { days: input.days } : {}),
      },
    });
  }

  timeDifference(input: { start: string; end: string }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/difference', { method: 'POST', body: input });
  }

  weekdayOf(date: string): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/weekday', { method: 'POST', body: { date } });
  }

  countdownTo(date: string): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/countdown', { method: 'POST', body: { target: date } });
  }

  async workingDaysBetween(start: string, end: string): Promise<WorkingDaysResult> {
    const res = await this.api.request<WorkingDaysResult | { result?: WorkingDaysResult }>('/v1/time/working-days', {
      method: 'POST',
      body: { start, end },
    });
    return res && typeof res === 'object' && 'result' in res && typeof res.result === 'object' && res.result !== null
      ? (res.result as WorkingDaysResult)
      : (res as WorkingDaysResult);
  }

  async addWorkingDays(start: string, n: number): Promise<WorkingDaysResult> {
    const res = await this.api.request<WorkingDaysResult | { result?: WorkingDaysResult }>('/v1/time/add-working-days', {
      method: 'POST',
      body: { start, n },
    });
    return res && typeof res === 'object' && 'result' in res && typeof res.result === 'object' && res.result !== null
      ? (res.result as WorkingDaysResult)
      : (res as WorkingDaysResult);
  }

  planBackwards(input: { deadline: string; steps?: (string | { name: string; working_days: number })[] }): Promise<FeatureToolResponse> {
    const steps = (input.steps ?? []).map((s) => (typeof s === 'string' ? { name: s, working_days: 1 } : s));
    return this.api.request('/v1/time/plan-backwards', { method: 'POST', body: { deadline: input.deadline, steps } });
  }

  async listTools(): Promise<DirectToolSpec[]> {
    const res = await this.api.request<{ tools?: DirectToolSpec[] } | DirectToolSpec[]>('/v1/tools');
    return Array.isArray(res) ? res : (res.tools ?? []);
  }

  getTool(toolName: string): Promise<DirectToolSpec> {
    return this.api.request(`/v1/tools/${encodeURIComponent(toolName)}`);
  }

  runTool(toolName: string, args: JsonObject, confirm = false): Promise<JsonObject> {
    return this.api.request(`/v1/tools/${encodeURIComponent(toolName)}/run`, {
      method: 'POST',
      body: { arguments: args, confirm },
    });
  }
}
