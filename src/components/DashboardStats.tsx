"use client";

import { useMemo, useSyncExternalStore } from "react";
import { Award, BookMarked, CheckCircle2, Clock } from "lucide-react";
import { useStudentProfile } from "@/components/StudentProfileProvider";
import { HISTORY_CHANGE_EVENT, HISTORY_STORAGE_KEY } from "@/lib/history";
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
      const targetNama = profile.nama.trim().toLowerCase();
      const targetKelas = profile.kelas.trim().toLowerCase();
      return (parsed as LocalCBTHistoryItem[]).filter(
        (item) =>
          item.nama_siswa.trim().toLowerCase() === targetNama &&
          item.kelas.trim().toLowerCase() === targetKelas
      );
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
    <div className="space-y-4 md:space-y-6">
      {/* 3 Kartu Ringkasan */}
      <div className="grid grid-cols-3 gap-2 sm:gap-4">
        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-3 sm:p-4 lg:p-5 flex flex-col items-center text-center sm:flex-row sm:items-center sm:text-left gap-2 sm:gap-3.5 transition-all duration-200 hover:border-emerald-300/80 dark:hover:border-emerald-500/40">
          <div className="flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20">
            <BookMarked className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Total Materi
            </p>
            <p className="text-base sm:text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100">
              {totalBab} Bab
            </p>
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-3 sm:p-4 lg:p-5 flex flex-col items-center text-center sm:flex-row sm:items-center sm:text-left gap-2 sm:gap-3.5 transition-all duration-200 hover:border-blue-300/80 dark:hover:border-blue-500/40">
          <div className="flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/80 dark:bg-blue-500/10 dark:text-blue-400 dark:ring-blue-500/20">
            <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Latihan Selesai
            </p>
            <p className="text-base sm:text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100">
              {completedCount} Kali
            </p>
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-3 sm:p-4 lg:p-5 flex flex-col items-center text-center sm:flex-row sm:items-center sm:text-left gap-2 sm:gap-3.5 transition-all duration-200 hover:border-amber-300/80 dark:hover:border-amber-500/40">
          <div className="flex h-9 w-9 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/80 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20">
            <Award className="h-4 w-4 sm:h-5 sm:w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              Rata-rata Skor
            </p>
            <p className="text-base sm:text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100">
              {completedCount > 0 ? `${avgScore}` : "—"}
            </p>
          </div>
        </div>
      </div>

      {/* Riwayat Latihan Terbaru (Terfilter Sesuai Profil Aktif) */}
      {history.length > 0 && (
        <section className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 transition-all duration-200">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              <h2 className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                Riwayat Latihan Terakhir ({profile?.nama})
              </h2>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
            {history.slice(0, 4).map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-2.5 sm:px-4 sm:py-3"
              >
                <div className="min-w-0">
                  <p className="truncate text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {item.bab_judul}
                  </p>
                  <p className="truncate text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
                    {item.nama_siswa} ({item.kelas}) •{" "}
                    {item.jawaban_benar_count}/{item.jumlah_soal} benar
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-lg px-2.5 py-1 text-xs sm:text-sm font-bold ${
                    item.skor >= 75
                      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                      : item.skor >= 50
                      ? "bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300"
                      : "bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300"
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
