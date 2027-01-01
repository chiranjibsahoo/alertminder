import { NextRequest, NextResponse } from "next/server";
import { getAuthenticatedSession } from "@/lib/db";
import { createV2Note, deleteV2Note, listV2Notes } from "@/lib/v2/store";

export async function GET(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const notes = await listV2Notes(user.id);
  return NextResponse.json({ notes });
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const body = await req.json();
  const content = String(body.content || "").trim();
  if (content.length < 1 || content.length > 400) {
    return NextResponse.json(
      { error: "Note must be between 1 and 400 characters." },
      { status: 400 }
    );
  }
  const note = await createV2Note(user.id, content);
  return NextResponse.json({ note });
}

export async function DELETE(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const id = req.nextUrl.searchParams.get("id") || "";
  if (!id) {
    return NextResponse.json({ error: "Missing note id" }, { status: 400 });
  }
  await deleteV2Note(user.id, id);
  return NextResponse.json({ ok: true });
}
