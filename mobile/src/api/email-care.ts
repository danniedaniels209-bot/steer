import type { ApiClient } from './client';

export type EmailAccount = { id: string; provider: string; label: string; email_address: string | null; host: string | null; port: number; username: string | null; enabled: boolean; use_ssl: boolean; store_body: boolean };
export type EmailMessage = { id: string; thread_id: string; subject: string | null; sender: string | null; summary: string | null; body_text: string | null; received_at: string; needs_reply: boolean };
export type CareWorkspace = { id: string; name: string; role?: string; waiting?: number; public_key?: string; greeting?: string; tone?: string; timezone?: string; handoff_message?: string; ai_enabled?: boolean };
export type CareTicket = { id: string; code?: string; status: string; priority?: string; channel: string; subject?: string; customer?: { name?: string; email?: string; phone?: string }; created_at?: string; messages?: { id: string; body: string; internal?: boolean; sender?: string; sender_type?: string; created_at?: string }[] };
export type CareKnowledge = { id: string; title: string; content: string; kind: string; active?: boolean };
export type CareMember = { user_id: string; role: string };
export type CareChannel = { channel: string; status?: string };
export type CareEscalation = { id: string; ticket_id: string; channel: string; status: string; reason?: string; created_at?: string };

const q = (v: string) => encodeURIComponent(v);
export const emailApi = {
  accounts: (api: ApiClient) => api.request<{ accounts: EmailAccount[] }>('/v1/email/accounts'),
  messages: (api: ApiClient, thread?: string, followups = false) => api.request<{ messages: EmailMessage[]; count: number }>(`/v1/email/messages?limit=100${thread ? `&thread_id=${q(thread)}` : ''}${followups ? '&needs_reply_only=true' : ''}`),
  sync: (api: ApiClient, id?: string) => api.request<{ count?: number }>('/v1/email/sync', { method: 'POST', body: { account_id: id, limit: 50 } }),
  addAccount: (api: ApiClient, body: Record<string, unknown>) => api.request<{ account: EmailAccount }>('/v1/email/accounts', { method: 'POST', body }),
  removeAccount: (api: ApiClient, id: string) => api.request<void>(`/v1/email/accounts/${q(id)}`, { method: 'DELETE' }),
  summarize: (api: ApiClient, id: string) => api.request<{ summary: string }>(`/v1/email/threads/${q(id)}/summarize`, { method: 'POST', body: {} }),
  draftReply: (api: ApiClient, id: string) => api.request<{ draft: { id: string; body: string; recipient?: string; subject?: string }; approval_required_via: string }>('/v1/email/draft-reply', { method: 'POST', body: { thread_id: id } }),
  extract: (api: ApiClient, id: string) => api.request<{ tasks_created?: number; watchers_created?: number }>('/v1/email/extract', { method: 'POST', body: { thread_id: id } }),
};

export const careApi = {
  workspaces: (api: ApiClient) => api.request<CareWorkspace[]>('/v1/support/workspaces'),
  workspace: (api: ApiClient, id: string) => api.request<CareWorkspace>(`/v1/support/workspaces/${q(id)}`),
  createWorkspace: (api: ApiClient, body: Record<string, unknown>) => api.request<CareWorkspace>('/v1/support/workspaces', { method: 'POST', body }),
  updateWorkspace: (api: ApiClient, id: string, body: Record<string, unknown>) => api.request<CareWorkspace>(`/v1/support/workspaces/${q(id)}`, { method: 'PATCH', body }),
  tickets: (api: ApiClient, id: string) => api.request<CareTicket[]>(`/v1/support/workspaces/${q(id)}/tickets?status=all`),
  escalations: (api: ApiClient, id: string) => api.request<CareEscalation[]>(`/v1/support/workspaces/${q(id)}/escalations`),
  ticket: (api: ApiClient, ws: string, id: string) => api.request<CareTicket>(`/v1/support/workspaces/${q(ws)}/tickets/${q(id)}`),
  reply: (api: ApiClient, ws: string, id: string, body: string, internal: boolean) => api.request<{ delivered?: boolean }>(`/v1/support/workspaces/${q(ws)}/tickets/${q(id)}/reply`, { method: 'POST', body: { body, internal } }),
  knowledge: (api: ApiClient, id: string) => api.request<CareKnowledge[]>(`/v1/support/workspaces/${q(id)}/knowledge`),
  addKnowledge: (api: ApiClient, id: string, body: Record<string, unknown>) => api.request<CareKnowledge>(`/v1/support/workspaces/${q(id)}/knowledge`, { method: 'POST', body }),
  analytics: (api: ApiClient, id: string, days: number) => api.request<Record<string, unknown>>(`/v1/support/workspaces/${q(id)}/analytics?days=${days}`),
  members: (api: ApiClient, id: string) => api.request<CareMember[]>(`/v1/support/workspaces/${q(id)}/members`),
  setMember: (api: ApiClient, ws: string, user: string, role: string) => api.request<CareMember>(`/v1/support/workspaces/${q(ws)}/members/${q(user)}`, { method: 'PUT', body: { role } }),
  removeMember: (api: ApiClient, ws: string, user: string) => api.request<void>(`/v1/support/workspaces/${q(ws)}/members/${q(user)}`, { method: 'DELETE' }),
  channels: (api: ApiClient, id: string) => api.request<CareChannel[] | { channels: CareChannel[] }>(`/v1/support/workspaces/${q(id)}/channels`),
};
