import { CBT_MEDIA_BUCKET, getSupabaseClient } from "@/lib/supabase";

export async function fetchArabicAudioBlob(
  text: string,
  signal?: AbortSignal
): Promise<Blob> {
  const cleanText = text.trim();
  if (!cleanText) {
    throw new Error("Teks stimulus kosong, tidak dapat membuat audio AI.");
  }

  const res = await fetch("/api/generate-audio", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: signal ?? AbortSignal.timeout(40_000),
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
    throw new Error(errMsg);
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

  const isMp3 = blob.type.toLowerCase().includes("mpeg") || blob.type.toLowerCase().includes("mp3");
  const ext = isMp3 ? "mp3" : "wav";
  const contentType = isMp3 ? "audio/mpeg" : "audio/wav";

  const filePath = `${folder}/${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 8)}.${ext}`;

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

// Alias kompatibilitas bila dipanggil dari komponen lain
export const uploadWavBlobToSupabase = uploadAudioBlobToSupabase;
