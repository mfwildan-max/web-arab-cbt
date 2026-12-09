"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, Loader2, Music, Trash2, Volume2, X } from "lucide-react";
import {
  fetchArabicAudioBlob,
  uploadWavBlobToSupabase,
} from "@/lib/audio-ai";
import { MAHARAH_OPTIONS } from "@/lib/maharah";
import { sanitizeQuestionForDb } from "@/lib/cbt-question";
import { getAllBab } from "@/lib/materi";
import {
  CBT_MEDIA_BUCKET,
  formatSupabaseError,
  getSupabaseClient,
} from "@/lib/supabase";
import { TRYOUT_PACKAGES } from "@/lib/tryout";
import type { CBTQuestion, JawabanOption, MaharahType } from "@/types/materi";

interface QuestionFormModalProps {
  open: boolean;
  initialQuestion: CBTQuestion | null;
  defaultBabId: string;
  onClose: () => void;
  onSaved: () => void;
}

const ANSWER_KEYS: JawabanOption[] = ["A", "B", "C", "D"];

function QuestionFormBody({
  initialQuestion,
  defaultBabId,
  onClose,
  onSaved,
}: Omit<QuestionFormModalProps, "open">) {
  const allBab = getAllBab();

  const [babId, setBabId] = useState(
    initialQuestion?.bab_id ?? defaultBabId
  );
  const [maharah, setMaharah] = useState<MaharahType>(
    initialQuestion?.maharah ?? "qiroah"
  );
  const [instruksi, setInstruksi] = useState(
    initialQuestion?.instruksi ?? "Pilihlah jawaban yang paling tepat!"
  );
  const [stimulusTeks, setStimulusTeks] = useState(
    initialQuestion?.stimulus_teks ?? ""
  );
  const [pertanyaanArab, setPertanyaanArab] = useState(
    initialQuestion?.pertanyaan_arab ?? ""
  );
  const [opsiA, setOpsiA] = useState(initialQuestion?.opsi_a ?? "");
  const [opsiB, setOpsiB] = useState(initialQuestion?.opsi_b ?? "");
  const [opsiC, setOpsiC] = useState(initialQuestion?.opsi_c ?? "");
  const [opsiD, setOpsiD] = useState(initialQuestion?.opsi_d ?? "");
  const [jawabanBenar, setJawabanBenar] = useState<JawabanOption>(
    initialQuestion?.jawaban_benar ?? "A"
  );
  const [pembahasan, setPembahasan] = useState(
    initialQuestion?.pembahasan ?? ""
  );
  const [gambarUrl, setGambarUrl] = useState(
    initialQuestion?.gambar_url ?? ""
  );
  const [audioUrl, setAudioUrl] = useState(initialQuestion?.audio_url ?? "");

  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingAudio, setUploadingAudio] = useState(false);
  const [generatingAudio, setGeneratingAudio] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleGenerateAiAudio = async () => {
    const script = stimulusTeks.trim() || pertanyaanArab.trim();
    if (!script) {
      setErrorMsg(
        "Isi Bahan / Stimulus Soal atau Pertanyaan Arab terlebih dahulu untuk membuat audio AI."
      );
      return;
    }

    setGeneratingAudio(true);
    setErrorMsg("");
    try {
      const wavBlob = await fetchArabicAudioBlob(script);
      const publicUrl = await uploadWavBlobToSupabase(wavBlob, "ai-audio");
      setAudioUrl(publicUrl);
    } catch (err) {
      setErrorMsg(
        `Gagal membuat audio AI: ${formatSupabaseError(
          err,
          "Terjadi kesalahan saat membuat audio Gemini TTS."
        )}`
      );
    } finally {
      setGeneratingAudio(false);
    }
  };

  const handleUploadMedia = async (file: File, kind: "image" | "audio") => {
    const client = getSupabaseClient();
    if (!client) {
      setErrorMsg("Supabase belum dikonfigurasi.");
      return;
    }

    const setUploading =
      kind === "image" ? setUploadingImage : setUploadingAudio;
    setUploading(true);
    setErrorMsg("");

    try {
      const ext =
        file.name.split(".").pop() || (kind === "image" ? "png" : "mp3");
      const uniqueId =
        typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
          ? crypto.randomUUID()
          : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const filePath = `${kind}s/${kind}-${uniqueId}.${ext}`;

      const { error: uploadError } = await client.storage
        .from(CBT_MEDIA_BUCKET)
        .upload(filePath, file, { upsert: false });

      if (uploadError) throw uploadError;

      const { data: publicUrlData } = client.storage
        .from(CBT_MEDIA_BUCKET)
        .getPublicUrl(filePath);

      if (kind === "image") {
        setGambarUrl(publicUrlData.publicUrl);
      } else {
        setAudioUrl(publicUrlData.publicUrl);
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : `Gagal mengunggah ${kind === "image" ? "gambar" : "audio"} ke bucket ${CBT_MEDIA_BUCKET}.`;
      setErrorMsg(message);
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseClient();
    if (!client) {
      setErrorMsg("Supabase belum dikonfigurasi.");
      return;
    }

    setSaving(true);
    setErrorMsg("");

    const payload = sanitizeQuestionForDb({
      bab_id: babId,
      maharah,
      instruksi,
      stimulus_teks: stimulusTeks,
      pertanyaan_arab: pertanyaanArab,
      gambar_url: gambarUrl,
      audio_url: audioUrl,
      opsi_a: opsiA,
      opsi_b: opsiB,
      opsi_c: opsiC,
      opsi_d: opsiD,
      jawaban_benar: jawabanBenar,
      pembahasan,
    });

    try {
      const { error } = initialQuestion
        ? await client
            .from("cbt_questions")
            .update(payload)
            .eq("id", initialQuestion.id)
        : await client.from("cbt_questions").insert(payload);

      if (error) {
        console.error("Gagal menyimpan soal manual ke cbt_questions:", error);
        setErrorMsg(
          `Gagal menyimpan soal ke Supabase: ${formatSupabaseError(
            error,
            "Terjadi kesalahan saat menyimpan soal."
          )}`
        );
        return;
      }
      onSaved();
      onClose();
    } catch (err) {
      console.error("Error saat menyimpan soal manual:", err);
      setErrorMsg(
        `Gagal menyimpan soal ke Supabase: ${formatSupabaseError(
          err,
          "Terjadi kesalahan saat menyimpan soal."
        )}`
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-1.5">
          <label
            htmlFor="qf-bab"
            className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
          >
            Bab
          </label>
          <select
            id="qf-bab"
            value={babId}
            onChange={(e) => setBabId(e.target.value)}
            className="w-full cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[48px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
          >
            <optgroup label="Materi Per Bab (Bab 1–4)">
              {allBab.map((b) => (
                <option key={b.id} value={b.id}>
                  Bab {b.nomor}: {b.judul}
                </option>
              ))}
            </optgroup>
            <optgroup label="Paket Try Out (Gabungan Bab 1–4)">
              {TRYOUT_PACKAGES.map((pkg) => (
                <option key={pkg.id} value={pkg.id}>
                  {pkg.label}
                </option>
              ))}
            </optgroup>
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="qf-maharah"
            className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
          >
            Maharah
          </label>
          <select
            id="qf-maharah"
            value={maharah}
            onChange={(e) => setMaharah(e.target.value as MaharahType)}
            className="w-full cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[48px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
          >
            {MAHARAH_OPTIONS.map((m) => (
              <option key={m.value} value={m.value}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="qf-instruksi"
          className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
        >
          Instruksi Soal (Indonesia)
        </label>
        <input
          id="qf-instruksi"
          type="text"
          required
          value={instruksi}
          onChange={(e) => setInstruksi(e.target.value)}
          className="w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[48px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="qf-stimulus"
          className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
        >
          Bahan / Stimulus Soal (Teks Bacaan, Naskah Istima&apos;, atau Konteks
          Dialog — Opsional)
        </label>
        <textarea
          id="qf-stimulus"
          rows={3}
          dir="rtl"
          value={stimulusTeks}
          onChange={(e) => setStimulusTeks(e.target.value)}
          placeholder="اكتب النص أو الحوار أو نص الاستماع هنا (مع الحركات)..."
          className="arabic-text w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-4 py-2.5 text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
        />
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Untuk Qira&apos;ah ditampilkan sebagai teks bacaan, untuk Istima&apos;
          dibacakan oleh suara Arab (jika tidak upload MP3), dan untuk Kalam/Kitabah
          sebagai konteks bahan soal.
        </p>
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="qf-pertanyaan"
          className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
        >
          Pertanyaan Bahasa Arab (RTL)
        </label>
        <textarea
          id="qf-pertanyaan"
          rows={3}
          required
          dir="rtl"
          value={pertanyaanArab}
          onChange={(e) => setPertanyaanArab(e.target.value)}
          placeholder="اكتب السؤال بالعربية مع الحركات..."
          className="arabic-text w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-4 py-2.5 text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
        />
      </div>

      {/* Upload Gambar & Audio ke Supabase Storage (cbt-media) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-xl bg-slate-50/80 dark:bg-zinc-900/60 border border-slate-200/80 dark:border-[#27272A] p-4">
        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-900 dark:text-zinc-50">
            Upload Gambar Soal (JPG/PNG/WebP)
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-zinc-800 px-3 min-h-[48px] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors">
            {uploadingImage ? (
              <Loader2 className="h-4 w-4 animate-spin text-teal-600 dark:text-teal-400" />
            ) : (
              <ImagePlus className="h-4 w-4 text-teal-600 dark:text-teal-400" />
            )}
            <span>{uploadingImage ? "Mengunggah..." : "Pilih File Gambar"}</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              disabled={uploadingImage}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadMedia(file, "image");
              }}
            />
          </label>
          {gambarUrl && (
            <div className="space-y-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={gambarUrl}
                alt="Preview gambar soal"
                className="max-h-36 w-full object-contain rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#18181B]"
              />
              <button
                type="button"
                onClick={() => setGambarUrl("")}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Gambar
              </button>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-bold text-slate-900 dark:text-zinc-50">
            Upload Audio Istima&apos; (MP3/WAV/M4A)
          </label>
          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 dark:border-zinc-700 bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-zinc-800 px-3 min-h-[48px] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors">
            {uploadingAudio ? (
              <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
            ) : (
              <Music className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            )}
            <span>{uploadingAudio ? "Mengunggah..." : "Pilih File Audio"}</span>
            <input
              type="file"
              accept="audio/mpeg,audio/mp3,audio/wav,audio/mp4,audio/x-m4a"
              className="sr-only"
              disabled={uploadingAudio || generatingAudio}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleUploadMedia(file, "audio");
              }}
            />
          </label>
          <button
            type="button"
            disabled={
              generatingAudio ||
              uploadingAudio ||
              (!stimulusTeks.trim() && !pertanyaanArab.trim())
            }
            onClick={() => void handleGenerateAiAudio()}
            className="w-full inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-zinc-800 disabled:cursor-not-allowed disabled:opacity-50 px-3 min-h-[44px] text-xs font-semibold text-slate-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {generatingAudio ? (
              <Loader2 className="h-4 w-4 animate-spin text-blue-600 dark:text-blue-400" />
            ) : (
              <Volume2 className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            )}
            <span>
              {generatingAudio
                ? "Membuat Audio AI..."
                : "Buat Audio AI dari Teks Stimulus"}
            </span>
          </button>
          {audioUrl && (
            <div className="space-y-2">
              <audio controls className="w-full" src={audioUrl} />
              <button
                type="button"
                onClick={() => setAudioUrl("")}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:underline"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Hapus Audio
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Opsi A-D */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {(
          [
            ["A", opsiA, setOpsiA],
            ["B", opsiB, setOpsiB],
            ["C", opsiC, setOpsiC],
            ["D", opsiD, setOpsiD],
          ] as const
        ).map(([key, val, setter]) => (
          <div key={key} className="space-y-1">
            <label
              htmlFor={`qf-opsi-${key}`}
              className="block text-xs font-bold text-slate-900 dark:text-zinc-50"
            >
              Opsi {key}
            </label>
            <input
              id={`qf-opsi-${key}`}
              type="text"
              required
              dir="auto"
              value={val}
              onChange={(e) => setter(e.target.value)}
              className="w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[48px] text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
            />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="space-y-1.5">
          <label
            htmlFor="qf-kunci"
            className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
          >
            Kunci Jawaban
          </label>
          <select
            id="qf-kunci"
            value={jawabanBenar}
            onChange={(e) => setJawabanBenar(e.target.value as JawabanOption)}
            className="w-full cursor-pointer rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 min-h-[48px] text-[16px] sm:text-sm font-bold text-emerald-700 dark:text-emerald-400 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
          >
            {ANSWER_KEYS.map((k) => (
              <option key={k} value={k}>
                Opsi {k}
              </option>
            ))}
          </select>
        </div>

        <div className="sm:col-span-2 space-y-1.5">
          <label
            htmlFor="qf-pembahasan"
            className="block text-sm font-bold text-slate-900 dark:text-zinc-50"
          >
            Pembahasan
          </label>
          <textarea
            id="qf-pembahasan"
            rows={2}
            value={pembahasan}
            onChange={(e) => setPembahasan(e.target.value)}
            placeholder="Penjelasan singkat mengapa jawaban tersebut benar..."
            className="w-full rounded-lg border border-slate-200 dark:border-[#27272A] bg-slate-50/70 focus:bg-white dark:bg-[#09090B] dark:focus:bg-[#09090B] px-3.5 py-2 text-[16px] sm:text-sm text-slate-900 dark:text-zinc-50 focus:border-blue-600 dark:focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20 transition-colors"
          />
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg bg-rose-50 border border-rose-200 dark:bg-rose-500/15 dark:border-rose-500/30 px-4 py-3 text-sm text-rose-700 dark:text-rose-300"
        >
          {errorMsg}
        </div>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2 border-t border-slate-200/80 dark:border-[#27272A]">
        <button
          type="button"
          onClick={onClose}
          className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-zinc-900 hover:bg-slate-50 dark:hover:bg-zinc-800 px-4 min-h-[48px] text-sm font-semibold text-slate-700 dark:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          Batal
        </button>
        <button
          type="submit"
          disabled={
            saving || uploadingImage || uploadingAudio || generatingAudio
          }
          className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50 px-5 min-h-[48px] text-sm font-semibold text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          <span>{initialQuestion ? "Simpan Perubahan" : "Simpan Soal"}</span>
        </button>
      </div>
    </form>
  );
}

export default function QuestionFormModal({
  open,
  initialQuestion,
  defaultBabId,
  onClose,
  onSaved,
}: QuestionFormModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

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
      aria-labelledby="question-form-title"
      onClose={onClose}
      onClick={(e) => {
        if (e.target === dialogRef.current) onClose();
      }}
      className="m-auto w-[95vw] max-w-2xl max-h-[90dvh] overflow-y-auto rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] text-slate-900 dark:text-zinc-50 p-0 shadow-2xl"
    >
      <div
        aria-hidden="true"
        className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-teal-500"
      />
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] px-6 py-4">
        <h2
          id="question-form-title"
          className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-50"
        >
          {initialQuestion ? "Edit Soal CBT" : "Tambah Soal CBT Baru"}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup form soal"
          className="inline-flex cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 min-h-[48px] min-w-[48px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {open && (
        <QuestionFormBody
          key={`${initialQuestion?.id ?? "new"}-${defaultBabId}`}
          initialQuestion={initialQuestion}
          defaultBabId={defaultBabId}
          onClose={onClose}
          onSaved={onSaved}
        />
      )}
    </dialog>
  );
}
