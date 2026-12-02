"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Award,
  Download,
  Loader2,
  RefreshCw,
  Search,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { formatDurationMMSS } from "@/lib/arabic";
import AdminTryoutAccessPanel from "@/components/admin/AdminTryoutAccessPanel";
import { downloadCsvFile } from "@/lib/csv";
import { getAllBab } from "@/lib/materi";
import { getSupabaseClient } from "@/lib/supabase";
import { TRYOUT_PACKAGES } from "@/lib/tryout";
import type { CBTResult } from "@/types/materi";

export default function AdminScoresTab() {
  const allBab = useMemo(() => getAllBab(), []);
  const [results, setResults] = useState<CBTResult[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [babFilter, setBabFilter] = useState<string>("semua");
  const [searchQuery, setSearchQuery] = useState("");
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const babLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of allBab) {
      map[b.id] = `Bab ${b.nomor}: ${b.judul}`;
    }
    for (const pkg of TRYOUT_PACKAGES) {
      map[pkg.id] = `${pkg.label} (Gabungan Bab 1–4)`;
    }
    return map;
  }, [allBab]);

  const fetchResults = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg("");
    try {
      const { data, error } = await client
        .from("cbt_results")
        .select("*")
        .order("created_at", { ascending: false });

      if (error) throw error;
      setResults((data as CBTResult[]) ?? []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal memuat rekap skor dari Supabase."
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    async function loadInitial() {
      const client = getSupabaseClient();
      if (!client) {
        await Promise.resolve();
        if (active) setLoading(false);
        return;
      }
      try {
        const { data, error } = await client
          .from("cbt_results")
          .select("*")
          .order("created_at", { ascending: false });
        if (!active) return;
        if (error) throw error;
        setResults((data as CBTResult[]) ?? []);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Gagal memuat rekap skor dari Supabase."
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void loadInitial();
    return () => {
      active = false;
    };
  }, []);

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return results.filter((r) => {
      const matchBab = babFilter === "semua" || r.bab_id === babFilter;
      const matchName =
        !q ||
        r.nama_siswa.toLowerCase().includes(q) ||
        r.kelas.toLowerCase().includes(q);
      return matchBab && matchName;
    });
  }, [results, babFilter, searchQuery]);

  const stats = useMemo(() => {
    if (filteredResults.length === 0) {
      return { total: 0, average: 0, highest: 0 };
    }
    const total = filteredResults.length;
    const sum = filteredResults.reduce((acc, item) => acc + item.skor, 0);
    const highest = Math.max(...filteredResults.map((item) => item.skor));
    return {
      total,
      average: Math.round(sum / total),
      highest,
    };
  }, [filteredResults]);

  const handleDelete = async (id?: string) => {
    if (!id) return;
    const client = getSupabaseClient();
    if (!client) return;

    setDeletingId(id);
    try {
      const { error } = await client.from("cbt_results").delete().eq("id", id);
      if (error) throw error;
      setResults((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menghapus data skor."
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "Tanggal",
      "Nama Siswa",
      "Kelas Bahasa Arab",
      "Bab ID",
      "Judul Bab",
      "Benar",
      "Total Soal",
      "Skor",
      "Durasi (detik)",
    ];
    const rows = filteredResults.map((r) => [
      r.created_at ? new Date(r.created_at).toLocaleString("id-ID") : "",
      r.nama_siswa,
      r.kelas,
      r.bab_id,
      r.bab_judul || babLabelMap[r.bab_id] || r.bab_id,
      r.jumlah_benar,
      r.total_soal,
      r.skor,
      r.durasi_detik,
    ]);

    downloadCsvFile(
      `rekap-cbt-alquds-${new Date().toISOString().slice(0, 10)}.csv`,
      headers,
      rows
    );
  };

  return (
    <div className="space-y-6">
      {/* Kontrol Akses Paket Try Out 1-3 */}
      <AdminTryoutAccessPanel />

      {/* 3 Kartu Statistik */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-5 flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20">
            <Users className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Total Pengerjaan
            </p>
            <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              {stats.total}
            </p>
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-5 flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600 ring-1 ring-blue-200/80 dark:bg-blue-500/10 dark:text-blue-400 dark:ring-blue-500/20">
            <TrendingUp className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Rata-rata Skor
            </p>
            <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              {stats.average}
            </p>
          </div>
        </div>

        <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-5 flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/80 dark:bg-amber-500/10 dark:text-amber-400 dark:ring-amber-500/20">
            <Award className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Skor Tertinggi
            </p>
            <p className="text-2xl font-bold text-slate-800 dark:text-slate-100">
              {stats.highest}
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
                placeholder="Cari nama siswa atau kelas Bahasa Arab..."
                aria-label="Cari nama siswa atau kelas Bahasa Arab"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 pl-10 pr-4 min-h-[48px] text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none"
              />
            </div>

            <select
              value={babFilter}
              onChange={(e) => setBabFilter(e.target.value)}
              aria-label="Filter berdasarkan Bab"
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 min-h-[48px] text-sm text-slate-800 dark:text-slate-100"
            >
              <option value="semua">Semua Bab &amp; Try Out</option>
              <optgroup label="Materi Per Bab (Bab 1–4)">
                {allBab.map((b) => (
                  <option key={b.id} value={b.id}>
                    Bab {b.nomor}: {b.judul}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Paket Try Out">
                {TRYOUT_PACKAGES.map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.label}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void fetchResults()}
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
              disabled={filteredResults.length === 0}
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
            <span>Memuat rekap skor siswa...</span>
          </div>
        ) : filteredResults.length === 0 ? (
          <div className="rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-100 dark:border-slate-800 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            Belum ada data hasil CBT yang sesuai filter.
          </div>
        ) : (
          <>
            {/* Desktop Table (hidden md:block) */}
            <div className="hidden md:block overflow-x-auto rounded-xl border border-slate-200/80 dark:border-slate-800">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-950 text-xs font-bold uppercase text-slate-500 dark:text-slate-400 border-b border-slate-200/80 dark:border-slate-800">
                  <tr>
                    <th className="px-4 py-3.5">Siswa</th>
                    <th className="px-4 py-3.5">Bab</th>
                    <th className="px-4 py-3.5">Benar</th>
                    <th className="px-4 py-3.5">Skor</th>
                    <th className="px-4 py-3.5">Durasi</th>
                    <th className="px-4 py-3.5">Waktu</th>
                    <th className="px-4 py-3.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
                  {filteredResults.map((row) => (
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
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300">
                        <p className="font-medium">
                          {row.bab_judul || babLabelMap[row.bab_id] || row.bab_id}
                        </p>
                      </td>
                      <td className="px-4 py-3.5 text-slate-700 dark:text-slate-200 font-medium">
                        {row.jumlah_benar}/{row.total_soal}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-bold border ${
                            row.skor >= 75
                              ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                              : row.skor >= 50
                              ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
                              : "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30"
                          }`}
                        >
                          {row.skor}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 text-slate-600 dark:text-slate-300 tabular-nums">
                        {formatDurationMMSS(row.durasi_detik)}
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
                          aria-label={`Hapus hasil ${row.nama_siswa}`}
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
              {filteredResults.map((row) => (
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
                      className={`rounded-lg px-2.5 py-1 text-sm font-bold border ${
                        row.skor >= 75
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                          : row.skor >= 50
                          ? "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
                          : "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30"
                      }`}
                    >
                      Skor: {row.skor}
                    </span>
                  </div>

                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <p className="font-medium">
                      {row.bab_judul || babLabelMap[row.bab_id] || row.bab_id}
                    </p>
                    <p>
                      Benar: {row.jumlah_benar}/{row.total_soal} • Durasi:{" "}
                      {formatDurationMMSS(row.durasi_detik)}
                    </p>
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
