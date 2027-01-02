import fs from "fs";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/db";
import {
  getSupabaseServiceClient,
  isSupabaseConfigured,
} from "@/lib/supabase";
import { getV2RecordFile, V2_FILES_DIR } from "@/lib/v2/store";

const V2_STORAGE_BUCKET = "v2-record-files";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await params;
  const file = await getV2RecordFile(user.id, id);
  if (!file || file.user_id !== user.id) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  if (file.storage_path.startsWith("sb:") && isSupabaseConfigured()) {
    try {
      const sb = getSupabaseServiceClient();
      const { data, error } = await sb.storage
        .from(V2_STORAGE_BUCKET)
        .createSignedUrl(file.storage_path.slice(3), 300); // short-lived 5-min link
      if (!error && data?.signedUrl) {
        return NextResponse.redirect(data.signedUrl, {
          headers: { "Cache-Control": "no-store" },
        });
      }
    } catch {
      return NextResponse.json(
        { error: "Could not create signed link." },
        { status: 500 }
      );
    }
  }

  const rel = file.storage_path.startsWith("local:")
    ? file.storage_path.slice(6)
    : file.storage_path;
  const full = path.resolve(V2_FILES_DIR, rel);
  if (!full.startsWith(path.resolve(V2_FILES_DIR)) || !fs.existsSync(full)) {
    return NextResponse.json({ error: "File missing on disk" }, { status: 404 });
  }

  const bytes = fs.readFileSync(full);
  return new NextResponse(bytes, {
    status: 200,
    headers: {
      "Content-Type": file.mime_type,
      "Content-Disposition": `inline; filename="${file.file_name.replace(/"/g, "")}"`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
