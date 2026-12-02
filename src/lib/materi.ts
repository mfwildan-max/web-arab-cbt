import rawMateri from "@/data/materi.json";
import { isTryoutBabId } from "@/lib/tryout";
import type { BabMateri, CBTQuestion, MaharahType, MateriDataset } from "@/types/materi";

const dataset = rawMateri as MateriDataset;

export function getAllBab(): BabMateri[] {
  return [...(dataset.bab ?? [])].sort((a, b) => a.nomor - b.nomor);
}

export function getBabById(babId: string): BabMateri | undefined {
  return (dataset.bab ?? []).find((b) => b.id === babId);
}

export function getDefaultBab(): BabMateri {
  return getAllBab()[0];
}

export function getAllFallbackQuestions(): CBTQuestion[] {
  const perBabQuestions = (dataset.bab ?? []).flatMap((b) =>
    (b.cbt?.soal ?? []).map((q) => ({
      ...q,
      bab_id: q.bab_id || b.id,
    }))
  );
  const rootQuestions = Array.isArray(dataset.soal) ? dataset.soal : [];

  if (perBabQuestions.length > 0 && rootQuestions.length === 0) {
    return perBabQuestions;
  }
  if (perBabQuestions.length === 0) {
    return rootQuestions;
  }

  const seen = new Set(perBabQuestions.map((q) => q.id));
  return [
    ...perBabQuestions,
    ...rootQuestions.filter((q) => !seen.has(q.id)),
  ];
}

export function getFallbackQuestions(
  babId?: string,
  maharah?: MaharahType | "semua"
): CBTQuestion[] {
  const allQuestions = getAllFallbackQuestions();
  return allQuestions.filter((q) => {
    const matchBab = !babId || babId === "semua" || q.bab_id === babId;
    const matchMaharah =
      !maharah || maharah === "semua" || q.maharah === maharah;
    return matchBab && matchMaharah;
  });
}

export function getBabDurationMinutes(
  babId: string,
  questionCount: number
): number {
  if (questionCount <= 0) return 0;
  if (isTryoutBabId(babId)) {
    return Math.max(15, questionCount * 2);
  }
  const bab = getBabById(babId);
  const configured = bab?.cbt?.durasi_menit;
  if (typeof configured === "number" && configured > 0) {
    return configured;
  }
  return Math.max(5, questionCount * 2);
}

export function buildCombinedBabContextForTryout(
  allBab: readonly BabMateri[]
): string {
  const babSections = allBab.map((bab) => {
    const mufrodatList = bab.mufrodat
      .map((m) => `${m.arab} (${m.arti})`)
      .join("، ");
    const qawaidInfo = bab.qawaid
      ? `Qawa'id (${bab.qawaid.judul_id}): ${bab.qawaid.penjelasan}\nAturan: ${bab.qawaid.aturan
          .map((a) => `${a.judul} [${a.contoh_arab}]`)
          .join(" | ")}`
      : "";
    return `=== Bab ${bab.nomor}: ${bab.judul} (${bab.judul_arab}) ===
Mufrodat: ${mufrodatList}${qawaidInfo ? `\n${qawaidInfo}` : ""}`;
  });

  return `Materi Gabungan Bab 1 sampai Bab 4 (Mufrodat & Kaidah Qawa'id Isim Isyarah dan Isim Dhamir):

${babSections.join("\n\n")}`;
}

export function buildBabContextForAI(bab: BabMateri): string {
  const mufrodatText = bab.mufrodat
    .map((m) => `- ${m.arab} (${m.arti})`)
    .join("\n");

  const kalamText = bab.kalam
    ? `\nDialog (${bab.kalam.judul_arab}):\n` +
      bab.kalam.dialog
        .map((d) => `${d.pembicara}: ${d.arab} (${d.arti})`)
        .join("\n")
    : "";

  const qawaidText = bab.qawaid
    ? `\nQawa'id (${bab.qawaid.judul_id} / ${bab.qawaid.judul_arab}): ${bab.qawaid.penjelasan}\n` +
      bab.qawaid.aturan.map((a) => `- ${a.judul}: ${a.contoh_arab}`).join("\n")
    : "";

  const qiraahText = `\nTeks Qira'ah (${bab.qiraah.judul_arab}):\n${bab.qiraah.paragraf_arab.join("\n")}`;

  return `Bab ${bab.nomor}: ${bab.judul} (${bab.judul_arab})
Deskripsi: ${bab.deskripsi}

Daftar Mufrodat Wajib:
${mufrodatText}${kalamText}${qawaidText}${qiraahText}`;
}
