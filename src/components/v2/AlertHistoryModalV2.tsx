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
import { V2Modal } from "@/components/v2/V2Modal";
import { formatShortDate, formatStoredTime } from "@/lib/v2/dates";
import type { AlertDeliveryLog } from "@/lib/types";

interface AlertHistoryModalV2Props {
  itemId: string;
  itemTitle: string;
  itemSubtitle?: string;
  onClose: () => void;
}

export function AlertHistoryModalV2({
  itemId,
  itemTitle,
  itemSubtitle,
  onClose,
}: AlertHistoryModalV2Props) {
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

  return (
    <V2Modal
      open
      onClose={onClose}
      ariaLabel={`Alert delivery history for ${itemTitle}`}
      panelClassName="bg-white border-2 border-indigo-200 rounded-3xl max-w-lg w-full shadow-2xl overflow-hidden my-auto max-h-[88vh] flex flex-col"
    >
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
            <p className="text-xs text-indigo-100 mt-0.5 truncate">
              {itemSubtitle}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-white"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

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
            <p className="text-xs text-slate-600">
              As soon as an Email or Push Notification is dispatched for this
              record, its exact Date, Time, Channel, and Status will be logged
              here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-500 px-1">
              <span>Total Dispatched Logs: {logs.length}</span>
              <span>Newest First</span>
            </div>

            {logs.map((log) => (
              <div
                key={log.id}
                className="p-3.5 rounded-2xl bg-slate-50/90 border border-slate-200 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    {log.channel === "email" ? (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-100 text-blue-800 border border-blue-200 font-extrabold text-xs">
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email Sent</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-violet-100 text-violet-800 border border-violet-200 font-extrabold text-xs">
                        <Bell className="w-3.5 h-3.5" />
                        <span>Push Notification</span>
                      </span>
                    )}

                    {log.status === "sent" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-extrabold text-[11px]">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>Delivered</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-800 font-extrabold text-[11px]">
                        <XCircle className="w-3 h-3" />
                        <span>Failed</span>
                      </span>
                    )}
                  </div>

                  <div className="text-right">
                    <div className="font-extrabold text-slate-900 whitespace-nowrap">
                      {formatShortDate(log.sent_at)}
                    </div>
                    <div className="text-xs font-bold text-[#2563EB] whitespace-nowrap">
                      {formatStoredTime(log.sent_at)}
                    </div>
                  </div>
                </div>

                <div className="text-xs text-slate-700 pt-1 border-t border-slate-200/70 space-y-0.5">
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

      <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-900"
        >
          Close Log
        </button>
      </div>
    </V2Modal>
  );
}
