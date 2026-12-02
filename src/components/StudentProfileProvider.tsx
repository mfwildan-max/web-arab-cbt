"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
  type ReactNode,
} from "react";
import { usePathname } from "next/navigation";
import {
  AlertCircle,
  BookOpen,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  KeyRound,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  User,
  UserCheck,
  X,
} from "lucide-react";
import {
  clearStudentProfile,
  isStudentProfileRemembered,
  parseStudentProfile,
  readStudentProfileRaw,
  saveStudentProfile,
  STUDENT_PROFILE_EVENT,
  STUDENT_PROFILE_KEY,
  type StudentProfile,
} from "@/lib/student-profile";
import { logStudentActivity } from "@/lib/student-activity";
import { syncStudentCbtHistory } from "@/lib/history";
import {
  formatSupabaseError,
  getSupabaseClient,
  isSupabaseConfigured,
} from "@/lib/supabase";

const CBT_LOCK_STORAGE_KEY = "alquds_cbt_lock_v1";
const CBT_LOCK_EVENT = "alquds-cbt-lock-change";

interface StudentProfileContextValue {
  profile: StudentProfile | null;
  hydrated: boolean;
  openProfileModal: () => void;
  closeProfileModal: () => void;
  updateProfile: (next: StudentProfile, rememberMe?: boolean) => void;
  logoutProfile: () => void;
}

const StudentProfileContext = createContext<StudentProfileContextValue | null>(
  null
);

function subscribeProfileStore(callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === STUDENT_PROFILE_KEY || e.key === null) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(STUDENT_PROFILE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(STUDENT_PROFILE_EVENT, callback);
  };
}

function getProfileSnapshot(): string | null {
  return readStudentProfileRaw();
}

function getServerProfileSnapshot(): string | null {
  return null;
}

function subscribeHydrated(): () => void {
  return () => {};
}

function getClientHydratedSnapshot(): boolean {
  return true;
}

function getServerHydratedSnapshot(): boolean {
  return false;
}

function subscribeCbtLock(callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === CBT_LOCK_STORAGE_KEY || e.key === null) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(CBT_LOCK_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(CBT_LOCK_EVENT, callback);
  };
}

function getCbtLockSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.sessionStorage.getItem(CBT_LOCK_STORAGE_KEY) === "1";
  } catch {
    return false;
  }
}

function getServerCbtLockSnapshot(): boolean {
  return false;
}

type AuthTabMode = "quick" | "account";

function parseRpcStudentRow(
  data: unknown,
  forcedHasPassword?: boolean
): StudentProfile | null {
  const row = Array.isArray(data) ? data[0] : data;
  if (!row || typeof row !== "object") return null;
  const r = row as Record<string, unknown>;
  const id = typeof r.id === "string" ? r.id.trim() : "";
  const username = typeof r.username === "string" ? r.username.trim() : "";
  const email = typeof r.email === "string" ? r.email.trim() : "";
  const namaLengkap =
    typeof r.nama_lengkap === "string" ? r.nama_lengkap.trim() : "";
  const kelas = typeof r.kelas === "string" ? r.kelas.trim() : "";
  const hasPassword =
    typeof forcedHasPassword === "boolean"
      ? forcedHasPassword
      : typeof r.has_password === "boolean"
        ? r.has_password
        : Boolean(username);

  if (!id || !namaLengkap || !kelas) return null;
  return {
    id,
    username,
    email,
    nama_lengkap: namaLengkap,
    nama: namaLengkap,
    kelas,
    has_password: hasPassword,
  };
}

function translateAuthRpcError(err: unknown, mode: AuthTabMode): string {
  const rawMsg =
    err && typeof err === "object" && "message" in err
      ? String((err as { message?: unknown }).message ?? "")
      : "";
  const lower = rawMsg.toLowerCase();

  if (mode === "account") {
    if (
      lower.includes("invalid") ||
      lower.includes("salah") ||
      lower.includes("tidak ditemukan") ||
      lower.includes("not found")
    ) {
      return "Nama / Username / Email atau password salah. Silakan periksa kembali.";
    }
  }

  return formatSupabaseError(
    err,
    mode === "quick"
      ? "Gagal memproses data masuk. Periksa kembali nama dan kelas Anda."
      : "Gagal masuk dengan akun. Pastikan identitas dan password benar."
  );
}

interface AuthCardFormProps {
  profile: StudentProfile | null;
  isModal: boolean;
  onSuccess: (next: StudentProfile, rememberMe: boolean) => void;
  onCancel?: () => void;
  onLogout?: () => void;
}

function AuthCardForm({
  profile,
  isModal,
  onSuccess,
  onCancel,
  onLogout,
}: AuthCardFormProps) {
  const [tab, setTab] = useState<AuthTabMode>("quick");

  // Tab 1: Masuk (Nama & Kelas)
  const [quickNama, setQuickNama] = useState("");
  const [quickKelas, setQuickKelas] = useState("");

  // Tab 2: Login Akun (Jika Ter-logout)
  const [identifier, setIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  const [rememberMe, setRememberMe] = useState(() =>
    profile ? isStudentProfileRemembered() : true
  );
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const switchTab = (nextTab: AuthTabMode) => {
    setTab(nextTab);
    setErrorMsg(null);
    setInfoMsg(null);
  };

  const handleQuickEntrySubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanNama = quickNama.trim();
    const cleanKelas = quickKelas.trim();

    if (cleanNama.length < 2) {
      setErrorMsg("Nama Lengkap dan Kelas Bahasa Arab wajib diisi.");
      return;
    }
    if (!cleanKelas) {
      setErrorMsg("Nama Lengkap dan Kelas Bahasa Arab wajib diisi.");
      return;
    }
    if (!isSupabaseConfigured) {
      setErrorMsg("Konfigurasi Supabase belum tersedia di aplikasi ini.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);

    try {
      const client = getSupabaseClient();
      if (!client) {
        setErrorMsg("Konfigurasi Supabase belum tersedia di aplikasi ini.");
        return;
      }

      const { data, error } = await client.rpc("student_quick_entry", {
        p_nama_lengkap: cleanNama,
        p_kelas: cleanKelas,
      });

      if (error) {
        setErrorMsg(translateAuthRpcError(error, "quick"));
        return;
      }

      const studentRow = parseRpcStudentRow(data);
      if (!studentRow) {
        setErrorMsg("Gagal memproses profil santri. Silakan coba lagi.");
        return;
      }

      if (studentRow.has_password) {
        setIdentifier(studentRow.nama_lengkap || cleanNama);
        setLoginPassword("");
        setErrorMsg(null);
        setInfoMsg(
          "Akun ini sudah memiliki password. Silakan masukkan password untuk melanjutkan riwayat ujianmu."
        );
        setTab("account");
        return;
      }

      onSuccess(
        {
          ...studentRow,
          has_password: false,
        },
        rememberMe
      );
    } catch (err) {
      setErrorMsg(translateAuthRpcError(err, "quick"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAccountLoginSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanId = identifier.trim();
    const cleanPw = loginPassword;

    if (!cleanId) {
      setErrorMsg("Nama Lengkap, Username, atau Email wajib diisi.");
      return;
    }
    if (!cleanPw) {
      setErrorMsg("Password wajib diisi.");
      return;
    }
    if (!isSupabaseConfigured) {
      setErrorMsg("Konfigurasi Supabase belum tersedia di aplikasi ini.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const client = getSupabaseClient();
      if (!client) {
        setErrorMsg("Konfigurasi Supabase belum tersedia di aplikasi ini.");
        return;
      }

      const { data, error } = await client.rpc("student_login", {
        p_identifier: cleanId,
        p_password: cleanPw,
      });

      if (error) {
        setErrorMsg(translateAuthRpcError(error, "account"));
        return;
      }

      const loggedIn = parseRpcStudentRow(data, true);
      if (!loggedIn) {
        setErrorMsg(
          "Nama / Username / Email atau password salah. Silakan periksa kembali."
        );
        return;
      }

      setLoginPassword("");
      setInfoMsg(null);
      onSuccess(loggedIn, rememberMe);
    } catch (err) {
      setErrorMsg(translateAuthRpcError(err, "account"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="w-full">
      {/* Garis aksen gradasi emerald-teal */}
      <div
        aria-hidden="true"
        className="h-1.5 w-full bg-gradient-to-r from-emerald-500 via-teal-500 to-emerald-600"
      />

      <div className="p-4 sm:p-6 space-y-3.5">
        {/* Header Nuansa Pesantren */}
        <div className="relative text-center space-y-2 pt-0.5">
          {isModal && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Tutup modal profil"
              className="absolute -top-1 -right-1 inline-flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 min-h-[44px] min-w-[44px] transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          )}

          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-sm ring-4 ring-emerald-500/15 dark:ring-emerald-400/20">
            <GraduationCap className="h-5 w-5" />
          </div>

          <div className="space-y-0.5 px-6">
            <p className="text-xs sm:text-sm font-bold tracking-tight text-emerald-700 dark:text-emerald-400">
              Al-Quds Arabic Learning &amp; CBT
            </p>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              Nurul Islam Tengaran
            </p>
          </div>

          <h2
            id="student-onboarding-title"
            className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 pt-0.5"
          >
            Ahlan wa Sahlan, Santri!
          </h2>
        </div>

        {/* Kotak Sapaan Bahasa Arab Emerald Lembut */}
        <div className="rounded-xl bg-emerald-50/75 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 px-3.5 py-2.5 text-center space-y-1">
          <p
            className="arabic-text text-base sm:text-lg leading-[1.9] text-emerald-800 dark:text-emerald-300 font-bold"
            dir="rtl"
          >
            أَهْلًا وَسَهْلًا وَمَرْحَبًا بِكُمْ فِي مَعْهَدِ نُورِ الْإِسْلَامِ
          </p>
          <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 leading-snug">
            Wajib mengisi nama lengkap dan kelas Bahasa Arab terlebih dahulu
            sebelum mengakses materi dan ujian CBT.
          </p>
        </div>

        {/* Info akun aktif jika dibuka untuk ganti/keluar akun */}
        {isModal && profile && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-950/60 px-3 py-2 text-xs">
            <div className="min-w-0">
              <p className="truncate font-semibold text-slate-800 dark:text-slate-100">
                Aktif: {profile.nama_lengkap} ({profile.kelas})
              </p>
              <p className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                {profile.username
                  ? `@${profile.username}${profile.email ? ` • ${profile.email}` : ""}`
                  : "Belum atur username & password"}
              </p>
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            )}
          </div>
        )}

        {/* 2 Tab Ringkas */}
        <div
          role="tablist"
          aria-label="Pilihan Masuk Santri"
          className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 p-1 border border-slate-200/70 dark:border-slate-700/70"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "quick"}
            onClick={() => switchTab("quick")}
            className={`flex min-h-[42px] items-center justify-center rounded-lg px-2 text-center text-[11px] sm:text-xs font-semibold transition ${
              tab === "quick"
                ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Masuk (Nama &amp; Kelas)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "account"}
            onClick={() => switchTab("account")}
            className={`flex min-h-[42px] items-center justify-center rounded-lg px-2 text-center text-[11px] sm:text-xs font-semibold transition ${
              tab === "account"
                ? "bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            Login Akun (Jika Ter-logout)
          </button>
        </div>

        {infoMsg && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{infoMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl bg-red-50 border border-red-200 dark:bg-red-500/15 dark:border-red-500/30 px-3.5 py-2 text-xs font-medium text-red-700 dark:text-red-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {tab === "quick" ? (
          <form onSubmit={handleQuickEntrySubmit} className="space-y-3">
            <div className="space-y-1">
              <label
                htmlFor="onboarding-nama"
                className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200"
              >
                Nama Lengkap (Tulis Nama Asli){" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500"
                />
                <input
                  id="onboarding-nama"
                  type="text"
                  required
                  autoComplete="name"
                  aria-describedby="onboarding-nama-hint"
                  value={quickNama}
                  onChange={(e) => {
                    setQuickNama(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Contoh: Ahmad Fauzan"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 min-h-[44px] sm:min-h-[46px] text-[16px] sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 dark:focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-colors"
                />
              </div>
              <p
                id="onboarding-nama-hint"
                className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug"
              >
                Gunakan nama asli (bukan panggilan) agar skor CBT tercatat sesuai
                daftar hadir.
              </p>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="onboarding-kelas"
                className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200"
              >
                Kelas Bahasa Arab <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <BookOpen
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500"
                />
                <input
                  id="onboarding-kelas"
                  type="text"
                  required
                  value={quickKelas}
                  onChange={(e) => {
                    setQuickKelas(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Contoh: Dasar 1-A / Dasar 1-H"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 min-h-[44px] sm:min-h-[46px] text-[16px] sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 dark:focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-colors"
                />
              </div>
            </div>

            <label
              htmlFor="onboarding-remember"
              className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-950/60 px-3 py-2.5 min-h-[44px] cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-500/40 transition-colors"
            >
              <input
                id="onboarding-remember"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-emerald-600 dark:accent-emerald-500 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-600 focus-visible:outline-offset-2"
              />
              <span className="min-w-0 space-y-0.5">
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Ingat saya di perangkat ini
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  Akun tetap masuk di perangkat ini kecuali kamu klik Keluar /
                  Ganti Akun.
                </span>
              </span>
            </label>

            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 dark:from-emerald-500 dark:to-teal-500 dark:hover:from-emerald-400 dark:hover:to-teal-400 px-5 min-h-[46px] text-sm font-semibold text-white dark:text-slate-950 shadow-sm transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <UserCheck className="h-4 w-4" />
                )}
                <span>
                  {submitting ? "Memproses..." : "Simpan & Mulai Belajar"}
                </span>
              </button>
              {isModal && onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-all duration-200"
                >
                  Batal
                </button>
              )}
            </div>
          </form>
        ) : (
          <form onSubmit={handleAccountLoginSubmit} className="space-y-3">
            <p className="text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-400 text-center">
              Login menggunakan{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Nama / Username / Email &amp; Password
              </span>
            </p>

            <div className="space-y-1">
              <label
                htmlFor="student-login-identifier"
                className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200"
              >
                Nama Lengkap / Username / Email{" "}
                <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <User
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500"
                />
                <input
                  id="student-login-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => {
                    setIdentifier(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Contoh: Ahmad Fauzan atau username"
                  required
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-3.5 min-h-[44px] sm:min-h-[46px] text-[16px] sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 dark:focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-colors"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="student-login-password"
                className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200"
              >
                Password <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <KeyRound
                  aria-hidden="true"
                  className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500"
                />
                <input
                  id="student-login-password"
                  type={showLoginPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(e) => {
                    setLoginPassword(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="Masukkan password akunmu"
                  required
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-12 min-h-[44px] sm:min-h-[46px] text-[16px] sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-500 dark:focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-label={
                    showLoginPassword
                      ? "Sembunyikan password"
                      : "Lihat password"
                  }
                  className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                >
                  {showLoginPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <label
              htmlFor="account-remember"
              className="flex items-start gap-2.5 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-950/60 px-3 py-2.5 min-h-[44px] cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-500/40 transition-colors"
            >
              <input
                id="account-remember"
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 rounded accent-emerald-600 dark:accent-emerald-500 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-600 focus-visible:outline-offset-2"
              />
              <span className="min-w-0 space-y-0.5">
                <span className="block text-xs font-semibold text-slate-800 dark:text-slate-100">
                  Ingat saya di perangkat ini
                </span>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  Akun tetap masuk di perangkat ini kecuali kamu klik Keluar /
                  Ganti Akun.
                </span>
              </span>
            </label>

            <div className="space-y-2 pt-1">
              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 dark:from-emerald-500 dark:to-teal-500 dark:hover:from-emerald-400 dark:hover:to-teal-400 px-5 min-h-[46px] text-sm font-semibold text-white dark:text-slate-950 shadow-sm transition-all duration-200 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <LogIn className="h-4 w-4" />
                )}
                <span>{submitting ? "Memeriksa Akun..." : "Masuk dengan Akun"}</span>
              </button>
              {isModal && onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={submitting}
                  className="w-full inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-all duration-200"
                >
                  Batal
                </button>
              )}
            </div>
          </form>
        )}

        <p className="flex items-center justify-center gap-1.5 text-center text-[11px] text-slate-500 dark:text-slate-400 pt-0.5">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          Data belajar &amp; skor CBT tersinkronisasi aman dengan database.
        </p>
      </div>
    </div>
  );
}

export function StudentProfileProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");

  const rawProfile = useSyncExternalStore(
    subscribeProfileStore,
    getProfileSnapshot,
    getServerProfileSnapshot
  );

  const hydrated = useSyncExternalStore(
    subscribeHydrated,
    getClientHydratedSnapshot,
    getServerHydratedSnapshot
  );

  const isCbtLocked = useSyncExternalStore(
    subscribeCbtLock,
    getCbtLockSnapshot,
    getServerCbtLockSnapshot
  );

  const profile = useMemo<StudentProfile | null>(
    () => (hydrated ? parseStudentProfile(rawProfile) : null),
    [hydrated, rawProfile]
  );

  const [isModalOpen, setIsModalOpen] = useState(false);
  const editDialogRef = useRef<HTMLDialogElement | null>(null);

  const openProfileModal = useCallback(() => {
    if (isCbtLocked) return;
    setIsModalOpen(true);
  }, [isCbtLocked]);

  const closeProfileModal = useCallback(() => {
    setIsModalOpen(false);
  }, []);

  const updateProfile = useCallback(
    (next: StudentProfile, rememberMe?: boolean) => {
      const shouldRemember =
        typeof rememberMe === "boolean"
          ? rememberMe
          : isStudentProfileRemembered();
      saveStudentProfile(next, shouldRemember);
      void syncStudentCbtHistory(next);
      setIsModalOpen(false);
    },
    []
  );

  const logoutProfile = useCallback(() => {
    if (isCbtLocked) return;
    clearStudentProfile();
    setIsModalOpen(false);
  }, [isCbtLocked]);

  useEffect(() => {
    if (!hydrated || !profile?.id) return;
    void syncStudentCbtHistory(profile);
  }, [hydrated, profile]);

  const isWaitingHydration = !isAdminRoute && !hydrated;
  const isMandatoryGateActive = !isAdminRoute && hydrated && profile === null;
  const showEditDialog =
    hydrated && !isAdminRoute && !isCbtLocked && isModalOpen && profile !== null;

  useEffect(() => {
    const dialog = editDialogRef.current;
    if (!dialog) return;

    if (showEditDialog) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [showEditDialog]);

  const handleAuthSuccess = useCallback(
    (next: StudentProfile, rememberMe: boolean) => {
      saveStudentProfile(next, rememberMe);
      setIsModalOpen(false);

      void logStudentActivity({
        nama_siswa: next.nama_lengkap,
        kelas: next.kelas,
        aktivitas: "Masuk Platform",
        bab_terakhir: "-",
      });

      void syncStudentCbtHistory(next);
    },
    []
  );

  const contextValue = useMemo<StudentProfileContextValue>(
    () => ({
      profile,
      hydrated,
      openProfileModal,
      closeProfileModal,
      updateProfile,
      logoutProfile,
    }),
    [
      profile,
      hydrated,
      openProfileModal,
      closeProfileModal,
      updateProfile,
      logoutProfile,
    ]
  );

  return (
    <StudentProfileContext.Provider value={contextValue}>
      {isWaitingHydration ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>Memuat platform belajar...</span>
          </div>
        </div>
      ) : isMandatoryGateActive ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-onboarding-title"
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/40 dark:bg-slate-950/85 backdrop-blur-md px-4 py-5 flex items-center justify-center"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top,rgba(16,185,129,0.22),transparent_60%)]"
          />
          <div className="relative my-auto w-[calc(100%-2rem)] max-w-[420px] rounded-2xl overflow-hidden border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xl">
            <AuthCardForm
              profile={null}
              isModal={false}
              onSuccess={handleAuthSuccess}
            />
          </div>
        </div>
      ) : (
        children
      )}

      {profile !== null && !isAdminRoute && (
        <dialog
          ref={editDialogRef}
          onCancel={(e) => {
            e.preventDefault();
            closeProfileModal();
          }}
          onClick={(e) => {
            if (e.target === editDialogRef.current) {
              closeProfileModal();
            }
          }}
          aria-labelledby="student-onboarding-title"
          className="m-auto w-[calc(100%-2rem)] max-w-[420px] rounded-2xl overflow-hidden border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-0 shadow-2xl"
        >
          {showEditDialog && (
            <AuthCardForm
              profile={profile}
              isModal={true}
              onSuccess={handleAuthSuccess}
              onCancel={closeProfileModal}
              onLogout={logoutProfile}
            />
          )}
        </dialog>
      )}
    </StudentProfileContext.Provider>
  );
}

export function useStudentProfile(): StudentProfileContextValue {
  const ctx = useContext(StudentProfileContext);
  if (!ctx) {
    throw new Error(
      "useStudentProfile harus dipanggil di dalam <StudentProfileProvider>."
    );
  }
  return ctx;
}
