import { NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { deduplicateQuestions } from "@/lib/cbt-question";
import { getMaharahMeta } from "@/lib/maharah";
import { isTryoutBabId } from "@/lib/tryout";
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
  maharah?: MaharahType | "semua";
  mode?: "bab" | "tryout";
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
const TOTAL_TIMEOUT_MS = 45_000;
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
  return name === "AbortError" || msg.includes("TIMEOUT_GEN");
}

/**
 * Membersihkan huruf Latin/Inggris yang tidak sengaja menyelip ke teks Arab AI
 * (seperti pola korupsi "هisو" / "هisي" atau kata Latin nyasar).
 */
function sanitizeArabicQuestionText(input: string): string {
  if (!input) return "";

  const fixedPronouns = input
    .replace(/ه[\u064B-\u065F\u0670]*is[\u064B-\u065F\u0670]*و[\u064B-\u065F\u0670]*/gi, "هُوَ")
    .replace(/ه[\u064B-\u065F\u0670]*is[\u064B-\u065F\u0670]*ي[\u064B-\u065F\u0670]*/gi, "هِيَ");

  return fixedPronouns
    .replace(/[A-Za-z]+/g, "")
    .split("\n")
    .map((line) =>
      line
        .replace(/[^\S\n]{2,}/g, " ")
        .replace(/ ([،؟.,!:;])/g, "$1")
        .trim()
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function buildBalancedQuotaInstruction(total: number): string {
  const counts: Record<MaharahType, number> = {
    qiroah: 0,
    istima: 0,
    kitabah: 0,
    kalam: 0,
  };
  for (let i = 0; i < total; i += 1) {
    const key = VALID_MAHARAH[i % VALID_MAHARAH.length];
    counts[key] += 1;
  }
  return `Sebarkan soal secara merata ke 4 maharah (field "maharah" WAJIB diisi persis salah satu dari "qiroah" | "istima" | "kitabah" | "kalam"): sekitar ${counts.qiroah} soal "qiroah", ${counts.istima} soal "istima", ${counts.kitabah} soal "kitabah", dan ${counts.kalam} soal "kalam".`;
}

async function generateWithFallback(
  ai: GoogleGenAI,
  prompt: string,
  signal: AbortSignal
) {
  let lastError: unknown = null;

  for (const model of MODEL_FALLBACKS) {
    if (signal.aborted) {
      throw new Error("TIMEOUT_GEN");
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
                maharah: { type: Type.STRING },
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
                "maharah",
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
  const isTryoutMode = body.mode === "tryout" || isTryoutBabId(babId);
  const requestedMaharah: MaharahType | "semua" =
    body.maharah === "semua"
      ? "semua"
      : body.maharah && VALID_MAHARAH.includes(body.maharah)
      ? body.maharah
      : isTryoutMode
      ? "semua"
      : "qiroah";
  const difficulty: DifficultyLevel =
    body.difficulty && VALID_DIFFICULTIES.includes(body.difficulty)
      ? body.difficulty
      : "menengah";
  const jumlah = Math.min(15, Math.max(1, Number(body.jumlah) || 5));
  const konteks = (body.konteks ?? "")
    .trim()
    .slice(0, isTryoutMode ? 8000 : 4000);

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
    existingEntries.length > 0 ? Math.min(17, jumlah + 2) : jumlah;

  const stimulusRule: Record<MaharahType, string> = {
    qiroah:
      'Untuk maharah "qiroah": "stimulus_teks" WAJIB berisi paragraf bacaan Arab singkat baru berharakat lengkap sesuai panjang tingkat kesulitan, lalu "pertanyaan_arab" mengacu pada bacaan tersebut.',
    istima:
      'Untuk maharah "istima": "stimulus_teks" WAJIB berisi naskah ucapan/cerita lisan Arab berharakat lengkap sesuai panjang tingkat kesulitan untuk dibacakan pemutar suara, lalu "pertanyaan_arab" menanyakan isi audio itu.',
    kalam:
      'Untuk maharah "kalam": "stimulus_teks" WAJIB berisi konteks/potongan dialog Arab berharakat lengkap sesuai tingkat kesulitan, lalu "pertanyaan_arab" meminta respon/kalimat yang tepat.',
    kitabah:
      'Untuk maharah "kitabah": "stimulus_teks" WAJIB berisi kalimat rumpang, dialog/paragraf singkat, atau kumpulan kata acak Arab berharakat lengkap sesuai tingkat kesulitan sebagai bahan penulisan, lalu "pertanyaan_arab" berisi instruksi/pertanyaan terkait.',
  };

  const targetDescription =
    requestedMaharah === "semua"
      ? "Campuran Merata 4 Maharah (Qira'ah, Istima', Kitabah, Kalam)"
      : getMaharahMeta(requestedMaharah).label;

  const maharahRulesText =
    requestedMaharah === "semua"
      ? `${buildBalancedQuotaInstruction(requestCount)}\n   - ${stimulusRule.qiroah}\n   - ${stimulusRule.istima}\n   - ${stimulusRule.kalam}\n   - ${stimulusRule.kitabah}`
      : `Semua soal WAJIB bertipe maharah "${requestedMaharah}" (isi field "maharah": "${requestedMaharah}"). ${stimulusRule[requestedMaharah]}`;

  const tryoutScopeNote = isTryoutMode
    ? "Ini adalah paket TRY OUT gabungan Bab 1 sampai Bab 4. Padukan tema & kaidah lintas Bab 1–4 secara natural, namun "
    : "";

  const prompt = `Buat ${requestCount} soal PG Bahasa Arab (A-D) untuk ${targetDescription}.
Aturan wajib:
1. ${maharahRulesText}
2. ${tryoutScopeNote}Di semua tingkat kesulitan, mufrodat (kosakata utama) dan kaidah tata bahasa WAJIB tetap bersumber dari materi di bawah — DILARANG menggunakan kosakata sulit di luar cakupan materi tersebut.
3. ${DIFFICULTY_GUIDANCE[difficulty]}
4. Buat variasi cerita, tokoh, skenario, dan sudut pandang yang sepenuhnya berbeda antar soal dalam batch ini maupun terhadap soal yang sudah ada.
5. Tata bahasa Arab WAJIB akurat: jaga kesesuaian fi'il & isim mudzakkar/mu'annats (contoh benar: اِشْتَرَتْ فَاطِمَةُ, bukan اِشْتَرَى فَاطِمَةُ).
6. Seluruh teks "stimulus_teks" dan "pertanyaan_arab" WAJIB 100% huruf Arab berharakat lengkap. DILARANG KERAS mencampur huruf Latin/Inggris apa pun (seperti "is", terjemahan, atau catatan Latin) di dalam "stimulus_teks" maupun "pertanyaan_arab". Semua opsi jawaban berbahasa Arab juga WAJIB berharakat lengkap tanpa huruf Latin.
7. "instruksi" dan "pembahasan" singkat dalam Bahasa Indonesia; "jawaban_benar" bervariasi ("A"|"B"|"C"|"D").

Materi (${isTryoutMode ? "Gabungan Bab 1–4 untuk " + babId : babId}):
${konteks}${existingPromptSection}`;

  const controller = new AbortController();
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  try {
    const ai = new GoogleGenAI({ apiKey });

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(() => {
        controller.abort();
        reject(new Error("TIMEOUT_GEN"));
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

        const rawItemMaharah = String(item.maharah ?? "")
          .toLowerCase()
          .trim() as MaharahType;
        const itemMaharah: MaharahType =
          requestedMaharah === "semua"
            ? VALID_MAHARAH.includes(rawItemMaharah)
              ? rawItemMaharah
              : VALID_MAHARAH[idx % VALID_MAHARAH.length]
            : requestedMaharah;

        const stimulusRaw = sanitizeArabicQuestionText(
          String(item.stimulus_teks ?? "")
        );
        const pertanyaanArab = sanitizeArabicQuestionText(
          String(item.pertanyaan_arab ?? "")
        );

        return {
          id: `ai-${babId}-${itemMaharah}-${timestamp}-${idx + 1}`,
          bab_id: babId,
          maharah: itemMaharah,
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
