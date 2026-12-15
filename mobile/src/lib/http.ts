import { API_BASE_URL, API_TIMEOUT_MS } from './config';

export class ApiError extends Error {
  status: number;
  detail: string;

  constructor(status: number, detail: string) {
    super(detail);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
  }
}

/** Human-readable message for common status codes. */
export function errorMessageFor(status: number, fallback: string): string {
  switch (status) {
    case 0:
      return fallback;
    case 400:
      return 'Invalid request. Please check your details and try again.';
    case 401:
      return 'Your session has expired. Please sign in again.';
    case 403:
      return "You're not allowed to do that.";
    case 404:
      return 'Not found.';
    case 409:
      return 'This action conflicts with the current state. Please refresh and try again.';
    case 422:
      return 'Please correct the highlighted fields and try again.';
    case 429:
      return 'Too many requests. Please wait a moment and try again.';
    case 500:
    case 502:
    case 503:
    case 504:
      return 'Something went wrong on our end. Please try again later.';
    default:
      return fallback;
  }
}

type QueryParams = Record<string, string | number | boolean | undefined | null>;

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  query?: QueryParams;
  /** Number of automatic retries on transient failures (default 0). */
  retries?: number;
  /** Extra headers to merge into the request (e.g. Idempotency-Key). */
  extraHeaders?: Record<string, string>;
}

let authTokenProvider: (() => string | null) | null = null;
let requestIdProvider: (() => string | null) | null = null;

export function setAuthTokenProvider(provider: () => string | null): void {
  authTokenProvider = provider;
}

export function setRequestIdProvider(provider: () => string | null): void {
  requestIdProvider = provider;
}

export function getAuthToken(): string | null {
  return authTokenProvider?.() ?? null;
}

function buildUrl(path: string, query?: QueryParams): string {
  const url = new URL(`${API_BASE_URL}${path}`);
  if (query) {
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== null && value !== '') {
        url.searchParams.set(key, String(value));
      }
    }
  }
  return url.toString();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const {
    method = 'GET',
    body,
    query,
    retries = 0,
  } = options;

  const lastError = await (async () => {
    for (let attempt = 0; ; attempt++) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

      const token = authTokenProvider?.() ?? null;
      const requestId = requestIdProvider?.() ?? null;

      let response: Response;
      try {
        response = await fetch(buildUrl(path, query), {
          method,
          headers: {
            Accept: 'application/json',
            ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(requestId ? { 'X-Request-ID': requestId } : {}),
            ...options.extraHeaders,
          },
          body: body !== undefined ? JSON.stringify(body) : undefined,
          signal: controller.signal,
        });
      } catch (error) {
        clearTimeout(timeout);
        if (error instanceof Error && error.name === 'AbortError') {
          if (attempt < retries) {
            await sleep(800 * (attempt + 1));
            continue;
          }
          throw new ApiError(0, 'Request timed out. Check your connection.');
        }
        if (attempt < retries) {
          await sleep(800 * (attempt + 1));
          continue;
        }
        throw new ApiError(0, 'Network error. Is the server running?');
      } finally {
        clearTimeout(timeout);
      }

      if (response.status === 204) {
        return undefined as T;
      }

      const data = await response.json().catch(() => null);

      if (!response.ok) {
        const serverDetail =
          typeof data?.detail === 'string'
            ? data.detail
            : Array.isArray(data?.detail)
              ? data.detail.map((item: { msg?: string }) => item.msg).join(', ')
              : undefined;
        const baseMessage = serverDetail ?? `Request failed (${response.status})`;
        const friendly = errorMessageFor(response.status, baseMessage);

        // Retry on transient server errors (5xx, 429) only.
        if ((response.status === 429 || response.status >= 500) && attempt < retries) {
          await sleep(800 * (attempt + 1));
          continue;
        }
        throw new ApiError(response.status, friendly);
      }

      return data as T;
    }
  })();

  throw lastError;
}

export const http = {
  get: <T>(path: string, query?: QueryParams, retries = 0, extraHeaders?: Record<string, string>) =>
    request<T>(path, { method: 'GET', query, retries, extraHeaders }),
  post: <T>(path: string, body?: unknown, retries = 0, extraHeaders?: Record<string, string>) =>
    request<T>(path, { method: 'POST', body, retries, extraHeaders }),
  patch: <T>(path: string, body?: unknown, retries = 0, extraHeaders?: Record<string, string>) =>
    request<T>(path, { method: 'PATCH', body, retries, extraHeaders }),
  delete: <T>(path: string, retries = 0, extraHeaders?: Record<string, string>) =>
    request<T>(path, { method: 'DELETE', retries, extraHeaders }),
};
