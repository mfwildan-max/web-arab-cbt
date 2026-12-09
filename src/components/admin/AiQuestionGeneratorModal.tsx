"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Loader2,
  Sparkles,
  Trash2,
  Trophy,
  Volume2,
  X,
} from "lucide-react";
import MaharahBadge from "@/components/MaharahBadge";
import {
  fetchArabicAudioBlob,
  isAudioQuotaError,
  uploadWavBlobToSupabase,
} from "@/lib/audio-ai";
import { MAHARAH_OPTIONS } from "@/lib/maharah";
import {
  deduplicateQuestions,
  sanitizeQuestionForDb,
} from "@/lib/cbt-question";
import {
  buildBabContextForAI,
  buildCombinedBabContextForTryout,
  getAllBab,
} from "@/lib/materi";
import { formatSupabaseError, getSupabaseClient } from "@/lib/supabase";
import { isTryoutBabId, TRYOUT_PACKAGES } from "@/lib/tryout";
import type {
  CBTQuestion,
  DifficultyLevel,
  JawabanOption,
  MaharahType,
} from "@/types/materi";

interface AiQuestionGeneratorModalProps {
  open: boolean;
  mode?: "bab" | "tryout";
  defaultBabId: string;
  existingQuestions?: CBTQuestion[];
  onClose: () => void;
  onSaved: () => void;
}

const BAB_QUESTION_COUNTS = [3, 5, 10] as const;
const TRYOUT_QUESTION_COUNTS = [5, 10, 15] as const;
const ANSWER_KEYS: JawabanOption[] = ["A", "B", "C", "D"];
const DIFFICULTY_OPTIONS: ReadonlyArray<{
  value: DifficultyLevel;
  label: string;
  description: string;
}> = [
  {
    value: "mudah",
    label: "Mudah",
    description:
      "Kalimat/dialog singkat (1–2 kalimat), makna tersurat langsung, pengecoh jelas berbeda.",
  },
  {
    value: "menengah",
    label: "Menengah",
    description:
      "Cerita/dialog 2–3 kalimat keseharian, uji pemahaman isi & kaidah dasar.",
  },
  {
    value: "sulit",
    label: "Sulit",
    description:
      "Cerita/dialog 3–4 kalimat bernuansa penalaran & ketelitian kaidah dengan pengecoh mirip.",
  },
];

function AiGeneratorBody({
  mode = "bab",
  defaultBabId,
  existingQuestions = [],
  onClose,
  onSaved,
}: Omit<AiQuestionGeneratorModalProps, "open">) {
  const allBab = useMemo(() => getAllBab(), []);
  const isTryoutMode = mode === "tryout";

  const getContextForSelection = (targetBabId: string) => {
    if (isTryoutMode || isTryoutBabId(targetBabId)) {
      return buildCombinedBabContextForTryout(allBab);
    }
    const bab = allBab.find((b) => b.id === targetBabId) ?? allBab[0];
    return bab ? buildBabContextForAI(bab) : "";
  };

  const resolvedInitialBabId = isTryoutMode
    ? isTryoutBabId(defaultBabId)
      ? defaultBabId
      : TRYOUT_PACKAGES[0].id
    : isTryoutBabId(defaultBabId)
    ? allBab[0]?.id ?? "bab-1"
    : defaultBabId;

  const [babId, setBabId] = useState(resolvedInitialBabId);
  const [maharah, setMaharah] = useState<MaharahType | "semua">(
    isTryoutMode ? "semua" : "qiroah"
  );
  const [difficulty, setDifficulty] = useState<DifficultyLevel>("menengah");
  const [jumlah, setJumlah] = useState<number>(isTryoutMode ? 10 : 5);
  const [konteks, setKonteks] = useState(() =>
    getContextForSelection(resolvedInitialBabId)
  );

  const existingForBab = useMemo(
    () =>
      existingQuestions
        .filter((q) => q.bab_id === babId)
        .map((q) => ({
          pertanyaan_arab: q.pertanyaan_arab.trim(),
          stimulus_snippet: q.stimulus_teks
            ? q.stimulus_teks.replace(/\s+/g, " ").trim().slice(0, 120)
            : "",
        })),
    [existingQuestions, babId]
  );

  const selectedDifficultyMeta = useMemo(
    () =>
      DIFFICULTY_OPTIONS.find((d) => d.value === difficulty) ??
      DIFFICULTY_OPTIONS[1],
    [difficulty]
  );

  const [generating, setGenerating] = useState(false);
  const [batchAudioStatus, setBatchAudioStatus] = useState("");
  const [savingAll, setSavingAll] = useState(false);
  const [savingProgress, setSavingProgress] = useState("");
  const [audioGeneratingIdx, setAudioGeneratingIdx] = useState<number | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState("");
  const [previewQuestions, setPreviewQuestions] = useState<CBTQuestion[]>([]);

  const handleBabChange = (nextBabId: string) => {
    setBabId(nextBabId);
    if (!isTryoutMode) {
      setKonteks(getContextForSelection(nextBabId));
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    setBatchAudioStatus("");
    setErrorMsg("");

    try {
      const res = await fetch("/api/generate-questions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(50_000),
        body: JSON.stringify({
          bab_id: babId,
          maharah,
          mode: isTryoutMode ? "tryout" : "bab",
          difficulty,
          jumlah,
          konteks,
          existingQuestions: existingForBab,
        }),
      });

      const data = (await res.json()) as {
        questions?: CBTQuestion[];
        error?: string;
      };

      if (!res.ok || !data.questions) {
        throw new Error(data.error || "Gagal membuat soal dengan Gemini AI.");
      }

      const generated = deduplicateQuestions(
        data.questions,
        existingForBab.map((item) => item.pertanyaan_arab)
      );
      setPreviewQuestions(generated);
      setGenerating(false);

      // Auto-generate file audio sekaligus untuk semua soal Istima' setelah daftar soal jadi
      const istimaTargets = generated
        .map((q, idx) => ({ q, idx }))
        .filter(
          ({ q }) =>
            q.maharah === "istima" &&
            Boolean(q.stimulus_teks?.trim() || q.pertanyaan_arab?.trim()) &&
            !q.audio_url
        );

      if (istimaTargets.length > 0) {
        for (let step = 0; step < istimaTargets.length; step += 1) {
          if (step > 0) {
            await new Promise((resolve) => setTimeout(resolve, 4_000));
          }
          const { q, idx } = istimaTargets[step];
          const script =
            q.stimulus_teks?.trim() || q.pertanyaan_arab?.trim() || "";
          setBatchAudioStatus(
            `Menyiapkan file audio studio ${step + 1}/${istimaTargets.length}...`
          );
          try {
            const blob = await fetchArabicAudioBlob(script);
            const publicUrl = await uploadWavBlobToSupabase(blob, "ai-audio");
            setPreviewQuestions((prev) =>
              prev.map((item, i) =>
                i === idx ? { ...item, audio_url: publicUrl } : item
              )
            );
          } catch (audioErr) {
            const detail = formatSupabaseError(
              audioErr,
              "Klik tombol Buat Audio AI di kartu soal."
            );
            setErrorMsg(
              `Audio soal #${idx + 1} gagal dibuat otomatis: ${detail}`
            );
            if (isAudioQuotaError(audioErr)) {
              break;
            }
          }
        }
        setBatchAudioStatus("");
      }
    } catch (err) {
      if (
        err instanceof Error &&
        (err.name === "TimeoutError" || err.name === "AbortError")
      ) {
        setErrorMsg(
          "Server AI sedang sibuk, silakan klik coba lagi beberapa detik lagi"
        );
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat memanggil API Gemini."
        );
      }
    } finally {
      setGenerating(false);
      setBatchAudioStatus("");
    }
  };

  const updatePreviewField = <K extends keyof CBTQuestion>(
    index: number,
    field: K,
    value: CBTQuestion[K]
  ) => {
    setPreviewQuestions((prev) =>
      prev.map((q, idx) => (idx === index ? { ...q, [field]: value } : q))
    );
  };

  const removePreviewQuestion = (index: number) => {
    setPreviewQuestions((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleGenerateAudioForPreview = async (index: number) => {
    const target = previewQuestions[index];
    const script =
      target?.stimulus_teks?.trim() || target?.pertanyaan_arab?.trim() || "";
    if (!script) {
      setErrorMsg(
        "Isi Bahan / Stimulus Soal atau Pertanyaan Arab terlebih dahulu untuk membuat audio."
      );
      return;
    }

    setAudioGeneratingIdx(index);
    setErrorMsg("");
    try {
      const wavBlob = await fetchArabicAudioBlob(script);
      const publicUrl = await uploadWavBlobToSupabase(wavBlob, "ai-audio");
      updatePreviewField(index, "audio_url", publicUrl);
    } catch (err) {
      setErrorMsg(
        `Gagal membuat audio AI soal #${index + 1}: ${formatSupabaseError(
          err,
          "Terjadi kesalahan saat membuat audio AI."
        )}`
      );
    } finally {
      setAudioGeneratingIdx(null);
    }
  };

  const handleSaveAll = async () => {
    if (previewQuestions.length === 0) return;
    const client = getSupabaseClient();
    if (!client) {
      setErrorMsg("Supabase belum dikonfigurasi.");
      return;
    }

    setSavingAll(true);
    setSavingProgress("");
    setErrorMsg("");

    try {
      const enrichedQuestions: CBTQuestion[] = [...previewQuestions];
      const needAudioIndices = enrichedQuestions
        .map((q, i) => ({ q, i }))
        .filter(
          ({ q }) =>
            q.maharah === "istima" &&
            Boolean(q.stimulus_teks?.trim() || q.pertanyaan_arab?.trim()) &&
            !q.audio_url
        );

      for (let step = 0; step < needAudioIndices.length; step += 1) {
        const { q, i } = needAudioIndices[step];
        const script =
          q.stimulus_teks?.trim() || q.pertanyaan_arab?.trim() || "";
        setSavingProgress(
          `Membuat audio ${step + 1}/${needAudioIndices.length}...`
        );
        const wavBlob = await fetchArabicAudioBlob(script);
        const publicUrl = await uploadWavBlobToSupabase(wavBlob, "ai-audio");
        enrichedQuestions[i] = { ...q, audio_url: publicUrl };
      }

      setPreviewQuestions(enrichedQuestions);
      setSavingProgress("Menyimpan soal ke bank soal...");

      const rows = enrichedQuestions.map((q) => sanitizeQuestionForDb(q));
      const { error } = await client.from("cbt_questions").insert(rows);
      if (error) {
        console.error("Gagal insert soal AI ke cbt_questions:", error);
        setErrorMsg(
          `Gagal menyimpan ke Supabase: ${formatSupabaseError(
            error,
            "Terjadi kesalahan saat insert ke cbt_questions."
          )}`
        );
        return;
      }
      onSaved();
      onClose();
    } catch (err) {
      console.error("Error saat menyimpan soal AI:", err);
      setErrorMsg(
        `Gagal menyimpan ke Supabase: ${formatSupabaseError(
          err,
          "Terjadi kesalahan saat menyimpan soal AI."
        )}`
      );
    } finally {
      setSavingAll(false);
      setSavingProgress("");
    }
  };

  return (
    <div className="p-6 space-y-6">
      <form onSubmit={handleGenerate} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="ai-bab"
              className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
            >
              {isTryoutMode ? "Pilih Paket Try Out" : "Pilih Bab"}
            </label>
            <select
              id="ai-bab"
              value={babId}
              onChange={(e) => handleBabChange(e.target.value)}
              className="w-full cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[48px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
            >
              {isTryoutMode
                ? TRYOUT_PACKAGES.map((pkg) => (
                    <option key={pkg.id} value={pkg.id}>
                      {pkg.label}
                    </option>
                  ))
                : allBab.map((b) => (
                    <option key={b.id} value={b.id}>
                      Bab {b.nomor}: {b.judul}
                    </option>
                  ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ai-maharah"
              className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
            >
              Target Maharah
            </label>
            <select
              id="ai-maharah"
              value={maharah}
              onChange={(e) =>
                setMaharah(e.target.value as MaharahType | "semua")
              }
              className="w-full cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[48px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
            >
              {isTryoutMode && (
                <option value="semua">Semua Maharah (Campuran Merata)</option>
              )}
              {MAHARAH_OPTIONS.map((m) => (
                <option key={m.value} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ai-difficulty"
              className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
            >
              Tingkat Kesulitan
            </label>
            <select
              id="ai-difficulty"
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as DifficultyLevel)}
              className="w-full cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[48px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
            >
              {DIFFICULTY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="ai-jumlah"
              className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
            >
              Jumlah Soal
            </label>
            <select
              id="ai-jumlah"
              value={jumlah}
              onChange={(e) => setJumlah(Number(e.target.value))}
              className="w-full cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[48px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
            >
              {(isTryoutMode ? TRYOUT_QUESTION_COUNTS : BAB_QUESTION_COUNTS).map(
                (cnt) => (
                  <option key={cnt} value={cnt}>
                    {cnt} Soal Pilihan Ganda
                  </option>
                )
              )}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200/80 dark:border-teal-500/30 bg-teal-50/60 dark:bg-teal-500/10 px-3.5 py-2.5 text-xs text-slate-600 dark:text-zinc-300">
          <p>
            <span className="font-semibold text-teal-700 dark:text-teal-300">
              Mode {selectedDifficultyMeta.label}:
            </span>{" "}
            {selectedDifficultyMeta.description}{" "}
            {isTryoutMode
              ? "(memakai mufrodat & qawa'id gabungan Bab 1–4)."
              : "(tetap memakai mufrodat bab)."}
          </p>
          <span className="font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
            Anti-duplikat aktif: {existingForBab.length} soal tersimpan
          </span>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="ai-konteks"
            className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
          >
            {isTryoutMode
              ? "Konteks Materi Gabungan Bab 1–4 (Mufrodat & Kaidah — Dapat Diedit)"
              : "Konteks Materi & Mufrodat Bab (Otomatis Terisi — Dapat Diedit)"}
          </label>
          <textarea
            id="ai-konteks"
            rows={5}
            required
            value={konteks}
            onChange={(e) => setKonteks(e.target.value)}
            className="w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 py-2.5 text-xs sm:text-sm text-slate-700 dark:text-zinc-200 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={generating || Boolean(batchAudioStatus)}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 px-5 min-h-[48px] text-sm font-semibold text-white shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {generating ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Sedang Membuat Soal...</span>
              </>
            ) : batchAudioStatus ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>{batchAudioStatus}</span>
              </>
            ) : (
              <>
                <Sparkles className="h-4 w-4" />
                <span>Buat Pratinjau Soal AI</span>
              </>
            )}
          </button>
        </div>
      </form>

      {batchAudioStatus && (
        <div className="flex items-center gap-2.5 rounded-lg bg-indigo-50 border border-indigo-200/80 dark:bg-indigo-500/15 dark:border-indigo-500/30 px-4 py-3 text-sm font-semibold text-indigo-800 dark:text-indigo-200">
          <Loader2 className="h-4 w-4 animate-spin shrink-0" />
          <span>{batchAudioStatus}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg bg-rose-50 border border-rose-200 dark:bg-rose-500/15 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      {/* Pratinjau & Edit Hasil AI */}
      {previewQuestions.length > 0 && (
        <div className="space-y-4 border-t border-slate-200/80 dark:border-[#27272A] pt-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h3 className="text-base font-bold tracking-tight text-slate-900 dark:text-zinc-50">
                Pratinjau Hasil AI ({previewQuestions.length} Soal)
              </h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400">
                Periksa dan sunting pertanyaan/opsi bila perlu sebelum disimpan
                ke bank soal.
              </p>
            </div>
            <button
              type="button"
              disabled={
                savingAll ||
                Boolean(batchAudioStatus) ||
                audioGeneratingIdx !== null
              }
              onClick={handleSaveAll}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-teal-600 hover:bg-teal-700 dark:bg-teal-600 dark:hover:bg-teal-500 disabled:cursor-not-allowed disabled:opacity-50 px-5 min-h-[48px] text-sm font-semibold text-white shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
            >
              {savingAll ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Check className="h-4 w-4" />
              )}
              <span>
                {savingAll && savingProgress
                  ? savingProgress
                  : "Simpan Semua ke Bank Soal"}
              </span>
            </button>
          </div>

          <div className="space-y-4">
            {previewQuestions.map((q, idx) => (
              <div
                key={q.id}
                className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-slate-50/75 dark:bg-zinc-900/60 p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-900 dark:text-zinc-50 tabular-nums">
                      Soal #{idx + 1}
                    </span>
                    <MaharahBadge maharah={q.maharah} />
                  </div>
                  <button
                    type="button"
                    onClick={() => removePreviewQuestion(idx)}
                    aria-label={`Hapus soal pratinjau ${idx + 1}`}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/15 min-h-[40px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Hapus</span>
                  </button>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Instruksi
                  </label>
                  <input
                    type="text"
                    value={q.instruksi}
                    onChange={(e) =>
                      updatePreviewField(idx, "instruksi", e.target.value)
                    }
                    className="w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-3 min-h-[44px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Bahan / Stimulus Soal (Teks Qira&apos;ah / Naskah Istima&apos; / Konteks)
                  </label>
                  <textarea
                    rows={3}
                    dir="rtl"
                    value={q.stimulus_teks ?? ""}
                    onChange={(e) =>
                      updatePreviewField(idx, "stimulus_teks", e.target.value)
                    }
                    className="arabic-text w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-3 py-2 text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
                  />
                  {(q.maharah === "istima" || Boolean(q.stimulus_teks?.trim())) && (
                    <div className="pt-1.5 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={
                            savingAll ||
                            Boolean(batchAudioStatus) ||
                            audioGeneratingIdx !== null ||
                            (!q.stimulus_teks?.trim() &&
                              !q.pertanyaan_arab?.trim())
                          }
                          onClick={() => void handleGenerateAudioForPreview(idx)}
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50 dark:bg-indigo-500/15 hover:bg-indigo-100/80 dark:hover:bg-indigo-500/25 disabled:cursor-not-allowed disabled:opacity-50 px-3 min-h-[40px] text-xs font-semibold text-indigo-700 dark:text-indigo-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                        >
                          {audioGeneratingIdx === idx ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Volume2 className="h-3.5 w-3.5" />
                          )}
                          <span>
                            {audioGeneratingIdx === idx
                              ? "Membuat Audio AI..."
                              : q.audio_url
                              ? "Buat Ulang Audio AI"
                              : "Buat Audio AI dari Teks Stimulus"}
                          </span>
                        </button>
                      </div>
                      {q.audio_url && (
                        <audio controls className="w-full" src={q.audio_url} />
                      )}
                    </div>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    Pertanyaan Arab
                  </label>
                  <textarea
                    rows={2}
                    dir="rtl"
                    value={q.pertanyaan_arab}
                    onChange={(e) =>
                      updatePreviewField(idx, "pertanyaan_arab", e.target.value)
                    }
                    className="arabic-text w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-3 py-2 text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {(
                    [
                      ["A", "opsi_a"],
                      ["B", "opsi_b"],
                      ["C", "opsi_c"],
                      ["D", "opsi_d"],
                    ] as const
                  ).map(([label, field]) => (
                    <div key={field} className="space-y-1">
                      <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                        Opsi {label}
                      </label>
                      <input
                        type="text"
                        dir="auto"
                        value={q[field]}
                        onChange={(e) =>
                          updatePreviewField(idx, field, e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-3 min-h-[44px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
                      />
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      Kunci
                    </label>
                    <select
                      value={q.jawaban_benar}
                      onChange={(e) =>
                        updatePreviewField(
                          idx,
                          "jawaban_benar",
                          e.target.value as JawabanOption
                        )
                      }
                      className="w-full cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-3 min-h-[44px] text-[16px] sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
                    >
                      {ANSWER_KEYS.map((k) => (
                        <option key={k} value={k}>
                          {k}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-2 space-y-1">
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      Pembahasan
                    </label>
                    <input
                      type="text"
                      value={q.pembahasan}
                      onChange={(e) =>
                        updatePreviewField(idx, "pembahasan", e.target.value)
                      }
                      className="w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#09090B] px-3 min-h-[44px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AiQuestionGeneratorModal({
  open,
  mode = "bab",
  defaultBabId,
  existingQuestions,
  onClose,
  onSaved,
}: AiQuestionGeneratorModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const isTryoutMode = mode === "tryout";

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="ai-gen-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[96vw] max-w-4xl max-h-[92dvh] overflow-y-auto rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-50 p-0 shadow-2xl"
    >
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-teal-500"
      />
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] px-6 py-4">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-teal-500 text-white shadow-xs">
            {isTryoutMode ? (
              <Trophy className="h-4 w-4" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
          </div>
          <div>
            <h2
              id="ai-gen-title"
              className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-50"
            >
              {isTryoutMode
                ? "Generate Soal Try Out (Gabungan Bab 1–4)"
                : "Generate Soal AI (Gemini)"}
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {isTryoutMode
                ? "Buat soal simulasi Try Out lintas Bab 1–4 dengan campuran merata 4 maharah atau spesifik."
                : "Buat variasi cerita baru dengan mufrodat bab yang sama, lalu edit sebelum disimpan."}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup generator AI"
          className="inline-flex cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 min-h-[48px] min-w-[48px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {open && (
        <AiGeneratorBody
          key={`${mode}-${defaultBabId}`}
          mode={mode}
          defaultBabId={defaultBabId}
          existingQuestions={existingQuestions}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </dialog>
  );
}
