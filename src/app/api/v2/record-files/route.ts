import fs from "fs";
import path from "path";
import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession, listRemindersForUser } from "@/lib/db";
import {
  getSupabaseServiceClient,
  isSupabaseConfigured,
} from "@/lib/supabase";
import {
  detectAllowedFileMime,
  MAX_RECORD_FILE_BYTES,
  mimeToExt,
  sanitizeFileName,
} from "@/lib/v2/phase4-helpers";
import {
  createV2RecordFile,
  deleteV2RecordFile,
  listV2RecordFiles,
  V2_FILES_DIR,
} from "@/lib/v2/store";

const V2_STORAGE_BUCKET = "v2-record-files";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const reminderId = req.nextUrl.searchParams.get("reminder_id") || undefined;
  const files = await listV2RecordFiles(user.id, reminderId);
  return NextResponse.json({ files });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json(
      { error: "Invalid multipart upload." },
      { status: 400 }
    );
  }

  const reminderId = String(formData.get("reminder_id") || "").trim();
  const fileEntry = formData.get("file");
  if (!reminderId || !(fileEntry instanceof File)) {
    return NextResponse.json(
      { error: "reminder_id and file are required." },
      { status: 400 }
    );
  }

  // Verify the authenticated user owns this reminder
  const myReminders = await listRemindersForUser(user.id);
  if (!myReminders.some((r) => r.id === reminderId)) {
    return NextResponse.json(
      { error: "Record not found for this account." },
      { status: 403 }
    );
  }

  if (fileEntry.size <= 0 || fileEntry.size > MAX_RECORD_FILE_BYTES) {
    return NextResponse.json(
      { error: "File must be between 1 byte and 10 MB." },
      { status: 400 }
    );
  }

  const buffer = Buffer.from(await fileEntry.arrayBuffer());
  const detectedMime = detectAllowedFileMime(new Uint8Array(buffer));
  if (!detectedMime) {
    return NextResponse.json(
      {
        error:
          "Only verified PDF, JPG, or PNG files are allowed (checked on server).",
      },
      { status: 415 }
    );
  }

  const fileId = crypto.randomUUID();
  const ext = mimeToExt(detectedMime);
  const safeName = sanitizeFileName(fileEntry.name || `attachment.${ext}`);
  const storagePath = `${user.id}/${reminderId}/${fileId}.${ext}`;

  let uploadedToSupabase = false;
  if (isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { error } = await sb.storage
        .from(V2_STORAGE_BUCKET)
        .upload(storagePath, buffer, {
          contentType: detectedMime,
          upsert: false,
        });
      if (!error) uploadedToSupabase = true;
    } catch {
      // fallback to local private V2 storage directory
    }
  }

  if (!uploadedToSupabase) {
    const localTarget = path.join(V2_FILES_DIR, storagePath);
    fs.mkdirSync(path.dirname(localTarget), { recursive: true });
    fs.writeFileSync(localTarget, buffer);
  }

  const recordFile = await createV2RecordFile({
    id: fileId,
    user_id: user.id,
    reminder_id: reminderId,
    file_name: safeName,
    mime_type: detectedMime,
    size_bytes: buffer.length,
    storage_path: uploadedToSupabase ? `sb:${storagePath}` : `local:${storagePath}`,
  });

  return NextResponse.json({ file: recordFile });
}

export async function DELETE(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!id) {
    return NextResponse.json({ error: "Missing file id" }, { status: 400 });
  }

  const removed = await deleteV2RecordFile(user.id, id);
  if (!removed) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  if (removed.storage_path.startsWith("sb:") && isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      await sb.storage
        .from(V2_STORAGE_BUCKET)
        .remove([removed.storage_path.slice(3)]);
    } catch {
      // ignore storage cleanup failure
    }
  } else if (removed.storage_path.startsWith("local:")) {
    const rel = removed.storage_path.slice(6);
    const full = path.resolve(V2_FILES_DIR, rel);
    if (full.startsWith(path.resolve(V2_FILES_DIR)) && fs.existsSync(full)) {
      try {
        fs.unlinkSync(full);
      } catch {
        // ignore
      }
    }
  }

  return NextResponse.json({ ok: true });
}
