import { NetworkUnavailable, type ApiClient } from './client';
import { NAIRA } from './shop';
import type { FeatureToolResponse, OfflineContext } from './money';
import type { OfflineStore } from '../offline/store';
import type {
  DocumentSpecInput,
  FileExportInput,
  GeneratedFile,
  GeneratedImage,
  ImageGenerateInput,
  ImageOptions,
  JsonObject,
  SpreadsheetInput,
} from './types';

export interface ContentDraftRecord {
  id: string;
  title?: string;
  body?: string;
  channel?: string;
  voice?: 'professional' | 'friendly' | 'bold' | string;
  status?: 'idea' | 'draft' | 'scheduled' | 'published' | string;
  scheduled_at?: string | null;
  updated_at?: string;
}

export interface TemplateProfile {
  business_name?: string;
  logo?: string | null;
  tax_id?: string | null;
  bank_name?: string | null;
}

export interface TemplateFieldSpec {
  name: string;
  type?: string;
  required?: boolean;
}

export interface TemplateSpec {
  name: string;
  title?: string;
  description?: string;
  fields?: TemplateFieldSpec[];
}

export interface TemplateDocument {
  id: string;
  title?: string;
  template_name?: string;
  created_at?: string;
}

export interface LibraryDocument {
  id: string;
  document_id?: string;
  filename: string;
  title?: string;
  mime_type?: string | null;
  chunk_count?: number;
  size_bytes?: number;
  licence?: string | null;
  source?: string | null;
  created_at?: string;
}

export interface UploadDocumentInput {
  filename: string;
  content: string;
  mime_type?: string;
}

/** Data layer for Area 5: Make & Docs (7 screens: S41, S70, S73, S40, N10, N11, S74) with OfflineStore integration for drafts. */
export class MakeApi {
  constructor(
    private readonly api: ApiClient,
    private readonly offline?: OfflineContext,
  ) {}

  private activeOffline(override?: OfflineContext): { store: OfflineStore; scope: string } | null {
    const ctx = override ?? this.offline;
    const scope = ctx?.scope ?? this.api.scope;
    return ctx?.store && scope ? { store: ctx.store, scope } : null;
  }

  async cachedDrafts(override?: OfflineContext): Promise<ContentDraftRecord[]> {
    const off = this.activeOffline(override);
    if (!off) return [];
    const rows = await off.store.rows(off.scope, 'drafts');
    return rows.map((r) => r.payload as unknown as ContentDraftRecord);
  }

  draftContent(input: { kind: string; brief: string; platform?: string; variants?: number }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/content/draft', { method: 'POST', body: input });
  }

  repurposeContent(input: { item_id?: string; platforms?: string[]; text?: string; voice?: string; platform?: string }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/content/repurpose', { method: 'POST', body: input });
  }

  splitThread(input: { text: string; per_post?: number; max_posts?: number }): Promise<FeatureToolResponse> {
    const body: Record<string, unknown> = { text: input.text };
    if (input.per_post != null) body.per_post = input.per_post;
    else if (input.max_posts != null) body.max_posts = input.max_posts;
    return this.api.request('/v1/content/thread', { method: 'POST', body });
  }

  planContentCalendar(input: { topic: string; days?: number; voice?: string }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/content/plan-calendar', { method: 'POST', body: input });
  }

  findFreeImages(input: { query: string }): Promise<FeatureToolResponse> {
    return this.api.request('/v1/content/find-images', { method: 'POST', body: input });
  }

  publishContent(input: { text: string; channel?: string }, confirm = false): Promise<FeatureToolResponse> {
    const suffix = confirm ? '?confirm=true' : '';
    return this.api.request(`/v1/content/publish${suffix}`, { method: 'POST', body: input });
  }

  imageOptions(): Promise<ImageOptions> {
    return this.api.imageOptions();
  }

  listImages(limit = 50): Promise<GeneratedImage[]> {
    return this.api.images(limit);
  }

  generateImage(input: ImageGenerateInput): Promise<GeneratedImage> {
    return this.api.generateImage(input);
  }

  getTemplateProfile(): Promise<TemplateProfile> {
    return this.api.request('/v1/templates/profile');
  }

  updateTemplateProfile(input: TemplateProfile): Promise<TemplateProfile> {
    return this.api.request('/v1/templates/profile', { method: 'PUT', body: input });
  }

  async listTemplates(): Promise<TemplateSpec[]> {
    const res = await this.api.request<{ templates?: TemplateSpec[] } | TemplateSpec[]>('/v1/templates');
    return Array.isArray(res) ? res : (res.templates ?? []);
  }

  async listTemplateDocuments(): Promise<TemplateDocument[]> {
    const res = await this.api.request<{ documents?: TemplateDocument[] } | TemplateDocument[]>('/v1/templates/documents');
    return Array.isArray(res) ? res : (res.documents ?? []);
  }

  fillTemplate(templateName: string, values: JsonObject): Promise<TemplateDocument> {
    return this.api.request(`/v1/templates/${encodeURIComponent(templateName)}/fill`, {
      method: 'POST',
      body: { values: { currency: NAIRA, ...values } },
    });
  }

  async listDocuments(): Promise<LibraryDocument[]> {
    const res = await this.api.request<{ documents?: LibraryDocument[]; results?: LibraryDocument[] } | LibraryDocument[]>(
      '/v1/documents',
    );
    return Array.isArray(res) ? res : (res.documents ?? res.results ?? []);
  }

  async searchDocuments(query: string): Promise<LibraryDocument[]> {
    const q = query.trim();
    if (!q) return this.listDocuments();
    const res = await this.api.request<
      | {
          documents?: LibraryDocument[];
          results?: LibraryDocument[];
          hits?: { document_id?: string; id?: string; filename?: string; content?: string }[];
        }
      | LibraryDocument[]
    >(`/v1/documents/search?q=${encodeURIComponent(q)}`);
    if (Array.isArray(res)) return res;
    if (res.documents) return res.documents;
    if (res.results) return res.results;
    if (res.hits) {
      const seen = new Set<string>();
      const out: LibraryDocument[] = [];
      for (const h of res.hits) {
        const id = h.document_id || h.id || '';
        if (!id || seen.has(id)) continue;
        seen.add(id);
        out.push({
          id,
          document_id: id,
          filename: h.filename || 'Document',
          title: h.filename || 'Document',
        });
      }
      return out;
    }
    return [];
  }

  getDocument(documentId: string): Promise<LibraryDocument> {
    return this.api.request(`/v1/documents/${encodeURIComponent(documentId)}`);
  }

  getDocumentText(documentId: string): Promise<string> {
    return this.api.request(`/v1/documents/${encodeURIComponent(documentId)}/content`, { responseType: 'text' });
  }

  createDocumentRecord(input: UploadDocumentInput): Promise<LibraryDocument> {
    return this.api.request('/v1/documents', { method: 'POST', body: input });
  }

  deleteDocumentRecord(documentId: string): Promise<void> {
    return this.api.request(`/v1/documents/${encodeURIComponent(documentId)}`, { method: 'DELETE' });
  }

  listFiles(limit = 50): Promise<GeneratedFile[]> {
    return this.api.files(limit);
  }

  getFile(fileId: string): Promise<GeneratedFile> {
    return this.api.file(fileId);
  }

  fileDownloadUrl(fileId: string): string {
    return this.api.fileDownloadUrl(fileId);
  }

  createGeneratedDocument(input: DocumentSpecInput): Promise<GeneratedFile> {
    return this.api.createDocument(input);
  }

  createGeneratedSpreadsheet(input: SpreadsheetInput): Promise<GeneratedFile> {
    return this.api.createSpreadsheet(input);
  }

  exportGeneratedFile(input: FileExportInput): Promise<GeneratedFile> {
    return this.api.exportFile(input);
  }

  deleteGeneratedFile(fileId: string): Promise<void> {
    return this.api.deleteFile(fileId);
  }

  extractTablesToSpreadsheet(input: { url: string; title?: string }): Promise<GeneratedFile | JsonObject> {
    return this.api.request('/v1/search/page/tables/spreadsheet', { method: 'POST', body: input });
  }

  async listOrFallbackDrafts(override?: OfflineContext): Promise<ContentDraftRecord[]> {
    try {
      const res = await this.api.request<{ drafts?: ContentDraftRecord[] } | ContentDraftRecord[]>('/v1/content/items');
      return Array.isArray(res) ? res : (res.drafts ?? []);
    } catch (error) {
      if (error instanceof NetworkUnavailable && this.activeOffline(override)) {
        return this.cachedDrafts(override);
      }
      throw error;
    }
  }
}
