"use client";

import React, { useEffect, useState } from "react";
import { Pause, Play, RotateCcw, Timer } from "lucide-react";
import { computeRemainingSeconds } from "@/lib/v2/phase4-helpers";

const PRESETS = [15, 25, 45] as const;
const TIMER_STORAGE_KEY = "am_v2_focus_timer_state";

interface StoredFocusState {
  durationMin: number;
  endTimeMs: number | null;
  pausedRemainingSec: number | null;
  linkedLabel: string;
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function FocusTimerCard({
  linkOptions,
  onNotify,
  className = "",
}: {
  linkOptions: { id: string; label: string }[];
  onNotify: (msg: string, type?: "success" | "error") => void;
  className?: string;
}) {
  const [durationMin, setDurationMin] = useState<number>(25);
  const [endTimeMs, setEndTimeMs] = useState<number | null>(null);
  const [remainingSec, setRemainingSec] = useState<number>(25 * 60);
  const [linkedLabel, setLinkedLabel] = useState<string>("");

  // Restore active timer anchored to endTimeMs (survives refresh / tab sleep)
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(TIMER_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<StoredFocusState>;
      const dur =
        parsed.durationMin === 15 ||
        parsed.durationMin === 25 ||
        parsed.durationMin === 45
          ? parsed.durationMin
          : 25;
      Promise.resolve().then(() => {
        setDurationMin(dur);
        if (parsed.linkedLabel) setLinkedLabel(parsed.linkedLabel);
        if (typeof parsed.endTimeMs === "number") {
          const left = computeRemainingSeconds(parsed.endTimeMs, Date.now());
          if (left > 0) {
            setEndTimeMs(parsed.endTimeMs);
            setRemainingSec(left);
          } else {
            setEndTimeMs(null);
            setRemainingSec(0);
          }
        } else if (typeof parsed.pausedRemainingSec === "number") {
          setRemainingSec(parsed.pausedRemainingSec);
        }
      });
    } catch {
      // ignore
    }
  }, []);

  // Recompute strictly from endTimeMs on tick AND visibilitychange so sleeping tabs never drift
  useEffect(() => {
    if (endTimeMs === null) return;
    const sync = () => {
      const left = computeRemainingSeconds(endTimeMs, Date.now());
      setRemainingSec(left);
      if (left <= 0) {
        setEndTimeMs(null);
        try {
          window.localStorage.removeItem(TIMER_STORAGE_KEY);
        } catch {
          // ignore
        }
        onNotify(
          linkedLabel
            ? `Focus session finished for "${linkedLabel}"!`
            : "Focus session finished!"
        );
      }
    };
    sync();
    const id = window.setInterval(sync, 1000);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [endTimeMs, linkedLabel, onNotify]);

  const persist = (next: StoredFocusState) => {
    try {
      window.localStorage.setItem(TIMER_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const selectPreset = (mins: number) => {
    setDurationMin(mins);
    setEndTimeMs(null);
    setRemainingSec(mins * 60);
    persist({
      durationMin: mins,
      endTimeMs: null,
      pausedRemainingSec: mins * 60,
      linkedLabel,
    });
  };

  const handleStart = () => {
    const startSec = remainingSec > 0 ? remainingSec : durationMin * 60;
    const targetEnd = Date.now() + startSec * 1000;
    setEndTimeMs(targetEnd);
    setRemainingSec(startSec);
    persist({
      durationMin,
      endTimeMs: targetEnd,
      pausedRemainingSec: null,
      linkedLabel,
    });
  };

  const handlePause = () => {
    if (endTimeMs === null) return;
    const left = computeRemainingSeconds(endTimeMs, Date.now());
    setEndTimeMs(null);
    setRemainingSec(left);
    persist({
      durationMin,
      endTimeMs: null,
      pausedRemainingSec: left,
      linkedLabel,
    });
  };

  const handleReset = () => {
    setEndTimeMs(null);
    setRemainingSec(durationMin * 60);
    try {
      window.localStorage.removeItem(TIMER_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const isRunning = endTimeMs !== null;
  const totalSec = durationMin * 60;
  const pct = totalSec > 0 ? Math.max(0, Math.min(100, ((totalSec - remainingSec) / totalSec) * 100)) : 0;

  return (
    <section
      aria-label="Focus timer"
      className={`v2-card p-4 sm:p-5 border-t-[3px] border-t-emerald-600 space-y-3 ${className}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-8 h-8 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <Timer className="w-4 h-4" />
          </span>
          <div>
            <h2 className="text-sm font-extrabold text-[#10233f]">
              Focus timer
            </h2>
            <p className="text-xs text-[#4a5d7a]">
              Anchored to exact end time — stays accurate even when your tab sleeps.
            </p>
          </div>
        </div>

        <div className="inline-flex rounded-xl border border-[#d5deea] bg-slate-50 p-0.5 text-xs font-extrabold">
          {PRESETS.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => selectPreset(m)}
              aria-pressed={durationMin === m}
              className={`min-h-[36px] px-3 rounded-lg cursor-pointer transition ${
                durationMin === m
                  ? "bg-[#1d5be0] text-white"
                  : "text-slate-700 hover:bg-white"
              }`}
            >
              {m}m
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl bg-[#f4f8fd] border border-[#d5deea]">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="text-2xl sm:text-3xl font-extrabold text-[#10233f] tabular-nums tracking-tight"
            aria-live="off"
          >
            {formatClock(remainingSec)}
          </div>
          <div className="flex-1 min-w-[140px]">
            <label className="sr-only" htmlFor="v2-focus-link">
              Link to an alert
            </label>
            <select
              id="v2-focus-link"
              value={linkedLabel}
              onChange={(e) => {
                setLinkedLabel(e.target.value);
                persist({
                  durationMin,
                  endTimeMs,
                  pausedRemainingSec: isRunning ? null : remainingSec,
                  linkedLabel: e.target.value,
                });
              }}
              className="w-full px-2.5 py-2 rounded-xl border border-[#d5deea] bg-white text-xs font-semibold text-[#10233f]"
            >
              <option value="">No linked alert (optional)</option>
              {linkOptions.map((opt) => (
                <option key={opt.id} value={opt.label}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isRunning ? (
            <button
              type="button"
              onClick={handlePause}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-extrabold cursor-pointer"
            >
              <Pause className="w-4 h-4" />
              <span>Pause</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 rounded-xl bg-[#1d5be0] hover:bg-[#1748b8] text-white text-xs font-extrabold cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Start</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset timer"
            className="min-w-[42px] min-h-[42px] flex items-center justify-center rounded-xl border border-[#d5deea] bg-white hover:bg-slate-100 text-slate-700 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="w-full h-2 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
        <div
          className="h-full rounded-full bg-emerald-600 transition-all duration-300"
          style={{ width: `${pct}%` }}
        />
      </div>
    </section>
  );
}
