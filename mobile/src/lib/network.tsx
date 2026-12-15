import React, { createContext, useContext, useCallback, useEffect, useRef, useState } from 'react';
import { API_BASE_URL } from './config';
import { http } from './http';
import { flush, queueLength } from './sync-queue';

interface OfflineContextValue {
  isOffline: boolean;
  retryCount: number;
  retry: () => void;
  queueLength: number;
}

const OfflineContext = createContext<OfflineContextValue>({
  isOffline: false,
  retryCount: 0,
  retry: () => {},
  queueLength: 0,
});

const HEALTH_INTERVAL_MS = 15000;

/** Replay one queued mutation through the HTTP layer with its idempotency key. */
async function sendQueuedEntry(entry: {
  method: "POST" | "PATCH" | "DELETE";
  path: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  idempotencyKey: string;
}): Promise<void> {
  const extraHeaders: Record<string, string> = {};
  if (entry.idempotencyKey) {
    extraHeaders["Idempotency-Key"] = entry.idempotencyKey;
  }

  const url = entry.path.includes("?") ? entry.path.split("?")[0] : entry.path;

  switch (entry.method) {
    case "POST":
      await http.post(url, entry.body, 0, extraHeaders);
      break;
    case "PATCH":
      await http.patch(url, entry.body, 0, extraHeaders);
      break;
    case "DELETE":
      await http.delete(url, 0, extraHeaders);
      break;
  }
}

export function OfflineProvider({ children }: { children: React.ReactNode }) {
  const [isOffline, setIsOffline] = useState(true);
  const [retryCount, setRetryCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const wasOfflineRef = useRef(true);

  const check = useCallback(async () => {
    try {
      const res = await fetch(`${API_BASE_URL}/health`, { cache: "no-store" });
      const nowOffline = !res.ok;
      setIsOffline(nowOffline);

      // When transitioning back online, flush pending mutations.
      if (wasOfflineRef.current && !nowOffline) {
        void (async () => {
          const { flushed } = await flush(sendQueuedEntry);
      if (flushed > 0) {
        setPendingCount(0);
      }
        })();
      }
      wasOfflineRef.current = nowOffline;
    } catch {
      setIsOffline(true);
      wasOfflineRef.current = true;
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void check(), 0);
    intervalRef.current = setInterval(check, HEALTH_INTERVAL_MS);
    return () => {
      clearTimeout(t);
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [check]);

  const retry = useCallback(() => {
    setRetryCount((c) => c + 1);
    void check();
  }, [check]);

  // Periodically refresh the queue length badge.
  useEffect(() => {
    const t = setInterval(async () => {
      setPendingCount(await queueLength());
    }, 10000);
    return () => clearInterval(t);
  }, []);

  return (
    <OfflineContext.Provider value={{ isOffline, retryCount, retry, queueLength: pendingCount }}>
      {children}
    </OfflineContext.Provider>
  );
}

export function useOffline() {
  return useContext(OfflineContext);
}
