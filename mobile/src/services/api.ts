import type {
  AssistantChatResult,
  BuilderCard,
  ChatTurn,
  CustomerUser,
  Enquiry,
  FeedResponse,
  Floor,
  FollowRead,
  MediaAsset,
  MyEnquiry,
  Project,
  ProjectListFilters,
  SavedItem,
  SiteVisit,
  TourConfig,
  Tower,
  Unit,
  UnitListFilters,
} from '@/types/api';
import { http, ApiError } from '@/lib/http';
import { cacheGet, cacheSet, cacheInvalidate, cacheInvalidatePattern } from '@/lib/cache';
import { enqueue } from '@/lib/sync-queue';
import { API_BASE_URL, API_TIMEOUT_MS } from '@/lib/config';

type QueryParams = Record<string, string | number | boolean | undefined | null>;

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

/**
 * Cache-first GET: serve cached data immediately, refresh in background.
 * If the network fails and we have a cache hit, return the stale cache.
 * If no cache and network fails, throw.
 */
async function cacheFirst<T>(
  method: 'GET',
  url: string,
  fetcher: () => Promise<T>,
  ttlMs = 5 * 60 * 1000,
): Promise<T> {
  const cached = await cacheGet<T>(method, url);
  if (cached) {
    // Background refresh (don't block the UI)
    void (async () => {
      try {
        const fresh = await fetcher();
        await cacheSet(method, url, fresh, ttlMs);
      } catch {
        /* keep stale cache */
      }
    })();
    return cached;
  }
  const fresh = await fetcher();
  await cacheSet(method, url, fresh, ttlMs);
  return fresh;
}

/**
 * Mutation with offline queue + idempotency key.
 * On network failure, persists the call to AsyncStorage for later replay.
 * On success, sends the Idempotency-Key header so server-side dedup works.
 */
async function mutationWithQueue<T>(
  method: 'POST' | 'PATCH' | 'DELETE',
  path: string,
  requestFn: (idempotencyKey: string) => Promise<T>,
  body?: unknown,
  query?: QueryParams,
): Promise<T> {
  const idempotencyKey = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  try {
    return await requestFn(idempotencyKey);
  } catch (err) {
    // Network failure — persist for replay when connectivity returns.
    await enqueue(method, path, { body, query });
    throw err;
  }
}

/* ─── Projects (cache-first GETs) ─── */

export async function listProjects(filters: ProjectListFilters = {}): Promise<Project[]> {
  const url = buildUrl('/api/v1/projects', {
    property_type: filters.propertyType,
    city: filters.city,
    status: filters.status,
    sort: filters.sort,
  });
  return cacheFirst('GET', url, () =>
    http.get<Project[]>('/api/v1/projects', {
      property_type: filters.propertyType,
      city: filters.city,
      status: filters.status,
      sort: filters.sort,
    }, 2),
  );
}

export async function getProject(projectId: number): Promise<Project> {
  const url = `/api/v1/projects/${projectId}`;
  return cacheFirst('GET', url, () => http.get<Project>(url, undefined, 2));
}

export async function listTowers(projectId: number): Promise<Tower[]> {
  const url = `/api/v1/projects/${projectId}/towers`;
  return cacheFirst('GET', url, () => http.get<Tower[]>(url, undefined, 2));
}

export async function listFloors(projectId: number, towerId: number): Promise<Floor[]> {
  const url = `/api/v1/projects/${projectId}/towers/${towerId}/floors`;
  return cacheFirst('GET', url, () => http.get<Floor[]>(url, undefined, 2));
}

export async function listUnits(
  projectId: number,
  filters: UnitListFilters = {},
): Promise<Unit[]> {
  const url = buildUrl(`/api/v1/projects/${projectId}/units`, {
    status: filters.status,
    min_bhk: filters.minBhk,
    max_price: filters.maxPrice,
  });
  return cacheFirst('GET', url, () =>
    http.get<Unit[]>(`/api/v1/projects/${projectId}/units`, {
      status: filters.status,
      min_bhk: filters.minBhk,
      max_price: filters.maxPrice,
    }, 2),
  );
}

export async function getUnit(projectId: number, unitId: number): Promise<Unit> {
  const url = `/api/v1/projects/${projectId}/units/${unitId}`;
  return cacheFirst('GET', url, () => http.get<Unit>(url, undefined, 2));
}

export async function listMedia(projectId: number): Promise<MediaAsset[]> {
  const url = `/api/v1/projects/${projectId}/media`;
  return cacheFirst('GET', url, () => http.get<MediaAsset[]>(url, undefined, 2));
}

export async function getTourConfig(projectId: number): Promise<TourConfig> {
  const url = `/api/v1/projects/${projectId}/tour`;
  return cacheFirst('GET', url, () => http.get<TourConfig>(url, undefined, 2));
}

/* ─── User / sign-in (no cache — identity must be fresh) ─── */

export async function signIn(name: string, phone: string, email = ''): Promise<CustomerUser> {
  return http.post<CustomerUser>('/api/v1/users', { name, phone, email });
}

/* ─── OTP verification (passwordless customer auth) ─── */

export interface OtpSendPayload {
  contact: string;
  purpose?: 'login' | 'reset';
}

export interface OtpSendResult {
  contact: string;
  purpose: string;
  expires_in_minutes: number;
}

export interface OtpVerifyPayload {
  contact: string;
  code: string;
  purpose?: 'login' | 'reset';
}

export interface OtpVerifyResult {
  success: boolean;
  message: string;
  user_id: number | null;
  is_new_user: boolean;
  access_token: string | null;
  user: CustomerUser | null;
}

export async function sendOTP(payload: OtpSendPayload): Promise<OtpSendResult> {
  return http.post<OtpSendResult>('/api/v1/otp/send', {
    contact: payload.contact,
    purpose: payload.purpose ?? 'login',
  });
}

export async function verifyOTP(payload: OtpVerifyPayload): Promise<OtpVerifyResult> {
  return http.post<OtpVerifyResult>('/api/v1/otp/verify', {
    contact: payload.contact,
    code: payload.code,
    purpose: payload.purpose ?? 'login',
  });
}

export async function listMyEnquiries(phone: string): Promise<MyEnquiry[]> {
  return http.get<MyEnquiry[]>('/api/v1/enquiries/me', { phone }, 2);
}

/* ─── Saved / shortlist (mutations: queue offline) ─── */

export async function saveItem(
  userId: number,
  target: { projectId?: number; unitId?: number },
): Promise<SavedItem> {
  return mutationWithQueue(
    'POST',
    '/api/v1/saved',
    (idempotencyKey) =>
      http.post<SavedItem>('/api/v1/saved', {
        user_id: userId,
        project_id: target.projectId ?? null,
        unit_id: target.unitId ?? null,
      }, 0, { 'Idempotency-Key': idempotencyKey }),
  { user_id: userId, project_id: target.projectId ?? null, unit_id: target.unitId ?? null },
);
}

export async function unsaveItem(itemId: number, sessionId = ''): Promise<void> {
  return mutationWithQueue(
    'DELETE',
    `/api/v1/saved/${itemId}${sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ''}`,
    (idempotencyKey) =>
      http.delete<void>(
        `/api/v1/saved/${itemId}${sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : ''}`,
        0,
        { 'Idempotency-Key': idempotencyKey },
      ),
  );
}

export async function listSaved(userId: number): Promise<SavedItem[]> {
  return http.get<SavedItem[]>(`/api/v1/users/${userId}/saved`, undefined, 2);
}

/* ─── Social ─── */

export async function listBuilderSuggestions(limit = 20): Promise<BuilderCard[]> {
  return http.get<BuilderCard[]>('/api/v1/social/builders', { limit }, 2);
}

export async function listFollowing(userId: number): Promise<BuilderCard[]> {
  return http.get<BuilderCard[]>(`/api/v1/social/users/${userId}/following`, undefined, 2);
}

export async function followBuilder(userId: number, builderId: number): Promise<FollowRead> {
  return mutationWithQueue(
    'POST',
    '/api/v1/social/follows',
    (idempotencyKey) =>
      http.post<FollowRead>('/api/v1/social/follows', {
        user_id: userId,
        builder_id: builderId,
      }, 0, { 'Idempotency-Key': idempotencyKey }),
  { user_id: userId, builder_id: builderId },
);
}

export async function unfollowBuilder(userId: number, builderId: number): Promise<void> {
  return mutationWithQueue(
    'DELETE',
    `/api/v1/social/follows?user_id=${userId}&builder_id=${builderId}`,
    (idempotencyKey) =>
      http.delete<void>(
        `/api/v1/social/follows?user_id=${userId}&builder_id=${builderId}`,
        0,
        { 'Idempotency-Key': idempotencyKey },
      ),
  );
}

export async function getFeed(userId?: number): Promise<FeedResponse> {
  return http.get<FeedResponse>('/api/v1/social/feed', { user_id: userId }, 2);
}

/* ─── Engagement (mutations: queue offline) ─── */

export async function submitEnquiry(payload: {
  projectId: number;
  unitId?: number;
  name: string;
  phone: string;
  email?: string;
  message?: string;
}): Promise<Enquiry> {
  return mutationWithQueue(
    'POST',
    '/api/v1/enquiries',
    (idempotencyKey) =>
      http.post<Enquiry>('/api/v1/enquiries', {
        project_id: payload.projectId,
        unit_id: payload.unitId ?? null,
        name: payload.name,
        phone: payload.phone,
        email: payload.email ?? '',
        message: payload.message ?? '',
      }, 0, { 'Idempotency-Key': idempotencyKey }),
  {
    project_id: payload.projectId,
    unit_id: payload.unitId ?? null,
    name: payload.name,
    phone: payload.phone,
    email: payload.email ?? '',
    message: payload.message ?? '',
  },
);
}

export async function bookSiteVisit(payload: {
  projectId: number;
  unitId?: number;
  enquiryId?: number;
  visitorName: string;
  visitorPhone: string;
  scheduledAt: Date;
}): Promise<SiteVisit> {
  return mutationWithQueue(
    'POST',
    '/api/v1/site-visits',
    (idempotencyKey) =>
      http.post<SiteVisit>('/api/v1/site-visits', {
        project_id: payload.projectId,
        unit_id: payload.unitId ?? null,
        enquiry_id: payload.enquiryId ?? null,
        visitor_name: payload.visitorName,
        visitor_phone: payload.visitorPhone,
        scheduled_at: payload.scheduledAt.toISOString(),
      }, 0, { 'Idempotency-Key': idempotencyKey }),
  {
    project_id: payload.projectId,
    unit_id: payload.unitId ?? null,
    enquiry_id: payload.enquiryId ?? null,
    visitor_name: payload.visitorName,
    visitor_phone: payload.visitorPhone,
    scheduled_at: payload.scheduledAt.toISOString(),
  },
);
}

export async function sendAssistantChat(
  messages: ChatTurn[],
  projectId?: number,
  sessionId = '',
): Promise<AssistantChatResult> {
  return http.post<AssistantChatResult>('/api/v1/assistant/chat', {
    messages,
    project_id: projectId ?? null,
    session_id: sessionId,
  });
}

/* ─── Listing request (customer posts property) ─── */

export interface ListingRequestPayload {
  name: string;
  phone: string;
  email?: string;
  property_type?: string;
  bhk?: number;
  city?: string;
  locality?: string;
  expected_price?: string;
  description?: string;
}

export interface ListingRequestResult {
  id: number;
  user_id: number | null;
  name: string;
  phone: string;
  email: string;
  property_type: string;
  bhk: number | null;
  city: string;
  locality: string;
  expected_price: string;
  description: string;
  images: string[];
  status: string;
  created_at: string;
}

export async function submitListingRequest(
  payload: ListingRequestPayload,
): Promise<ListingRequestResult> {
  return mutationWithQueue(
    'POST',
    '/api/v1/listing-requests',
    (idempotencyKey) =>
      http.post<ListingRequestResult>('/api/v1/listing-requests', {
        name: payload.name,
        phone: payload.phone,
        email: payload.email ?? '',
        property_type: payload.property_type ?? '',
        bhk: payload.bhk ?? null,
        city: payload.city ?? '',
        locality: payload.locality ?? '',
        expected_price: payload.expected_price ?? '',
        description: payload.description ?? '',
      }, 0, { 'Idempotency-Key': idempotencyKey }),
  {
    name: payload.name,
    phone: payload.phone,
    email: payload.email ?? '',
    property_type: payload.property_type ?? '',
    bhk: payload.bhk ?? null,
    city: payload.city ?? '',
    locality: payload.locality ?? '',
    expected_price: payload.expected_price ?? '',
    description: payload.description ?? '',
  },
);
}

export async function submitListingRequestImages(
  listingRequestId: number,
  imageUris: string[],
): Promise<ListingRequestResult> {
  const form = new FormData();
  for (const uri of imageUris) {
    const filename = uri.split('/').pop() ?? `photo-${Date.now()}.jpg`;
    form.append('images', {
      uri,
      name: filename,
      type: 'image/jpeg',
    } as unknown as Blob);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), API_TIMEOUT_MS);

  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/listing-requests/${listingRequestId}/images`, {
      method: 'POST',
      body: form as unknown as BodyInit,
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const detail =
        typeof data?.detail === 'string'
          ? data.detail
          : `Upload failed (${res.status})`;
      throw new ApiError(res.status, detail);
    }
    return data as ListingRequestResult;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError(0, 'Upload timed out. Check your connection.');
    }
    throw new ApiError(0, 'Network error. Is the server running?');
  } finally {
    clearTimeout(timeout);
  }
}

/* ─── Analytics (fire-and-forget, no cache) ─── */

export async function trackEvent(payload: {
  eventType: string;
  projectId: number;
  unitId?: number;
  refUserId?: number;
  sessionId: string;
}): Promise<void> {
  void http.post('/api/v1/analytics/events', {
    event_type: payload.eventType,
    project_id: payload.projectId,
    unit_id: payload.unitId ?? null,
    session_id: payload.sessionId,
    ref_user_id: payload.refUserId ?? null,
  }).catch(() => {
    /* analytics is fire-and-forget */
  });
}

/* ─── Cache invalidation helpers ─── */

export function invalidateProjectCache(projectId: number): void {
  void cacheInvalidate('GET', `/api/v1/projects/${projectId}`);
  void cacheInvalidate('GET', `/api/v1/projects/${projectId}/towers`);
  void cacheInvalidate('GET', `/api/v1/projects/${projectId}/media`);
  void cacheInvalidate('GET', `/api/v1/projects/${projectId}/tour`);
  void cacheInvalidate('GET', `/api/v1/projects/${projectId}/units`);
}

export function invalidateProjectsListCache(): void {
  // Clear all cached GET /api/v1/projects* responses so the next fetch is fresh.
  void cacheInvalidatePattern('GET', '/api/v1/projects');
}
