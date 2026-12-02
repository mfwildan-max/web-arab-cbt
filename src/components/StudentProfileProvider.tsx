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
  BookOpenCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  GraduationCap,
  Info,
  KeyRound,
  LogIn,
  LogOut,
  ShieldCheck,
  Sparkles,
  User,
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

const KELAS_SUGGESTIONS = [
  "X IPA 1",
  "X IPA 2",
  "X IPS 1",
  "XI IPA 1",
  "XI Agama",
  "XII Bahasa",
  "Kelas Bahasa Arab A",
  "Kelas Bahasa Arab B",
  "Mahasiswa PBA 1",
  "Umum",
];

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
      return "Nama / Username / Email atau kata sandi salah. Silakan periksa kembali.";
    }
  }

  return formatSupabaseError(
    err,
    mode === "quick"
      ? "Gagal memproses data masuk. Periksa kembali nama dan kelas Anda."
      : "Gagal masuk dengan akun. Pastikan identitas dan kata sandi benar."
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
      setErrorMsg("Nama lengkap wajib diisi (minimal 2 huruf).");
      return;
    }
    if (!cleanKelas) {
      setErrorMsg("Kelas Bahasa Arab wajib diisi.");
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
        setErrorMsg("Gagal memproses profil siswa. Silakan coba lagi.");
        return;
      }

      // Jika akun ini sudah diamankan dengan password, arahkan ke Tab 2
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
          "Nama / Username / Email atau kata sandi salah. Silakan periksa kembali."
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
    <div className="relative overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-2xl shadow-emerald-950/15 dark:border-emerald-800/60 dark:bg-zinc-900">
      {/* Header Dekoratif */}
      <div className="relative bg-gradient-to-br from-emerald-600 via-emerald-700 to-teal-800 px-5 py-5 text-white sm:px-6">
        <div className="pointer-events-none absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10 blur-xl" />
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/15 backdrop-blur-sm ring-1 ring-white/25">
              <GraduationCap className="h-6 w-6 text-amber-300" />
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-100/90">
                Portal Siswa Bahasa Arab Al-Quds
              </p>
              <h2 className="mt-0.5 text-lg font-bold tracking-tight sm:text-xl">
                {tab === "quick"
                  ? "Selamat Datang, Siswa!"
                  : "Login Akun Siswa"}
              </h2>
            </div>
          </div>

          {isModal && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              aria-label="Tutup dialog akun"
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white transition hover:bg-white/25"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <p className="mt-2.5 text-xs leading-relaxed text-emerald-50/90">
          {tab === "quick"
            ? "Masukkan nama lengkap dan kelasmu untuk mulai belajar & mengerjakan CBT. Riwayat skor tersimpan otomatis di akunmu."
            : "Sudah pernah membuat Username & Password? Masuk di sini untuk memulihkan seluruh riwayat CBT dan Try Out."}
        </p>

        {/* Info akun aktif bila dibuka dari menu Ganti Akun */}
        {isModal && profile && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-black/20 px-3 py-2 text-xs ring-1 ring-white/15">
            <div className="min-w-0">
              <p className="truncate font-semibold text-white">
                Aktif: {profile.nama_lengkap} ({profile.kelas})
              </p>
              <p className="truncate text-[11px] text-emerald-100/80">
                {profile.username
                  ? `@${profile.username}${profile.email ? ` • ${profile.email}` : ""}`
                  : "Belum atur username & password"}
              </p>
            </div>
            {onLogout && (
              <button
                type="button"
                onClick={onLogout}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-rose-500/85 px-2.5 py-1 text-xs font-semibold text-white transition hover:bg-rose-500"
              >
                <LogOut className="h-3.5 w-3.5" />
                Keluar
              </button>
            )}
          </div>
        )}
      </div>

      {/* 2 Tab Navigasi Ramah */}
      <div className="px-5 pt-4 sm:px-6">
        <div
          role="tablist"
          aria-label="Pilihan Masuk Siswa"
          className="grid grid-cols-2 gap-1.5 rounded-2xl bg-zinc-100 p-1 dark:bg-zinc-800/80"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === "quick"}
            onClick={() => switchTab("quick")}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-center text-xs font-semibold transition sm:text-sm ${
              tab === "quick"
                ? "bg-white text-emerald-700 shadow-sm dark:bg-zinc-900 dark:text-emerald-400"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            <span className="leading-tight">Masuk (Nama &amp; Kelas)</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "account"}
            onClick={() => switchTab("account")}
            className={`flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl px-2.5 text-center text-xs font-semibold transition sm:text-sm ${
              tab === "account"
                ? "bg-white text-emerald-700 shadow-sm dark:bg-zinc-900 dark:text-emerald-400"
                : "text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            }`}
          >
            <KeyRound className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" />
            <span className="leading-tight">
              Login Akun (Jika Ter-logout)
            </span>
          </button>
        </div>
      </div>

      {/* Form Body */}
      <div className="px-5 pb-5 pt-4 sm:px-6 sm:pb-6">
        {infoMsg && (
          <div
            role="status"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-2.5 text-xs font-medium text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>{infoMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div
            role="alert"
            className="mb-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {tab === "quick" ? (
          <form onSubmit={handleQuickEntrySubmit} className="space-y-3.5">
            <div>
              <label
                htmlFor="student-quick-nama"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Nama Lengkap (Tulis Nama Asli)
              </label>
              <input
                id="student-quick-nama"
                type="text"
                autoComplete="name"
                value={quickNama}
                onChange={(e) => {
                  setQuickNama(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Contoh: Ahmad Fauzi Al-Mubarak"
                required
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-[16px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-100 dark:focus:border-emerald-500 dark:focus:bg-zinc-900 sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="student-quick-kelas"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                <BookOpenCheck className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Kelas Bahasa Arab
              </label>
              <input
                id="student-quick-kelas"
                type="text"
                list="student-kelas-suggestions"
                value={quickKelas}
                onChange={(e) => {
                  setQuickKelas(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="Contoh: X IPA 1 atau Kelas Bahasa Arab A"
                required
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-[16px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-100 dark:focus:border-emerald-500 dark:focus:bg-zinc-900 sm:text-sm"
              />
              <datalist id="student-kelas-suggestions">
                {KELAS_SUGGESTIONS.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 text-xs text-zinc-700 transition hover:bg-zinc-100/70 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-zinc-300 dark:hover:bg-zinc-800/70">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500 dark:border-zinc-600"
              />
              <span className="font-medium">Ingat saya di perangkat ini</span>
            </label>

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-end">
              {isModal && onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={submitting}
                  className="min-h-[44px] rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                <LogIn className="h-4 w-4" />
                {submitting ? "Memproses..." : "Masuk & Mulai Belajar"}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={handleAccountLoginSubmit} className="space-y-3.5">
            <p className="text-xs font-medium text-zinc-600 dark:text-zinc-400">
              Login menggunakan{" "}
              <span className="font-semibold text-zinc-800 dark:text-zinc-200">
                Nama / Username / Email &amp; Password
              </span>
            </p>

            <div>
              <label
                htmlFor="student-login-identifier"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                <User className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Nama Lengkap / Username / Email
              </label>
              <input
                id="student-login-identifier"
                type="text"
                autoComplete="username"
                value={identifier}
                onChange={(e) => {
                  setIdentifier(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="contoh: Ahmad Fauzi, ahmad_fauzi, atau email"
                required
                className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2.5 text-[16px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-100 dark:focus:border-emerald-500 dark:focus:bg-zinc-900 sm:text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="student-login-password"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
              >
                <KeyRound className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                Password
              </label>
              <div className="relative">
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
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2.5 pl-3.5 pr-12 text-[16px] text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-100 dark:focus:border-emerald-500 dark:focus:bg-zinc-900 sm:text-sm"
                />
                <button
                  type="button"
                  onClick={() => setShowLoginPassword((prev) => !prev)}
                  aria-label={
                    showLoginPassword
                      ? "Sembunyikan password"
                      : "Lihat password"
                  }
                  className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-200/70 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-zinc-700 dark:hover:text-zinc-200"
                >
                  {showLoginPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-zinc-200/80 bg-zinc-50/70 px-3 py-2 text-xs text-zinc-700 transition hover:bg-zinc-100/70 dark:border-zinc-800 dark:bg-zinc-800/40 dark:text-zinc-300 dark:hover:bg-zinc-800/70">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="h-4 w-4 rounded border-zinc-300 text-emerald-600 focus:ring-emerald-500 dark:border-zinc-600"
              />
              <span className="font-medium">Ingat saya di perangkat ini</span>
            </label>

            <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-end">
              {isModal && onCancel && (
                <button
                  type="button"
                  onClick={onCancel}
                  disabled={submitting}
                  className="min-h-[44px] rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm font-medium text-zinc-700 transition hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  Batal
                </button>
              )}
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-emerald-600/25 transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                <LogIn className="h-4 w-4" />
                {submitting ? "Memeriksa Akun..." : "Masuk dengan Akun"}
              </button>
            </div>
          </form>
        )}

        <p className="mt-3.5 flex items-center justify-center gap-1.5 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          Data belajar &amp; skor CBT tersinkronisasi aman dengan database
          kelas.
        </p>
      </div>
    </div>
  );
}

export function StudentProfileProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdminRoute = pathname?.startsWith("/admin") ?? false;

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

  // Sinkronkan riwayat ujian dari Supabase setiap kali sesi siswa aktif / berubah
  useEffect(() => {
    if (!hydrated || !profile?.id) return;
    void syncStudentCbtHistory(profile);
  }, [hydrated, profile]);

  // Sinkronisasi native top-layer <dialog> untuk dialog ganti/keluar akun
  const showEditDialog =
    hydrated && !isAdminRoute && isModalOpen && profile !== null;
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
        aktivitas: "Masuk Portal",
        bab_terakhir: null,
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

  // Layar blokir penuh ketika belum login (bukan halaman /admin)
  const mustLoginGate = hydrated && !isAdminRoute && profile === null;

  return (
    <StudentProfileContext.Provider value={contextValue}>
      {children}

      {mustLoginGate && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Masuk Portal Siswa"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-zinc-950/75 p-4 backdrop-blur-md"
        >
          <div className="my-auto w-full max-w-md">
            <AuthCardForm
              profile={null}
              isModal={false}
              onSuccess={handleAuthSuccess}
            />
          </div>
        </div>
      )}

      {profile !== null && !isAdminRoute && (
        <dialog
          ref={editDialogRef}
          onCancel={(e) => {
            e.preventDefault();
            closeProfileModal();
          }}
          aria-label="Ganti Akun atau Masuk Akun Lain"
          className="m-auto w-[calc(100%-2rem)] max-w-md rounded-3xl bg-transparent p-0 backdrop:bg-zinc-950/70 backdrop:backdrop-blur-sm"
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
