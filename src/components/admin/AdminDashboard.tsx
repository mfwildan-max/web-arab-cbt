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
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";

type AdminTab = "scores" | "questions" | "activities" | "users";

export default function AdminDashboard() {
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
  };

  if (!isSupabaseConfigured) {
    return (
      <div className="bg-white/95 dark:bg-slate-900/90 border border-amber-200 dark:border-amber-500/30 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-6 sm:p-8 space-y-4">
        <div className="flex items-start gap-3">
          <AlertTriangle className="h-6 w-6 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-2">
            <h1 className="text-lg font-bold text-slate-800 dark:text-slate-100">
              Konfigurasi Supabase Diperlukan
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Panel Admin memerlukan koneksi Supabase untuk autentikasi,
              rekap skor siswa, penyimpanan media, dan bank soal. Salin file{" "}
              <code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-mono">
                .env.local.example
              </code>{" "}
              menjadi{" "}
              <code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-mono">
                .env.local
              </code>{" "}
              dan isi{" "}
              <code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-mono">
                NEXT_PUBLIC_SUPABASE_URL
              </code>{" "}
              serta{" "}
              <code className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 text-xs font-mono">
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
      <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm p-12 flex items-center justify-center gap-2 text-sm text-slate-500 dark:text-slate-400">
        <Loader2 className="h-5 w-5 animate-spin text-emerald-600 dark:text-emerald-400" />
        <span>Memeriksa sesi admin...</span>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="mx-auto max-w-md bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-5 sm:p-6 lg:p-8 space-y-5">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <h1 className="text-lg sm:text-xl font-bold text-slate-800 dark:text-slate-100">
            Login Admin Ustadz / Pengajar
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Masuk menggunakan akun Supabase Auth untuk mengelola bank soal dan
            rekap nilai santri.
          </p>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="admin-email"
              className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200"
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
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 min-h-[46px] text-[16px] sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="admin-password"
              className="block text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200"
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
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 min-h-[46px] text-[16px] sm:text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
            />
          </div>

          {authError && (
            <div
              role="alert"
              className="rounded-xl bg-red-50 border border-red-200 dark:bg-red-500/15 dark:border-red-500/30 px-4 py-3 text-sm text-red-700 dark:text-red-300"
            >
              {authError}
            </div>
          )}

          <button
            type="submit"
            disabled={loggingIn}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 px-5 min-h-[48px] text-sm font-semibold text-white dark:text-slate-950 shadow-sm transition-all duration-200"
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
    );
  }

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Header Admin */}
      <section className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3.5 sm:gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 border border-emerald-200/80 dark:bg-emerald-500/15 dark:border-emerald-500/30 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Panel Admin Aktif
          </span>
          <h1 className="mt-1.5 text-lg sm:text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100">
            Manajemen CBT &amp; Nilai Santri
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Masuk sebagai {session.user.email}
          </p>
        </div>

        <button
          type="button"
          onClick={() => void handleLogout()}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 min-h-[48px] text-sm font-semibold text-slate-700 dark:text-slate-200 self-start sm:self-auto transition-all duration-200"
        >
          <LogOut className="h-4 w-4" />
          <span>Keluar</span>
        </button>
      </section>

      {/* 2 Tab Utama Admin */}
      <div
        role="tablist"
        aria-label="Menu Panel Admin"
        className="flex gap-2 overflow-x-auto no-scrollbar border-b border-slate-200/80 dark:border-slate-800 pb-px"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "scores"}
          onClick={() => setActiveTab("scores")}
          className={`relative inline-flex shrink-0 items-center gap-2 rounded-t-xl px-4 min-h-[48px] text-sm font-semibold transition-all duration-200 ${
            activeTab === "scores"
              ? "bg-white/95 dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border border-b-0 border-slate-200/80 dark:border-slate-800"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <BarChart3 className="h-4 w-4" />
          <span>Rekap Skor Siswa</span>
          {activeTab === "scores" && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-600 dark:bg-emerald-400"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "questions"}
          onClick={() => setActiveTab("questions")}
          className={`relative inline-flex shrink-0 items-center gap-2 rounded-t-xl px-4 min-h-[48px] text-sm font-semibold transition-all duration-200 ${
            activeTab === "questions"
              ? "bg-white/95 dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border border-b-0 border-slate-200/80 dark:border-slate-800"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <BookOpenCheck className="h-4 w-4" />
          <span>Bank Soal &amp; Buat Soal</span>
          {activeTab === "questions" && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-600 dark:bg-emerald-400"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "activities"}
          onClick={() => setActiveTab("activities")}
          className={`relative inline-flex shrink-0 items-center gap-2 rounded-t-xl px-4 min-h-[48px] text-sm font-semibold transition-all duration-200 ${
            activeTab === "activities"
              ? "bg-white/95 dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border border-b-0 border-slate-200/80 dark:border-slate-800"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <Users className="h-4 w-4" />
          <span>Aktivitas &amp; Daftar Siswa</span>
          {activeTab === "activities" && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-600 dark:bg-emerald-400"
            />
          )}
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "users"}
          onClick={() => setActiveTab("users")}
          className={`relative inline-flex shrink-0 items-center gap-2 rounded-t-xl px-4 min-h-[48px] text-sm font-semibold transition-all duration-200 ${
            activeTab === "users"
              ? "bg-white/95 dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border border-b-0 border-slate-200/80 dark:border-slate-800"
              : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          }`}
        >
          <UserCog className="h-4 w-4" />
          <span>Data Pengguna</span>
          {activeTab === "users" && (
            <span
              aria-hidden="true"
              className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-600 dark:bg-emerald-400"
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
