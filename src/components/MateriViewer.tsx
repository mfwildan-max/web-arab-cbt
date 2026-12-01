"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpenText,
  ClipboardCheck,
  Eye,
  EyeOff,
  Languages,
  MessageSquare,
  PenLine,
  Scale,
  Sparkles,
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
    { key: "mufrodat", label: "Mufrodat", icon: Sparkles },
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
    <div className="space-y-4 md:space-y-6">
      {/* Pemilih Bab 1-4 (Scrollable Pills di HP) */}
      <nav aria-label="Pilih Bab Materi">
        <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
          {allBab.map((bab) => {
            const isCurrent = bab.id === activeBab.id;
            return (
              <Link
                key={bab.id}
                href={`/materi/${bab.id}`}
                aria-current={isCurrent ? "page" : undefined}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3.5 min-h-[42px] sm:min-h-[46px] text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-200 ${
                  isCurrent
                    ? "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500 shadow-sm"
                    : "bg-white/95 text-slate-600 border-slate-200/80 hover:bg-slate-100 hover:text-slate-900 dark:bg-slate-900/90 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800"
                }`}
              >
                <span>Bab {bab.nomor}:</span>
                <span className="max-w-[160px] sm:max-w-[190px] truncate">
                  {bab.judul}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      {/* Header Bab Aktif */}
      <section className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 transition-all duration-200">
        <div className="flex flex-col gap-3.5 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200/80 dark:bg-emerald-500/15 dark:border-emerald-500/30 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
              Bab {activeBab.nomor}
            </span>
            <h1
              className="arabic-text font-bold text-slate-800 dark:text-slate-100 text-right"
              dir="rtl"
            >
              {activeBab.judul_arab}
            </h1>
            <h2 className="text-lg sm:text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100">
              {activeBab.judul}
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 max-w-2xl leading-relaxed">
              {activeBab.deskripsi}
            </p>
          </div>

          <Link
            href={`/cbt?bab=${activeBab.id}`}
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-semibold px-4 sm:px-5 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm shadow-sm transition-all duration-200"
          >
            <ClipboardCheck className="h-4 w-4" />
            <span>Kerjakan CBT Bab {activeBab.nomor}</span>
          </Link>
        </div>
      </section>

      {/* Sub-Tab Dinamis */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="Bagian Materi Bab"
          className="flex gap-1.5 sm:gap-2 overflow-x-auto no-scrollbar border-b border-slate-200/80 dark:border-slate-800 pb-px"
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
                className={`relative inline-flex shrink-0 items-center gap-1.5 sm:gap-2 px-3.5 sm:px-4 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm font-semibold whitespace-nowrap transition-all duration-200 rounded-t-xl ${
                  selected
                    ? "text-emerald-700 dark:text-emerald-300 bg-white/95 dark:bg-slate-900 border border-b-0 border-slate-200/80 dark:border-slate-800"
                    : "text-slate-500 hover:text-slate-800 hover:bg-slate-100/70 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800/50 border border-transparent"
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    selected
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                />
                <span>{tab.label}</span>
                {selected && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-0.5 bg-emerald-600 dark:bg-emerald-400"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Panel Mufrodat */}
        {effectiveTab === "mufrodat" && (
          <div
            role="tabpanel"
            aria-labelledby="tab-mufrodat"
            className="space-y-3.5 sm:space-y-4"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-3.5 sm:p-4">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-100">
                  Daftar Mufrodat ({activeBab.mufrodat.length} Kosakata)
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                  {hafalanMode
                    ? "Mode Hafalan aktif — ketuk kartu untuk mengintip artinya."
                    : "Aktifkan Mode Hafalan untuk melatih ingatan kosakata."}
                </p>
              </div>
              <button
                type="button"
                aria-pressed={hafalanMode}
                onClick={toggleHafalanMode}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm font-semibold transition-all duration-200 ${
                  hafalanMode
                    ? "bg-emerald-600 text-white border-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500"
                    : "bg-slate-50 text-slate-700 border-slate-200/80 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700"
                }`}
              >
                {hafalanMode ? (
                  <>
                    <Eye className="h-4 w-4" />
                    <span>Matikan Mode Hafalan</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="h-4 w-4" />
                    <span>Mode Hafalan</span>
                  </>
                )}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
              {activeBab.mufrodat.map((item) => {
                const isHidden =
                  hafalanMode && !revealedIds[String(item.id)];
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleRevealCard(item.id)}
                    disabled={!hafalanMode}
                    className={`text-left bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 flex flex-col justify-between gap-2.5 transition-all duration-200 min-h-[104px] sm:min-h-[120px] ${
                      hafalanMode
                        ? "cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-500/50 active:scale-[0.99]"
                        : "cursor-default hover:border-slate-300 dark:hover:border-slate-700"
                    }`}
                  >
                    <p
                      className="arabic-text font-bold text-slate-800 dark:text-slate-100 w-full text-right"
                      dir="rtl"
                    >
                      {item.arab}
                    </p>
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 w-full">
                      {isHidden ? (
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 rounded-lg px-2.5 py-1">
                          <Eye className="h-3.5 w-3.5" />
                          Ketuk untuk lihat arti
                        </span>
                      ) : (
                        <p className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300">
                          {item.arti}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Panel Al-Kalam */}
        {effectiveTab === "kalam" && activeBab.kalam && (
          <div
            role="tabpanel"
            aria-labelledby="tab-kalam"
            className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-5"
          >
            <div className="border-b border-slate-100 dark:border-slate-800 pb-3 sm:pb-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Hiwar / Percakapan
              </p>
              <h3
                className="arabic-text font-bold text-slate-800 dark:text-slate-100 text-right mt-1"
                dir="rtl"
              >
                {activeBab.kalam.judul_arab}
              </h3>
            </div>

            <div className="space-y-3 sm:space-y-4">
              {activeBab.kalam.dialog.map((line, idx) => {
                const isFirstSpeaker = idx % 2 === 0;
                return (
                  <div
                    key={`${line.pembicara}-${idx}`}
                    className={`flex flex-col ${
                      isFirstSpeaker ? "items-end" : "items-start"
                    }`}
                  >
                    <div
                      className={`max-w-full sm:max-w-[85%] rounded-xl md:rounded-2xl border p-3.5 sm:p-4 lg:p-5 space-y-1.5 sm:space-y-2 transition-all duration-200 ${
                        isFirstSpeaker
                          ? "bg-emerald-50/80 border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/30"
                          : "bg-slate-50 border-slate-200 dark:bg-slate-800/70 dark:border-slate-700"
                      }`}
                    >
                      <div className="flex items-center justify-end gap-2">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold font-arabic ${
                            isFirstSpeaker
                              ? "bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950"
                              : "bg-slate-700 text-white dark:bg-slate-600"
                          }`}
                          dir="rtl"
                        >
                          {line.pembicara}
                        </span>
                      </div>
                      <p
                        className="arabic-text text-slate-800 dark:text-slate-100 text-right"
                        dir="rtl"
                      >
                        {line.arab}
                      </p>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 border-t border-slate-200/70 dark:border-slate-700/70 pt-2">
                        {line.arti}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Panel Qawa'id */}
        {effectiveTab === "qawaid" && activeBab.qawaid && (
          <div
            role="tabpanel"
            aria-labelledby="tab-qawaid"
            className="space-y-3.5 sm:space-y-4"
          >
            <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 space-y-2.5 sm:space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Tata Bahasa Arab (Qawa&apos;id)
              </p>
              <h3
                className="arabic-text font-bold text-slate-800 dark:text-slate-100 text-right"
                dir="rtl"
              >
                {activeBab.qawaid.judul_arab}
              </h3>
              <h4 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
                {activeBab.qawaid.judul_id}
              </h4>
              <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {activeBab.qawaid.penjelasan}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3.5 sm:gap-4">
              {activeBab.qawaid.aturan.map((rule, idx) => (
                <div
                  key={idx}
                  className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 space-y-2.5 sm:space-y-3 transition-all duration-200"
                >
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30 text-xs font-bold">
                      {idx + 1}
                    </span>
                    <h5
                      className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-100"
                      dir="auto"
                    >
                      {rule.judul}
                    </h5>
                  </div>
                  <div className="rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/60 dark:border-slate-800 p-3.5 sm:p-4">
                    <p
                      className="arabic-text text-slate-800 dark:text-slate-100 text-right"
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

        {/* Panel Qira'ah */}
        {effectiveTab === "qiraah" && (
          <div
            role="tabpanel"
            aria-labelledby="tab-qiraah"
            className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-5"
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3.5 sm:pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                  Teks Bacaan (Qira&apos;ah)
                </p>
                <h3
                  className="arabic-text font-bold text-slate-800 dark:text-slate-100 text-right mt-1"
                  dir="rtl"
                >
                  {activeBab.qiraah.judul_arab}
                </h3>
              </div>

              <button
                type="button"
                aria-pressed={showTranslation}
                onClick={() => setShowTranslation((prev) => !prev)}
                className={`inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border px-4 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm font-semibold transition-all duration-200 ${
                  showTranslation
                    ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50 dark:bg-slate-800 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-700"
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

            <div className="space-y-3.5 sm:space-y-4">
              {activeBab.qiraah.paragraf_arab.map((paragraf, idx) => (
                <div
                  key={idx}
                  className="rounded-xl bg-slate-50/80 dark:bg-slate-950/60 border border-slate-200/60 dark:border-slate-800 p-3.5 sm:p-5 space-y-2.5 sm:space-y-3"
                >
                  <p
                    className="arabic-text text-slate-800 dark:text-slate-100 text-right"
                    dir="rtl"
                  >
                    {paragraf}
                  </p>
                  {showTranslation && activeBab.qiraah.terjemahan[idx] && (
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed border-t border-slate-200/80 dark:border-slate-800 pt-2.5 sm:pt-3">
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
