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
      `aktivitas-siswa-alquds-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="space-y-6">
      {/* 3 Kartu Ringkasan Siswa */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-5 flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Siswa Tercatat
            </p>
            <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              {summaryStats.totalStudents}
            </p>
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-5 flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/80 dark:bg-blue-500/10 dark:text-blue-400 dark:ring-blue-500/20">
            <BookOpen className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Belum CBT / Baca Materi
            </p>
            <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              {summaryStats.readingOnlyStudents}
            </p>
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-5 flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/80 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20">
            <CheckCircle2 className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Sudah Mengerjakan CBT
            </p>
            <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              {summaryStats.completedCbtStudents}
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Aksi */}
      <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row gap-3 md:items-center md:justify-between">
          <div className="flex flex-col sm:flex-row gap-3 flex-1">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400 dark:text-slate-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama siswa, kelas, atau bab..."
                aria-label="Cari aktivitas siswa"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-4 min-h-[48px] text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as CbtStatusFilter)
              }
              aria-label="Filter status siswa"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 min-h-[48px] text-sm text-slate-800 dark:text-slate-100"
            >
              <option value="semua">Semua Status</option>
              <option value="membaca_materi">Belum / Baru Membaca Materi</option>
              <option value="sudah_cbt">Sudah Mengerjakan CBT</option>
            </select>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void loadData()}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200/80 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 min-h-[48px] text-sm font-semibold text-slate-700 dark:text-slate-200 transition-all duration-200"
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
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 px-4 min-h-[48px] text-sm font-semibold text-white dark:text-slate-950 transition-all duration-200"
            >
              <Download className="h-4 w-4" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {errorMsg && (
          <div className="rounded-xl bg-red-50 border border-red-200 dark:bg-red-500/15 dark:border-red-500/30 px-4 py-3 text-sm text-red-700 dark:text-red-300">
            {errorMsg}
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500 dark:text-slate-400">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>Memuat aktivitas &amp; daftar siswa...</span>
          </div>
        ) : filteredActivities.length === 0 ? (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada catatan aktivitas siswa yang sesuai filter.
          </div>
        ) : (
          <>
            {/* Desktop Table (hidden md:block) */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-950 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3.5">Siswa</th>
                    <th className="px-4 py-3.5">Aktivitas</th>
                    <th className="px-4 py-3.5">Bab Terakhir</th>
                    <th className="px-4 py-3.5">Status CBT</th>
                    <th className="px-4 py-3.5">Waktu</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {filteredActivities.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition-colors"
                    >
                      <td className="px-4 py-3.5">
                        <p className="font-semibold text-slate-800 dark:text-slate-100">
                          {row.nama_siswa}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {row.kelas}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 font-medium text-slate-700 dark:text-slate-200">
                        {row.aktivitas}
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                        {row.bab_terakhir || "-"}
                      </td>
                      <td className="px-4 py-3.5">
                        {row.cbtSummary ? (
                          <div className="space-y-1">
                            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                              Sudah Mengerjakan CBT
                            </span>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {row.cbtSummary.attempts}x • Skor terakhir{" "}
                              {row.cbtSummary.latestScore}
                            </p>
                          </div>
                        ) : (
                          <span className="inline-flex rounded-full border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300">
                            {row.statusLabel}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-slate-500 dark:text-slate-400">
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
                          className="inline-flex items-center justify-center rounded-xl text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15 min-h-[48px] min-w-[48px] transition-colors"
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
                  className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-950/60 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-slate-800 dark:text-slate-100">
                        {row.nama_siswa}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        {row.kelas}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${
                        row.cbtSummary
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
                          : "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300"
                      }`}
                    >
                      {row.statusLabel}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <p>
                      <span className="font-semibold">Aktivitas:</span>{" "}
                      {row.aktivitas}
                    </p>
                    <p>
                      <span className="font-semibold">Bab:</span>{" "}
                      {row.bab_terakhir || "-"}
                    </p>
                    {row.cbtSummary && (
                      <p className="text-emerald-700 dark:text-emerald-400 font-medium">
                        CBT {row.cbtSummary.attempts}x • Skor terakhir{" "}
                        {row.cbtSummary.latestScore} (Tertinggi:{" "}
                        {row.cbtSummary.bestScore})
                      </p>
                    )}
                    <p className="text-slate-400 dark:text-slate-500">
                      {row.created_at
                        ? new Date(row.created_at).toLocaleString("id-ID")
                        : "—"}
                    </p>
                  </div>

                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex justify-end">
                    <button
                      type="button"
                      disabled={deletingId === row.id}
                      onClick={() => void handleDelete(row.id)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 dark:border-red-500/30 bg-red-50/70 dark:bg-red-500/15 px-3 min-h-[48px] text-xs font-semibold text-red-700 dark:text-red-300"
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
