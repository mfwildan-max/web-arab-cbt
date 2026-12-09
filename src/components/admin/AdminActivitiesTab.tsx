"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  Users,
} from "lucide-react";
import { downloadCsvFile } from "@/lib/csv";
import { formatSupabaseError, getSupabaseClient } from "@/lib/supabase";
import type { CBTResult, StudentActivity } from "@/types/materi";

type CbtStatusFilter = "semua" | "sudah_cbt" | "membaca_materi";

interface StudentCbtSummary {
  attempts: number;
  latestScore: number;
  bestScore: number;
}

function makeStudentKey(nama: string, kelas: string): string {
  return `${nama.trim().toLowerCase()}||${kelas.trim().toLowerCase()}`;
}

export default function AdminActivitiesTab() {
  const [activities, setActivities] = useState<StudentActivity[]>([]);
  const [cbtResults, setCbtResults] = useState<CBTResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<CbtStatusFilter>("semua");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg("");
    try {
      const [actRes, cbtRes] = await Promise.all([
        client
          .from("student_activities")
          .select("*")
          .order("created_at", { ascending: false }),
        client
          .from("cbt_results")
          .select("nama_siswa, kelas, skor, created_at")
          .order("created_at", { ascending: false }),
      ]);

      if (actRes.error) throw actRes.error;
      if (cbtRes.error) throw cbtRes.error;

      setActivities((actRes.data as StudentActivity[]) ?? []);
      setCbtResults((cbtRes.data as CBTResult[]) ?? []);
    } catch (err) {
      console.error("Gagal memuat student_activities:", err);
      setErrorMsg(
        formatSupabaseError(
          err,
          "Gagal memuat aktivitas siswa dari Supabase."
        )
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function init() {
      const client = getSupabaseClient();
      if (!client) {
        await Promise.resolve();
        if (active) setLoading(false);
        return;
      }

      try {
        const [actRes, cbtRes] = await Promise.all([
          client
            .from("student_activities")
            .select("*")
            .order("created_at", { ascending: false }),
          client
            .from("cbt_results")
            .select("nama_siswa, kelas, skor, created_at")
            .order("created_at", { ascending: false }),
        ]);

        if (!active) return;
        if (actRes.error) throw actRes.error;
        if (cbtRes.error) throw cbtRes.error;

        setActivities((actRes.data as StudentActivity[]) ?? []);
        setCbtResults((cbtRes.data as CBTResult[]) ?? []);
      } catch (err) {
        if (active) {
          setErrorMsg(
            formatSupabaseError(
              err,
              "Gagal memuat aktivitas siswa dari Supabase."
            )
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void init();
    return () => {
      active = false;
    };
  }, []);

  const cbtMap = useMemo(() => {
    const map = new Map<string, StudentCbtSummary>();
    for (const r of cbtResults) {
      const key = makeStudentKey(r.nama_siswa, r.kelas);
      const prev = map.get(key);
      if (!prev) {
        map.set(key, {
          attempts: 1,
          latestScore: r.skor,
          bestScore: r.skor,
        });
      } else {
        map.set(key, {
          attempts: prev.attempts + 1,
          latestScore: prev.latestScore,
          bestScore: Math.max(prev.bestScore, r.skor),
        });
      }
    }
    return map;
  }, [cbtResults]);

  const enrichedActivities = useMemo(() => {
    return activities.map((act) => {
      const key = makeStudentKey(act.nama_siswa, act.kelas);
      const cbtSummary = cbtMap.get(key);
      const statusLabel = cbtSummary
        ? "Sudah Mengerjakan CBT"
        : act.aktivitas === "Membaca Materi"
        ? "Baru Membaca Materi"
        : "Baru Masuk Platform";
      return {
        ...act,
        studentKey: key,
        cbtSummary,
        hasCompletedCbt: Boolean(cbtSummary),
        statusLabel,
      };
    });
  }, [activities, cbtMap]);

  const filteredActivities = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return enrichedActivities.filter((row) => {
      const matchQuery =
        !q ||
        row.nama_siswa.toLowerCase().includes(q) ||
        row.kelas.toLowerCase().includes(q) ||
        row.bab_terakhir.toLowerCase().includes(q);
      const matchStatus =
        statusFilter === "semua" ||
        (statusFilter === "sudah_cbt" && row.hasCompletedCbt) ||
        (statusFilter === "membaca_materi" && !row.hasCompletedCbt);
      return matchQuery && matchStatus;
    });
  }, [enrichedActivities, searchQuery, statusFilter]);

  const summaryStats = useMemo(() => {
    const uniqueKeys = new Set<string>();
    const cbtKeys = new Set<string>();
    for (const row of enrichedActivities) {
      uniqueKeys.add(row.studentKey);
      if (row.hasCompletedCbt) {
        cbtKeys.add(row.studentKey);
      }
    }
    return {
      totalStudents: uniqueKeys.size,
      completedCbtStudents: cbtKeys.size,
      readingOnlyStudents: Math.max(0, uniqueKeys.size - cbtKeys.size),
    };
  }, [enrichedActivities]);

  const handleDelete = async (id?: string) => {
    if (!id) return;
    const client = getSupabaseClient();
    if (!client) return;

    setDeletingId(id);
    try {
      const { error } = await client
        .from("student_activities")
        .delete()
        .eq("id", id);
      if (error) throw error;
      setActivities((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setErrorMsg(
        formatSupabaseError(err, "Gagal menghapus data aktivitas siswa.")
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Waktu",
      "Nama Siswa",
      "Kelas Bahasa Arab",
      "Aktivitas",
      "Bab Terakhir",
      "Status Siswa",
      "Jumlah CBT",
      "Skor Terakhir",
      "Skor Tertinggi",
    ];
    const rows = filteredActivities.map((r) => [
      r.created_at ? new Date(r.created_at).toLocaleString("id-ID") : "",
      r.nama_siswa,
      r.kelas,
      r.aktivitas,
      r.bab_terakhir,
      r.statusLabel,
      r.cbtSummary?.attempts ?? 0,
      r.cbtSummary?.latestScore ?? "-",
      r.cbtSummary?.bestScore ?? "-",
    ]);
    downloadCsvFile(
      `aktivitas-siswa-nurul-islam-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="space-y-5">
      {/* Unified KPI Ledger Strip */}
      <div className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200/80 dark:divide-[#27272A]">
          <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Total Siswa Tercatat
              </p>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-50 tabular-nums mt-0.5">
                {summaryStats.totalStudents}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-blue-200/70 dark:border-blue-500/30 bg-blue-50 dark:bg-blue-500/15 text-blue-600 dark:text-blue-400">
              <Users className="h-5 w-5" />
            </div>
          </div>

          <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Belum CBT / Baca Materi
              </p>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                {summaryStats.readingOnlyStudents}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-amber-200/70 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 text-amber-600 dark:text-amber-400">
              <BookOpen className="h-5 w-5" />
            </div>
          </div>

          <div className="p-4 sm:p-5 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                Sudah Mengerjakan CBT
              </p>
              <p className="text-2xl sm:text-3xl font-bold tracking-tight text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                {summaryStats.completedCbtStudents}
              </p>
            </div>
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-emerald-200/70 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
              <CheckCircle2 className="h-5 w-5" />
            </div>
          </div>
        </div>
      </div>

      {/* Filter & Aksi */}
      <div className="bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="flex flex-col sm:flex-row gap-3 flex-1">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-zinc-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa, kelas, atau bab..."
                aria-label="Cari aktivitas siswa"
                className="w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] pl-10 pr-4 min-h-[44px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as CbtStatusFilter)
              }
              aria-label="Filter status siswa"
              className="cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[44px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
            >
              <option value="semua">Semua Status</option>
              <option value="membaca_materi">Belum / Baru Membaca Materi</option>
              <option value="sudah_cbt">Sudah Mengerjakan CBT</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 px-4 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredActivities.length === 0}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 px-4 min-h-[44px] text-xs sm:text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 dark:bg-rose-500/15 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500 dark:text-zinc-400">
            <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" />
            <span>Memuat aktivitas &amp; daftar siswa...</span>
          </div>
        ) : filteredActivities.length === 0 ? (
          <div className="rounded-xl bg-slate-50 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-[#27272A] py-12 text-center text-sm text-slate-500 dark:text-zinc-400">
            Belum ada catatan aktivitas siswa yang sesuai filter.
          </div>
        ) : (
          <>
            {/* Desktop Table */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200/80 dark:border-[#27272A]">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50/90 dark:bg-zinc-900/80 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400 border-b border-slate-200/80 dark:border-[#27272A]">
                  <tr>
                    <th className="px-4 py-3">Siswa</th>
                    <th className="px-4 py-3">Aktivitas</th>
                    <th className="px-4 py-3">Bab Terakhir</th>
                    <th className="px-4 py-3">Status CBT</th>
                    <th className="px-4 py-3">Waktu</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-[#27272A] bg-white dark:bg-[#18181B]">
                  {filteredActivities.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/80 dark:hover:bg-zinc-900/60 transition-colors"
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-900 dark:text-zinc-50">
                          {row.nama_siswa}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-zinc-400">
                          {row.kelas}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-900 dark:text-zinc-50">
                        {row.aktivitas}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-zinc-300">
                        {row.bab_terakhir || "-"}
                      </td>
                      <td className="px-4 py-3.5">
                        {row.cbtSummary ? (
                          <div className="space-y-1">
                            <span className="inline-flex rounded-md border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                              Sudah Mengerjakan CBT
                            </span>
                            <p className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                              {row.cbtSummary.attempts}x · Skor terakhir{" "}
                              {row.cbtSummary.latestScore}
                            </p>
                          </div>
                        ) : (
                          <span className="inline-flex rounded-md border border-slate-200/80 bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-400">
                            {row.statusLabel}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 dark:text-zinc-400 tabular-nums">
                        {row.created_at
                          ? new Date(row.created_at).toLocaleString("id-ID")
                          : "—"}
                      </td>
                      <td className="px-4 py-3.5 text-right">
                        <button
                          type="button"
                          disabled={deletingId === row.id}
                          onClick={() => void handleDelete(row.id)}
                          aria-label={`Hapus aktivitas ${row.nama_siswa}`}
                          className="inline-flex cursor-pointer items-center justify-center rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 min-h-[40px] min-w-[40px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                        >
                          {deletingId === row.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile Card List (md:hidden) */}
            <div className="grid grid-cols-1 gap-3 md:hidden">
              {filteredActivities.map((row) => (
                <div
                  key={row.id}
                  className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-slate-50/75 dark:bg-zinc-900/60 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-900 dark:text-zinc-50">
                        {row.nama_siswa}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-zinc-400">
                        {row.kelas}
                      </p>
                    </div>
                    <span
                      className={`rounded-md border px-2.5 py-0.5 text-[11px] font-semibold ${
                        row.cbtSummary
                          ? "border-emerald-200/80 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "border-slate-200/80 bg-white text-slate-600 dark:border-[#27272A] dark:bg-[#18181B] dark:text-zinc-400"
                      }`}
                    >
                      {row.statusLabel}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-zinc-300 space-y-1">
                    <p>
                      <span className="font-semibold text-slate-900 dark:text-zinc-50">
                        Aktivitas:
                      </span>{" "}
                      {row.aktivitas}
                    </p>
                    <p>
                      <span className="font-semibold text-slate-900 dark:text-zinc-50">
                        Bab:
                      </span>{" "}
                      {row.bab_terakhir || "-"}
                    </p>
                    {row.cbtSummary && (
                      <p className="text-emerald-700 dark:text-emerald-300 font-medium tabular-nums">
                        CBT {row.cbtSummary.attempts}x · Skor terakhir{" "}
                        {row.cbtSummary.latestScore} (Tertinggi:{" "}
                        {row.cbtSummary.bestScore})
                      </p>
                    )}
                    <p className="text-slate-500 dark:text-zinc-400 tabular-nums">
                      {row.created_at
                        ? new Date(row.created_at).toLocaleString("id-ID")
                        : "—"}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 dark:border-[#27272A] flex justify-end">
                    <button
                      type="button"
                      disabled={deletingId === row.id}
                      onClick={() => void handleDelete(row.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-[#18181B] hover:bg-rose-50 dark:hover:bg-rose-500/15 px-3 min-h-[40px] text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {deletingId === row.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
