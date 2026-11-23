export interface FieldError { field: string; code: string; message: string }
export interface ErrorDetails { code?: string; fieldErrors?: FieldError[]; retryAfterSeconds?: number; needsConfirmation?: boolean }

/** Carries bounded error metadata, never upstream text, input values, credentials or arbitrary response bodies. */
export class ApiError extends Error {
  readonly code: string;
  readonly fieldErrors: FieldError[];
  readonly retryAfterSeconds: number | undefined;
  readonly needsConfirmation: boolean;
  constructor(public readonly status: number, details: ErrorDetails = {}) {
    super(details.code === 'feature_disabled' ? 'This feature is switched off'
      : status === 426 ? 'This version of STEER is no longer supported. Install the update to keep using it.'
      : status === 404 ? 'Record not found' : `The server rejected the request (${status})`);
    this.name = 'ApiError';
    this.code = details.code ?? statusCode(status);
    this.fieldErrors = details.fieldErrors ?? [];
    this.retryAfterSeconds = details.retryAfterSeconds;
    this.needsConfirmation = details.needsConfirmation ?? status === 428;
  }
}

const messages = new Map([
  ['missing', 'This field is required.'], ['string_too_short', 'Use a longer value.'],
  ['string_too_long', 'Use a shorter value.'], ['string_pattern_mismatch', 'Enter a valid value.'],
  ['int_parsing', 'Enter a whole number.'], ['float_parsing', 'Enter a number.'],
  ['finite_number', 'Enter a finite number.'], ['greater_than', 'Use a larger value.'],
  ['greater_than_equal', 'Use a larger value.'], ['less_than', 'Use a smaller value.'],
  ['less_than_equal', 'Use a smaller value.'], ['literal_error', 'Choose an available option.'],
  ['enum', 'Choose an available option.'], ['value_error', 'Check this value.'],
  ['string_type', 'Enter text.'], ['int_type', 'Enter a whole number.'],
  ['bool_parsing', 'Choose yes or no.'], ['list_type', 'Choose one or more items.'],
]);
const codes = new Set(['invalid_input', 'conflict', 'not_found', 'rate_limited', 'confirmation_required',
  'unavailable', 'no_internet', 'usage_limit', 'keys_rejected', 'model_unavailable', 'provider_down',
  'voice_unavailable', 'password_mismatch', 'suspended', 'device_signed_out', 'activation_required', 'feature_disabled', 'update_required']);

function statusCode(status: number): string {
  return ({ 400: 'invalid_input', 404: 'not_found', 409: 'conflict', 422: 'invalid_input',
    426: 'update_required', 428: 'confirmation_required', 429: 'rate_limited', 503: 'unavailable' } as Record<number, string>)[status] ?? 'request_rejected';
}
function object(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}
function retryAfter(response: Response): number | undefined {
  const value = response.headers?.get?.('Retry-After');
  if (!value || value.length > 100) return undefined;
  const seconds = /^\d+$/.test(value) ? Number(value) : (Date.parse(value) - Date.now()) / 1000;
  return Number.isFinite(seconds) ? Math.min(86400, Math.max(0, Math.ceil(seconds))) : undefined;
}

export async function responseError(response: Response): Promise<ApiError> {
  let code = statusCode(response.status);
  const fieldErrors: FieldError[] = [];
  // Only these client-facing errors have structured input metadata. Never parse upstream 5xx text.
  const length = Number(response.headers?.get?.('Content-Length') ?? 0);
  if ([400, 403, 409, 422, 428, 429].includes(response.status) && (!Number.isFinite(length) || length <= 32768)) {
    const body: unknown = await response.json().catch(() => null);
    const detail = object(body)?.detail;
    const metadata = object(detail);
    if (typeof metadata?.code === 'string' && codes.has(metadata.code)) code = metadata.code;
    if (response.status === 403 && detail === 'this account is suspended') code = 'suspended';
    if (response.status === 403 && detail === 'This feature is switched off') code = 'feature_disabled';
    if (detail === 'passwords do not match') {
      code = 'password_mismatch';
      fieldErrors.push({ field: 'confirm_password', code, message: 'Passwords must match.' });
    }
    const errors = Array.isArray(detail) ? detail : Array.isArray(metadata?.errors) ? metadata.errors : [];
    for (const value of errors.slice(0, 16)) {
      const item = object(value);
      const message = typeof item?.type === 'string' ? messages.get(item.type) : undefined;
      if (!message || !Array.isArray(item?.loc)) continue;
      const loc = item.loc.filter((part, index) => !(index === 0 && ['body', 'query', 'path'].includes(String(part))));
      if (!loc.length || loc.length > 6 || !loc.every((part) => typeof part === 'number'
        ? Number.isSafeInteger(part) && part >= 0 && part <= 10000
        : typeof part === 'string' && /^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/.test(part))) continue;
      fieldErrors.push({ field: loc.join('.'), code: item.type as string, message });
    }
  }
  return new ApiError(response.status, { code, fieldErrors, retryAfterSeconds: retryAfter(response) });
}
