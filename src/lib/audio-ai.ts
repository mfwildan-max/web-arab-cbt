import { CBT_MEDIA_BUCKET, getSupabaseClient } from "@/lib/supabase";

export class AudioAiError extends Error {
  readonly status?: number;

  constructor(message: string, status?: number) {
    super(message);
    this.name = "AudioAiError";
    this.status = status;
  }
}

export function isAudioQuotaError(err: unknown): boolean {
  if (err instanceof AudioAiError && err.status === 429) {
    return true;
  }
  const msg =
    err instanceof Error
      ? err.message.toUpperCase()
      : typeof err === "string"
      ? err.toUpperCase()
      : "";
  return (
    msg.includes("429") ||
    msg.includes("RESOURCE_EXHAUSTED") ||
    msg.includes("QUOTA")
  );
}

function generateUniqueAudioId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export async function fetchArabicAudioBlob(
  text: string,
  signal?: AbortSignal
): Promise<Blob> {
  const cleanText = text.trim();
  if (!cleanText) {
    throw new AudioAiError(
      "Teks stimulus kosong, tidak dapat membuat audio AI."
    );
  }

  const res = await fetch("/api/generate-audio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: signal ?? AbortSignal.timeout(100_000),
    body: JSON.stringify({ text: cleanText }),
  });

  if (!res.ok) {
    let errMsg = "Gagal membuat audio AI.";
    try {
      const json = (await res.json()) as { error?: string };
      if (json.error) errMsg = json.error;
    } catch {
      // Ignore parse error on non-JSON responses
    }
    throw new AudioAiError(errMsg, res.status);
  }

  return await res.blob();
}

export async function uploadAudioBlobToSupabase(
  blob: Blob,
  folder: string = "ai-audio"
): Promise<string> {
  const client = getSupabaseClient();
  if (!client) {
    throw new Error("Supabase belum dikonfigurasi.");
  }

  const lowerType = blob.type.toLowerCase();
  const isMp3 = lowerType.includes("mpeg") || lowerType.includes("mp3");
  const ext = isMp3 ? "mp3" : "wav";
  const contentType = isMp3 ? "audio/mpeg" : "audio/wav";

  const filePath = `${folder}/studio-kore-${generateUniqueAudioId()}.${ext}`;

  const { error: uploadError } = await client.storage
    .from(CBT_MEDIA_BUCKET)
    .upload(filePath, blob, {
      contentType,
      upsert: false,
    });

  if (uploadError) {
    throw uploadError;
  }

  const { data } = client.storage
    .from(CBT_MEDIA_BUCKET)
    .getPublicUrl(filePath);

  return data.publicUrl;
}

export const uploadWavBlobToSupabase = uploadAudioBlobToSupabase;
