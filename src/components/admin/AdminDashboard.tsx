"use client";

import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import {
  AlertTriangle,
  BarChart3,
  BookOpenCheck,
  Loader2,
  LogIn,
  LogOut,
  ShieldCheck,
  UserCog,
  Users,
} from "lucide-react";
import AdminActivitiesTab from "@/components/admin/AdminActivitiesTab";
import AdminQuestionsTab from "@/components/admin/AdminQuestionsTab";
import AdminScoresTab from "@/components/admin/AdminScoresTab";
import AdminUsersTab from "@/components/admin/AdminUsersTab";
import { useTheme } from "@/components/ThemeProvider";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

type AdminTab = "scores" | "questions" | "activities" | "users";

export default function AdminDashboard() {
  const { theme, setTheme } = useTheme();
  const [session, setSession] = useState<Session | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(() =>
    Boolean(getSupabaseClient())
  );
  const [activeTab, setActiveTab] = useState<AdminTab>("scores");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [authError, setAuthError] = useState("");

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      return;
    }

    let mounted = true;
    client.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session ?? null);
      setCheckingAuth(false);
    });

    const { data: listener } = client.auth.onAuthStateChange(
      (_event, nextSession) => {
        setSession(nextSession);
      }
    );

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client) return;

    setLoggingIn(true);
    setAuthError("");
    try {
      const { error } = await client.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) throw error;
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : "Email atau password admin tidak valid."
      );
    } finally {
      setLoggingIn(false);
    }
  };

  const handleLogout = async () => {
    const client = getSupabaseClient();
    if (!client) return;
    await client.auth.signOut();
    setTheme("light");
  };

  useEffect(() => {
    if (!checkingAuth && !session) {
      document.documentElement.classList.toggle("dark", false);
      document.documentElement.style.colorScheme = "light";
    }
  }, [checkingAuth, session, theme]);

  if (!isSupabaseConfigured) {
    return (
      <div className="bg-white dark:bg-[#18181B] border border-amber-200/80 dark:border-amber-500/30 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-6 w-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-2">
            <h1 className="text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Konfigurasi Supabase Diperlukan
            </h1>
            <p className="text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
              Panel Admin memerlukan koneksi Supabase untuk autentikasi,
              rekap skor siswa, penyimpanan media, dan bank soal. Salin file{" "}
              <code className="rounded bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 text-xs font-mono">
                .env.local.example
              </code>{" "}
              menjadi{" "}
              <code className="rounded bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 text-xs font-mono">
                .env.local
              </code>{" "}
              dan isi{" "}
              <code className="rounded bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 text-xs font-mono">
                NEXT_PUBLIC_SUPABASE_URL
              </code>{" "}
              serta{" "}
              <code className="rounded bg-slate-100 dark:bg-zinc-800 px-1.5 py-0.5 text-xs font-mono">
                NEXT_PUBLIC_SUPABASE_ANON_KEY
              </code>
              .
            </p>
          </div>
        </div>
      </div>
    );
  }

  if (checkingAuth) {
    return (
      <div className="bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-12 flex items-center justify-center gap-2 text-sm text-slate-600 dark:text-zinc-400">
        <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" />
        <span>Memeriksa sesi admin...</span>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-md bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.06)] overflow-hidden">
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-teal-500"
        />
        <div className="p-5 sm:p-6 lg:p-8 space-y-5">
          <div className="text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-teal-500 text-white shadow-xs">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Portal Administrasi
            </p>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Login Admin Ustadz / Pengajar
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
              Masuk menggunakan akun Supabase Auth untuk mengelola bank soal
              dan rekap nilai santri.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="admin-email"
                className="block text-xs sm:text-sm font-semibold text-slate-900 dark:text-zinc-50"
              >
                Email Admin
              </label>
              <input
                id="admin-email"
                type="email"
                required
                autoComplete="username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@nurulislam.sch.id"
                className="w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 dark:bg-[#09090B] px-4 min-h-[44px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-600 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="admin-password"
                className="block text-xs sm:text-sm font-semibold text-slate-900 dark:text-zinc-50"
              >
                Password
              </label>
              <input
                id="admin-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 dark:bg-[#09090B] px-4 min-h-[44px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-600 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-[#09090B] focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
              />
            </div>

            {authError && (
              <div
                role="alert"
                className="rounded-lg bg-rose-50 border border-rose-200 dark:bg-rose-500/15 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
              >
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 px-5 min-h-[44px] text-sm font-semibold text-white shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {loggingIn ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <LogIn className="h-4 w-4" />
              )}
              <span>Masuk Panel Admin</span>
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header Admin */}
      <section className="overflow-hidden bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none">
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-teal-500"
        />
        <div className="p-4 sm:p-5 lg:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 sm:gap-4">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Back-Office Akademik</span>
            </span>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Manajemen CBT &amp; Nilai Santri
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
              Masuk sebagai {session.user.email}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleLogout()}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 px-4 min-h-[44px] text-sm font-semibold text-slate-700 dark:text-zinc-200 self-start sm:self-auto transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <LogOut className="h-4 w-4" />
            <span>Keluar</span>
          </button>
        </div>
      </section>

      {/* 4 Tab Utama Admin (Underline Style Modern EdTech) */}
      <div
        role="tablist"
        aria-label="Menu Panel Admin"
        className="flex gap-1 sm:gap-2 overflow-x-auto no-scrollbar border-b border-slate-200/80 dark:border-[#27272A]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "scores"}
          onClick={() => setActiveTab("scores")}
          className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 px-3.5 sm:px-4 min-h-[44px] text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-t-lg ${
            activeTab === "scores"
              ? "text-blue-600 dark:text-blue-400"
              : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          }`}
        >
          <BarChart3
            className={`h-4 w-4 ${
              activeTab === "scores" ? "text-blue-600 dark:text-blue-400" : ""
            }`}
          />
          <span>Rekap Skor Siswa</span>
          {activeTab === "scores" && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-blue-600 dark:bg-blue-400"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "questions"}
          onClick={() => setActiveTab("questions")}
          className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 px-3.5 sm:px-4 min-h-[44px] text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-t-lg ${
            activeTab === "questions"
              ? "text-blue-600 dark:text-blue-400"
              : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          }`}
        >
          <BookOpenCheck
            className={`h-4 w-4 ${
              activeTab === "questions"
                ? "text-blue-600 dark:text-blue-400"
                : ""
            }`}
          />
          <span>Bank Soal &amp; Buat Soal</span>
          {activeTab === "questions" && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-blue-600 dark:bg-blue-400"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "activities"}
          onClick={() => setActiveTab("activities")}
          className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 px-3.5 sm:px-4 min-h-[44px] text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-t-lg ${
            activeTab === "activities"
              ? "text-blue-600 dark:text-blue-400"
              : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          }`}
        >
          <Users
            className={`h-4 w-4 ${
              activeTab === "activities"
                ? "text-blue-600 dark:text-blue-400"
                : ""
            }`}
          />
          <span>Aktivitas &amp; Daftar Siswa</span>
          {activeTab === "activities" && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-blue-600 dark:bg-blue-400"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "users"}
          onClick={() => setActiveTab("users")}
          className={`relative inline-flex shrink-0 cursor-pointer items-center gap-2 px-3.5 sm:px-4 min-h-[44px] text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-t-lg ${
            activeTab === "users"
              ? "text-blue-600 dark:text-blue-400"
              : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
          }`}
        >
          <UserCog
            className={`h-4 w-4 ${
              activeTab === "users" ? "text-blue-600 dark:text-blue-400" : ""
            }`}
          />
          <span>Data Pengguna</span>
          {activeTab === "users" && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-blue-600 dark:bg-blue-400"
            />
          )}
        </button>
      </div>

      {activeTab === "scores" ? (
        <AdminScoresTab />
      ) : activeTab === "questions" ? (
        <AdminQuestionsTab />
      ) : activeTab === "activities" ? (
        <AdminActivitiesTab />
      ) : (
        <AdminUsersTab />
      )}
    </div>
  );
}
