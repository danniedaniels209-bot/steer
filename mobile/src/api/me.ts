import type { ApiClient } from './client';

export type ApiRecord = Record<string, unknown>;

/** Account, privacy, device, automation and administrator endpoints from the approved Me prototype. */
export const meApi = {
  profile: (api: ApiClient) => api.me(),
  get: <T = ApiRecord | ApiRecord[]>(api: ApiClient, path: string) => api.request<T>(path),
  save: <T = ApiRecord>(api: ApiClient, path: string, body: unknown) => api.request<T>(path, { method: 'PUT', body }),
  patch: <T = ApiRecord>(api: ApiClient, path: string, body: unknown) => api.request<T>(path, { method: 'PATCH', body }),
  create: <T = ApiRecord>(api: ApiClient, path: string, body: unknown) => api.request<T>(path, { method: 'POST', body }),
  remove: <T = void>(api: ApiClient, path: string) => api.request<T>(path, { method: 'DELETE' }),
};
