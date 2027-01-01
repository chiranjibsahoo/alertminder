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

export type V2ThemeMode = "light" | "dark" | "clock";
export type V2Language = "en" | "hi";

export type V2WidgetId =
  | "today_queue"
  | "week_strip"
  | "summary_cards"
  | "monthly_review"
  | "pinned_notes"
  | "focus_timer"
  | "quick_alert";

export const DEFAULT_WIDGET_ORDER: V2WidgetId[] = [
  "today_queue",
  "week_strip",
  "summary_cards",
  "monthly_review",
  "pinned_notes",
  "focus_timer",
  "quick_alert",
];

export interface V2Preferences {
  user_id: string;
  theme_mode: V2ThemeMode;
  language: V2Language;
  widget_order: V2WidgetId[];
  hidden_widgets: V2WidgetId[];
  dismissed_review_month: string | null;
  updated_at: string;
}

export interface V2Note {
  id: string;
  user_id: string;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface V2Budget {
  id: string;
  user_id: string;
  category: string;
  monthly_limit: number;
  updated_at: string;
}

export interface V2UpiLink {
  id: string;
  user_id: string;
  reminder_id: string;
  upi_id: string;
  payee_name: string;
  updated_at: string;
}

export interface V2RecordFile {
  id: string;
  user_id: string;
  reminder_id: string;
  file_name: string;
  mime_type: "application/pdf" | "image/jpeg" | "image/png";
  size_bytes: number;
  storage_path: string;
  created_at: string;
}

interface V2LocalStore {
  payments: V2Payment[];
  snoozes: V2Snooze[];
  reminder_rules: V2ReminderRule[];
  repeat_dispatch_keys: string[];
  history_started_at: string;
  preferences: V2Preferences[];
  notes: V2Note[];
  budgets: V2Budget[];
  upi_links: V2UpiLink[];
  record_files: V2RecordFile[];
}

const DATA_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "alertminder-data")
  : path.join(process.cwd(), "data");
const V2_STORE_PATH = path.join(DATA_DIR, "alertminder-v2-store.json");
export const V2_FILES_DIR = path.join(DATA_DIR, "v2-record-files");

function makeEmptyStore(): V2LocalStore {
  return {
    payments: [],
    snoozes: [],
    reminder_rules: [],
    repeat_dispatch_keys: [],
    history_started_at: new Date().toISOString().slice(0, 10),
    preferences: [],
    notes: [],
    budgets: [],
    upi_links: [],
    record_files: [],
  };
}

function readV2Local(): V2LocalStore {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(V2_STORE_PATH)) {
    const init = makeEmptyStore();
    fs.writeFileSync(V2_STORE_PATH, JSON.stringify(init, null, 2), "utf8");
    return init;
  }
  try {
    const raw = JSON.parse(
      fs.readFileSync(V2_STORE_PATH, "utf8")
    ) as Partial<V2LocalStore>;
    return {
      payments: Array.isArray(raw.payments) ? raw.payments : [],
      snoozes: Array.isArray(raw.snoozes) ? raw.snoozes : [],
      reminder_rules: Array.isArray(raw.reminder_rules)
        ? raw.reminder_rules
        : [],
      repeat_dispatch_keys: Array.isArray(raw.repeat_dispatch_keys)
        ? raw.repeat_dispatch_keys
        : [],
      history_started_at:
        raw.history_started_at || new Date().toISOString().slice(0, 10),
      preferences: Array.isArray(raw.preferences) ? raw.preferences : [],
      notes: Array.isArray(raw.notes) ? raw.notes : [],
      budgets: Array.isArray(raw.budgets) ? raw.budgets : [],
      upi_links: Array.isArray(raw.upi_links) ? raw.upi_links : [],
      record_files: Array.isArray(raw.record_files) ? raw.record_files : [],
    };
  } catch {
    return makeEmptyStore();
  }
}

function writeV2Local(store: V2LocalStore): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(V2_STORE_PATH, JSON.stringify(store, null, 2), "utf8");
}

// ============================================================================
// V2 PAYMENTS (Item 13 & Item 16 & Item 19)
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

export async function hasV2RepeatDispatched(
  dispatchKey: string
): Promise<boolean> {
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

// ============================================================================
// V2 PREFERENCES (Items 4, 5, 19, 27)
// ============================================================================
function normalizePreferences(
  userId: string,
  raw?: Partial<V2Preferences> | null
): V2Preferences {
  const validWidgets = new Set<V2WidgetId>(DEFAULT_WIDGET_ORDER);
  const rawOrder = Array.isArray(raw?.widget_order) ? raw.widget_order : [];
  const filteredOrder = rawOrder.filter((w): w is V2WidgetId =>
    validWidgets.has(w as V2WidgetId)
  );
  const fullOrder: V2WidgetId[] = [
    ...filteredOrder,
    ...DEFAULT_WIDGET_ORDER.filter((w) => !filteredOrder.includes(w)),
  ];
  // Rule (Item 5): "Due today" (today_queue) can NEVER be hidden!
  const rawHidden = Array.isArray(raw?.hidden_widgets)
    ? raw.hidden_widgets
    : [];
  const hidden = rawHidden.filter(
    (w): w is V2WidgetId =>
      validWidgets.has(w as V2WidgetId) && w !== "today_queue"
  );

  return {
    user_id: userId,
    theme_mode:
      raw?.theme_mode === "dark" || raw?.theme_mode === "clock"
        ? raw.theme_mode
        : "light",
    language: raw?.language === "hi" ? "hi" : "en",
    widget_order: fullOrder,
    hidden_widgets: hidden,
    dismissed_review_month: raw?.dismissed_review_month || null,
    updated_at: raw?.updated_at || new Date().toISOString(),
  };
}

export async function getV2Preferences(userId: string): Promise<V2Preferences> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_preferences")
        .select("*")
        .eq("user_id", userId)
        .maybeSingle();
      if (!error && data) {
        return normalizePreferences(userId, data as Partial<V2Preferences>);
      }
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  const found = store.preferences.find((p) => p.user_id === userId);
  return normalizePreferences(userId, found);
}

export async function upsertV2Preferences(
  userId: string,
  patch: Partial<Omit<V2Preferences, "user_id" | "updated_at">>
): Promise<V2Preferences> {
  const current = await getV2Preferences(userId);
  const next = normalizePreferences(userId, {
    ...current,
    ...patch,
    updated_at: new Date().toISOString(),
  });

  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_preferences")
        .upsert(next, { onConflict: "user_id" })
        .select("*")
        .single();
      if (!error && data) {
        return normalizePreferences(userId, data as Partial<V2Preferences>);
      }
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  const idx = store.preferences.findIndex((p) => p.user_id === userId);
  if (idx >= 0) store.preferences[idx] = next;
  else store.preferences.push(next);
  writeV2Local(store);
  return next;
}

// ============================================================================
// V2 PINNED NOTES (Item 18)
// ============================================================================
export async function listV2Notes(userId: string): Promise<V2Note[]> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_notes")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (!error && Array.isArray(data)) return data as V2Note[];
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  return store.notes.filter((n) => n.user_id === userId);
}

export async function createV2Note(
  userId: string,
  content: string
): Promise<V2Note> {
  const now = new Date().toISOString();
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_notes")
        .insert({ user_id: userId, content, pinned: true })
        .select("*")
        .single();
      if (!error && data) return data as V2Note;
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  const created: V2Note = {
    id: crypto.randomUUID(),
    user_id: userId,
    content,
    pinned: true,
    created_at: now,
    updated_at: now,
  };
  store.notes.unshift(created);
  writeV2Local(store);
  return created;
}

export async function deleteV2Note(userId: string, id: string): Promise<void> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      await sb.from("v2_notes").delete().eq("user_id", userId).eq("id", id);
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  store.notes = store.notes.filter(
    (n) => !(n.user_id === userId && n.id === id)
  );
  writeV2Local(store);
}

// ============================================================================
// V2 CATEGORY BUDGETS (Item 17)
// ============================================================================
export async function listV2Budgets(userId: string): Promise<V2Budget[]> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_budgets")
        .select("*")
        .eq("user_id", userId);
      if (!error && Array.isArray(data)) return data as V2Budget[];
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  return store.budgets.filter((b) => b.user_id === userId);
}

export async function upsertV2Budget(
  userId: string,
  category: string,
  monthlyLimit: number
): Promise<V2Budget> {
  const updatedAt = new Date().toISOString();
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_budgets")
        .upsert(
          {
            user_id: userId,
            category,
            monthly_limit: monthlyLimit,
            updated_at: updatedAt,
          },
          { onConflict: "user_id,category" }
        )
        .select("*")
        .single();
      if (!error && data) return data as V2Budget;
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  const idx = store.budgets.findIndex(
    (b) => b.user_id === userId && b.category === category
  );
  const row: V2Budget = {
    id: idx >= 0 ? store.budgets[idx].id : crypto.randomUUID(),
    user_id: userId,
    category,
    monthly_limit: monthlyLimit,
    updated_at: updatedAt,
  };
  if (idx >= 0) store.budgets[idx] = row;
  else store.budgets.push(row);
  writeV2Local(store);
  return row;
}

export async function deleteV2Budget(
  userId: string,
  category: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      await sb
        .from("v2_budgets")
        .delete()
        .eq("user_id", userId)
        .eq("category", category);
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  store.budgets = store.budgets.filter(
    (b) => !(b.user_id === userId && b.category === category)
  );
  writeV2Local(store);
}

// ============================================================================
// V2 UPI LINKS (Item 22)
// ============================================================================
export async function listV2UpiLinks(userId: string): Promise<V2UpiLink[]> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_upi_links")
        .select("*")
        .eq("user_id", userId);
      if (!error && Array.isArray(data)) return data as V2UpiLink[];
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  return store.upi_links.filter((u) => u.user_id === userId);
}

export async function upsertV2UpiLink(input: {
  user_id: string;
  reminder_id: string;
  upi_id: string;
  payee_name: string;
}): Promise<V2UpiLink> {
  const updatedAt = new Date().toISOString();
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_upi_links")
        .upsert(
          { ...input, updated_at: updatedAt },
          { onConflict: "user_id,reminder_id" }
        )
        .select("*")
        .single();
      if (!error && data) return data as V2UpiLink;
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  const idx = store.upi_links.findIndex(
    (u) =>
      u.user_id === input.user_id && u.reminder_id === input.reminder_id
  );
  const row: V2UpiLink = {
    ...input,
    id: idx >= 0 ? store.upi_links[idx].id : crypto.randomUUID(),
    updated_at: updatedAt,
  };
  if (idx >= 0) store.upi_links[idx] = row;
  else store.upi_links.push(row);
  writeV2Local(store);
  return row;
}

export async function deleteV2UpiLink(
  userId: string,
  reminderId: string
): Promise<void> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      await sb
        .from("v2_upi_links")
        .delete()
        .eq("user_id", userId)
        .eq("reminder_id", reminderId);
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  store.upi_links = store.upi_links.filter(
    (u) => !(u.user_id === userId && u.reminder_id === reminderId)
  );
  writeV2Local(store);
}

// ============================================================================
// V2 RECORD FILES (Item 25 — PDF/JPG/PNG <= 10 MB, owner-only)
// ============================================================================
export async function listV2RecordFiles(
  userId: string,
  reminderId?: string
): Promise<V2RecordFile[]> {
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      let q = sb
        .from("v2_record_files")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });
      if (reminderId) q = q.eq("reminder_id", reminderId);
      const { data, error } = await q;
      if (!error && Array.isArray(data)) return data as V2RecordFile[];
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  return store.record_files.filter(
    (f) => f.user_id === userId && (!reminderId || f.reminder_id === reminderId)
  );
}

export async function getV2RecordFile(
  userId: string,
  fileId: string
): Promise<V2RecordFile | null> {
  const all = await listV2RecordFiles(userId);
  return all.find((f) => f.id === fileId) || null;
}

export async function createV2RecordFile(
  input: Omit<V2RecordFile, "id" | "created_at"> & { id?: string }
): Promise<V2RecordFile> {
  const id = input.id || crypto.randomUUID();
  const createdAt = new Date().toISOString();
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb
        .from("v2_record_files")
        .insert({
          id,
          user_id: input.user_id,
          reminder_id: input.reminder_id,
          file_name: input.file_name,
          mime_type: input.mime_type,
          size_bytes: input.size_bytes,
          storage_path: input.storage_path,
        })
        .select("*")
        .single();
      if (!error && data) return data as V2RecordFile;
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  const created: V2RecordFile = {
    id,
    user_id: input.user_id,
    reminder_id: input.reminder_id,
    file_name: input.file_name,
    mime_type: input.mime_type,
    size_bytes: input.size_bytes,
    storage_path: input.storage_path,
    created_at: createdAt,
  };
  store.record_files.unshift(created);
  writeV2Local(store);
  return created;
}

export async function deleteV2RecordFile(
  userId: string,
  fileId: string
): Promise<V2RecordFile | null> {
  const existing = await getV2RecordFile(userId, fileId);
  if (!existing) return null;

  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      await sb
        .from("v2_record_files")
        .delete()
        .eq("user_id", userId)
        .eq("id", fileId);
    } catch {
      // fallback
    }
  }
  const store = readV2Local();
  store.record_files = store.record_files.filter(
    (f) => !(f.user_id === userId && f.id === fileId)
  );
  writeV2Local(store);
  return existing;
}
