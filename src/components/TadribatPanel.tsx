"use client";

import { useState } from "react";
import { CheckCircle2, Eye, EyeOff, Lightbulb, PenLine } from "lucide-react";
import type { TadribSection } from "@/types/materi";

interface TadribatPanelProps {
  sections: TadribSection[];
}

function renderArabicWithHighlight(text: string) {
  const parts = text.split(/(\[[^\]]+\])/g);
  return parts.map((part, idx) => {
    const match = part.match(/^\[(.+)\]$/);
    if (match) {
      return (
        <span
          key={idx}
          className="inline-block underline decoration-emerald-600 dark:decoration-emerald-400 decoration-2 underline-offset-8 bg-emerald-100/80 dark:bg-emerald-500/20 text-emerald-900 dark:text-emerald-200 px-1.5 py-0.5 rounded-md font-bold"
        >
          {match[1]}
        </span>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export default function TadribatPanel({ sections }: TadribatPanelProps) {
  const [revealedKeys, setRevealedKeys] = useState<Record<string, boolean>>({});

  const toggleItem = (sectionId: string, no: number) => {
    const key = `${sectionId}-${no}`;
    setRevealedKeys((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleSectionAll = (section: TadribSection, expand: boolean) => {
    setRevealedKeys((prev) => {
      const next = { ...prev };
      for (const item of section.items) {
        next[`${section.id}-${item.no}`] = expand;
      }
      return next;
    });
  };

  if (sections.length === 0) {
    return (
      <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-slate-400">
        Belum ada latihan Tadribat untuk bab ini.
      </div>
    );
  }

  return (
    <div
      role="tabpanel"
      aria-labelledby="tab-tadribat"
      className="space-y-4 md:space-y-6"
    >
      {sections.map((section) => {
        const allOpen =
          section.items.length > 0 &&
          section.items.every(
            (item) => Boolean(revealedKeys[`${section.id}-${item.no}`])
          );

        return (
          <section
            key={section.id}
            className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 space-y-4 transition-all duration-200"
          >
            {/* Header Bagian Latihan */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5 sm:pb-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  <PenLine className="h-3.5 w-3.5 shrink-0" />
                  <span>{section.judul}</span>
                </div>
                <h3
                  className="arabic-text font-bold text-slate-800 dark:text-slate-100 text-right"
                  dir="rtl"
                >
                  {section.judul_arab}
                </h3>
                <div className="rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 px-3.5 py-2.5 space-y-1">
                  <p
                    className="arabic-text text-slate-800 dark:text-slate-100 text-right"
                    dir="rtl"
                  >
                    {section.perintah_arab}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {section.perintah_id}
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-pressed={allOpen}
                onClick={() => toggleSectionAll(section, !allOpen)}
                className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl border px-3.5 min-h-[40px] sm:min-h-[44px] text-xs sm:text-sm font-semibold transition-all duration-200 self-start ${
                  allOpen
                    ? "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500"
                    : "bg-slate-50 text-slate-700 border-slate-200/80 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700"
                }`}
              >
                {allOpen ? (
                  <>
                    <EyeOff className="h-4 w-4 shrink-0" />
                    <span>Tutup Semua Jawaban</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-4 w-4 shrink-0" />
                    <span>Buka Semua Jawaban</span>
                  </>
                )}
              </button>
            </div>

            {/* Kotak Chip Pilihan Kata (jika tersedia) */}
            {section.pilihan_kata.length > 0 && (
              <div className="rounded-xl border border-amber-200/80 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/10 p-3 sm:p-3.5 space-y-2">
                <p className="text-xs font-bold text-amber-800 dark:text-amber-300">
                  Pilihan Kata:
                </p>
                <div className="flex flex-wrap gap-1.5 sm:gap-2" dir="rtl">
                  {section.pilihan_kata.map((kata, idx) => (
                    <span
                      key={`${section.id}-kata-${idx}`}
                      className="inline-flex items-center rounded-lg border border-amber-300/80 dark:border-amber-500/30 bg-white dark:bg-slate-900 px-3 py-1 font-arabic text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100 shadow-xs"
                    >
                      {kata}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Daftar Butir Soal */}
            <div className="space-y-3">
              {section.items.map((item) => {
                const isOpen = Boolean(
                  revealedKeys[`${section.id}-${item.no}`]
                );

                return (
                  <article
                    key={`${section.id}-${item.no}`}
                    className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 p-3.5 sm:p-4 space-y-3 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 text-xs font-bold mt-1">
                        {item.no}
                      </span>
                      <div
                        className="flex-1 arabic-text text-slate-800 dark:text-slate-100 text-right whitespace-pre-line font-semibold"
                        dir="rtl"
                      >
                        {renderArabicWithHighlight(item.soal_arab)}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggleItem(section.id, item.no)}
                        className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 min-h-[40px] text-xs sm:text-sm font-semibold transition-all duration-200 ${
                          isOpen
                            ? "bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200/80 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200/90 hover:bg-emerald-100/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 dark:hover:bg-emerald-500/25"
                        }`}
                      >
                        {isOpen ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5 shrink-0" />
                            <span>Sembunyikan Jawaban</span>
                          </>
                        ) : (
                          <>
                            <Lightbulb className="h-3.5 w-3.5 shrink-0" />
                            <span>Lihat Jawaban &amp; Penjelasan</span>
                          </>
                        )}
                      </button>
                    </div>

                    {isOpen && (
                      <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/75 dark:bg-emerald-500/10 p-3.5 sm:p-4 space-y-2">
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Kunci Jawaban</span>
                          </div>
                          <p
                            className="arabic-text font-bold text-slate-900 dark:text-white text-right whitespace-pre-line"
                            dir="rtl"
                          >
                            {item.jawaban_arab}
                          </p>
                        </div>

                        {item.penjelasan && (
                          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed border-t border-emerald-200/70 dark:border-emerald-500/20 pt-2">
                            <span className="font-bold text-emerald-800 dark:text-emerald-300">
                              Penjelasan:{" "}
                            </span>
                            {item.penjelasan}
                          </p>
                        )}
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          </section>
        );
      })}
    </div>
  );
}
