import { getSupabaseClient } from "@/lib/supabase";
import type { StudentProfile } from "@/lib/student-profile";

export interface LogActivityPayload {
  nama_siswa: string;
  kelas: string;
  aktivitas: string;
  bab_terakhir: string;
}

export async function logStudentActivity(
  payload: LogActivityPayload
): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  try {
    const { error } = await client.from("student_activities").insert({
      nama_siswa: payload.nama_siswa.trim(),
      kelas: payload.kelas.trim(),
      aktivitas: payload.aktivitas,
      bab_terakhir: payload.bab_terakhir,
    });
    if (error) {
      console.error("Gagal mencatat student_activities:", error);
    }
  } catch (err) {
    console.error("Error saat mencatat student_activities:", err);
  }
}

export function logMateriVisitOncePerSession(
  babId: string,
  babJudul: string,
  profile: StudentProfile
): void {
  if (typeof window === "undefined") return;
  const sessionKey = `alquds_materi_logged_${profile.nama
    .trim()
    .toLowerCase()}_${profile.kelas.trim().toLowerCase()}_${babId}`;

  try {
    if (window.sessionStorage.getItem(sessionKey) === "1") {
      return;
    }
    window.sessionStorage.setItem(sessionKey, "1");
  } catch {
    // Proceed even if sessionStorage is restricted
  }

  void logStudentActivity({
    nama_siswa: profile.nama,
    kelas: profile.kelas,
    aktivitas: "Membaca Materi",
    bab_terakhir: babJudul,
  });
}
