import type { StudentProfile } from "@/lib/student-profile";

export interface LogActivityPayload {
  nama_siswa: string;
  kelas: string;
  aktivitas: string;
  bab_terakhir?: string | null;
}

const LOGGED_MATERI_PREFIX = "arab_cbt_logged_materi_v1:";

/**
 * Catat aktivitas siswa melalui API /api/student-activity (non-blocking, gagal diam-diam).
 */
export async function logStudentActivity(
  payload: LogActivityPayload
): Promise<void> {
  if (typeof window === "undefined") return;

  const nama = payload.nama_siswa.trim();
  const kelas = payload.kelas.trim();
  const aktivitas = payload.aktivitas.trim();
  if (!nama || !aktivitas) return;

  try {
    await fetch("/api/student-activity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nama_siswa: nama,
        kelas,
        aktivitas,
        bab_terakhir: payload.bab_terakhir?.trim() || null,
      }),
    });
  } catch {
    // Non-blocking telemetry
  }
}

/**
 * Catat kunjungan materi maksimal 1x per (bab + siswa) pada tab sesi yang sama.
 */
export function logMateriVisitOncePerSession(
  babId: string,
  babJudul: string,
  profile: StudentProfile | null
): void {
  if (typeof window === "undefined" || !profile) return;

  const sessionKey = `${LOGGED_MATERI_PREFIX}${profile.id}:${babId}`;
  try {
    if (window.sessionStorage.getItem(sessionKey)) return;
    window.sessionStorage.setItem(sessionKey, "1");
  } catch {
    // Continue even if sessionStorage is restricted
  }

  void logStudentActivity({
    nama_siswa: profile.nama_lengkap || profile.nama,
    kelas: profile.kelas,
    aktivitas: `Membaca Materi ${babJudul}`,
    bab_terakhir: babId,
  });
}
