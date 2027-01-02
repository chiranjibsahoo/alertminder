"use client";

import React, { useEffect, useState } from "react";
import {
  BellPlus,
  Pin,
  Plus,
  ShieldAlert,
  Trash2,
  X,
} from "lucide-react";
import { getDefaultLocalDateTimeInput } from "@/lib/v2/dates";
import {
  fetchV2Bootstrap,
  getV2CacheSnapshot,
  patchV2Cache,
} from "@/lib/v2/client-cache";
import type { V2Note } from "@/lib/v2/store";

export function PinnedNotesCard({
  onAlertCreated,
  onNotify,
  className = "",
}: {
  onAlertCreated: () => Promise<void>;
  onNotify: (msg: string, type?: "success" | "error") => void;
  className?: string;
}) {
  const cached = getV2CacheSnapshot();
  const [notes, setNotes] = useState<V2Note[]>(() => cached?.notes ?? []);
  const [loading, setLoading] = useState(!cached);
  const [draft, setDraft] = useState("");
  const [saving, setSaving] = useState(false);

  const [remindNote, setRemindNote] = useState<V2Note | null>(null);
  const [remindWhen, setRemindWhen] = useState(() =>
    getDefaultLocalDateTimeInput()
  );
  const [creatingAlert, setCreatingAlert] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchV2Bootstrap(false)
      .then((snap) => {
        if (alive && snap) setNotes(snap.notes);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, []);

  const handleAddNote = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content) return;
    setSaving(true);
    try {
      const res = await fetch("/api/v2/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });
      if (!res.ok) throw new Error("Failed");
      const data = await res.json();
      if (data.note) {
        setNotes((prev) => [data.note, ...prev]);
        patchV2Cache((c) => ({ ...c, notes: [data.note, ...c.notes] }));
      }
      setDraft("");
      onNotify("Pinned note saved.");
    } catch {
      onNotify("Could not save note.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteNote = async (id: string) => {
    const prev = notes;
    setNotes((curr) => curr.filter((n) => n.id !== id));
    patchV2Cache((c) => ({ ...c, notes: c.notes.filter((n) => n.id !== id) }));
    try {
      const res = await fetch(`/api/v2/notes?id=${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (!res.ok) setNotes(prev);
    } catch {
      setNotes(prev);
    }
  };

  const handleConvertToAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remindNote) return;
    setCreatingAlert(true);
    try {
      const dt = new Date(remindWhen);
      if (Number.isNaN(dt.getTime())) {
        onNotify("Please choose a valid date and time.", "error");
        return;
      }
      const res = await fetch("/api/custom-alerts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: remindNote.content.slice(0, 120),
          alert_type: "Personal Task",
          alert_at: dt.toISOString(),
          notify_email: true,
          notify_push: true,
          sync_google_calendar: true,
        }),
      });
      if (!res.ok) throw new Error("Failed");
      setRemindNote(null);
      await onAlertCreated();
      onNotify("Note converted into a scheduled alert.");
    } catch {
      onNotify("Could not create alert from note.", "error");
    } finally {
      setCreatingAlert(false);
    }
  };

  return (
    <section
      aria-label="Pinned notes"
      className={`v2-card p-4 sm:p-5 border-t-[3px] border-t-amber-500 space-y-3 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
            <Pin className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-[#10233f]">
              Pinned notes
            </h2>
            <p className="text-xs text-[#4a5d7a]">
              Short undated reminders. Click &ldquo;Remind me&rdquo; anytime to schedule one.
            </p>
          </div>
        </div>
      </div>

      {/* Security Warning required by Item 18 */}
      <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-950">
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0" />
        <span>Do not store passwords or PINs here.</span>
      </div>

      <form onSubmit={handleAddNote} className="flex gap-2">
        <input
          type="text"
          maxLength={300}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Jot down a quick note (e.g., Check policy nomination)…"
          aria-label="New pinned note"
          className="flex-1 min-w-0 px-3.5 py-2.5 rounded-xl border border-[#d5deea] bg-white text-sm text-[#10233f]"
        />
        <button
          type="submit"
          disabled={saving || !draft.trim()}
          className="inline-flex items-center gap-1 min-h-[44px] px-4 rounded-xl bg-[#1d5be0] hover:bg-[#1748b8] text-white text-sm font-bold disabled:opacity-50 cursor-pointer shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Pin</span>
        </button>
      </form>

      {remindNote && (
        <form
          onSubmit={handleConvertToAlert}
          className="p-3 rounded-2xl bg-blue-50 border border-blue-200 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-blue-950 truncate">
              Remind me: &ldquo;{remindNote.content}&rdquo;
            </span>
            <button
              type="button"
              onClick={() => setRemindNote(null)}
              aria-label="Cancel"
              className="p-1 rounded-lg text-slate-600 hover:bg-blue-100 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="datetime-local"
              value={remindWhen}
              onChange={(e) => setRemindWhen(e.target.value)}
              required
              className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-blue-300 bg-white text-sm"
            />
            <button
              type="submit"
              disabled={creatingAlert}
              className="min-h-[42px] px-4 rounded-xl bg-[#1d5be0] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {creatingAlert ? "Scheduling…" : "Set Alert"}
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="v2-skeleton h-12 rounded-xl" />
      ) : notes.length === 0 ? (
        <p className="text-xs text-[#4a5d7a] py-1">
          No pinned notes yet. Add a quick note above.
        </p>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {notes.map((n) => (
            <div
              key={n.id}
              className="p-3 rounded-2xl bg-[#f4f8fd] border border-[#d5deea] flex items-start justify-between gap-2"
            >
              <p className="text-sm text-[#10233f] font-medium break-words min-w-0 flex-1">
                {n.content}
              </p>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    setRemindNote(n);
                    setRemindWhen(getDefaultLocalDateTimeInput());
                  }}
                  title="Turn into an alert"
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg bg-white border border-[#d5deea] hover:border-[#1d5be0] text-[#1d5be0] text-xs font-bold cursor-pointer"
                >
                  <BellPlus className="w-3.5 h-3.5" />
                  <span>Remind me</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteNote(n.id)}
                  aria-label="Delete note"
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-rose-50 hover:text-rose-700 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
