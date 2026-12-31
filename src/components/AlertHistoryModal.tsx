"use client";

import React, { useEffect, useState } from "react";
import {
  Bell,
  CheckCircle2,
  Clock,
  History,
  Mail,
  X,
  XCircle,
} from "lucide-react";
import type { AlertDeliveryLog } from "@/lib/types";

interface AlertHistoryModalProps {
  itemId: string;
  itemTitle: string;
  itemSubtitle?: string;
  onClose: () => void;
}

export function AlertHistoryModal({
  itemId,
  itemTitle,
  itemSubtitle,
  onClose,
}: AlertHistoryModalProps) {
  const [logs, setLogs] = useState<AlertDeliveryLog[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    fetch(`/api/alert-logs?item_id=${encodeURIComponent(itemId)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : { logs: [] }))
      .then((data) => {
        if (active) setLogs(data.logs || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [itemId]);

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });

  const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="bg-white border-2 border-indigo-200 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden my-auto max-h-[88vh] flex flex-col animate-fade-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 sm:p-5 bg-gradient-to-r from-[#1D4ED8] via-[#4F46E5] to-[#7C3AED] text-white flex items-start justify-between gap-3">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-400 text-slate-950 text-[10px] font-extrabold uppercase tracking-wider mb-1">
              <History className="w-3 h-3" />
              Alert Delivery History Log
            </span>
            <h3 className="text-base sm:text-lg font-extrabold truncate">
              {itemTitle}
            </h3>
            {itemSubtitle && (
              <p className="text-[11px] text-indigo-100 mt-0.5 truncate">
                {itemSubtitle}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-3 text-xs">
          {loading ? (
            <div className="py-10 text-center text-slate-500 font-semibold">
              Loading alert delivery logs...
            </div>
          ) : logs.length === 0 ? (
            <div className="py-8 px-4 rounded-2xl bg-slate-50 border-2 border-dashed border-slate-200 text-center space-y-2">
              <Clock className="w-7 h-7 text-slate-400 mx-auto" />
              <div className="font-extrabold text-slate-800 text-sm">
                No Alert Sent Yet
              </div>
              <p className="text-[11px] text-slate-500">
                As soon as an Email or Push Notification is dispatched for this
                record, its exact Date, Time, Channel, and Status will be logged
                here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-slate-500 px-1">
                <span>Total Dispatched Logs: {logs.length}</span>
                <span>Newest First</span>
              </div>

              {logs.map((log) => (
                <div
                  key={log.id}
                  className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200 hover:border-blue-300 transition space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      {log.channel === "email" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 border border-blue-200 font-extrabold text-[11px]">
                          <Mail className="w-3.5 h-3.5" />
                          <span>Email Sent</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-100 text-violet-800 border border-violet-200 font-extrabold text-[11px]">
                          <Bell className="w-3.5 h-3.5" />
                          <span>Push Notification</span>
                        </span>
                      )}

                      {log.status === "sent" ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[10px]">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Delivered</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-extrabold text-[10px]">
                          <XCircle className="w-3 h-3" />
                          <span>Failed</span>
                        </span>
                      )}
                    </div>

                    <div className="text-right">
                      <div className="font-extrabold text-slate-900">
                        {formatDate(log.sent_at)}
                      </div>
                      <div className="text-[11px] font-bold text-[#2563EB]">
                        {formatTime(log.sent_at)}
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-slate-700 pt-1 border-t border-slate-200/70 space-y-0.5">
                    <div>
                      <strong>To:</strong> {log.recipient}
                    </div>
                    <div className="text-slate-600">{log.message}</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
          >
            Close Log
          </button>
        </div>
      </div>
    </div>
  );
}
