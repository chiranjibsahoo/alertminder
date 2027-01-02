"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  ExternalLink,
  FileImage,
  FileText,
  Paperclip,
  Trash2,
  Upload,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { MAX_RECORD_FILE_BYTES } from "@/lib/v2/phase4-helpers";
import type { V2RecordFile } from "@/lib/v2/store";

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function RecordFilesPanel({ reminderId }: { reminderId: string }) {
  const { notify } = useAuth();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [files, setFiles] = useState<V2RecordFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch(`/api/v2/record-files?reminder_id=${encodeURIComponent(reminderId)}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (alive && Array.isArray(data?.files)) setFiles(data.files);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [reminderId]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (file.size > MAX_RECORD_FILE_BYTES) {
      notify("File exceeds the 10 MB maximum limit.", "error");
      return;
    }

    setUploading(true);
    try {
      const form = new FormData();
      form.set("reminder_id", reminderId);
      form.set("file", file);
      const res = await fetch("/api/v2/record-files", {
        method: "POST",
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        notify(data.error || "Could not upload file.", "error");
        return;
      }
      if (data.file) setFiles((prev) => [data.file, ...prev]);
      notify(`Attached "${file.name}".`);
    } catch {
      notify("Could not upload file.", "error");
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    const prev = files;
    setFiles((curr) => curr.filter((f) => f.id !== id));
    try {
      const res = await fetch(
        `/api/v2/record-files?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        setFiles(prev);
        notify("Could not remove attachment.", "error");
      } else {
        notify("Attachment removed.");
      }
    } catch {
      setFiles(prev);
    }
  };

  return (
    <div className="p-4 rounded-xl bg-slate-50 border-[1.5px] border-slate-200 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="font-extrabold text-slate-900 flex items-center gap-1.5">
            <Paperclip className="w-4 h-4 text-[#2563EB]" />
            <span>Attached files ({files.length})</span>
          </div>
          <p className="text-[11px] text-slate-600 mt-0.5">
            Private PDF, JPG, or PNG files up to 10 MB — owner-only access with server file-type checks.
          </p>
        </div>

        <div>
          <input
            ref={inputRef}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
            onChange={handleFileSelected}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => inputRef.current?.click()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg bg-white border border-blue-300 hover:bg-blue-50 text-[#1d5be0] font-bold cursor-pointer disabled:opacity-50"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{uploading ? "Uploading…" : "Attach file"}</span>
          </button>
        </div>
      </div>

      {loading ? (
        <div className="v2-skeleton h-10 rounded-xl" />
      ) : files.length === 0 ? (
        <div className="text-[11px] text-slate-500">
          No extra files attached to this record yet.
        </div>
      ) : (
        <div className="space-y-1.5">
          {files.map((f) => (
            <div
              key={f.id}
              className="p-2.5 rounded-xl bg-white border border-slate-200 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                {f.mime_type === "application/pdf" ? (
                  <FileText className="w-4 h-4 text-rose-600 shrink-0" />
                ) : (
                  <FileImage className="w-4 h-4 text-blue-600 shrink-0" />
                )}
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 truncate">
                    {f.file_name}
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {formatFileSize(f.size_bytes)} &middot; Private link
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <a
                  href={`/api/v2/record-files/${encodeURIComponent(f.id)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 rounded-lg bg-blue-50 border border-blue-200 text-[#1d5be0] font-bold"
                >
                  <span>Open</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => handleDelete(f.id)}
                  aria-label={`Delete ${f.file_name}`}
                  className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
