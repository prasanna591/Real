# Agent Guide — PropTech Mobile App (Production-Grade Initiative)

## Goal

Make this application **production-grade and really usable**: resilient offline, never stuck in loading states, validated inputs, clear error/recovery paths, accessible, performant, and type-safe end to end. The app ships on Expo SDK 57 / RN 0.86 / expo-router v6 and must stay clean under `tsc --noEmit`, `expo lint`, and `expo export`.

## Project conventions (unchanged — keep)

- **Tabs:** native uses stable `expo-router` `Tabs` (JS bottom tabs — works in Expo Go). **Do not** switch to `expo-router/unstable-native-tabs` (native tabs need a dev build and rendered a blank page in Expo Go). Web uses `expo-router/ui` (`app-tabs.web.tsx`).
- **Auth:** customers are token-less — `lib/session.tsx` stores the `CustomerUser` (idempotent `POST /users` by phone) in memory + AsyncStorage. Builders use a JWT via `lib/builder-auth.tsx`.
- **Social/follow:** `lib/follow.tsx` (FollowProvider) — `refresh()` returns the server list; `toggle()` re-fetches after flipping so UI never goes stale.
- **Media:** `Project.cover_url` is provided by the backend list/detail responses (batched). Do not add per-card media fetches (the old `useMedia` in `src/lib/media.ts` was deleted).
- **API errors:** `lib/http.ts` throws `ApiError`; screens must `try/catch/finally` around `setBusy` so buttons never get stuck.
- **Offline:** `lib/network.tsx` polls `GET /health` (backend returns 405 for HEAD — do not use HEAD).
- **Room scan:** `lib/ar-session.ts` wraps every sensor `addListener` in try/catch; camera permission requested on mount; gyro drives pose when accelerometer is missing.
- **New routes** require regenerated `.expo/types/router.d.ts` (regenerated automatically on dev-server bundle; manual patches are overwritten).

## Production-grade rules (NEW — mandatory)

### 1. No silent failures
- Every `fetch`/API call wraps in `try/catch` and surfaces a user-facing error via `Alert` or an inline `FormError`/error box with a **retry** action.
- `ApiError` carries `status` and `detail`; map status → human message (401 → auth prompt, 404 → not found, 0 → network/offline, 4xx → bad request, 5xx → server error).
- Never swallow an error without logging it to `lib/analytics.ts` (fire-and-forget) or `console.warn` in dev.

### 2. No stuck loading buttons
- `setBusy(true)` / `setBusy(false)` must always be in `try`/`finally`. A loading state must have a bounded max duration or a cancel path.

### 3. Every screen has loading + empty + error states
- Loading: `Skeleton`/`PressableScale` shimmer (motion.tsx).
- Empty: `EydEmpty` for EYD screens; an empty card with a clear CTA for marketplace screens.
- Error: `ErrorBoundary` at route level + inline retry button; never a blank white screen.

### 4. Validate before busy
- Run all client-side validation (phone 10–12 digits, email regex, required fields, price ≥ 0, tenure in {10,15,20,30}) **before** setting `busy` or calling the API. A rejected input must never flash a "Creating…" state.

### 5. Offline-first where possible
- EYD layer: fully offline, AsyncStorage `eyd.state.v1`, no network calls.
- Marketplace: **cache-first** via `lib/cache.ts` (AsyncStorage, TTL 5 min, keyed by `method:url`). Every GET
  returns cached data immediately, then refreshes in background. If offline and no cache, show error + retry.
- **Mutation queue** via `lib/sync-queue.ts`: failed POST/PATCH/DELETE calls are persisted with an
  `Idempotency-Key` and replayed in FIFO order when connectivity returns (`lib/network.tsx` auto-flushes on
  offline→online transition). Poisoned entries (5+ failures) are dropped.
- **Idempotency keys**: every mutation sent through `mutationWithQueue` includes an `Idempotency-Key` header.
  The backend dedups replays, so offline retries never create duplicates.
- Offline banner only on Home; network status via `useOffline()`; pending-mutation count via `queueLength`.


### 6. Type safety
- `tsc --noEmit` must stay clean (strict). No `any`, no unused imports, no shadowed FastAPI `request` params.
- New API shapes added to `src/types/api.ts` first, mirrored to backend schemas.

### 7. Accessibility & polish
- Every `Pressable`/`Button` has an `accessibilityLabel` and a role.
- Touch targets ≥ 44×44 dp; contrast per theme tokens.
- Haptics on primary actions (native only, wrapped in try/catch).
- Dates formatted consistently (`formatDate` / `formatINR` / `formatPercent`).

### 8. Verification before any phase is "done"
```bash
npx tsc --noEmit        # strict types — must stay clean
npx expo lint           # eslint — must stay clean (0 new warnings)
npx expo export         # production bundle check
```
Sanity check: EYD works with backend stopped; marketplace degrades gracefully offline.

Dev server + backend smoke check (USB device):
```bash
adb reverse tcp:8081 tcp:8081 && adb reverse tcp:8000 tcp:8000
```

## Verification

```bash
npx tsc --noEmit    # strict types — must stay clean
npx expo lint       # eslint — must stay clean
npx expo export     # production bundle check
```