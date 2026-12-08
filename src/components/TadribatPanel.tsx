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
          className="inline-block underline decoration-blue-500 dark:decoration-blue-400 decoration-2 underline-offset-8 bg-blue-50 dark:bg-blue-500/15 text-blue-800 dark:text-blue-300 px-1.5 py-0.5 rounded-md font-bold"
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
      <div className="bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] rounded-xl p-6 text-center text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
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
            className="bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 space-y-4"
          >
            {/* Header Bagian Latihan */}
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 border-b border-slate-200/80 dark:border-[#27272A] pb-3.5 sm:pb-4">
              <div className="space-y-1.5 min-w-0 flex-1">
                <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  <PenLine className="h-3.5 w-3.5 shrink-0" />
                  <span>{section.judul}</span>
                </div>
                <h3
                  className="arabic-text font-bold text-slate-900 dark:text-zinc-50 text-right sm:text-left"
                  dir="rtl"
                >
                  {section.judul_arab}
                </h3>
                <div className="rounded-xl bg-slate-50 dark:bg-zinc-900 border border-slate-200/80 dark:border-[#27272A] px-3.5 py-2.5 space-y-1">
                  <p
                    className="arabic-text text-slate-900 dark:text-zinc-50 text-right"
                    dir="rtl"
                  >
                    {section.perintah_arab}
                  </p>
                  <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
                    {section.perintah_id}
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-pressed={allOpen}
                onClick={() => toggleSectionAll(section, !allOpen)}
                className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3.5 min-h-[40px] sm:min-h-[44px] text-xs sm:text-sm font-semibold transition-colors self-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  allOpen
                    ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:border-blue-600 dark:hover:bg-blue-500"
                    : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100 dark:bg-zinc-900 dark:text-zinc-100 dark:border-[#27272A] dark:hover:bg-zinc-800"
                }`}
              >
                {allOpen ? (
                  <>
                    <EyeOff className="h-4 w-4 shrink-0" />
                    <span>Tutup Semua Jawaban</span>
                  </>
                ) : (
                  <>
                    <Eye className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
                    <span>Buka Semua Jawaban</span>
                  </>
                )}
              </button>
            </div>

            {/* Kotak Chip Pilihan Kata */}
            {section.pilihan_kata.length > 0 && (
              <div className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-slate-50/75 dark:bg-zinc-900/70 p-3 sm:p-3.5 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Pilihan Kata
                </p>
                <div className="flex flex-wrap gap-1.5 sm:gap-2" dir="rtl">
                  {section.pilihan_kata.map((kata, idx) => (
                    <span
                      key={`${section.id}-kata-${idx}`}
                      className="inline-flex items-center rounded-lg border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] px-3 py-1 font-arabic text-base sm:text-lg font-bold text-blue-700 dark:text-blue-300 shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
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
                    className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-slate-50/70 dark:bg-zinc-900/60 p-3.5 sm:p-4 space-y-3 transition-colors"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white dark:bg-blue-500/20 dark:text-blue-300 dark:border dark:border-blue-500/30 text-xs font-bold tabular-nums mt-1">
                        {String(item.no).padStart(2, "0")}
                      </span>
                      <div
                        className="flex-1 arabic-text text-slate-900 dark:text-zinc-50 text-right whitespace-pre-line font-semibold"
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
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3.5 min-h-[40px] text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                          isOpen
                            ? "bg-white text-slate-600 border-slate-200 hover:bg-slate-100 dark:bg-[#18181B] dark:text-zinc-300 dark:border-[#27272A] dark:hover:bg-zinc-800"
                            : "bg-blue-50 text-blue-700 border-blue-200/80 hover:bg-blue-100 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30 dark:hover:bg-blue-500/25"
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
                      <div className="rounded-xl border border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/40 dark:bg-emerald-500/10 p-3.5 sm:p-4 space-y-2">
                        <div className="space-y-1">
                          <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>Kunci Jawaban</span>
                          </div>
                          <p
                            className="arabic-text font-bold text-slate-900 dark:text-zinc-50 text-right whitespace-pre-line"
                            dir="rtl"
                          >
                            {item.jawaban_arab}
                          </p>
                        </div>

                        {item.penjelasan && (
                          <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 leading-relaxed border-t border-emerald-200/70 dark:border-emerald-500/20 pt-2">
                            <span className="font-bold text-blue-700 dark:text-blue-400">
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
