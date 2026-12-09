"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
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
  const setupDialogRef = useRef<HTMLDialogElement | null>(null);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [justSecured, setJustSecured] = useState(false);

  useEffect(() => {
    const dialog = setupDialogRef.current;
    if (!dialog) return;
    if (isModalOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isModalOpen]);

  if (!hydrated || !profile) return null;

  const needsCredentials =
    !profile.has_password || !profile.username || !profile.username.trim();

  if (justSecured) {
    return (
      <div
        role="status"
        className="flex items-start justify-between gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50 px-4 py-3.5 text-emerald-900 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-200"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white dark:bg-emerald-500">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="space-y-0.5 text-xs sm:text-sm">
            <p className="font-bold">Akun berhasil diamankan!</p>
            <p className="opacity-90">
              Gunakan Username &amp; Password ini jika suatu saat ter-logout.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setJustSecured(false)}
          aria-label="Tutup notifikasi sukses"
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-xl text-emerald-800 transition-colors hover:bg-emerald-100 dark:text-emerald-300 dark:hover:bg-emerald-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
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
        className="rounded-xl border border-amber-200/80 dark:border-amber-500/30 border-l-4 border-l-amber-500 dark:border-l-amber-400 bg-amber-50/70 dark:bg-amber-500/10 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none"
      >
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-200/80 bg-white text-amber-600 dark:border-amber-500/30 dark:bg-[#18181B] dark:text-amber-400">
              <ShieldAlert className="h-4 w-4" />
            </div>
            <div className="space-y-0.5">
              <p className="text-xs sm:text-sm font-semibold leading-relaxed text-slate-900 dark:text-zinc-50">
                Amankan Data Ujianmu! Buat Username &amp; Password sekarang agar
                skor CBT dan progres Try Out tidak hilang jika ter-logout atau
                ganti HP.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={openModal}
            className="inline-flex min-h-[42px] w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-xs transition-colors lg:w-auto focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#18181B]"
          >
            <KeyRound className="h-4 w-4 shrink-0" />
            <span>Buat Username &amp; Password</span>
          </button>
        </div>
      </div>

      <dialog
        ref={setupDialogRef}
        aria-labelledby="setup-security-title"
        onCancel={(e) => {
          e.preventDefault();
          setIsModalOpen(false);
        }}
        onClick={(e) => {
          if (e.target === setupDialogRef.current) {
            setIsModalOpen(false);
          }
        }}
        className="m-auto w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-xl border border-slate-200/80 bg-white p-0 text-slate-900 shadow-2xl dark:border-[#27272A] dark:bg-[#18181B] dark:text-zinc-50"
      >
        {isModalOpen && (
          <div>
            <div
              aria-hidden="true"
              className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-teal-500"
            />
            <div className="flex items-start justify-between gap-3 border-b border-slate-200/80 dark:border-[#27272A] px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200/80 bg-blue-50 text-blue-600 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-400">
                  <ShieldCheck className="h-4 w-4" />
                </div>
                <div>
                  <h2
                    id="setup-security-title"
                    className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50"
                  >
                    Buat Username &amp; Password
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Akun: {profile.nama_lengkap} ({profile.kelas})
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                aria-label="Tutup modal pengamanan akun"
                className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
                  className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div>
                <label
                  htmlFor="setup-username"
                  className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-zinc-50"
                >
                  <User className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  Username *
                </label>
                <input
                  id="setup-username"
                  type="text"
                  autoComplete="username"
                  autoFocus
                  value={username}
                  onChange={(e) => {
                    setUsername(e.target.value);
                    if (errorMsg) setErrorMsg(null);
                  }}
                  placeholder="mis. ahmad_fauzi"
                  required
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-[16px] text-slate-900 outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-[#09090B] focus:ring-2 focus:ring-blue-500/20 dark:border-[#27272A] dark:bg-[#09090B] dark:text-zinc-50 dark:focus:border-blue-500 sm:text-sm transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-email"
                  className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-zinc-50"
                >
                  <Mail className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                  Email <span className="font-normal text-slate-500 dark:text-zinc-400">(opsional)</span>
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
                  className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2 text-[16px] text-slate-900 outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-[#09090B] focus:ring-2 focus:ring-blue-500/20 dark:border-[#27272A] dark:bg-[#09090B] dark:text-zinc-50 dark:focus:border-blue-500 sm:text-sm transition-colors"
                />
              </div>

              <div>
                <label
                  htmlFor="setup-password"
                  className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-zinc-50"
                >
                  <KeyRound className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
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
                    className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-3.5 pr-12 text-[16px] text-slate-900 outline-none focus:border-blue-600 focus:bg-white dark:focus:bg-[#09090B] focus:ring-2 focus:ring-blue-500/20 dark:border-[#27272A] dark:bg-[#09090B] dark:text-zinc-50 dark:focus:border-blue-500 sm:text-sm transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={
                      showPassword ? "Sembunyikan password" : "Lihat password"
                    }
                    className="absolute right-1.5 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
                  className="min-h-[44px] cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  Nanti Saja
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
        )}
      </dialog>
    </>
  );
}
