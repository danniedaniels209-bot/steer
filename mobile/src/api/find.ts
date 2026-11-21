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

  lookupHolidays(input: { country: string; year?: number }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/holidays', { method: 'POST', body: input });
  }

  lookupCountry(country: string): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/country', { method: 'POST', body: { country } });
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

  verifyDoi(doi: string, style = 'apa'): Promise<FeatureToolResponse> {
    return this.api.request('/v1/lookup/doi', { method: 'POST', body: { doi: doi.trim(), style } });
  }

  lookupProductStock(query: string): Promise<ShopProduct | { product?: ShopProduct | null }> {
    return this.api.request(`/v1/shop/products/lookup?q=${encodeURIComponent(query.trim())}`);
  }

  lookupSupportHours(): Promise<JsonObject | string> {
    return this.api.request('/v1/shop/support/hours');
  }

  timeNow(timezone: string): Promise<TimeNowResult> {
    return this.api.request('/v1/time/now', { method: 'POST', body: { timezone } });
  }

  convertTimezone(input: { time: string; from_timezone: string; to_timezone: string }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/convert', { method: 'POST', body: input });
  }

  addTime(input: { start: string; hours?: number; minutes?: number; days?: number }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/add', { method: 'POST', body: input });
  }

  timeDifference(input: { start: string; end: string }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/difference', { method: 'POST', body: input });
  }

  weekdayOf(date: string): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/weekday', { method: 'POST', body: { date } });
  }

  countdownTo(date: string): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/countdown', { method: 'POST', body: { date } });
  }

  workingDaysBetween(start: string, end: string): Promise<WorkingDaysResult> {
    return this.api.request('/v1/time/working-days', { method: 'POST', body: { start, end } });
  }

  addWorkingDays(start: string, n: number): Promise<WorkingDaysResult> {
    return this.api.request('/v1/time/add-working-days', { method: 'POST', body: { start, n } });
  }

  planBackwards(input: { deadline: string; steps?: string[] }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/time/plan-backwards', { method: 'POST', body: input });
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
