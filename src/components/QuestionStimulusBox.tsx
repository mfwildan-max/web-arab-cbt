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
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/90 dark:bg-slate-950/70 p-3 space-y-2">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
            <ImageIcon className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            <span>Gambar Bahan Soal</span>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={question.gambar_url}
            alt="Gambar bahan soal"
            className="max-h-64 w-full object-contain rounded-lg bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800"
          />
        </div>
      )}

      {/* Maharah Qira'ah: Kotak Teks Bacaan Collapsible (default terbuka) */}
      {showQiraahBox && (
        <div className="rounded-xl border border-blue-200/80 dark:border-blue-500/30 bg-blue-50/60 dark:bg-blue-500/10 overflow-hidden transition-all duration-200">
          <button
            type="button"
            aria-expanded={qiraahOpen}
            onClick={() => setQiraahOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 px-3.5 sm:px-4 min-h-[44px] sm:min-h-[48px] text-left text-xs sm:text-sm font-bold text-blue-800 dark:text-blue-200 hover:bg-blue-100/60 dark:hover:bg-blue-500/15 transition-colors"
          >
            <span className="inline-flex items-center gap-2">
              <BookOpenText className="h-4 w-4 shrink-0" />
              <span>Teks Bacaan (Qira&apos;ah)</span>
            </span>
            {qiraahOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0" />
            )}
          </button>
          {qiraahOpen && (
            <div className="border-t border-blue-200/70 dark:border-blue-500/20 bg-white/80 dark:bg-slate-950/60 p-3.5 sm:p-4 lg:p-5">
              <p
                className="arabic-text text-slate-800 dark:text-slate-100 text-right whitespace-pre-line"
                dir="rtl"
              >
                {qiraahContent}
              </p>
            </div>
          )}
        </div>
      )}

      {/* Maharah Istima': Pemutar Audio MP3 / WAV atau Gemini TTS on-demand dengan cache */}
      {showIstimaBox && (
        <div className="rounded-xl border border-purple-200/80 dark:border-purple-500/30 bg-purple-50/70 dark:bg-purple-500/10 p-3 sm:p-4 space-y-2.5 sm:space-y-3">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-purple-800 dark:text-purple-200">
            <Volume2 className="h-4 w-4 shrink-0" />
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
                <p className="text-[11px] sm:text-xs text-purple-700/80 dark:text-purple-300/80">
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
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-purple-600 hover:bg-purple-700 dark:bg-purple-500 dark:hover:bg-purple-400 disabled:opacity-60 text-white dark:text-slate-950 font-semibold px-4 min-h-[48px] text-xs sm:text-sm shadow-sm transition-all duration-200"
              >
                {loadingAudio ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Menyiapkan Audio AI...</span>
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    <span>Putar Audio</span>
                  </>
                )}
              </button>

              {audioError && (
                <p className="text-xs font-medium text-red-600 dark:text-red-300">
                  {audioError}
                </p>
              )}

              {mode === "exam" && (
                <p className="text-xs text-purple-700/80 dark:text-purple-300/80">
                  Klik &ldquo;Putar Audio&rdquo; untuk mendengarkan suara Arab
                  AI. Transkrip disembunyikan selama ujian.
                </p>
              )}
            </div>
          )}

          {/* Transkrip opsional khusus setelah selesai di Pembahasan */}
          {mode === "review" && istimaScript && (
            <div className="pt-1 border-t border-purple-200/70 dark:border-purple-500/20 space-y-2">
              <button
                type="button"
                aria-expanded={transcriptOpen}
                onClick={() => setTranscriptOpen((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-purple-200 dark:border-purple-500/30 bg-white/80 dark:bg-slate-900/80 hover:bg-white dark:hover:bg-slate-800 px-3 min-h-[40px] text-xs font-semibold text-purple-800 dark:text-purple-200 transition-colors"
              >
                <FileText className="h-3.5 w-3.5" />
                <span>
                  {transcriptOpen
                    ? "Sembunyikan Transkrip"
                    : "Tampilkan Transkrip"}
                </span>
              </button>

              {transcriptOpen && (
                <div className="rounded-xl bg-white/85 dark:bg-slate-950/70 border border-purple-200/60 dark:border-purple-500/20 p-4">
                  <p
                    className="arabic-text text-slate-800 dark:text-slate-100 text-right whitespace-pre-line"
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
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-500/10 p-3 sm:p-4 space-y-2">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-200">
            <MessageSquare className="h-4 w-4 shrink-0" />
            <span>Konteks Dialog / Bahan Soal</span>
          </div>
          <div className="rounded-xl bg-white/85 dark:bg-slate-950/60 border border-emerald-200/60 dark:border-emerald-500/20 p-3.5 sm:p-4">
            <p
              className="arabic-text text-slate-800 dark:text-slate-100 text-right whitespace-pre-line"
              dir="rtl"
            >
              {trimmedStimulus}
            </p>
          </div>
        </div>
      )}

      {/* Fallback Kalam dari Bab (jika stimulus_teks kosong tapi Bab punya dialog) */}
      {showKalamBabFallback && (
        <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/60 dark:bg-emerald-500/10 overflow-hidden">
          <button
            type="button"
            aria-expanded={kalamExampleOpen}
            onClick={() => setKalamExampleOpen((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 px-4 min-h-[48px] text-left text-xs sm:text-sm font-bold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100/60 dark:hover:bg-emerald-500/15 transition-colors"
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
            <div className="border-t border-emerald-200/70 dark:border-emerald-500/20 bg-white/85 dark:bg-slate-950/60 p-4 space-y-3">
              {babKalamDialog.map((line, i) => (
                <div
                  key={`${line.pembicara}-${i}`}
                  className="rounded-xl border border-slate-200/70 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/70 p-3 space-y-1"
                >
                  <p
                    className="text-xs font-bold text-emerald-700 dark:text-emerald-400 text-right font-arabic"
                    dir="rtl"
                  >
                    {line.pembicara}
                  </p>
                  <p
                    className="arabic-text text-slate-800 dark:text-slate-100 text-right"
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
