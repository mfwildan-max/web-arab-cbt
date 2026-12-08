"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Award, BookMarked, CheckCircle2, Clock } from "lucide-react";
import { useStudentProfile } from "@/components/StudentProfileProvider";
import {
  HISTORY_CHANGE_EVENT,
  HISTORY_STORAGE_KEY,
  filterHistoryForStudent,
} from "@/lib/history";
import type { LocalCBTHistoryItem } from "@/types/materi";

interface DashboardStatsProps {
  totalBab: number;
}

function subscribeStorage(callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === HISTORY_STORAGE_KEY) callback();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(HISTORY_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(HISTORY_CHANGE_EVENT, callback);
  };
}

function getHistorySnapshot(): string {
  try {
    return window.localStorage.getItem(HISTORY_STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

function getServerHistorySnapshot(): string {
  return "[]";
}

export default function DashboardStats({ totalBab }: DashboardStatsProps) {
  const { profile, hydrated } = useStudentProfile();

  const rawHistory = useSyncExternalStore(
    subscribeStorage,
    getHistorySnapshot,
    getServerHistorySnapshot
  );

  const history = useMemo<LocalCBTHistoryItem[]>(() => {
    if (!hydrated || !profile) return [];
    try {
      const parsed = JSON.parse(rawHistory);
      if (!Array.isArray(parsed)) return [];
      return filterHistoryForStudent(parsed as LocalCBTHistoryItem[], profile);
    } catch {
      return [];
    }
  }, [rawHistory, hydrated, profile]);

  const completedCount = history.length;
  const avgScore =
    completedCount > 0
      ? Math.round(
          history.reduce((sum, item) => sum + item.skor, 0) / completedCount
        )
      : 0;

  return (
    <div className="space-y-4 md:space-y-5">
      <section
        aria-label="Ringkasan Belajar"
        className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none overflow-hidden"
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x divide-slate-200/80 dark:divide-[#27272A]">
          <div className="p-4 sm:px-5 sm:py-4 flex items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Kurikulum Tersedia
              </p>
              <p className="whitespace-nowrap text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-zinc-50 tabular-nums leading-tight">
                {totalBab} Bab
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Mufrodat, Qira&apos;ah &amp; CBT
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-200/70 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <BookMarked className="h-[18px] w-[18px]" />
            </div>
          </div>

          <div className="p-4 sm:px-5 sm:py-4 flex items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Ujian Diselesaikan
              </p>
              <p className="whitespace-nowrap text-2xl sm:text-[26px] font-bold tracking-tight text-slate-900 dark:text-zinc-50 tabular-nums leading-tight">
                {completedCount} Kali
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Tersinkron ke profil santri
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-teal-200/70 dark:border-teal-500/30 bg-teal-50 dark:bg-teal-500/15 text-teal-600 dark:text-teal-400">
              <CheckCircle2 className="h-[18px] w-[18px]" />
            </div>
          </div>

          <div className="p-4 sm:px-5 sm:py-4 flex items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Rata-rata Skor CBT
              </p>
              <p className="text-2xl sm:text-[26px] font-bold tracking-tight text-blue-600 dark:text-blue-400 tabular-nums leading-tight">
                {completedCount > 0 ? `${avgScore}` : "—"}
              </p>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                {completedCount > 0
                  ? avgScore >= 75
                    ? "Memenuhi KKM 75"
                    : "Target KKM minimal 75"
                  : "Belum ada riwayat ujian"}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-amber-200/70 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <Award className="h-[18px] w-[18px]" />
            </div>
          </div>
        </div>
      </section>

      {history.length > 0 && (
        <section className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none overflow-hidden">
          <div className="flex items-center justify-between gap-2 px-4 py-3 sm:px-5 border-b border-slate-200/80 dark:border-[#27272A] bg-slate-50/80 dark:bg-zinc-900/60">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              <h2 className="text-xs sm:text-sm font-semibold text-slate-900 dark:text-zinc-50">
                Riwayat Latihan Terakhir ({profile?.nama})
              </h2>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
              {Math.min(history.length, 4)}/{history.length}
            </span>
          </div>
          <div className="divide-y divide-slate-200/80 dark:divide-[#27272A]">
            {history.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5 transition-colors hover:bg-slate-50 dark:hover:bg-zinc-900/60"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs sm:text-sm font-semibold text-slate-900 dark:text-zinc-50">
                    {item.bab_judul}
                  </p>
                  <p className="truncate text-[11px] sm:text-xs text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                    {item.nama_siswa} ({item.kelas}) · {item.jawaban_benar_count}/
                    {item.jumlah_soal} benar
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-lg border px-2.5 py-1 text-xs sm:text-sm font-bold tabular-nums ${
                    item.skor >= 75
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                      : item.skor >= 50
                      ? "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
                      : "bg-rose-50 text-rose-700 border-rose-200/80 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30"
                  }`}
                >
                  {item.skor}
                </span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
