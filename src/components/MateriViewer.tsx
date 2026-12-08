"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookMarked,
  BookOpenText,
  ClipboardCheck,
  Eye,
  EyeOff,
  Languages,
  MessageSquare,
  PenLine,
  Scale,
} from "lucide-react";
import { useStudentProfile } from "@/components/StudentProfileProvider";
import TadribatPanel from "@/components/TadribatPanel";
import { logMateriVisitOncePerSession } from "@/lib/student-activity";
import type { BabMateri } from "@/types/materi";

type SubTabKey = "mufrodat" | "kalam" | "qawaid" | "qiraah" | "tadribat";

interface MateriViewerProps {
  allBab: BabMateri[];
  activeBab: BabMateri;
}

export default function MateriViewer({ allBab, activeBab }: MateriViewerProps) {
  const { profile, hydrated } = useStudentProfile();

  useEffect(() => {
    if (!hydrated || !profile) return;
    logMateriVisitOncePerSession(
      activeBab.id,
      `Bab ${activeBab.nomor}: ${activeBab.judul}`,
      profile
    );
  }, [hydrated, profile, activeBab.id, activeBab.nomor, activeBab.judul]);

  const availableTabs: {
    key: SubTabKey;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: "mufrodat", label: "Mufrodat", icon: BookMarked },
    ...(activeBab.kalam
      ? [{ key: "kalam" as const, label: "Al-Kalam", icon: MessageSquare }]
      : []),
    ...(activeBab.qawaid
      ? [{ key: "qawaid" as const, label: "Qawa'id", icon: Scale }]
      : []),
    { key: "qiraah", label: "Qira'ah", icon: BookOpenText },
    ...((activeBab.tadribat?.length ?? 0) > 0
      ? [{ key: "tadribat" as const, label: "Tadribat", icon: PenLine }]
      : []),
  ];

  const [activeTab, setActiveTab] = useState<SubTabKey>("mufrodat");
  const [hafalanMode, setHafalanMode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [showTranslation, setShowTranslation] = useState(true);

  const effectiveTab = availableTabs.some((t) => t.key === activeTab)
    ? activeTab
    : "mufrodat";

  const toggleRevealCard = (id: string | number) => {
    if (!hafalanMode) return;
    const key = String(id);
    setRevealedIds((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const toggleHafalanMode = () => {
    setHafalanMode((prev) => !prev);
    setRevealedIds({});
  };

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Pemilih Bab 1-4 (Segmented Chapter Stepper Track) */}
      <nav aria-label="Pilih Bab Materi">
        <div className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-slate-100/80 dark:bg-zinc-900 p-1 grid grid-cols-2 lg:grid-cols-4 gap-1 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none">
          {allBab.map((bab) => {
            const isCurrent = bab.id === activeBab.id;
            return (
              <Link
                key={bab.id}
                href={`/materi/${bab.id}`}
                scroll={false}
                aria-current={isCurrent ? "page" : undefined}
                className={`flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2.5 min-h-[44px] text-xs sm:text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isCurrent
                    ? "bg-white dark:bg-[#18181B] text-blue-600 dark:text-blue-400 border border-slate-200/80 dark:border-zinc-700 shadow-xs"
                    : "text-slate-600 hover:bg-white/70 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/70 dark:hover:text-zinc-100 border border-transparent"
                }`}
              >
                <span
                  className={`text-[11px] font-bold tabular-nums shrink-0 rounded-md px-1.5 py-0.5 ${
                    isCurrent
                      ? "bg-blue-600 text-white"
                      : "bg-slate-200/80 dark:bg-zinc-800 text-slate-600 dark:text-zinc-300"
                  }`}
                >
                  {String(bab.nomor).padStart(2, "0")}
                </span>
                <span className="truncate">{bab.judul}</span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Header Bab Aktif (Masthead Seimbang Kiri-Kanan) */}
      <section className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none">
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-teal-500"
        />
        <div className="p-4 sm:p-5 lg:p-6 grid grid-cols-1 lg:grid-cols-[1fr_auto] gap-4 lg:gap-6 items-center">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-md bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-blue-700 dark:text-blue-300 tabular-nums">
                BAB {String(activeBab.nomor).padStart(2, "0")}
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400">
                Modul Pembelajaran
              </span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              {activeBab.judul}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 max-w-2xl leading-relaxed">
              {activeBab.deskripsi}
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col items-stretch sm:items-center lg:items-end gap-3 shrink-0">
            <div
              className="rounded-lg border border-blue-200/70 dark:border-blue-500/30 bg-blue-50/60 dark:bg-blue-500/10 px-4 py-2 text-right"
              dir="rtl"
            >
              <p className="arabic-text !text-lg sm:!text-xl !leading-[1.9] font-bold text-blue-700 dark:text-blue-300">
                {activeBab.judul_arab}
              </p>
            </div>

            <Link
              href={`/cbt?bab=${activeBab.id}`}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold px-4 sm:px-5 min-h-[44px] text-xs sm:text-sm shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#18181B]"
            >
              <ClipboardCheck className="h-4 w-4 shrink-0" />
              <span className="tabular-nums">
                Kerjakan CBT Bab {activeBab.nomor}
              </span>
            </Link>
          </div>
        </div>
      </section>

      {/* Sub-Tab Dinamis (Underline Tabs Modern EdTech) */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Bagian Materi Bab"
          className="flex gap-1 sm:gap-2 overflow-x-auto no-scrollbar border-b border-slate-200/80 dark:border-[#27272A]"
        >
          {availableTabs.map((tab) => {
            const Icon = tab.icon;
            const selected = effectiveTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                id={`tab-${tab.key}`}
                aria-selected={selected}
                onClick={() => setActiveTab(tab.key)}
                className={`relative inline-flex shrink-0 cursor-pointer items-center gap-1.5 sm:gap-2 px-3 sm:px-4 min-h-[44px] text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-t-lg ${
                  selected
                    ? "text-blue-600 dark:text-blue-400"
                    : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    selected
                      ? "text-blue-600 dark:text-blue-400"
                      : "text-slate-400 dark:text-zinc-500"
                  }`}
                />
                <span>{tab.label}</span>
                {selected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-blue-600 dark:bg-blue-400"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Panel Mufrodat (Kamus Dwibahasa Padat Tanpa Ruang Kosong) */}
        {effectiveTab === "mufrodat" && (
          <div
            role="tabpanel"
            aria-labelledby="tab-mufrodat"
            className="space-y-3.5 sm:space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-4">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Kosakata Inti · Kamus Mini
                </p>
                <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-50 tabular-nums">
                  Daftar Mufrodat ({activeBab.mufrodat.length} Kosakata)
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
                  {hafalanMode
                    ? "Mode Hafalan aktif — ketuk entri untuk membuka atau menutup artinya."
                    : "Susunan dwibahasa ringkas; aktifkan Mode Hafalan untuk melatih ingatan."}
                </p>
              </div>
              <button
                type="button"
                aria-pressed={hafalanMode}
                onClick={toggleHafalanMode}
                className={`inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 min-h-[44px] text-xs sm:text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  hafalanMode
                    ? "bg-teal-600 text-white border-teal-600 hover:bg-teal-700 dark:bg-teal-600 dark:border-teal-600 dark:hover:bg-teal-500"
                    : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100 dark:bg-zinc-900 dark:text-zinc-100 dark:border-[#27272A] dark:hover:bg-zinc-800"
                }`}
              >
                {hafalanMode ? (
                  <>
                    <Eye className="h-4 w-4" />
                    <span>Matikan Mode Hafalan</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-4 w-4 text-teal-600 dark:text-teal-400" />
                    <span>Mode Hafalan</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-2.5 sm:gap-3">
              {activeBab.mufrodat.map((item, idx) => {
                const isHidden =
                  hafalanMode && !revealedIds[String(item.id)];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleRevealCard(item.id)}
                    disabled={!hafalanMode}
                    className={`group text-left rounded-xl border px-4 py-3 sm:px-5 sm:py-3.5 flex items-center justify-between gap-4 transition-colors duration-150 shadow-[0_1px_2px_rgba(15,23,42,0.03)] dark:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                      isHidden
                        ? "border-teal-300 dark:border-teal-500/40 bg-teal-50/50 dark:bg-teal-500/10"
                        : "bg-white dark:bg-[#18181B] border-slate-200/80 dark:border-[#27272A]"
                    } ${
                      hafalanMode
                        ? "cursor-pointer hover:border-teal-500 dark:hover:border-teal-400"
                        : "cursor-default"
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <span className="inline-block text-[11px] font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      {isHidden ? (
                        <div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-teal-700 bg-teal-50 border border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30 rounded-lg px-2.5 py-1">
                            <Eye className="h-3.5 w-3.5" />
                            Ketuk untuk lihat arti
                          </span>
                        </div>
                      ) : (
                        <p className="text-sm sm:text-[15px] font-semibold text-slate-900 dark:text-zinc-50 leading-snug">
                          {item.arti}
                        </p>
                      )}
                    </div>

                    <div
                      className="shrink-0 pl-3 sm:pl-4 border-l border-slate-200/80 dark:border-[#27272A] text-right"
                      dir="rtl"
                    >
                      <p className="arabic-text !text-xl sm:!text-2xl !leading-[1.85] font-bold text-slate-900 dark:text-zinc-50">
                        {item.arab}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Panel Al-Kalam (Transkrip Dialog) */}
        {effectiveTab === "kalam" && activeBab.kalam && (
          <div
            role="tabpanel"
            aria-labelledby="tab-kalam"
            className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200/80 dark:border-[#27272A] pb-3.5">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Hiwar / Percakapan
                </p>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Dialog praktis antar pembicara dalam bahasa Arab
                </p>
              </div>
              <h2
                className="arabic-text font-bold text-blue-700 dark:text-blue-300 text-right"
                dir="rtl"
              >
                {activeBab.kalam.judul_arab}
              </h2>
            </div>

            <div className="space-y-3 sm:space-y-3.5">
              {activeBab.kalam.dialog.map((line, idx) => {
                const isFirstSpeaker = idx % 2 === 0;
                return (
                  <div
                    key={`${line.pembicara}-${idx}`}
                    className={`rounded-xl border p-4 sm:p-5 space-y-2.5 transition-colors ${
                      isFirstSpeaker
                        ? "bg-slate-50/80 border-slate-200/80 border-r-2 border-r-blue-600 dark:bg-zinc-900/70 dark:border-[#27272A] dark:border-r-blue-500"
                        : "bg-white border-slate-200/80 border-r-2 border-r-teal-600 dark:bg-[#18181B] dark:border-[#27272A] dark:border-r-teal-500"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                        BARIS {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-md px-2.5 py-0.5 text-xs font-bold font-arabic ${
                          isFirstSpeaker
                            ? "bg-blue-600 text-white"
                            : "bg-teal-600 text-white"
                        }`}
                        dir="rtl"
                      >
                        {line.pembicara}
                      </span>
                    </div>
                    <p
                      className="arabic-text text-slate-900 dark:text-zinc-50 text-right"
                      dir="rtl"
                    >
                      {line.arab}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 border-t border-slate-200/80 dark:border-[#27272A] pt-2.5">
                      {line.arti}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Panel Qawa'id (Catatan Kaidah Nahwu) */}
        {effectiveTab === "qawaid" && activeBab.qawaid && (
          <div
            role="tabpanel"
            aria-labelledby="tab-qawaid"
            className="space-y-4"
          >
            <div className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200/80 dark:border-[#27272A] pb-3">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                    Tata Bahasa Arab (Qawa&apos;id)
                  </p>
                  <h2 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-50 mt-0.5">
                    {activeBab.qawaid.judul_id}
                  </h2>
                </div>
                <h3
                  className="arabic-text font-bold text-blue-700 dark:text-blue-300 text-right"
                  dir="rtl"
                >
                  {activeBab.qawaid.judul_arab}
                </h3>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 leading-relaxed">
                {activeBab.qawaid.penjelasan}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:gap-4">
              {activeBab.qawaid.aturan.map((rule, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200/80 dark:border-[#27272A] border-l-2 border-l-blue-600 dark:border-l-blue-500 bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-blue-600 text-white dark:bg-blue-500/20 dark:text-blue-300 dark:border dark:border-blue-500/30 text-xs font-bold tabular-nums">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <h4
                      className="text-sm sm:text-base font-bold text-slate-900 dark:text-zinc-50"
                      dir="auto"
                    >
                      {rule.judul}
                    </h4>
                  </div>
                  <div className="rounded-lg bg-slate-50 dark:bg-zinc-900 border border-slate-200/80 dark:border-[#27272A] p-3.5 sm:p-4">
                    <p
                      className="arabic-text text-slate-900 dark:text-zinc-50 text-right"
                      dir="rtl"
                    >
                      {rule.contoh_arab}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Panel Qira'ah (Teks Bacaan) */}
        {effectiveTab === "qiraah" && (
          <div
            role="tabpanel"
            aria-labelledby="tab-qiraah"
            className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-4 sm:p-6 lg:p-7 space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200/80 dark:border-[#27272A] pb-4">
              <div className="space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Teks Bacaan (Qira&apos;ah)
                </p>
                <h2
                  className="arabic-text font-bold text-blue-700 dark:text-blue-300 text-right sm:text-left"
                  dir="rtl"
                >
                  {activeBab.qiraah.judul_arab}
                </h2>
              </div>

              <button
                type="button"
                aria-pressed={showTranslation}
                onClick={() => setShowTranslation((prev) => !prev)}
                className={`inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 min-h-[44px] text-xs sm:text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  showTranslation
                    ? "bg-blue-600 text-white border-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:border-blue-600 dark:hover:bg-blue-500"
                    : "bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100 dark:bg-zinc-900 dark:text-zinc-100 dark:border-[#27272A] dark:hover:bg-zinc-800"
                }`}
              >
                <Languages className="h-4 w-4" />
                <span>
                  {showTranslation
                    ? "Sembunyikan Terjemahan"
                    : "Tampilkan Terjemahan"}
                </span>
              </button>
            </div>

            <div className="max-w-3xl mx-auto space-y-4">
              {activeBab.qiraah.paragraf_arab.map((paragraf, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-slate-50/75 dark:bg-zinc-900/70 border border-slate-200/80 dark:border-[#27272A] p-4 sm:p-6 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 tabular-nums">
                      Paragraf {String(idx + 1).padStart(2, "0")}
                    </span>
                  </div>
                  <p
                    className="arabic-text !leading-[2.3] text-slate-900 dark:text-zinc-50 text-right"
                    dir="rtl"
                  >
                    {paragraf}
                  </p>
                  {showTranslation && activeBab.qiraah.terjemahan[idx] && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-300 leading-relaxed border-t border-slate-200/80 dark:border-[#27272A] border-l-2 border-l-teal-500 dark:border-l-teal-400 pl-3 pt-2.5 mt-2">
                      {activeBab.qiraah.terjemahan[idx]}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Panel Tadribat */}
        {effectiveTab === "tadribat" && activeBab.tadribat && (
          <TadribatPanel sections={activeBab.tadribat} />
        )}
      </div>
    </div>
  );
}
