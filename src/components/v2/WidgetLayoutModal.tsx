"use client";

import React, { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  GripVertical,
  Lock,
  RotateCcw,
  SlidersHorizontal,
} from "lucide-react";
import { V2Modal } from "@/components/v2/V2Modal";
import {
  DEFAULT_WIDGET_ORDER,
  type V2WidgetId,
} from "@/lib/v2/phase4-helpers";

const WIDGET_LABELS: Record<V2WidgetId, { title: string; desc: string }> = {
  today_queue: {
    title: "Due today",
    desc: "Always visible so you never miss urgent items",
  },
  week_strip: {
    title: "7-day week strip",
    desc: "Daily totals and quick date filter",
  },
  summary_cards: {
    title: "Today at a glance & charts",
    desc: "Progress ring and category chart",
  },
  monthly_review: {
    title: "Monthly review",
    desc: "Last month recap and upcoming bills",
  },
  pinned_notes: {
    title: "Pinned notes",
    desc: "Short undated notes with Remind me",
  },
  focus_timer: {
    title: "Focus timer",
    desc: "15 / 25 / 45 minute end-time timer",
  },
  quick_alert: {
    title: "Quick add exact-time alert",
    desc: "1-line quick alert form",
  },
};

export function WidgetLayoutModal({
  open,
  order,
  hidden,
  onSave,
  onClose,
}: {
  open: boolean;
  order: V2WidgetId[];
  hidden: V2WidgetId[];
  onSave: (nextOrder: V2WidgetId[], nextHidden: V2WidgetId[]) => void;
  onClose: () => void;
}) {
  const [draftOrder, setDraftOrder] = useState<V2WidgetId[]>(order);
  const [draftHidden, setDraftHidden] = useState<V2WidgetId[]>(hidden);
  const [draggedId, setDraggedId] = useState<V2WidgetId | null>(null);

  if (!open) return null;

  const move = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= draftOrder.length) return;
    const copy = [...draftOrder];
    const [picked] = copy.splice(idx, 1);
    copy.splice(target, 0, picked);
    setDraftOrder(copy);
  };

  const toggleHide = (id: V2WidgetId) => {
    if (id === "today_queue") return; // Rule (Item 5): Due today cannot be hidden
    setDraftHidden((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleDropOn = (targetId: V2WidgetId) => {
    if (!draggedId || draggedId === targetId) return;
    const copy = [...draftOrder];
    const fromIdx = copy.indexOf(draggedId);
    const toIdx = copy.indexOf(targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, draggedId);
    setDraftOrder(copy);
    setDraggedId(null);
  };

  return (
    <V2Modal
      open={open}
      onClose={onClose}
      ariaLabel="Arrange dashboard"
      panelClassName="bg-white border-[1.5px] border-slate-300 rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4 my-auto"
    >
      <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-200">
        <div>
          <h3 className="text-base font-extrabold text-slate-900 flex items-center gap-2">
            <SlidersHorizontal className="w-4 h-4 text-[#2563EB]" />
            <span>Arrange dashboard</span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Drag cards or use Move up / Move down. &ldquo;Due today&rdquo; always stays visible.
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 text-xl cursor-pointer"
        >
          &times;
        </button>
      </div>

      <div className="space-y-2 max-h-[55vh] overflow-y-auto pr-0.5">
        {draftOrder.map((id, idx) => {
          const meta = WIDGET_LABELS[id];
          const isLocked = id === "today_queue";
          const isHidden = !isLocked && draftHidden.includes(id);

          return (
            <div
              key={id}
              draggable
              onDragStart={() => setDraggedId(id)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDropOn(id)}
              onDragEnd={() => setDraggedId(null)}
              className={`p-3 rounded-xl border-[1.5px] flex items-center justify-between gap-2 transition ${
                isHidden
                  ? "bg-slate-50 border-slate-200 opacity-70"
                  : "bg-white border-slate-300"
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <GripVertical
                  className="w-4 h-4 text-slate-400 shrink-0 cursor-grab"
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-1.5">
                    <span>{meta.title}</span>
                    {isLocked && (
                      <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-blue-50 border border-blue-200 text-[10px] font-extrabold text-[#1d5be0]">
                        <Lock className="w-2.5 h-2.5" />
                        Always on
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 truncate">
                    {meta.desc}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => move(idx, -1)}
                  aria-label={`Move ${meta.title} up`}
                  title="Move up"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-blue-50 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={idx === draftOrder.length - 1}
                  onClick={() => move(idx, 1)}
                  aria-label={`Move ${meta.title} down`}
                  title="Move down"
                  className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border border-slate-300 bg-white hover:bg-blue-50 disabled:opacity-40 cursor-pointer"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  disabled={isLocked}
                  onClick={() => toggleHide(id)}
                  aria-label={
                    isLocked
                      ? "Due today cannot be hidden"
                      : isHidden
                      ? `Show ${meta.title}`
                      : `Hide ${meta.title}`
                  }
                  title={
                    isLocked
                      ? "Due today cannot be hidden"
                      : isHidden
                      ? "Show card"
                      : "Hide card"
                  }
                  className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    isHidden
                      ? "border-slate-300 bg-slate-100 text-slate-500"
                      : "border-blue-200 bg-blue-50 text-[#1d5be0]"
                  }`}
                >
                  {isHidden ? (
                    <EyeOff className="w-4 h-4" />
                  ) : (
                    <Eye className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
        <button
          type="button"
          onClick={() => {
            setDraftOrder([...DEFAULT_WIDGET_ORDER]);
            setDraftHidden([]);
          }}
          className="inline-flex items-center gap-1.5 min-h-[42px] px-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs font-bold cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Restore default</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-4 rounded-xl border border-slate-300 bg-white text-slate-700 text-xs font-bold cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(
                draftOrder,
                draftHidden.filter((id) => id !== "today_queue")
              );
              onClose();
            }}
            className="min-h-[42px] px-4 rounded-xl bg-gradient-to-r from-[#2563EB] to-[#4F46E5] text-white text-xs font-extrabold cursor-pointer"
          >
            Save layout
          </button>
        </div>
      </div>
    </V2Modal>
  );
}
