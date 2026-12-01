export interface StudentProfile {
  nama: string;
  kelas: string;
}

export const STUDENT_PROFILE_KEY = "student_profile";
export const STUDENT_PROFILE_EVENT = "alquds-student-profile-change";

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

export function readStudentProfileRaw(): string {
  if (typeof window === "undefined") return "";
  try {
    const fromLocal = window.localStorage.getItem(STUDENT_PROFILE_KEY);
    if (fromLocal && parseStudentProfile(fromLocal)) return fromLocal;

    const fromSession = window.sessionStorage.getItem(STUDENT_PROFILE_KEY);
    if (fromSession && parseStudentProfile(fromSession)) return fromSession;

    return "";
  } catch {
    return "";
  }
}

export function isStudentProfileRemembered(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const fromLocal = window.localStorage.getItem(STUDENT_PROFILE_KEY);
    if (fromLocal && parseStudentProfile(fromLocal)) return true;

    const fromSession = window.sessionStorage.getItem(STUDENT_PROFILE_KEY);
    if (fromSession && parseStudentProfile(fromSession)) return false;

    return true;
  } catch {
    return true;
  }
}

export function saveStudentProfile(
  profile: StudentProfile,
  rememberMe = true
): void {
  if (typeof window === "undefined") return;
  const clean: StudentProfile = {
    nama: profile.nama.trim(),
    kelas: profile.kelas.trim(),
  };
  const payload = JSON.stringify(clean);
  try {
    if (rememberMe) {
      window.localStorage.setItem(STUDENT_PROFILE_KEY, payload);
      window.sessionStorage.removeItem(STUDENT_PROFILE_KEY);
    } else {
      window.sessionStorage.setItem(STUDENT_PROFILE_KEY, payload);
      window.localStorage.removeItem(STUDENT_PROFILE_KEY);
    }
    window.dispatchEvent(new Event(STUDENT_PROFILE_EVENT));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearStudentProfile(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STUDENT_PROFILE_KEY);
    window.sessionStorage.removeItem(STUDENT_PROFILE_KEY);
    window.dispatchEvent(new Event(STUDENT_PROFILE_EVENT));
  } catch {
    // Ignore storage errors
  }
}
