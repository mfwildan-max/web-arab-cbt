"use client";

import { useEffect, useRef, useState } from "react";
import {
  BookOpenText,
  ChevronDown,
  ChevronUp,
  FileText,
  Image as ImageIcon,
  Loader2,
  MessageSquare,
  Play,
  Volume2,
} from "lucide-react";
import { fetchArabicAudioBlob } from "@/lib/audio-ai";
import type { BabMateri, CBTQuestion } from "@/types/materi";

interface QuestionStimulusBoxProps {
  question: CBTQuestion;
  activeBab?: BabMateri;
  mode?: "exam" | "review";
  cachedAudioUrl?: string;
  onCacheAudioUrl?: (questionId: string, objectUrl: string) => void;
}

export default function QuestionStimulusBox({
  question,
  activeBab,
  mode = "exam",
  cachedAudioUrl,
  onCacheAudioUrl,
}: QuestionStimulusBoxProps) {
  const [qiraahOpen, setQiraahOpen] = useState(true);
  const [kalamExampleOpen, setKalamExampleOpen] = useState(false);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [localAudioUrl, setLocalAudioUrl] = useState<string | null>(null);
  const [loadingAudio, setLoadingAudio] = useState(false);
  const [shouldAutoPlay, setShouldAutoPlay] = useState(false);
  const [audioError, setAudioError] = useState("");
  const audioRef = useRef<HTMLAudioElement>(null);

  const trimmedStimulus = question.stimulus_teks?.trim() ?? "";
  const babQiraahText = activeBab?.qiraah?.paragraf_arab?.join("\n") ?? "";
  const babKalamDialog = activeBab?.kalam?.dialog ?? [];

  const qiraahContent = trimmedStimulus || babQiraahText;
  const istimaScript = trimmedStimulus || question.pertanyaan_arab?.trim() || "";
  const effectiveAudioUrl =
    question.audio_url || cachedAudioUrl || localAudioUrl || "";

  useEffect(() => {
    const el = audioRef.current;
    return () => {
      if (el) {
        el.pause();
        el.currentTime = 0;
      }
    };
  }, [question.id, effectiveAudioUrl]);

  const handleGenerateAndPlayAudio = async () => {
    if (!istimaScript || loadingAudio) return;

    setLoadingAudio(true);
    setAudioError("");
    try {
      const wavBlob = await fetchArabicAudioBlob(istimaScript);
      const objectUrl = URL.createObjectURL(wavBlob);
      setShouldAutoPlay(true);
      setLocalAudioUrl(objectUrl);
      onCacheAudioUrl?.(question.id, objectUrl);
    } catch (err) {
      setAudioError(
        err instanceof Error
          ? err.message
          : "Gagal memuat audio AI. Silakan coba lagi."
      );
    } finally {
      setLoadingAudio(false);
    }
  };

  const hasImage = Boolean(question.gambar_url);
  const showQiraahBox = question.maharah === "qiroah" && Boolean(qiraahContent);
  const showIstimaBox =
    question.maharah === "istima" &&
    (Boolean(effectiveAudioUrl) || Boolean(istimaScript));
  const showKalamKitabahStimulus =
    (question.maharah === "kalam" || question.maharah === "kitabah") &&
    Boolean(trimmedStimulus);
  const showKalamBabFallback =
    question.maharah === "kalam" &&
    !trimmedStimulus &&
    babKalamDialog.length > 0;

  if (
    !hasImage &&
    !showQiraahBox &&
    !showIstimaBox &&
    !showKalamKitabahStimulus &&
    !showKalamBabFallback
  ) {
    return null;
  }

  return (
    <div className="space-y-3">
      {/* Gambar Stimulus (jika ada) */}
      {hasImage && question.gambar_url && (
        <div className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-slate-50/75 dark:bg-zinc-900/70 p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-zinc-400">
            <ImageIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            <span>Gambar Bahan Soal</span>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={question.gambar_url}
            alt="Gambar bahan soal"
            className="max-h-64 w-full object-contain rounded-lg bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A]"
          />
        </div>
      )}

      {/* Maharah Qira'ah: Kotak Teks Bacaan Collapsible */}
      {showQiraahBox && (
        <div className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-slate-50/75 dark:bg-zinc-900/70 overflow-hidden">
          <button
            type="button"
            aria-expanded={qiraahOpen}
            onClick={() => setQiraahOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 min-h-[44px] text-left text-xs font-semibold uppercase tracking-wider text-slate-900 dark:text-zinc-50 hover:bg-slate-100 dark:hover:bg-zinc-800/80 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpenText className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              <span>Teks Bacaan (Qira&apos;ah)</span>
            </span>
            {qiraahOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-slate-500 dark:text-zinc-400" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 dark:text-zinc-400" />
            )}
          </button>
          {qiraahOpen && (
            <div className="border-t border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] p-4 sm:p-5">
              <p
                className="arabic-text text-lg sm:text-xl md:text-[21px] leading-[2.1] text-slate-900 dark:text-zinc-50 text-right whitespace-pre-line"
                dir="rtl"
              >
                {qiraahContent}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Maharah Istima': Pemutar Audio MP3 / WAV atau Gemini TTS on-demand */}
      {showIstimaBox && (
        <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-500/30 bg-indigo-50/50 dark:bg-indigo-500/10 p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-900 dark:text-indigo-200">
            <Volume2 className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
            <span>Bahan Menyimak (Istima&apos;)</span>
          </div>

          {effectiveAudioUrl ? (
            <div className="space-y-1.5">
              <audio
                key={`${question.id}-${effectiveAudioUrl}`}
                ref={audioRef}
                controls
                autoPlay={shouldAutoPlay}
                className="w-full h-10 sm:h-11"
                src={effectiveAudioUrl}
              />
              {mode === "exam" && (
                <p className="text-[11px] sm:text-xs text-slate-600 dark:text-zinc-400">
                  Dengarkan audio dengan saksama. Transkrip teks disembunyikan
                  selama ujian berlangsung.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                disabled={loadingAudio}
                onClick={() => void handleGenerateAndPlayAudio()}
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-60 text-white font-semibold px-4 min-h-[44px] text-xs sm:text-sm shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {loadingAudio ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Menyiapkan Audio...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <span>Putar Audio</span>
                  </>
                )}
              </button>

              {audioError && (
                <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
                  {audioError}
                </p>
              )}

              {mode === "exam" && (
                <p className="text-xs text-slate-600 dark:text-zinc-400">
                  Klik &ldquo;Putar Audio&rdquo; untuk mendengarkan rekaman.
                  Transkrip disembunyikan selama ujian.
                </p>
              )}
            </div>
          )}

          {/* Transkrip opsional khusus setelah selesai di Pembahasan */}
          {mode === "review" && istimaScript && (
            <div className="pt-2 border-t border-indigo-200/70 dark:border-indigo-500/20 space-y-2">
              <button
                type="button"
                aria-expanded={transcriptOpen}
                onClick={() => setTranscriptOpen((prev) => !prev)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-zinc-800 px-3 min-h-[38px] text-xs font-semibold text-slate-900 dark:text-zinc-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <FileText className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400" />
                <span>
                  {transcriptOpen
                    ? "Sembunyikan Transkrip"
                    : "Tampilkan Transkrip"}
                </span>
              </button>

              {transcriptOpen && (
                <div className="rounded-xl bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] p-4">
                  <p
                    className="arabic-text text-lg sm:text-xl md:text-[21px] leading-[2.1] text-slate-900 dark:text-zinc-50 text-right whitespace-pre-line"
                    dir="rtl"
                  >
                    {istimaScript}
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Maharah Kalam / Kitabah: Konteks Dialog / Bahan Soal */}
      {showKalamKitabahStimulus && (
        <div className="rounded-xl border border-teal-200/80 dark:border-teal-500/30 bg-teal-50/50 dark:bg-teal-500/10 p-3.5 sm:p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300">
            <MessageSquare className="h-4 w-4 shrink-0" />
            <span>Konteks Dialog / Bahan Soal</span>
          </div>
          <div className="rounded-xl bg-white dark:bg-[#18181B] border border-teal-200/70 dark:border-teal-500/20 p-3.5 sm:p-4">
            <p
              className="arabic-text text-lg sm:text-xl md:text-[21px] leading-[2.1] text-slate-900 dark:text-zinc-50 text-right whitespace-pre-line"
              dir="rtl"
            >
              {trimmedStimulus}
            </p>
          </div>
        </div>
      )}

      {/* Fallback Kalam dari Bab */}
      {showKalamBabFallback && (
        <div className="rounded-xl border border-teal-200/80 dark:border-teal-500/30 bg-teal-50/50 dark:bg-teal-500/10 overflow-hidden">
          <button
            type="button"
            aria-expanded={kalamExampleOpen}
            onClick={() => setKalamExampleOpen((prev) => !prev)}
            className="flex w-full cursor-pointer items-center justify-between gap-2 px-4 min-h-[44px] text-left text-xs font-semibold uppercase tracking-wider text-teal-800 dark:text-teal-300 hover:bg-teal-100/60 dark:hover:bg-teal-500/20 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500"
          >
            <span className="inline-flex items-center gap-2">
              <MessageSquare className="h-4 w-4 shrink-0" />
              <span>Lihat Contoh Percakapan Bab</span>
            </span>
            {kalamExampleOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0" />
            )}
          </button>

          {kalamExampleOpen && (
            <div className="border-t border-teal-200/70 dark:border-teal-500/20 bg-white dark:bg-[#18181B] p-4 space-y-3">
              {babKalamDialog.map((line, i) => (
                <div
                  key={`${line.pembicara}-${i}`}
                  className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-slate-50/75 dark:bg-zinc-900/70 p-3 space-y-1"
                >
                  <p
                    className="text-xs font-bold text-blue-600 dark:text-blue-400 text-right font-arabic"
                    dir="rtl"
                  >
                    {line.pembicara}
                  </p>
                  <p
                    className="arabic-text text-lg sm:text-xl md:text-[21px] leading-[2.1] text-slate-900 dark:text-zinc-50 text-right"
                    dir="rtl"
                  >
                    {line.arab}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
