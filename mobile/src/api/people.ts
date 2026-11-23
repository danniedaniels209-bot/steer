import type { ApiClient } from './client';

export type PersonSummary = {
  user_id: string;
  handle: string;
  display_name: string;
  role?: string;
  state?: string;
};

export type PeopleRoom = {
  id: string;
  kind: 'direct' | 'group';
  title: string;
  managed_by: string | null;
  role: string;
  state: 'active' | 'requested' | 'left';
  muted: boolean;
  last_seq: number;
  read_seq: number;
  history_start_seq: number;
  members: PersonSummary[];
};

export type PeopleConnection = {
  id: string;
  user_id: string;
  handle: string;
  display_name: string;
  status: 'accepted' | 'pending';
  direction?: 'incoming' | 'outgoing';
};

export type PublicPerson = { handle: string; display_name: string; bio: string; connect_token?: string; profile_url: string };

export type PeopleMessage = {
  id: string;
  conversation_id: string;
  user_id: string;
  seq: number;
  text: string;
  attachments: string[];
  reply_to_id: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  reactions: { user_id: string; emoji: string }[];
  delivered_to: string[];
  read_by: string[];
};

export type PeopleMessagePage = { messages: PeopleMessage[]; has_more: boolean; oldest_seq: number | null; latest_seq: number | null };

export const peopleApi = {
  conversations(api: ApiClient, requested = false): Promise<PeopleRoom[]> {
    return api.request(`/v1/people/conversations${requested ? '?requested=true' : ''}`);
  },
  conversation(api: ApiClient, id: string): Promise<PeopleRoom> {
    return api.request(`/v1/people/conversations/${encodeURIComponent(id)}`);
  },
  connections(api: ApiClient, status: 'accepted' | 'pending' = 'accepted'): Promise<PeopleConnection[]> {
    return api.request(`/v1/people/connections?status=${status}`);
  },
  search(api: ApiClient, query: string): Promise<PublicPerson[]> {
    return api.request(`/v1/people/search?q=${encodeURIComponent(query)}`);
  },
  requestConnection(api: ApiClient, handle: string, connectToken?: string): Promise<{ id: string; status: string }> {
    return api.request('/v1/people/connections', { method: 'POST', body: { handle, ...(connectToken ? { connect_token: connectToken } : {}) } });
  },
  decideConnection(api: ApiClient, id: string, action: 'accept' | 'decline' | 'cancel' | 'remove'): Promise<{ id: string; status: string }> {
    return api.request(`/v1/people/connections/${encodeURIComponent(id)}/${action}`, { method: 'POST' });
  },
  createDirect(api: ApiClient, handle: string, connectToken?: string): Promise<PeopleRoom> {
    return api.request('/v1/people/conversations', { method: 'POST', body: { kind: 'direct', handle, ...(connectToken ? { connect_token: connectToken } : {}) } });
  },
  createGroup(api: ApiClient, title: string, includeSteer = false): Promise<PeopleRoom> {
    return api.request('/v1/people/conversations', { method: 'POST', body: { kind: 'group', title, include_steer: includeSteer } });
  },
  messages(api: ApiClient, id: string): Promise<PeopleMessagePage> {
    return api.request(`/v1/people/conversations/${encodeURIComponent(id)}/messages?limit=40`);
  },
  sendMessage(api: ApiClient, id: string, text: string): Promise<PeopleMessage> {
    return api.request(`/v1/people/conversations/${encodeURIComponent(id)}/messages`, { method: 'POST', body: { text } });
  },
  decideRequest(api: ApiClient, id: string, action: 'accept' | 'decline'): Promise<{ id: string; status: string }> {
    return api.request(`/v1/people/conversations/${encodeURIComponent(id)}/request/${action}`, { method: 'POST' });
  },
};
