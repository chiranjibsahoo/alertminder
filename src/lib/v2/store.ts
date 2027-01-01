import fs from "fs";
import os from "os";
import path from "path";
import crypto from "crypto";
import {
  getSupabaseServiceClient,
  isSupabaseConfigured,
} from "@/lib/supabase";

export interface V2Payment {
  id: string;
  user_id: string;
  reminder_id: string | null;
  title: string;
  category: string;
  amount: number;
  due_date: string;
  paid_at: string;
  billing_month: string; // YYYY-MM
}

export interface V2Snooze {
  id: string;
  user_id: string;
  item_kind: "bill" | "alert";
  item_id: string;
  snooze_until: string; // ISO
  created_at: string;
}

export interface V2ReminderRule {
  id: string;
  user_id: string;
  reminder_id: string;
  remind_7d: boolean;
  remind_3d: boolean;
  remind_1d: boolean;
  remind_due: boolean;
  remind_daily_late: boolean;
  updated_at: string;
}

interface V2LocalStore {
  payments: V2Payment[];
  snoozes: V2Snooze[];
  reminder_rules: V2ReminderRule[];
  repeat_dispatch_keys: string[];
  history_started_at: string;
}

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "alertminder-data")
  : path.join(process.cwd(), "data");
const V2_STORE_PATH = path.join(DATA_DIR, "alertminder-v2-store.json");

function readV2Local(): V2LocalStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(V2_STORE_PATH)) {
    const init: V2LocalStore = {
      payments: [],
      snoozes: [],
      reminder_rules: [],
      repeat_dispatch_keys: [],
      history_started_at: new Date().toISOString().slice(0, 10),
    };
    fs.writeFileSync(V2_STORE_PATH, JSON.stringify(init, null, 2), "utf8");
    return init;
  }
  try {
    const raw = JSON.parse(fs.readFileSync(V2_STORE_PATH, "utf8")) as Partial<V2LocalStore>;
    return {
      payments: Array.isArray(raw.payments) ? raw.payments : [],
      snoozes: Array.isArray(raw.snoozes) ? raw.snoozes : [],
      reminder_rules: Array.isArray(raw.reminder_rules) ? raw.reminder_rules : [],
      repeat_dispatch_keys: Array.isArray(raw.repeat_dispatch_keys)
        ? raw.repeat_dispatch_keys
        : [],
      history_started_at:
        raw.history_started_at || new Date().toISOString().slice(0, 10),
    };
  } catch {
    return {
      payments: [],
      snoozes: [],
      reminder_rules: [],
      repeat_dispatch_keys: [],
      history_started_at: new Date().toISOString().slice(0, 10),
    };
  }
}

function writeV2Local(store: V2LocalStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(V2_STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

// ============================================================================
// V2 PAYMENTS (Item 13)
// ============================================================================
export async function listV2Payments(
  userId: string,
  month?: string
): Promise<{ payments: V2Payment[]; historyStartDate: string }> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      let q = sb
        .from("v2_payments")
        .select("*")
        .eq("user_id", userId)
        .order("paid_at", { ascending: false });
      if (month) q = q.eq("billing_month", month);
      const { data, error } = await q;
      if (!error && Array.isArray(data)) {
        const rows = data as V2Payment[];
        const earliest = rows.length
          ? rows[rows.length - 1].paid_at.slice(0, 10)
          : new Date().toISOString().slice(0, 10);
        return { payments: rows, historyStartDate: earliest };
      }
    } catch {
      // fallback to local V2 store if migration not yet applied
    }
  }
  const store = readV2Local();
  const mine = store.payments.filter(
    (p) => p.user_id === userId && (!month || p.billing_month === month)
  );
  return {
    payments: mine,
    historyStartDate: store.history_started_at,
  };
}

export async function recordV2Payment(
  input: Omit<V2Payment, "id" | "paid_at">
): Promise<V2Payment> {
  const paidAt = new Date().toISOString();
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_payments")
        .insert({ ...input, paid_at: paidAt })
        .select("*")
        .single();
      if (!error && data) return data as V2Payment;
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  const created: V2Payment = {
    ...input,
    id: crypto.randomUUID(),
    paid_at: paidAt,
  };
  store.payments.unshift(created);
  writeV2Local(store);
  return created;
}

// ============================================================================
// V2 SNOOZES (Item 14)
// ============================================================================
export async function listActiveV2Snoozes(userId: string): Promise<V2Snooze[]> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_snoozes")
        .select("*")
        .eq("user_id", userId)
        .gt("snooze_until", nowIso);
      if (!error && Array.isArray(data)) return data as V2Snooze[];
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  const nowMs = Date.now();
  return store.snoozes.filter(
    (s) => s.user_id === userId && new Date(s.snooze_until).getTime() > nowMs
  );
}

export async function upsertV2Snooze(input: {
  user_id: string;
  item_kind: "bill" | "alert";
  item_id: string;
  snooze_until: string;
}): Promise<V2Snooze> {
  const nowIso = new Date().toISOString();
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_snoozes")
        .upsert(
          {
            user_id: input.user_id,
            item_kind: input.item_kind,
            item_id: input.item_id,
            reminder_id: input.item_kind === "bill" ? input.item_id : null,
            snooze_until: input.snooze_until,
          },
          { onConflict: "user_id,item_kind,item_id" }
        )
        .select("*")
        .single();
      if (!error && data) return data as V2Snooze;
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  const existingIdx = store.snoozes.findIndex(
    (s) =>
      s.user_id === input.user_id &&
      s.item_kind === input.item_kind &&
      s.item_id === input.item_id
  );
  const row: V2Snooze = {
    id: existingIdx >= 0 ? store.snoozes[existingIdx].id : crypto.randomUUID(),
    user_id: input.user_id,
    item_kind: input.item_kind,
    item_id: input.item_id,
    snooze_until: input.snooze_until,
    created_at: nowIso,
  };
  if (existingIdx >= 0) store.snoozes[existingIdx] = row;
  else store.snoozes.push(row);
  writeV2Local(store);
  return row;
}

export async function deleteV2Snooze(
  userId: string,
  itemKind: "bill" | "alert",
  itemId: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      await sb
        .from("v2_snoozes")
        .delete()
        .eq("user_id", userId)
        .eq("item_kind", itemKind)
        .eq("item_id", itemId);
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  store.snoozes = store.snoozes.filter(
    (s) =>
      !(
        s.user_id === userId &&
        s.item_kind === itemKind &&
        s.item_id === itemId
      )
  );
  writeV2Local(store);
}

// ============================================================================
// V2 REPEAT REMINDER RULES (Item 21)
// ============================================================================
export async function listV2ReminderRules(
  userId?: string
): Promise<V2ReminderRule[]> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      let q = sb.from("v2_reminder_rules").select("*");
      if (userId) q = q.eq("user_id", userId);
      const { data, error } = await q;
      if (!error && Array.isArray(data)) return data as V2ReminderRule[];
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  return userId
    ? store.reminder_rules.filter((r) => r.user_id === userId)
    : store.reminder_rules;
}

export async function upsertV2ReminderRule(
  input: Omit<V2ReminderRule, "id" | "updated_at">
): Promise<V2ReminderRule> {
  const updatedAt = new Date().toISOString();
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_reminder_rules")
        .upsert(
          { ...input, updated_at: updatedAt },
          { onConflict: "user_id,reminder_id" }
        )
        .select("*")
        .single();
      if (!error && data) return data as V2ReminderRule;
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  const idx = store.reminder_rules.findIndex(
    (r) => r.user_id === input.user_id && r.reminder_id === input.reminder_id
  );
  const row: V2ReminderRule = {
    ...input,
    id: idx >= 0 ? store.reminder_rules[idx].id : crypto.randomUUID(),
    updated_at: updatedAt,
  };
  if (idx >= 0) store.reminder_rules[idx] = row;
  else store.reminder_rules.push(row);
  writeV2Local(store);
  return row;
}

export async function hasV2RepeatDispatched(dispatchKey: string): Promise<boolean> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data } = await sb
        .from("v2_repeat_dispatch_log")
        .select("id")
        .eq("dispatch_key", dispatchKey)
        .maybeSingle();
      if (data) return true;
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  return store.repeat_dispatch_keys.includes(dispatchKey);
}

export async function markV2RepeatDispatched(
  userId: string,
  reminderId: string,
  dispatchKey: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      await sb.from("v2_repeat_dispatch_log").insert({
        user_id: userId,
        reminder_id: reminderId,
        dispatch_key: dispatchKey,
      });
      return;
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  if (!store.repeat_dispatch_keys.includes(dispatchKey)) {
    store.repeat_dispatch_keys.push(dispatchKey);
    writeV2Local(store);
  }
}
