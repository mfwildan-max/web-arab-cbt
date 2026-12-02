export interface StudentProfile {
  id: string;
  username: string;
  email: string;
  nama_lengkap: string;
  /** Alias kompatibilitas untuk komponen UI yang membaca profile.nama */
  nama: string;
  kelas: string;
  has_password: boolean;
}

export const STUDENT_PROFILE_KEY = "arab_cbt_student_profile_v1";
export const STUDENT_PROFILE_EVENT = "arab-cbt-profile-change";

function safeParseJson(raw: string | null): unknown {
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function parseStudentProfile(raw: string | null): StudentProfile | null {
  const parsed = safeParseJson(raw);
  if (!parsed || typeof parsed !== "object") return null;

  const obj = parsed as Record<string, unknown>;
  const id = typeof obj.id === "string" ? obj.id.trim() : "";
  const username = typeof obj.username === "string" ? obj.username.trim() : "";
  const email = typeof obj.email === "string" ? obj.email.trim() : "";
  const namaLengkapRaw =
    typeof obj.nama_lengkap === "string"
      ? obj.nama_lengkap.trim()
      : typeof obj.nama === "string"
        ? obj.nama.trim()
        : "";
  const kelas = typeof obj.kelas === "string" ? obj.kelas.trim() : "";

  if (!id || !namaLengkapRaw || !kelas) return null;

  const hasPassword =
    typeof obj.has_password === "boolean"
      ? obj.has_password
      : Boolean(username);

  return {
    id,
    username,
    email,
    nama_lengkap: namaLengkapRaw,
    nama: namaLengkapRaw,
    kelas,
    has_password: hasPassword,
  };
}

/**
 * Baca profil mentah dari localStorage (ingat saya) atau sessionStorage (sementara).
 */
export function readStudentProfileRaw(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const remembered = window.localStorage.getItem(STUDENT_PROFILE_KEY);
    if (remembered) return remembered;
  } catch {
    // ignore storage errors
  }
  try {
    return window.sessionStorage.getItem(STUDENT_PROFILE_KEY);
  } catch {
    return null;
  }
}

export function isStudentProfileRemembered(): boolean {
  if (typeof window === "undefined") return true;
  try {
    if (window.localStorage.getItem(STUDENT_PROFILE_KEY)) return true;
    if (window.sessionStorage.getItem(STUDENT_PROFILE_KEY)) return false;
  } catch {
    // ignore
  }
  return true;
}

export function saveStudentProfile(
  profile: StudentProfile,
  rememberMe: boolean
): void {
  if (typeof window === "undefined") return;
  const normalizedName = (profile.nama_lengkap || profile.nama).trim();
  const payload = JSON.stringify({
    id: profile.id.trim(),
    username: profile.username.trim(),
    email: profile.email.trim(),
    nama_lengkap: normalizedName,
    nama: normalizedName,
    kelas: profile.kelas.trim(),
    has_password: Boolean(profile.has_password),
  });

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
    // ignore storage errors
  }
}

export function clearStudentProfile(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STUDENT_PROFILE_KEY);
    window.sessionStorage.removeItem(STUDENT_PROFILE_KEY);
    window.dispatchEvent(new Event(STUDENT_PROFILE_EVENT));
  } catch {
    // ignore storage errors
  }
}
