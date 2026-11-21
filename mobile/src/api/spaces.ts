import type { ApiClient } from './client';

export type Space = {
  id: string;
  name: string;
  conversation_id: string;
  conversation: { id: string; kind: 'group'; title: string; members: { user_id: string; display_name: string; handle: string; role: string; state: string }[] };
  created_at: string;
};

export type SpaceItem = {
  id: string;
  kind: 'task' | 'chore' | 'grocery' | 'bill';
  title: string;
  status: 'open' | 'done' | 'paid';
  assignee_id: string | null;
  due_at: string | null;
  notes: string;
  version: number;
  created_at: string;
};
export type SpaceItemsPage = { items: SpaceItem[]; has_more: boolean; next_after: string | null };

export const spacesApi = {
  list(api: ApiClient): Promise<Space[]> { return api.request('/v1/spaces'); },
  detail(api: ApiClient, id: string): Promise<Space> { return api.request(`/v1/spaces/${encodeURIComponent(id)}`); },
  items(api: ApiClient, id: string): Promise<SpaceItemsPage> { return api.request(`/v1/spaces/${encodeURIComponent(id)}/items?limit=50`); },
  create(api: ApiClient, name: string, includeSteer = false): Promise<Space> {
    return api.request('/v1/spaces', { method: 'POST', body: { name, include_steer: includeSteer } });
  },
  invite(api: ApiClient, id: string, handle?: string): Promise<{ id: string; token: string; expires_at: string; join_url: string }> {
    return api.request(`/v1/spaces/${encodeURIComponent(id)}/invites`, { method: 'POST', body: { ...(handle ? { handle } : {}) } });
  },
  createItem(api: ApiClient, id: string, title: string): Promise<SpaceItem> {
    return api.request(`/v1/spaces/${encodeURIComponent(id)}/items`, { method: 'POST', body: { kind: 'task', title } });
  },
};
