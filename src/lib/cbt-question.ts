import type { CBTQuestion, JawabanOption, MaharahType } from "@/types/materi";

export interface CBTQuestionInsertPayload {
  bab_id: string;
  maharah: MaharahType;
  instruksi: string;
  stimulus_teks: string | null;
  pertanyaan_arab: string;
  gambar_url: string | null;
  audio_url: string | null;
  opsi_a: string;
  opsi_b: string;
  opsi_c: string;
  opsi_d: string;
  jawaban_benar: JawabanOption;
  pembahasan: string;
}

const VALID_MAHARAH: MaharahType[] = ["qiroah", "istima", "kitabah", "kalam"];
const VALID_ANSWERS: JawabanOption[] = ["A", "B", "C", "D"];

export function sanitizeQuestionForDb(
  q: Partial<CBTQuestion> & { bab_id?: string }
): CBTQuestionInsertPayload {
  const rawMaharah = String(q.maharah ?? "qiroah").toLowerCase().trim();
  const maharah: MaharahType = VALID_MAHARAH.includes(
    rawMaharah as MaharahType
  )
    ? (rawMaharah as MaharahType)
    : "qiroah";

  const rawAnswer = String(q.jawaban_benar ?? "A").toUpperCase().trim();
  const jawaban_benar: JawabanOption = VALID_ANSWERS.includes(
    rawAnswer as JawabanOption
  )
    ? (rawAnswer as JawabanOption)
    : "A";

  return {
    bab_id: String(q.bab_id ?? "bab-1").trim() || "bab-1",
    maharah,
    instruksi: String(q.instruksi ?? "").trim(),
    stimulus_teks:
      typeof q.stimulus_teks === "string" && q.stimulus_teks.trim().length > 0
        ? q.stimulus_teks.trim()
        : null,
    pertanyaan_arab:
      q.pertanyaan_arab === null || q.pertanyaan_arab === undefined
        ? ""
        : String(q.pertanyaan_arab),
    gambar_url:
      typeof q.gambar_url === "string" && q.gambar_url.trim().length > 0
        ? q.gambar_url.trim()
        : null,
    audio_url:
      typeof q.audio_url === "string" && q.audio_url.trim().length > 0
        ? q.audio_url.trim()
        : null,
    opsi_a: String(q.opsi_a ?? "").trim(),
    opsi_b: String(q.opsi_b ?? "").trim(),
    opsi_c: String(q.opsi_c ?? "").trim(),
    opsi_d: String(q.opsi_d ?? "").trim(),
    jawaban_benar,
    pembahasan: String(q.pembahasan ?? "").trim(),
  };
}
