import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { deduplicateQuestions } from "@/lib/cbt-question";
import { getMaharahMeta } from "@/lib/maharah";
import type {
  CBTQuestion,
  DifficultyLevel,
  JawabanOption,
  MaharahType,
} from "@/types/materi";

interface ExistingQuestionInput {
  pertanyaan_arab?: unknown;
  stimulus_teks?: unknown;
  stimulus_snippet?: unknown;
}

interface GenerateRequestBody {
  bab_id?: string;
  maharah?: MaharahType;
  jumlah?: number;
  konteks?: string;
  difficulty?: DifficultyLevel;
  existingQuestions?: ExistingQuestionInput[];
}

const VALID_MAHARAH: MaharahType[] = ["qiroah", "istima", "kitabah", "kalam"];
const VALID_DIFFICULTIES: DifficultyLevel[] = ["mudah", "menengah", "sulit"];
const VALID_ANSWERS: JawabanOption[] = ["A", "B", "C", "D"];
const MODEL_FALLBACKS = [
  "gemini-3.5-flash-lite",
  "gemini-3.6-flash",
  "gemini-3.8-flash",
] as const;
const TOTAL_TIMEOUT_MS = 35_000;
const BUSY_ERROR_MESSAGE =
  "Server AI sedang sibuk, silakan klik coba lagi beberapa detik lagi";

const DIFFICULTY_GUIDANCE: Record<DifficultyLevel, string> = {
  mudah:
    "Tingkat Kesulitan MUDAH: Buat kalimat/dialog singkat (1-2 kalimat sederhana), fokus pada makna tersurat langsung yang mudah ditemukan di teks/audio, dan sediakan opsi pengecoh yang jelas berbeda.",
  menengah:
    "Tingkat Kesulitan MENENGAH: Buat cerita/dialog 2-3 kalimat bertema keseharian, uji pemahaman isi dan penerapan kaidah dasar (seperti isim isyarah, dhamir, atau susunan kalimat).",
  sulit:
    "Tingkat Kesulitan SULIT: Buat cerita/dialog 3-4 kalimat bernuansa penalaran (pemahaman tersirat, perbandingan, pengecualian/negasi, atau ketelitian kaidah mudzakkar/mu'annats & susunan kalimat) dengan opsi pengecoh yang cukup mirip namun tetap memakai mufrodat bab tersebut.",
};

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
  const difficulty: DifficultyLevel =
    body.difficulty && VALID_DIFFICULTIES.includes(body.difficulty)
      ? body.difficulty
      : "menengah";
  const jumlah = Math.min(10, Math.max(1, Number(body.jumlah) || 5));
  const konteks = (body.konteks ?? "").trim().slice(0, 3500);

  if (!konteks) {
    return NextResponse.json(
      { error: "Konteks materi wajib diisi agar AI dapat menyusun soal." },
      { status: 400 }
    );
  }

  const rawExisting = Array.isArray(body.existingQuestions)
    ? body.existingQuestions
    : [];
  const existingEntries = rawExisting
    .map((item) => {
      const pertanyaan =
        typeof item?.pertanyaan_arab === "string"
          ? item.pertanyaan_arab.trim()
          : "";
      const rawStimulus =
        typeof item?.stimulus_snippet === "string"
          ? item.stimulus_snippet
          : typeof item?.stimulus_teks === "string"
          ? item.stimulus_teks
          : "";
      const stimulus = rawStimulus.replace(/\s+/g, " ").trim().slice(0, 120);
      return { pertanyaan, stimulus };
    })
    .filter((entry) => entry.pertanyaan.length > 0 || entry.stimulus.length > 0);

  const excludedPertanyaanTexts = existingEntries
    .map((e) => e.pertanyaan)
    .filter(Boolean);

  const existingPromptSection =
    existingEntries.length > 0
      ? `\n\nSOAL YANG SUDAH ADA DI BANK SOAL (DILARANG KERAS membuat pertanyaan, tokoh cerita, skenario, atau inti soal yang sama atau mirip — setiap soal baru wajib berbeda sudut pandang, alur cerita, tokoh, dan kalimatnya):\n${existingEntries
          .slice(0, 60)
          .map(
            (e, i) =>
              `${i + 1}. Soal: ${e.pertanyaan || "-"}${
                e.stimulus ? ` | Stimulus: ${e.stimulus}` : ""
              }`
          )
          .join("\n")}`
      : "";

  const requestCount =
    existingEntries.length > 0 ? Math.min(12, jumlah + 2) : jumlah;

  const maharahMeta = getMaharahMeta(maharah);
  const stimulusRule: Record<MaharahType, string> = {
    qiroah:
      'Field "stimulus_teks" WAJIB berisi paragraf bacaan Arab singkat baru berharakat lengkap sesuai panjang tingkat kesulitan, lalu "pertanyaan_arab" mengacu pada bacaan tersebut.',
    istima:
      'Field "stimulus_teks" WAJIB berisi naskah ucapan/cerita lisan Arab berharakat lengkap sesuai panjang tingkat kesulitan untuk dibacakan pemutar suara, lalu "pertanyaan_arab" menanyakan isi audio itu.',
    kalam:
      'Field "stimulus_teks" WAJIB berisi konteks/potongan dialog Arab berharakat lengkap sesuai tingkat kesulitan, lalu "pertanyaan_arab" meminta respon/kalimat yang tepat.',
    kitabah:
      'Field "stimulus_teks" WAJIB berisi kalimat rumpang, dialog/paragraf singkat, atau kumpulan kata acak Arab berharakat lengkap sesuai tingkat kesulitan sebagai bahan penulisan, lalu "pertanyaan_arab" berisi instruksi/pertanyaan terkait.',
  };

  const prompt = `Buat ${requestCount} soal PG Bahasa Arab (A-D) untuk ${maharahMeta.label}.
Aturan wajib:
1. ${stimulusRule[maharah]}
2. Di semua tingkat kesulitan, mufrodat (kosakata utama) dan kaidah tata bahasa WAJIB tetap bersumber dari materi Bab di bawah — DILARANG menggunakan kosakata sulit di luar cakupan bab.
3. ${DIFFICULTY_GUIDANCE[difficulty]}
4. Buat variasi cerita, tokoh, skenario, dan sudut pandang yang sepenuhnya berbeda antar soal dalam batch ini maupun terhadap soal yang sudah ada.
5. Tata bahasa Arab WAJIB akurat: jaga kesesuaian fi'il & isim mudzakkar/mu'annats (contoh benar: اِشْتَرَتْ فَاطِمَةُ, bukan اِشْتَرَى فَاطِمَةُ).
6. Semua teks Arab (stimulus_teks, pertanyaan_arab, dan opsi berbahasa Arab) WAJIB berharakat lengkap.
7. "instruksi" dan "pembahasan" singkat dalam Bahasa Indonesia; "jawaban_benar" bervariasi ("A"|"B"|"C"|"D").

Materi (${babId}):
${konteks}${existingPromptSection}`;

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
    const mapped: CBTQuestion[] = parsed
      .map((item, idx) => {
        const rawAns = String(item.jawaban_benar ?? "A").toUpperCase().trim();
        const jawaban_benar: JawabanOption = VALID_ANSWERS.includes(
          rawAns as JawabanOption
        )
          ? (rawAns as JawabanOption)
          : "A";

        const stimulusRaw = String(item.stimulus_teks ?? "").trim();
        const pertanyaanArab = String(item.pertanyaan_arab ?? "").trim();

        return {
          id: `ai-${babId}-${maharah}-${timestamp}-${idx + 1}`,
          bab_id: babId,
          maharah,
          instruksi: String(
            item.instruksi ?? "Pilihlah jawaban yang paling tepat!"
          ),
          stimulus_teks: stimulusRaw || null,
          pertanyaan_arab: pertanyaanArab,
          opsi_a: String(item.opsi_a ?? ""),
          opsi_b: String(item.opsi_b ?? ""),
          opsi_c: String(item.opsi_c ?? ""),
          opsi_d: String(item.opsi_d ?? ""),
          jawaban_benar,
          pembahasan: String(item.pembahasan ?? ""),
        };
      })
      .filter((q) => q.pertanyaan_arab.length > 0);

    const uniqueQuestions = deduplicateQuestions(
      mapped,
      excludedPertanyaanTexts
    ).slice(0, jumlah);

    if (uniqueQuestions.length === 0) {
      return NextResponse.json(
        {
          error:
            "Semua soal yang dihasilkan AI terdeteksi mirip/duplikat dengan bank soal yang sudah ada. Silakan klik Buat Pratinjau Soal AI lagi.",
        },
        { status: 422 }
      );
    }

    return NextResponse.json({
      questions: uniqueQuestions,
      filteredDuplicatesCount: mapped.length - uniqueQuestions.length,
    });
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
