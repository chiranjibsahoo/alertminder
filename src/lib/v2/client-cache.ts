"use client";

import type { CustomAlert, Reminder, UserProfile } from "@/lib/types";
import type {
  V2Budget,
  V2Note,
  V2Payment,
  V2Preferences,
  V2Snooze,
} from "@/lib/v2/store";

export interface V2ClientSnapshot {
  user: UserProfile | null;
  reminders: Reminder[];
  alerts: CustomAlert[];
  snoozes: V2Snooze[];
  preferences: V2Preferences | null;
  notes: V2Note[];
  payments: V2Payment[];
  historyStartDate: string;
  budgets: V2Budget[];
  fetchedAt: number;
}

const SESSION_KEY = "am_v2_bootstrap_cache_v1";
const STALE_MS = 25_000; // Revalidate silently in background after 25s

let memoryCache: V2ClientSnapshot | null = null;
let inflightPromise: Promise<V2ClientSnapshot | null> | null = null;
const listeners = new Set<() => void>();

function notifyListeners() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // ignore subscriber errors
    }
  }
}

function hydrateFromSession(): V2ClientSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<V2ClientSnapshot>;
    if (!parsed || !Array.isArray(parsed.reminders) || !Array.isArray(parsed.alerts)) {
      return null;
    }
    return {
      user: parsed.user || null,
      reminders: parsed.reminders,
      alerts: parsed.alerts,
      snoozes: Array.isArray(parsed.snoozes) ? parsed.snoozes : [],
      preferences: parsed.preferences || null,
      notes: Array.isArray(parsed.notes) ? parsed.notes : [],
      payments: Array.isArray(parsed.payments) ? parsed.payments : [],
      historyStartDate:
        parsed.historyStartDate || new Date().toISOString().slice(0, 10),
      budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
      fetchedAt: typeof parsed.fetchedAt === "number" ? parsed.fetchedAt : 0,
    };
  } catch {
    return null;
  }
}

function saveToSession(snap: V2ClientSnapshot) {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(snap));
  } catch {
    // ignore quota errors
  }
}

export function getV2CacheSnapshot(): V2ClientSnapshot | null {
  if (memoryCache) return memoryCache;
  const restored = hydrateFromSession();
  if (restored) {
    memoryCache = restored;
    return memoryCache;
  }
  return null;
}

export function isV2CacheFresh(): boolean {
  const snap = getV2CacheSnapshot();
  if (!snap) return false;
  return Date.now() - snap.fetchedAt < STALE_MS;
}

export function subscribeV2Cache(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function patchV2Cache(
  updater: (prev: V2ClientSnapshot) => V2ClientSnapshot
): void {
  const current = getV2CacheSnapshot();
  if (!current) return;
  memoryCache = updater(current);
  saveToSession(memoryCache);
  notifyListeners();
}

export function clearV2Cache(): void {
  memoryCache = null;
  inflightPromise = null;
  if (typeof window !== "undefined") {
    try {
      window.sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
  }
  notifyListeners();
}

/**
 * Fetches all V2 data in a single parallel round-trip, deduplicating concurrent calls.
 * When `force` is false and fresh cache exists, returns immediately with 0 network latency.
 */
export async function fetchV2Bootstrap(
  force = false
): Promise<V2ClientSnapshot | null> {
  if (!force && isV2CacheFresh()) {
    return getV2CacheSnapshot();
  }
  if (inflightPromise) return inflightPromise;

  inflightPromise = fetch("/api/v2/bootstrap", { cache: "no-store" })
    .then(async (res) => {
      if (!res.ok) return null;
      const data = await res.json();
      const snap: V2ClientSnapshot = {
        user: data.user || null,
        reminders: Array.isArray(data.reminders) ? data.reminders : [],
        alerts: Array.isArray(data.alerts) ? data.alerts : [],
        snoozes: Array.isArray(data.snoozes) ? data.snoozes : [],
        preferences: data.preferences || null,
        notes: Array.isArray(data.notes) ? data.notes : [],
        payments: Array.isArray(data.payments) ? data.payments : [],
        historyStartDate:
          data.historyStartDate || new Date().toISOString().slice(0, 10),
        budgets: Array.isArray(data.budgets) ? data.budgets : [],
        fetchedAt: Date.now(),
      };
      memoryCache = snap;
      saveToSession(snap);
      notifyListeners();
      return snap;
    })
    .catch(() => null)
    .finally(() => {
      inflightPromise = null;
    });

  return inflightPromise;
}

export function prefetchV2Bootstrap(): void {
  if (typeof window === "undefined") return;
  if (isV2CacheFresh() || inflightPromise) return;
  void fetchV2Bootstrap(false);
}
