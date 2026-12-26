import { NextResponse } from "next/server";
import { getDb, getFiles } from "@/lib/db";
import { authenticateRequest, isSameOrigin } from "@/lib/auth";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};

export async function POST(request: Request) {
  if (!isSameOrigin(request)) return NextResponse.json({ ok: false, error: "Request origin is not allowed." }, { status: 403 });
  try {
    const db = await getDb();
    const user = await authenticateRequest(db, request);
    if (!user) return NextResponse.json({ ok: false, error: "Please log in to continue." }, { status: 401 });
    const form = await request.formData();
    const kind = String(form.get("kind") ?? "");
    const file = form.get("file");
    if (!(file instanceof File)) throw new Error("Choose a file to upload.");
    if (kind === "prescription" && user.role !== "customer") throw new Error("Only patients can upload prescriptions.");
    if (kind === "licence" && user.role !== "pharmacy") throw new Error("Only pharmacy partners can upload licence documents.");
    if (!["prescription", "licence"].includes(kind)) throw new Error("Unknown upload type.");
    const ext = ALLOWED[file.type];
    if (!ext) throw new Error("Upload a JPG, PNG, WebP or PDF file.");
    if (file.size > MAX_BYTES) throw new Error("The file is larger than 5 MB. Please upload a smaller file.");
    if (file.size === 0) throw new Error("The selected file is empty.");

    const folder = kind === "prescription" ? "prescriptions" : "licences";
    const fileKey = `${folder}/${user.id}/${crypto.randomUUID()}.${ext}`;
    const bytes = await file.arrayBuffer();
    const r2 = await getFiles();
    await r2.put(fileKey, bytes, {
      httpMetadata: { contentType: file.type },
      customMetadata: { uploadedBy: user.id, originalName: file.name.slice(0, 120) },
    });
    return NextResponse.json(
      { ok: true, data: { fileKey, fileName: file.name.slice(0, 120), fileType: file.type } },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Upload failed. Please try again.";
    return NextResponse.json({ ok: false, error: message }, { status: 400 });
  }
}
