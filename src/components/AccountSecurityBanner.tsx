"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  ShieldAlert,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { useStudentProfile } from "@/components/StudentProfileProvider";
import {
  formatSupabaseError,
  getSupabaseClient,
  isSupabaseConfigured,
} from "@/lib/supabase";

export default function AccountSecurityBanner() {
  const { profile, hydrated, updateProfile } = useStudentProfile();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justSecured, setJustSecured] = useState(false);

  if (!hydrated || !profile) return null;

  const needsCredentials =
    !profile.has_password || !profile.username || !profile.username.trim();

  if (justSecured) {
    return (
      <div
        role="status"
        className="flex items-start justify-between gap-3 rounded-xl md:rounded-2xl border border-emerald-200/90 bg-emerald-50/95 px-4 py-3.5 text-emerald-900 shadow-sm dark:border-emerald-800/70 dark:bg-emerald-950/45 dark:text-emerald-200"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white shadow-sm dark:bg-emerald-500 dark:text-slate-950">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="space-y-0.5 text-xs sm:text-sm">
            <p className="font-bold">Akun berhasil diamankan!</p>
            <p className="text-emerald-800/90 dark:text-emerald-200/90">
              Gunakan Username &amp; Password ini jika suatu saat ter-logout.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setJustSecured(false)}
          aria-label="Tutup notifikasi sukses"
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-emerald-700 transition hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-900/60"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  if (!needsCredentials) return null;

  const openModal = () => {
    setUsername(profile.username || "");
    setEmail(profile.email || "");
    setPassword("");
    setShowPassword(false);
    setErrorMsg(null);
    setIsModalOpen(true);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanUsername = username.trim().toLowerCase().replace(/\s+/g, "");
    const cleanEmail = email.trim().toLowerCase();
    const cleanPw = password;

    if (cleanUsername.length < 3) {
      setErrorMsg("Username minimal 3 karakter tanpa spasi.");
      return;
    }
    if (cleanEmail && (!cleanEmail.includes("@") || !cleanEmail.includes("."))) {
      setErrorMsg("Format email tidak valid (kosongkan jika belum ada).");
      return;
    }
    if (cleanPw.length < 4) {
      setErrorMsg("Password minimal 4 karakter.");
      return;
    }
    if (!isSupabaseConfigured) {
      setErrorMsg("Konfigurasi Supabase belum tersedia.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const client = getSupabaseClient();
      if (!client) {
        setErrorMsg("Konfigurasi Supabase belum tersedia.");
        return;
      }

      const { data, error } = await client.rpc("student_setup_credentials", {
        p_student_id: profile.id,
        p_username: cleanUsername,
        p_email: cleanEmail || null,
        p_password: cleanPw,
      });

      if (error) {
        const msg = formatSupabaseError(
          error,
          "Gagal menyimpan Username & Password."
        );
        const lower = msg.toLowerCase();
        if (
          lower.includes("23505") ||
          lower.includes("duplicate") ||
          lower.includes("sudah dipakai") ||
          lower.includes("unique")
        ) {
          setErrorMsg(
            "Username atau email sudah dipakai siswa lain. Silakan pilih yang berbeda."
          );
        } else {
          setErrorMsg(msg);
        }
        return;
      }

      const row = (Array.isArray(data) ? data[0] : data) as
        | Record<string, unknown>
        | undefined;

      const updatedUsername =
        typeof row?.username === "string" ? row.username.trim() : cleanUsername;
      const updatedEmail =
        typeof row?.email === "string" ? row.email.trim() : cleanEmail;

      updateProfile({
        ...profile,
        username: updatedUsername,
        email: updatedEmail,
        has_password: true,
      });

      setPassword("");
      setIsModalOpen(false);
      setJustSecured(true);
    } catch (err) {
      setErrorMsg(
        formatSupabaseError(err, "Terjadi kendala saat menyimpan akun.")
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <div
        role="region"
        aria-label="Pengingat Pengamanan Akun"
        className="relative overflow-hidden rounded-xl md:rounded-2xl border border-amber-300/80 bg-gradient-to-r from-amber-50 via-amber-50/90 to-emerald-50/80 p-4 shadow-sm dark:border-amber-700/60 dark:from-amber-950/50 dark:via-amber-950/35 dark:to-emerald-950/35"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 ring-1 ring-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-semibold leading-relaxed text-amber-950 dark:text-amber-100">
                Amankan Data Ujianmu! Buat Username &amp; Password sekarang agar
                skor CBT dan progres Try Out tidak hilang jika ter-logout atau
                ganti HP.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openModal}
            className="inline-flex min-h-[44px] w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs sm:text-sm font-semibold text-white shadow-sm shadow-emerald-600/20 transition hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400 sm:w-auto"
          >
            <KeyRound className="h-4 w-4 shrink-0" />
            <span>Buat Username &amp; Password</span>
          </button>
        </div>
      </div>

      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Buat Username dan Password"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <div className="my-auto w-full max-w-md overflow-hidden rounded-3xl border border-emerald-200/80 bg-white shadow-2xl dark:border-emerald-800/60 dark:bg-zinc-900">
            <div className="flex items-start justify-between gap-3 bg-gradient-to-br from-emerald-600 to-teal-700 px-5 py-4 text-white sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/25">
                  <ShieldCheck className="h-5 w-5 text-amber-300" />
                </div>
                <div>
                  <h3 className="text-base font-bold">
                    Buat Username &amp; Password
                  </h3>
                  <p className="text-[11px] text-emerald-100/90">
                    Akun: {profile.nama_lengkap} ({profile.kelas})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Tutup modal pengamanan akun"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/15 text-white hover:bg-white/25"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmit}
              className="space-y-3.5 px-5 py-5 sm:px-6"
            >
              {errorMsg && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="setup-username"
                  className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  <User className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Username *
                </label>
                <input
                  id="setup-username"
                  type="text"
                  autoComplete="username"
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="mis. ahmad_fauzi"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-[16px] text-zinc-900 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-email"
                  className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  <Mail className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Email <span className="font-normal text-zinc-400">(opsional)</span>
                </label>
                <input
                  id="setup-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="nama@email.com (boleh dikosongkan)"
                  className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-2 text-[16px] text-zinc-900 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:text-sm"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-password"
                  className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300"
                >
                  <KeyRound className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                  Password *
                </label>
                <div className="relative">
                  <input
                    id="setup-password"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="Minimal 4 karakter"
                    required
                    className="min-h-[44px] w-full rounded-xl border border-zinc-200 bg-zinc-50 py-2 pl-3.5 pr-12 text-[16px] text-zinc-900 outline-none focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Sembunyikan password" : "Lihat password"
                    }
                    className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-500 hover:bg-zinc-200/70 dark:text-zinc-400 dark:hover:bg-zinc-700"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  disabled={submitting}
                  className="min-h-[44px] rounded-xl border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200"
                >
                  Nanti Saja
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-4 w-4" />
                  )}
                  {submitting ? "Menyimpan..." : "Simpan & Amankan Akun"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
