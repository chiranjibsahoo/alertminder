import imageCompression from "browser-image-compression";
import {
  extractFieldsFromText,
  type ParsedDocumentFields,
} from "@/lib/document-parser-core";

export {
  CATEGORY_SUBTYPES,
  extractFieldsFromText,
  type ExtractableFieldKey,
  type ParsedDocumentFields,
} from "@/lib/document-parser-core";

export interface ExtractedDocumentData extends ParsedDocumentFields {
  attachment_name: string;
  attachment_type: string;
  attachment_size_kb: number;
  original_size_kb: number;
  attachment_data_url: string | null;
}

function fileToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function runClientPhotoOcr(imageFile: File | Blob): Promise<string> {
  try {
    // Lazy-loaded ONLY when scanning a camera/gallery photo — 0 KB on initial load
    const Tesseract = await import("tesseract.js");
    const result = await Tesseract.recognize(imageFile, "eng");
    return (result?.data?.text || "").trim();
  } catch {
    return "";
  }
}

export async function optimizeAndExtractDocument(
  file: File
): Promise<ExtractedDocumentData> {
  const originalKb = Math.max(1, Math.round((file.size / 1024) * 10) / 10);
  let finalKb = originalKb;
  let dataUrl: string | null = null;

  // Case 1: Camera Scan or Gallery Photo (JPG / PNG / WebP) -> Optimize + Real OCR
  if (file.type.startsWith("image/")) {
    const [compressed, ocrText] = await Promise.all([
      imageCompression(file, {
        maxSizeMB: 0.14,
        maxWidthOrHeight: 1200,
        useWebWorker: true,
      }),
      runClientPhotoOcr(file),
    ]);
    finalKb = Math.max(1, Math.round((compressed.size / 1024) * 10) / 10);
    dataUrl = await fileToDataUrl(compressed);
    const parsed = extractFieldsFromText(ocrText, file.name);
    return {
      ...parsed,
      attachment_name: file.name,
      attachment_type: file.type,
      attachment_size_kb: finalKb,
      original_size_kb: originalKb,
      attachment_data_url: dataUrl,
    };
  }

  // Case 2: PDF Document -> Full Server-Side CMap PDF.js Extraction via unpdf
  if (
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf")
  ) {
    let serverParsed: ParsedDocumentFields | null = null;
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/documents/parse", {
        method: "POST",
        body: fd,
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.parsed) serverParsed = json.parsed;
      }
    } catch {
      // Fallback below
    }

    if (file.size <= 320 * 1024) {
      dataUrl = await fileToDataUrl(file);
    }

    const parsed = serverParsed || extractFieldsFromText("", file.name);
    return {
      ...parsed,
      attachment_name: file.name,
      attachment_type: "application/pdf",
      attachment_size_kb: finalKb,
      original_size_kb: originalKb,
      attachment_data_url: dataUrl,
    };
  }

  // Case 3: Plain text / other
  const plainText = await file.text().catch(() => "");
  const parsed = extractFieldsFromText(plainText, file.name);
  return {
    ...parsed,
    attachment_name: file.name,
    attachment_type: file.type || "application/octet-stream",
    attachment_size_kb: finalKb,
    original_size_kb: originalKb,
    attachment_data_url: null,
  };
}
