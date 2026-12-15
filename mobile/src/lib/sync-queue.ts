/**
 * Offline-first mutation queue.
 *
 * When the backend is unreachable, POST/PATCH/DELETE calls are persisted to
 * AsyncStorage with an idempotency key and replayed when connectivity
 * returns. Idempotency keys prevent duplicate processing if a request is
 * retried after the server already processed it (network flakiness).
 *
 * Queue entries:
 *   { id, method, path, body, query, idempotencyKey, createdAt, retryCount }
 *
 * Flush strategy: on app foreground + online, drain the queue in FIFO order.
 * Failed entries stay in the queue with an incremented retry count.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

const QUEUE_KEY = "offline.sync.queue";

function uid(): string {
  return crypto.randomUUID();
}

interface QueueEntry {
  id: string;
  method: "POST" | "PATCH" | "DELETE";
  path: string;
  body?: unknown;
  query?: Record<string, string | number | boolean | undefined | null>;
  idempotencyKey: string;
  createdAt: number;
  retryCount: number;
}

let queueListeners: (() => void)[] = [];

function notify() {
  for (const cb of queueListeners) cb();
}

export function onQueueChange(cb: () => void) {
  queueListeners.push(cb);
  return () => {
    queueListeners = queueListeners.filter((c) => c !== cb);
  };
}

async function readQueue(): Promise<QueueEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function writeQueue(entries: QueueEntry[]): Promise<void> {
  await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(entries));
  notify();
}

export async function queueLength(): Promise<number> {
  const entries = await readQueue();
  return entries.length;
}

export async function enqueue(
  method: "POST" | "PATCH" | "DELETE",
  path: string,
  opts: {
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined | null>;
  } = {},
): Promise<string> {
  const idempotencyKey = `offline-${uid()}`;
  const entry: QueueEntry = {
    id: uid(),
    method,
    path,
    body: opts.body,
    query: opts.query,
    idempotencyKey,
    createdAt: Date.now(),
    retryCount: 0,
  };
  const entries = await readQueue();
  entries.push(entry);
  await writeQueue(entries);
  return idempotencyKey;
}

/** Remove an entry once the server acknowledges it. */
export async function dequeue(id: string): Promise<void> {
  const entries = await readQueue();
  const filtered = entries.filter((e) => e.id !== id);
  if (filtered.length !== entries.length) {
    await writeQueue(filtered);
  }
}

/** Drain the queue by replaying each entry through `http`. Returns the number
 *  of entries successfully flushed. Entries that fail stay in the queue. */
export async function flush(
  send: (entry: QueueEntry) => Promise<void>,
): Promise<{ flushed: number; remaining: number }> {
  const entries = await readQueue();
  if (entries.length === 0) return { flushed: 0, remaining: 0 };

  let flushed = 0;
  const survivors: QueueEntry[] = [];

  for (const entry of entries) {
    try {
      await send(entry);
      flushed += 1;
    } catch {
      entry.retryCount += 1;
      // Cap retries; drop permanently poisoned entries
      if (entry.retryCount >= 5) {
        console.warn(`Sync queue: dropping entry ${entry.id} after ${entry.retryCount} retries`);
      } else {
        survivors.push(entry);
      }
    }
  }

  await writeQueue(survivors);
  return { flushed, remaining: survivors.length };
}
