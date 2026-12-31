import zlib from "zlib";
import { NextRequest, NextResponse } from "next/server";
import { extractText, getDocumentProxy } from "unpdf";
import { checkQuotaForFeature, getAuthenticatedSession } from "@/lib/db";
import { extractFieldsFromText } from "@/lib/document-parser-core";

function fallbackZlibExtract(pdfBuffer: Buffer): string {
  const latin1 = pdfBuffer.toString("latin1");
  const pieces: string[] = [];
  const grab = (str: string) => {
    const m = str.match(/\((?:\\.|[^()\\]){2,200}\)/g) || [];
    for (const tok of m.slice(0, 500)) {
      pieces.push(tok.slice(1, -1).replace(/\\([()\\])/g, "$1"));
    }
  };
  grab(latin1);
  let pos = 0;
  let streams = 0;
  while (pos < pdfBuffer.length && streams < 60) {
    const sIdx = pdfBuffer.indexOf("stream", pos, "latin1");
    if (sIdx === -1) break;
    let start = sIdx + 6;
    if (pdfBuffer[start] === 0x0d && pdfBuffer[start + 1] === 0x0a) start += 2;
    else if (pdfBuffer[start] === 0x0a) start += 1;
    const eIdx = pdfBuffer.indexOf("endstream", start, "latin1");
    if (eIdx === -1) break;
    pos = eIdx + 9;
    streams++;
    try {
      const inflated = zlib.inflateSync(pdfBuffer.subarray(start, eIdx));
      grab(inflated.toString("latin1"));
    } catch {
      // skip non-flate streams
    }
  }
  return pieces.join(" ").replace(/\s+/g, " ").trim();
}

async function extractFullPdfText(pdfBuffer: Buffer): Promise<string> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(pdfBuffer));
    const { text } = await extractText(pdf, { mergePages: true });
    if (typeof text === "string" && text.trim().length >= 10) {
      return text.trim();
    }
  } catch {
    // Fallback to raw zlib extractor if malformed PDF header
  }
  return fallbackZlibExtract(pdfBuffer);
}

export async function POST(req: NextRequest) {
  const { user } = await getAuthenticatedSession(req);
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const quotaCheck = await checkQuotaForFeature(user, "uploads");
  if (!quotaCheck.allowed) {
    return NextResponse.json(
      {
        error: quotaCheck.reason,
        quota_exceeded: true,
        limit_type: "uploads",
        quota: quotaCheck.quota,
      },
      { status: 402 }
    );
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }
    if (file.size > 10 * 1024 * 1024) {
      return NextResponse.json(
        { error: "File exceeds 10 MB limit" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    let rawText = "";

    if (
      file.type === "application/pdf" ||
      file.name.toLowerCase().endsWith(".pdf")
    ) {
      rawText = await extractFullPdfText(buffer);
    } else if (file.type.startsWith("text/")) {
      rawText = buffer.toString("utf8");
    }

    const parsed = extractFieldsFromText(rawText, file.name);

    return NextResponse.json({
      ok: true,
      parsed,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to parse document",
      },
      { status: 500 }
    );
  }
}
