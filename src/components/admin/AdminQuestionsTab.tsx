"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DatabaseBackup,
  Edit3,
  Image as ImageIcon,
  Loader2,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
} from "lucide-react";
import MaharahBadge from "@/components/MaharahBadge";
import AiQuestionGeneratorModal from "@/components/admin/AiQuestionGeneratorModal";
import QuestionFormModal from "@/components/admin/QuestionFormModal";
import {
  fetchArabicAudioBlob,
  isAudioQuotaError,
  uploadAudioBlobToSupabase,
} from "@/lib/audio-ai";
import { sanitizeQuestionForDb } from "@/lib/cbt-question";
import { MAHARAH_OPTIONS } from "@/lib/maharah";
import { getAllBab, getFallbackQuestions } from "@/lib/materi";
import { formatSupabaseError, getSupabaseClient } from "@/lib/supabase";
import { isTryoutBabId, TRYOUT_PACKAGES } from "@/lib/tryout";
import type { CBTQuestion, MaharahType } from "@/types/materi";

export default function AdminQuestionsTab() {
  const allBab = useMemo(() => getAllBab(), []);
  const [questions, setQuestions] = useState<CBTQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [batchAudioProgress, setBatchAudioProgress] = useState("");
  const [regeneratingId, setRegeneratingId] = useState<string | null>(null);
  const [failedAudioIds, setFailedAudioIds] = useState<string[]>([]);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  const [babFilter, setBabFilter] = useState<string>("semua");
  const [maharahFilter, setMaharahFilter] = useState<string>("semua");

  const [formOpen, setFormOpen] = useState(false);
  const [editingQuestion, setEditingQuestion] = useState<CBTQuestion | null>(
    null
  );
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMode, setAiMode] = useState<"bab" | "tryout">("bab");
  const regenConfirmDialogRef = useRef<HTMLDialogElement>(null);

  const babTitleMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const b of allBab) {
      map[b.id] = `Bab ${b.nomor}`;
    }
    for (const pkg of TRYOUT_PACKAGES) {
      map[pkg.id] = pkg.label;
    }
    return map;
  }, [allBab]);

  const fetchQuestions = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg("");
    try {
      const { data, error } = await client
        .from("cbt_questions")
        .select("*")
        .order("bab_id", { ascending: true })
        .order("created_at", { ascending: false });

      if (error) throw error;
      setQuestions((data as CBTQuestion[]) ?? []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Gagal memuat bank soal dari Supabase."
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
          .from("cbt_questions")
          .select("*")
          .order("bab_id", { ascending: true })
          .order("created_at", { ascending: false });
        if (!active) return;
        if (error) throw error;
        setQuestions((data as CBTQuestion[]) ?? []);
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : "Gagal memuat bank soal dari Supabase."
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

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      const matchBab = babFilter === "semua" || q.bab_id === babFilter;
      const matchMaharah =
        maharahFilter === "semua" ||
        q.maharah === (maharahFilter as MaharahType);
      return matchBab && matchMaharah;
    });
  }, [questions, babFilter, maharahFilter]);

  const handleImportInitial = async () => {
    const client = getSupabaseClient();
    if (!client) return;

    const initialQuestions = getFallbackQuestions();
    if (initialQuestions.length === 0) {
      setErrorMsg("Tidak ada soal awal di src/data/materi.json.");
      return;
    }

    setImporting(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const rows = initialQuestions.map((q) => sanitizeQuestionForDb(q));

      const { error } = await client.from("cbt_questions").insert(rows);

      if (error) {
        console.error("Gagal import soal awal ke cbt_questions:", error);
        setErrorMsg(
          `Gagal mengimpor soal awal ke Supabase: ${formatSupabaseError(
            error,
            "Terjadi kesalahan saat insert ke cbt_questions."
          )}`
        );
        return;
      }
      setStatusMsg(
        `Berhasil mengimpor ${rows.length} soal awal (Bab 1–4) ke Supabase.`
      );
      await fetchQuestions();
    } catch (err) {
      console.error("Error saat import soal awal:", err);
      setErrorMsg(
        `Gagal mengimpor soal awal ke Supabase: ${formatSupabaseError(
          err,
          "Terjadi kesalahan saat mengimpor soal awal."
        )}`
      );
    } finally {
      setImporting(false);
    }
  };

  const istimaQuestions = useMemo(
    () => questions.filter((q) => q.maharah === "istima"),
    [questions]
  );

  const pendingStudioAudioQuestions = useMemo(
    () =>
      istimaQuestions.filter(
        (q) => !q.audio_url || !q.audio_url.includes("studio-kore-")
      ),
    [istimaQuestions]
  );

  const runIstimaAudioBatch = async (
    targets: CBTQuestion[],
    progressLabel: string,
    doneVerb: string
  ) => {
    const client = getSupabaseClient();
    if (!client) return;

    setErrorMsg("");
    setStatusMsg("");
    setFailedAudioIds([]);
    let successCount = 0;
    let quotaStopMessage = "";
    let remainingOnQuotaStop = 0;
    const failedDetails: Array<{ label: string; reason: string }> = [];
    const nextFailedIds: string[] = [];

    try {
      for (let i = 0; i < targets.length; i += 1) {
        if (i > 0) {
          // Jeda 4 detik antar soal agar aman dari rate limit per menit (RPM) Gemini API
          await new Promise((resolve) => setTimeout(resolve, 4_000));
        }

        const q = targets[i];
        const visibleIdx = filteredQuestions.findIndex(
          (item) => item.id === q.id
        );
        const displayLabel =
          visibleIdx >= 0
            ? `Soal #${visibleIdx + 1}`
            : `${babTitleMap[q.bab_id] ?? q.bab_id} (${i + 1})`;

        setBatchAudioProgress(`${progressLabel} ${i + 1}/${targets.length}...`);

        const script =
          q.stimulus_teks?.trim() || q.pertanyaan_arab?.trim() || "";

        if (!script) {
          failedDetails.push({
            label: displayLabel,
            reason: "Teks stimulus & pertanyaan kosong.",
          });
          nextFailedIds.push(q.id);
          continue;
        }

        try {
          const blob = await fetchArabicAudioBlob(script);
          const publicUrl = await uploadAudioBlobToSupabase(blob, "ai-audio");

          const { error } = await client
            .from("cbt_questions")
            .update({ audio_url: publicUrl })
            .eq("id", q.id);

          if (error) {
            throw error;
          }

          successCount += 1;
          setQuestions((prev) =>
            prev.map((item) =>
              item.id === q.id ? { ...item, audio_url: publicUrl } : item
            )
          );
        } catch (itemErr) {
          console.error(`Gagal memproses audio ${displayLabel}:`, itemErr);
          const rawReason = formatSupabaseError(
            itemErr,
            itemErr instanceof Error ? itemErr.message : String(itemErr)
          );
          if (isAudioQuotaError(itemErr)) {
            quotaStopMessage = `${displayLabel}: ${rawReason}`;
            remainingOnQuotaStop = targets.length - i;
            nextFailedIds.push(...targets.slice(i).map((item) => item.id));
            break;
          }
          failedDetails.push({ label: displayLabel, reason: rawReason });
          nextFailedIds.push(q.id);
        }
      }

      setFailedAudioIds(nextFailedIds);

      if (successCount > 0) {
        setStatusMsg(
          `Berhasil ${doneVerb} ${successCount} dari ${targets.length} file audio studio (Kore) untuk soal Istima'.`
        );
      }

      if (quotaStopMessage) {
        setErrorMsg(
          `Proses dihentikan (${remainingOnQuotaStop} soal tersisa dapat dilanjutkan setelah reset kuota). Error server: ${quotaStopMessage}`
        );
      } else if (failedDetails.length > 0) {
        const detailText = failedDetails
          .map((item) => `${item.label} (${item.reason})`)
          .join(" | ");
        setErrorMsg(`${failedDetails.length} soal gagal: ${detailText}`);
      }
    } finally {
      setBatchAudioProgress("");
    }
  };

  const handleRegenerateSingleAudio = async (q: CBTQuestion) => {
    const client = getSupabaseClient();
    if (!client || regeneratingId || batchAudioProgress) return;

    const script = q.stimulus_teks?.trim() || q.pertanyaan_arab?.trim() || "";
    if (!script) {
      setErrorMsg("Teks stimulus soal kosong, tidak dapat membuat audio AI.");
      return;
    }

    setRegeneratingId(q.id);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const blob = await fetchArabicAudioBlob(script);
      const publicUrl = await uploadAudioBlobToSupabase(blob, "ai-audio");

      const { error } = await client
        .from("cbt_questions")
        .update({ audio_url: publicUrl })
        .eq("id", q.id);

      if (error) throw error;

      setQuestions((prev) =>
        prev.map((item) =>
          item.id === q.id ? { ...item, audio_url: publicUrl } : item
        )
      );
      setFailedAudioIds((prev) => prev.filter((id) => id !== q.id));
      setStatusMsg("Berhasil membuat ulang audio studio (Kore) untuk soal terpilih.");
    } catch (err) {
      setErrorMsg(
        `Gagal membuat ulang audio soal: ${formatSupabaseError(
          err,
          err instanceof Error ? err.message : String(err)
        )}`
      );
    } finally {
      setRegeneratingId(null);
    }
  };

  const handleBatchCompleteIstimaAudio = async () => {
    const missingAudio = istimaQuestions.filter((q) => !q.audio_url);

    if (missingAudio.length === 0) {
      setStatusMsg("Semua soal Istima' di bank soal sudah memiliki file audio.");
      setErrorMsg("");
      return;
    }

    await runIstimaAudioBatch(missingAudio, "Melengkapi audio", "melengkapi");
  };

  const handleConfirmRegenAllIstimaAudio = async () => {
    regenConfirmDialogRef.current?.close();
    if (istimaQuestions.length === 0) {
      setStatusMsg("Belum ada soal Maharah Istima' di bank soal.");
      setErrorMsg("");
      return;
    }

    if (pendingStudioAudioQuestions.length === 0) {
      setStatusMsg(
        "Semua soal Istima' sudah menggunakan audio studio (studio-kore-). Tidak ada soal yang perlu diperbarui."
      );
      setErrorMsg("");
      return;
    }

    await runIstimaAudioBatch(
      pendingStudioAudioQuestions,
      "Memperbarui audio",
      "memperbarui"
    );
  };

  const handleDelete = async (id: string) => {
    const client = getSupabaseClient();
    if (!client) return;

    setDeletingId(id);
    setErrorMsg("");
    try {
      const { error } = await client
        .from("cbt_questions")
        .delete()
        .eq("id", id);
      if (error) throw error;
      setQuestions((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Gagal menghapus soal.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Toolbar Aksi & Filter */}
      <div className="bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Pengelolaan Soal CBT
            </p>
            <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-50 tabular-nums">
              Bank Soal CBT ({filteredQuestions.length} Soal)
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
              Kelola soal pilihan ganda, unggah media gambar/audio, atau buat
              soal otomatis dengan Gemini AI.
            </p>
          </div>

          <div className="flex flex-wrap gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => void handleImportInitial()}
              disabled={importing}
              className="flex-1 sm:flex-none inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 px-3.5 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {importing ? (
                <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
              ) : (
                <DatabaseBackup className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              )}
              <span>Import Soal Awal (Bab 1–4)</span>
            </button>

            <button
              type="button"
              onClick={() => void handleBatchCompleteIstimaAudio()}
              disabled={Boolean(batchAudioProgress) || importing || loading}
              className="flex-1 sm:flex-none inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 px-3.5 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {batchAudioProgress ? (
                <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
              ) : (
                <Volume2 className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              )}
              <span>
                {batchAudioProgress || "Lengkapi Semua Audio Istima'"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (pendingStudioAudioQuestions.length === 0) {
                  setErrorMsg("");
                  setStatusMsg(
                    "Semua soal Istima' sudah menggunakan audio studio (studio-kore-). Tidak ada soal yang perlu diperbarui."
                  );
                  return;
                }
                regenConfirmDialogRef.current?.showModal();
              }}
              disabled={
                Boolean(batchAudioProgress) ||
                importing ||
                loading ||
                istimaQuestions.length === 0
              }
              className="flex-1 sm:flex-none inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-amber-200/80 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100/80 dark:hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-50 px-3.5 min-h-[44px] text-xs sm:text-sm font-semibold text-amber-800 dark:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <RotateCcw className="h-4 w-4 shrink-0" />
              <span>
                Perbarui Audio Istima&apos; (Lewati yang Sudah Studio)
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAiMode("bab");
                setAiOpen(true);
              }}
              className="flex-1 sm:flex-none inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-teal-200/80 dark:border-teal-500/30 bg-teal-50 dark:bg-teal-500/15 hover:bg-teal-100/80 dark:hover:bg-teal-500/25 px-3.5 min-h-[44px] text-xs sm:text-sm font-semibold text-teal-800 dark:text-teal-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              <Sparkles className="h-4 w-4" />
              <span>Generate Soal AI</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setAiMode("tryout");
                setAiOpen(true);
              }}
              className="flex-1 sm:flex-none inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 px-3.5 min-h-[44px] text-xs sm:text-sm font-semibold text-slate-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Trophy className="h-4 w-4 text-amber-500 dark:text-amber-400" />
              <span>Generate Soal Try Out</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setEditingQuestion(null);
                setFormOpen(true);
              }}
              className="flex-1 sm:flex-none inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 px-4 min-h-[44px] text-xs sm:text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Soal Manual</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200/80 dark:border-[#27272A]">
          <select
            value={babFilter}
            onChange={(e) => setBabFilter(e.target.value)}
            aria-label="Filter Bab Soal"
            className="cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[44px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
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

          <select
            value={maharahFilter}
            onChange={(e) => setMaharahFilter(e.target.value)}
            aria-label="Filter Maharah Soal"
            className="cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[44px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
          >
            <option value="semua">Semua Maharah</option>
            {MAHARAH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>

        {statusMsg && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200/80 dark:bg-emerald-500/15 dark:border-emerald-500/30 px-4 py-3 text-sm font-medium text-emerald-800 dark:text-emerald-300">
            {statusMsg}
          </div>
        )}

        {errorMsg && (
          <div className="rounded-lg bg-rose-50 border border-rose-200 dark:bg-rose-500/15 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>

      {/* Daftar Soal */}
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500 dark:text-zinc-400">
          <Loader2 className="h-5 w-5 animate-spin text-blue-600 dark:text-blue-400" />
          <span>Memuat bank soal...</span>
        </div>
      ) : filteredQuestions.length === 0 ? (
        <div className="bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-10 text-center space-y-3">
          <p className="text-sm text-slate-600 dark:text-zinc-400">
            Belum ada soal di tabel Supabase untuk filter ini.
          </p>
          <p className="text-xs text-slate-400 dark:text-zinc-500">
            Klik &ldquo;Import Soal Awal (Bab 1–4)&rdquo; untuk mengisi bank
            soal dari materi bawaan dalam 1 klik.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredQuestions.map((q, idx) => {
            const isFailedAudio = failedAudioIds.includes(q.id);
            const isRegeneratingThis = regeneratingId === q.id;
            return (
              <article
                key={q.id}
                className={`bg-white dark:bg-[#18181B] border rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-5 space-y-3 transition-colors ${
                  isFailedAudio
                    ? "border-rose-300 dark:border-rose-500/50"
                    : "border-slate-200/80 dark:border-[#27272A]"
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-[#27272A] px-2.5 py-1 text-xs font-bold text-slate-900 dark:text-blue-300 tabular-nums">
                      #{String(idx + 1).padStart(2, "0")} ·{" "}
                      {babTitleMap[q.bab_id] ?? q.bab_id}
                    </span>
                    <MaharahBadge maharah={q.maharah} />
                    {q.gambar_url && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-[#27272A] px-2 py-0.5 text-xs font-medium text-slate-600 dark:text-zinc-400">
                        <ImageIcon className="h-3.5 w-3.5" />
                        Gambar
                      </span>
                    )}
                    {q.audio_url && (
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-[#27272A] px-2 py-0.5 text-xs font-medium text-slate-600 dark:text-zinc-400">
                        <Volume2 className="h-3.5 w-3.5" />
                        Audio
                      </span>
                    )}
                    {isFailedAudio && (
                      <span className="inline-flex items-center rounded-md bg-rose-50 dark:bg-rose-500/15 border border-rose-200 dark:border-rose-500/30 px-2.5 py-0.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
                        Audio gagal — klik Buat Ulang
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {q.maharah === "istima" && (
                      <button
                        type="button"
                        disabled={
                          isRegeneratingThis ||
                          Boolean(regeneratingId) ||
                          Boolean(batchAudioProgress)
                        }
                        onClick={() => void handleRegenerateSingleAudio(q)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 min-h-[40px] text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                          isFailedAudio
                            ? "border-amber-200/80 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/15 hover:bg-amber-100/80 text-amber-800 dark:text-amber-300"
                            : "border-slate-200 dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 text-slate-700 dark:text-zinc-200"
                        }`}
                      >
                        {isRegeneratingThis ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-600 dark:text-blue-400" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                        )}
                        <span>
                          {isRegeneratingThis
                            ? "Membuat Audio..."
                            : "Buat Ulang Audio AI"}
                        </span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setEditingQuestion(q);
                        setFormOpen(true);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 px-3 min-h-[40px] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingId === q.id}
                      onClick={() => void handleDelete(q.id)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-white dark:bg-[#18181B] hover:bg-rose-50 dark:hover:bg-rose-500/15 px-3 min-h-[40px] text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                    >
                      {deletingId === q.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>

                <p className="text-sm font-medium text-slate-600 dark:text-zinc-300">
                  {q.instruksi}
                </p>

                {q.stimulus_teks && (
                  <div className="rounded-xl bg-teal-50/50 dark:bg-teal-500/10 border border-teal-200/80 dark:border-teal-500/30 p-3.5 space-y-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
                      Bahan / Stimulus Soal
                    </p>
                    <p
                      className="arabic-text text-slate-900 dark:text-zinc-50 text-right whitespace-pre-line"
                      dir="rtl"
                    >
                      {q.stimulus_teks}
                    </p>
                  </div>
                )}

                {q.audio_url && (
                  <div className="rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200/80 dark:border-[#27272A] p-3">
                    <audio controls className="w-full" src={q.audio_url} />
                  </div>
                )}

                <p
                  className="arabic-text text-slate-900 dark:text-zinc-50 text-right bg-slate-50 dark:bg-zinc-900 rounded-xl p-4 border border-slate-200/80 dark:border-[#27272A] whitespace-pre-line"
                  dir="rtl"
                >
                  {q.pertanyaan_arab}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs sm:text-sm">
                  {(
                    [
                      ["A", q.opsi_a],
                      ["B", q.opsi_b],
                      ["C", q.opsi_c],
                      ["D", q.opsi_d],
                    ] as const
                  ).map(([opt, val]) => {
                    const isKey = q.jawaban_benar === opt;
                    return (
                      <div
                        key={opt}
                        className={`rounded-lg border px-3 py-2 flex items-center gap-2 ${
                          isKey
                            ? "bg-emerald-50/70 border-emerald-200/80 font-semibold text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300"
                            : "bg-white border-slate-200/80 text-slate-600 dark:bg-[#09090B] dark:border-[#27272A] dark:text-zinc-400"
                        }`}
                      >
                        <span className="font-bold tabular-nums">{opt}.</span>
                        <span dir="auto" className="truncate">
                          {val}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Form Manual */}
      <QuestionFormModal
        open={formOpen}
        initialQuestion={editingQuestion}
        defaultBabId={babFilter !== "semua" ? babFilter : allBab[0]?.id ?? "bab-1"}
        onClose={() => setFormOpen(false)}
        onSaved={() => void fetchQuestions()}
      />

      {/* Modal Generator AI Gemini / Try Out */}
      <AiQuestionGeneratorModal
        open={aiOpen}
        mode={aiMode}
        defaultBabId={
          aiMode === "tryout"
            ? isTryoutBabId(babFilter)
              ? babFilter
              : TRYOUT_PACKAGES[0].id
            : babFilter !== "semua" && !isTryoutBabId(babFilter)
            ? babFilter
            : allBab[0]?.id ?? "bab-1"
        }
        existingQuestions={questions}
        onClose={() => setAiOpen(false)}
        onSaved={() => void fetchQuestions()}
      />

      {/* Modal Konfirmasi Perbarui Audio Istima' (Lewati yang Sudah Studio) */}
      <dialog
        ref={regenConfirmDialogRef}
        aria-labelledby="regen-audio-confirm-title"
        onClick={(e) => {
          if (e.target === regenConfirmDialogRef.current) {
            regenConfirmDialogRef.current?.close();
          }
        }}
        className="m-auto w-[92vw] max-w-md overflow-hidden rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-50 p-0 shadow-2xl"
      >
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-teal-500"
        />
        <div className="p-6">
          <h2
            id="regen-audio-confirm-title"
            className="text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-50"
          >
            Perbarui Audio Istima&apos; (Lewati yang Sudah Studio)?
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-zinc-400 leading-relaxed tabular-nums">
            Sistem akan memproses{" "}
            <strong className="font-bold text-slate-900 dark:text-zinc-50">
              {pendingStudioAudioQuestions.length} soal Istima&apos;
            </strong>{" "}
            yang belum memakai audio{" "}
            <code className="rounded bg-slate-100 dark:bg-zinc-900 border border-slate-200 dark:border-[#27272A] px-1.5 py-0.5 text-xs font-mono">
              studio-kore-
            </code>{" "}
            dengan jeda 4 detik antar soal (
            <strong className="text-emerald-700 dark:text-emerald-300">
              {istimaQuestions.length - pendingStudioAudioQuestions.length} soal
            </strong>{" "}
            yang sudah studio otomatis dilewati).
          </p>
          <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <button
              type="button"
              autoFocus
              onClick={() => regenConfirmDialogRef.current?.close()}
              className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 px-4 min-h-[44px] text-sm font-semibold text-slate-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmRegenAllIstimaAudio()}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-amber-600 hover:bg-amber-700 dark:bg-amber-600 dark:hover:bg-amber-500 px-5 min-h-[44px] text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Ya, Perbarui Audio</span>
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
