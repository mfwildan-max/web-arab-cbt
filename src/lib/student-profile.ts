export interface StudentProfile {
  nama: string;
  kelas: string;
}

export const STUDENT_PROFILE_KEY = "student_profile";
export const STUDENT_PROFILE_EVENT = "alquds-student-profile-change";

export function readStudentProfileRaw(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(STUDENT_PROFILE_KEY) ?? "";
  } catch {
    return "";
  }
}

export function parseStudentProfile(raw: string): StudentProfile | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<StudentProfile>;
    const nama = typeof parsed.nama === "string" ? parsed.nama.trim() : "";
    const kelas = typeof parsed.kelas === "string" ? parsed.kelas.trim() : "";
    if (!nama || !kelas) return null;
    return { nama, kelas };
  } catch {
    return null;
  }
}

export function saveStudentProfile(profile: StudentProfile): void {
  if (typeof window === "undefined") return;
  const clean: StudentProfile = {
    nama: profile.nama.trim(),
    kelas: profile.kelas.trim(),
  };
  try {
    window.localStorage.setItem(STUDENT_PROFILE_KEY, JSON.stringify(clean));
    window.dispatchEvent(new Event(STUDENT_PROFILE_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStudentProfile(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STUDENT_PROFILE_KEY);
    window.dispatchEvent(new Event(STUDENT_PROFILE_EVENT));
  } catch {
    // Ignore storage errors
  }
}
