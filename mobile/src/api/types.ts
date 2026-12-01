/** Hand-written wire types from docs/API.openapi.json and the sync service contract. */
export type JsonObject = Record<string, unknown>;

export interface User {
  id: string;
  email: string;
  display_name: string;
  locale: string;
  timezone: string;
  created_at: string;
}

export interface TokenPair {
  access_token: string;
  refresh_token: string;
  token_type: 'bearer';
  expires_in: number;
}

export interface AuthResponse extends TokenPair { user: User }
export interface Session extends TokenPair { user: User; serverUrl: string }
export interface AIPreferences {
  smart: string | null;
  fast: string | null;
  embed: string | null;
  own_keys_only: boolean;
  natural_voice: boolean;
}
/** Setup instructions returned by the server; provider IDs remain open for new services. */
export interface KeyGuide {
  provider: string;
  kind: 'ai_key' | 'search_key' | 'email_password';
  name: string;
  recommended: boolean;
  needed_for: string;
  cost: string;
  url: string;
  key_starts_with: string;
  where: string;
  steps: string[];
}
export interface KeyGuidesResponse {
  rule: string;
  start_with: string[];
  guides: KeyGuide[];
  uses_owner_keys: boolean;
}
export interface KeyGuideResponse {
  guide: KeyGuide;
  uses_owner_keys: boolean;
}
export interface RegisterInput {
  email: string;
  password: string;
  display_name?: string;
  locale?: string;
  timezone?: string;
}

export interface Task {
  id: string;
  title: string;
  notes: string | null;
  priority: number;
  due_at: string | null;
  status: 'open' | 'done' | 'cancelled';
  source: string;
  created_at?: string;
  completed_at?: string | null;
}

export interface Briefing {
  id: string;
  kind: string;
  title: string;
  summary: string;
  snapshot: JsonObject;
  notification_id: string | null;
  period_start: string | null;
  period_end: string | null;
  created_at: string;
}

export interface Approval {
  id: string;
  user_id: string;
  run_id: string | null;
  tool_name: string;
  arguments: JsonObject;
  summary: string;
  reason: string | null;
  status: 'pending' | 'approved' | 'executing' | 'unknown' | 'rejected' | 'executed' | 'failed' | 'expired';
  result: JsonObject | null;
  decision_note: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface AgentResult {
  run_id: string;
  status: string;
  output: string | null;
  steps: number;
  tool_calls: JsonObject[];
  approvals: string[];
  images: JsonObject[];
  error: string | null;
  error_code: string | null;
  needs_input: boolean;
  question: AgentQuestion | null;
  plan: AgentPlanItem[];
  parent_run_id: string | null;
}

export interface AgentQuestion {
  question: string;
  options: string[];
  multi: boolean;
  allow_other: boolean;
  why: string;
}

export interface AgentPlanItem {
  text: string;
  status: 'pending' | 'in_progress' | 'done' | 'skipped';
}

export interface AgentCommandEntry {
  name: string;
  usage: string;
  description: string;
}

export interface AgentSkillSummary {
  id: string;
  name: string;
  title: string;
  description: string;
  enabled: boolean;
  created_by: 'user' | 'steer';
  uses: number;
  command: string;
  tools: string[];
  created_at: string | null;
  updated_at: string | null;
}

export interface AgentSkill extends AgentSkillSummary {
  instructions: string;
}

export interface AgentSkillInput {
  name: string;
  title?: string | null;
  description: string;
  instructions: string;
  tools?: string[] | null;
  enabled?: boolean;
}

export interface AgentSkillPatch {
  name?: string;
  title?: string | null;
  description?: string;
  instructions?: string;
  tools?: string[] | null;
  enabled?: boolean;
}

export interface AgentCommands {
  built_in: AgentCommandEntry[];
  skills: AgentCommandEntry[];
}

export interface AgentCommandInput {
  text: string;
  history?: ChatMessage[];
  model?: string;
}

export interface AgentSavedModel {
  id: string;
  label: string;
  source: 'built-in' | 'your key' | 'server' | string;
}

export interface AgentCommandHelpResult {
  kind: 'help';
  commands: AgentCommandEntry[];
  skills: AgentSkillSummary[];
}

export interface AgentCommandModelsResult {
  kind: 'models';
  saved: AgentSavedModel[];
  default: { smart: string | null; fast: string | null };
  chat_model: string | null;
}

export interface AgentCommandModelSetResult {
  kind: 'model_set';
  model: string;
  label: string;
  scope: 'chat' | 'default';
}

export interface AgentCommandToolsResult {
  kind: 'tools';
  count: number;
  tools: { name: string; engine: string; description: string; needs_approval: boolean }[];
}

export interface AgentCommandSkillsResult {
  kind: 'skills';
  skills: AgentSkillSummary[];
}

export interface AgentCommandRunResult {
  kind: 'run';
  command: string;
  result: AgentResult;
}

export type AgentCommandResult = AgentCommandHelpResult | AgentCommandModelsResult
  | AgentCommandModelSetResult | AgentCommandToolsResult | AgentCommandSkillsResult
  | { kind: 'new_chat' } | { kind: 'open_voice' } | AgentCommandRunResult;

export interface PeopleCall {
  id: string;
  conversation_id: string;
  user_id: string | null;
  media: 'audio' | 'video';
  status: 'ringing' | 'active' | 'ended' | 'missed';
  created_at: string;
  expires_at: string;
  started_at: string | null;
  ended_at: string | null;
  end_reason: string | null;
  participants: { user_id: string; state: 'invited' | 'accepted' | 'declined' | 'missed' | 'left' }[];
}

export interface PeopleCallClientAction {
  type: 'people.call.start';
  route: 'auto' | 'internet' | 'nearby';
  conversation_id: string;
  media: 'audio' | 'video';
  /** The other STEER users. The signed-in caller is deliberately omitted. */
  participant_ids: string[];
}

export interface ChatMessage { role: 'user' | 'assistant'; content: string }

export interface VoiceChatInput {
  text?: string;
  audioUri?: string;
  audioMimeType?: string;
  history?: ChatMessage[];
  speak?: boolean;
  language?: string;
}
export interface VoiceChatResult {
  heard: string;
  reply: string;
  full_reply: string;
  run_id: string;
  status: string;
  needs_input: boolean;
  approvals: string[];
  audio: { base64: string; media_type: string } | null;
  speak_on_device: boolean;
}

export const SYNC_TABLES = [
  'tasks', 'drafts', 'finance', 'finance_budgets', 'finance_bills',
  'study', 'study_cards', 'habits', 'habit_logs', 'contacts', 'calendar',
  'notifications', 'briefings',
] as const;
export type SyncTable = typeof SYNC_TABLES[number];
export type SyncOp = 'upsert' | 'delete';

export interface SyncChange {
  seq: number;
  table: SyncTable;
  row_id: string;
  op: SyncOp;
  version: number;
  payload: JsonObject;
  client_id: string | null;
  updated_at: string | null;
}

export interface SyncPull {
  since: number;
  latest_seq: number;
  next_since: number;
  has_more: boolean;
  tables: string[];
  changes: SyncChange[];
}

export interface SyncWrite {
  table: SyncTable;
  row_id: string;
  op: SyncOp;
  base_version: number;
  updated_at: string;
  payload: JsonObject;
}

export interface PushResult {
  table: SyncTable;
  row_id: string;
  op: SyncOp;
  status: 'applied' | 'conflict_server_wins';
  version: number;
  seq: number;
  payload?: JsonObject;
  server_payload?: JsonObject;
  server_deleted?: boolean;
}

export interface SyncPush { applied: number; latest_seq: number; results: PushResult[] }

/** A PDF, Word or Excel file the server generated for this user (GET /v1/files). */
export interface GeneratedFile {
  id: string;
  kind: 'pdf' | 'docx' | 'xlsx';
  title: string;
  filename: string;
  size_bytes: number;
  media_type: string | null;
  source: string | null;
  /** Server-relative download path; use ApiClient.fileDownloadUrl for an absolute URL. */
  download: string;
  created_at: string | null;
  /** Only on create/export responses: images that could not be made (missing key, filter, limit). */
  warnings?: string[];
}

export type DocFormat = 'pdf' | 'docx';
export type FileFormat = DocFormat | 'xlsx';

export interface BlockSpec { type: string; [key: string]: unknown }

export interface DocumentSpecInput {
  format?: DocFormat;
  title?: string;
  markdown?: string;
  blocks?: BlockSpec[];
  subtitle?: string;
  landscape?: boolean;
}

export interface SheetSpec {
  name?: string;
  title?: string;
  headers: (string | number)[];
  rows: (string | number | boolean | null)[][];
  column_types?: Record<string, 'text' | 'number' | 'integer' | 'money' | 'percent' | 'date'>;
  totals?: string[];
  chart?: JsonObject | null;
  allow_formulas?: boolean;
}

export interface SpreadsheetInput { title?: string; sheets: SheetSpec[] }

export type ExportKind = 'quiz' | 'lesson_plan' | 'deck' | 'gradebook' | 'expenses' | 'template_document';

export interface FileExportInput {
  kind: ExportKind;
  id?: string;
  format?: FileFormat;
  answers?: 'separate' | 'inline' | 'none';
  year?: number;
  month?: number;
  class_name?: string;
  illustrate?: boolean;
}

/** An image made with FLUX; the bytes live in Documents under document_id. */
export interface GeneratedImage {
  id: string;
  document_id: string;
  model: string;
  prompt: string;
  width: number;
  height: number;
  seed: number;
  licence: string;
  created_at: string;
  use_in_files: string;
}

export type ImageSize = 'square' | 'portrait' | 'landscape' | 'wide';
/** Any image model ID: `flux.1-dev` on NVIDIA, or an OpenRouter ID such as `google/gemini-2.5-flash-image`. */
export type ImageModel = string;

export interface ImageGenerateInput {
  prompt: string;
  size?: ImageSize;
  model?: ImageModel;
  seed?: number;
}

export interface ImageProvider {
  name: string;
  models: string[];
  default?: string | null;
  key?: 'own';
  note?: string;
}

export interface ImageOptions {
  default_model: string;
  models: Record<string, { licence: string; default_steps: number }>;
  /** NVIDIA (`nim`) and OpenRouter, with the suggested model IDs for each. */
  providers?: Record<string, ImageProvider>;
  /** This account's saved image choice (also available from /v1/ai/preferences). */
  preferences?: {
    provider: string | null;
    models: Record<string, string>;
    keys: Record<string, string>;
    fallback: boolean;
  };
  sizes: Record<string, { width: number; height: number }>;
}

export type Platform = 'android' | 'ios' | 'web';

export interface RegisterDeviceInput {
  install_id: string;
  platform: Platform;
  os_version?: string;
  model?: string;
  app_version?: string;
  runtime_version?: string;
  update_id?: string;
  channel?: string;
}

/** One installed copy of the app for this account. id is the device ID shown in admin. */
export interface Device {
  id: string;
  user_id: string;
  install_id: string;
  platform: string;
  os_version: string;
  model: string;
  app_version: string;
  runtime_version: string;
  update_id: string;
  channel: string;
  first_seen: string | null;
  last_seen: string | null;
  signed_out_at: string | null;
}

export type VersionStatus = 'ok' | 'update_available' | 'update_required';

export interface VersionState {
  status: VersionStatus;
  message?: string;
  store_url?: string;
  latest_version?: string;
  min_supported_version?: string;
}

export interface DeviceRegistration {
  device_id: string; version: VersionState; activated: boolean; user_id: string; install_id: string;
  activated_at: string; server_time: string; lease_until: string; max_offline_days: number;
}

export interface DeviceSignOut { device_id: string; sessions_revoked: number }

export interface SearchKeyInfo {
  provider: string;
  key_hint: string;
  label: string;
  enabled: boolean;
  last_test_ok: boolean | null;
  last_test_message: string;
  last_test_at: string | null;
  created_at: string | null;
}

export interface SearchKeyStatus {
  tavily: SearchKeyInfo | null;
  storage_available: boolean;
  using: 'your_key' | 'free';
}

export interface SearchKeyTest { ok: boolean; code: string | null; message: string }

export interface SearchKeyGuide {
  provider: string;
  title: string;
  why: string;
  free_plan: string;
  signup_url: string;
  steps: { n: number; title: string; text: string; button?: string }[];
  tips: string[];
  troubleshooting: Record<string, string>;
}
