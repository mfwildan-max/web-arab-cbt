import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { getMaharahMeta } from "@/lib/maharah";
import type { CBTQuestion, JawabanOption, MaharahType } from "@/types/materi";

interface GenerateRequestBody {
  bab_id?: string;
  maharah?: MaharahType;
  jumlah?: number;
  konteks?: string;
}

const VALID_MAHARAH: MaharahType[] = ["qiroah", "istima", "kitabah", "kalam"];
const VALID_ANSWERS: JawabanOption[] = ["A", "B", "C", "D"];
const MODEL_FALLBACKS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
] as const;
const TOTAL_TIMEOUT_MS = 35_000;
const BUSY_ERROR_MESSAGE =
  "Server AI sedang sibuk, silakan klik coba lagi beberapa detik lagi";

function getErrorStatus(err: unknown): number | null {
  if (!err || typeof err !== "object") return null;
  const rec = err as Record<string, unknown>;
  if (typeof rec.status === "number") return rec.status;
  if (typeof rec.code === "number") return rec.code;
  return null;
}

function isFallbackableError(err: unknown): boolean {
  const status = getErrorStatus(err);
  if (status === 503 || status === 429 || status === 404) {
    return true;
  }
  const msg =
    err instanceof Error
      ? err.message
      : typeof err === "string"
      ? err
      : JSON.stringify(err ?? "");
  const upper = msg.toUpperCase();
  return (
    msg.includes("503") ||
    msg.includes("429") ||
    msg.includes("404") ||
    upper.includes("UNAVAILABLE") ||
    upper.includes("RESOURCE_EXHAUSTED") ||
    upper.includes("NOT_FOUND")
  );
}

function isAbortOrTimeoutError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const name = (err as { name?: string }).name ?? "";
  const msg = err instanceof Error ? err.message : "";
  return name === "AbortError" || msg.includes("TIMEOUT_35S");
}

async function generateWithFallback(
  ai: GoogleGenAI,
  prompt: string,
  signal: AbortSignal
) {
  let lastError: unknown = null;

  for (const model of MODEL_FALLBACKS) {
    if (signal.aborted) {
      throw new Error("TIMEOUT_35S");
    }

    try {
      return await ai.models.generateContent({
        model,
        contents: prompt,
        config: {
          abortSignal: signal,
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                instruksi: { type: Type.STRING },
                stimulus_teks: { type: Type.STRING },
                pertanyaan_arab: { type: Type.STRING },
                opsi_a: { type: Type.STRING },
                opsi_b: { type: Type.STRING },
                opsi_c: { type: Type.STRING },
                opsi_d: { type: Type.STRING },
                jawaban_benar: { type: Type.STRING },
                pembahasan: { type: Type.STRING },
              },
              required: [
                "instruksi",
                "stimulus_teks",
                "pertanyaan_arab",
                "opsi_a",
                "opsi_b",
                "opsi_c",
                "opsi_d",
                "jawaban_benar",
                "pembahasan",
              ],
            },
          },
        },
      });
    } catch (err) {
      lastError = err;
      if (isAbortOrTimeoutError(err)) {
        throw err;
      }
      if (isFallbackableError(err)) {
        continue;
      }
      throw err;
    }
  }

  throw lastError ?? new Error(BUSY_ERROR_MESSAGE);
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.includes("your-gemini-api-key")) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY belum dikonfigurasi di environment variables (.env.local atau Vercel).",
      },
      { status: 500 }
    );
  }

  let body: GenerateRequestBody;
  try {
    body = (await request.json()) as GenerateRequestBody;
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const babId = body.bab_id || "bab-1";
  const maharah: MaharahType =
    body.maharah && VALID_MAHARAH.includes(body.maharah)
      ? body.maharah
      : "qiroah";
  const jumlah = Math.min(10, Math.max(1, Number(body.jumlah) || 5));
  const konteks = (body.konteks ?? "").trim().slice(0, 3500);

  if (!konteks) {
    return NextResponse.json(
      { error: "Konteks materi wajib diisi agar AI dapat menyusun soal." },
      { status: 400 }
    );
  }

  const maharahMeta = getMaharahMeta(maharah);
  const stimulusRule: Record<MaharahType, string> = {
    qiroah:
      'Field "stimulus_teks" WAJIB berisi paragraf bacaan Arab singkat baru (2-4 kalimat berharakat lengkap), lalu "pertanyaan_arab" mengacu pada bacaan tersebut.',
    istima:
      'Field "stimulus_teks" WAJIB berisi naskah ucapan/cerita lisan Arab (1-3 kalimat berharakat lengkap) untuk dibacakan pemutar suara, lalu "pertanyaan_arab" menanyakan isi audio itu.',
    kalam:
      'Field "stimulus_teks" WAJIB berisi konteks/potongan dialog Arab berharakat lengkap, lalu "pertanyaan_arab" meminta respon/kalimat yang tepat.',
    kitabah:
      'Field "stimulus_teks" WAJIB berisi kalimat rumpang atau kumpulan kata acak Arab berharakat lengkap sebagai bahan penulisan, lalu "pertanyaan_arab" berisi instruksi/pertanyaan terkait.',
  };

  const prompt = `Buat ${jumlah} soal PG Bahasa Arab (A-D) untuk ${maharahMeta.label}.
Aturan wajib:
1. ${stimulusRule[maharah]}
2. Pakai mufrodat dari materi di bawah, tetapi buat variasi cerita/tokoh/situasi baru.
3. Tata bahasa Arab WAJIB akurat: jaga kesesuaian fi'il & isim mudzakkar/mu'annats (contoh benar: اِشْتَرَتْ فَاطِمَةُ, bukan اِشْتَرَى فَاطِمَةُ).
4. Semua teks Arab (stimulus_teks, pertanyaan_arab, dan opsi berbahasa Arab) WAJIB berharakat lengkap.
5. "instruksi" dan "pembahasan" singkat dalam Bahasa Indonesia; "jawaban_benar" bervariasi ("A"|"B"|"C"|"D").

Materi (${babId}):
${konteks}`;

  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  try {
    const ai = new GoogleGenAI({ apiKey });

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error("TIMEOUT_35S"));
      }, TOTAL_TIMEOUT_MS);
    });

    const response = await Promise.race([
      generateWithFallback(ai, prompt, controller.signal),
      timeoutPromise,
    ]);

    const rawText = response.text ?? "[]";
    const parsed = JSON.parse(rawText) as Array<Record<string, unknown>>;

    if (!Array.isArray(parsed) || parsed.length === 0) {
      return NextResponse.json(
        { error: "Gemini tidak mengembalikan daftar soal yang valid." },
        { status: 502 }
      );
    }

    const timestamp = Date.now();
    const questions: CBTQuestion[] = parsed.slice(0, jumlah).map((item, idx) => {
      const rawAns = String(item.jawaban_benar ?? "A").toUpperCase().trim();
      const jawaban_benar: JawabanOption = VALID_ANSWERS.includes(
        rawAns as JawabanOption
      )
        ? (rawAns as JawabanOption)
        : "A";

      const stimulusRaw = String(item.stimulus_teks ?? "").trim();

      return {
        id: `ai-${babId}-${maharah}-${timestamp}-${idx + 1}`,
        bab_id: babId,
        maharah,
        instruksi: String(
          item.instruksi ?? "Pilihlah jawaban yang paling tepat!"
        ),
        stimulus_teks: stimulusRaw || null,
        pertanyaan_arab: String(item.pertanyaan_arab ?? ""),
        opsi_a: String(item.opsi_a ?? ""),
        opsi_b: String(item.opsi_b ?? ""),
        opsi_c: String(item.opsi_c ?? ""),
        opsi_d: String(item.opsi_d ?? ""),
        jawaban_benar,
        pembahasan: String(item.pembahasan ?? ""),
      };
    });

    return NextResponse.json({ questions });
  } catch (err) {
    if (isAbortOrTimeoutError(err) || isFallbackableError(err)) {
      return NextResponse.json(
        { error: BUSY_ERROR_MESSAGE },
        { status: 503 }
      );
    }
    const message =
      err instanceof Error
        ? err.message
        : "Terjadi kesalahan saat menghubungi Gemini API.";
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    if (timeoutId) {
      clearTimeout(timeoutId);
    }
  }
}
