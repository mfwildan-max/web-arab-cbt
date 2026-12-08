import Link from "next/link";
import { ArrowRight, BookOpen, ClipboardCheck } from "lucide-react";
import AccountSecurityBanner from "@/components/AccountSecurityBanner";
import DashboardGreeting from "@/components/DashboardGreeting";
import DashboardStats from "@/components/DashboardStats";
import { getAllBab } from "@/lib/materi";

export default function DashboardPage() {
  const allBab = getAllBab();

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Hero Akademik Modern EdTech */}
      <section className="overflow-hidden rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none">
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-teal-500"
        />
        <div className="p-4 sm:p-6 space-y-5">
          {/* Lafadz Arab Sambutan Utama di Bagian Atas Kartu */}
          <div
            className="rounded-xl border border-blue-200/70 dark:border-blue-500/25 bg-blue-50/70 dark:bg-blue-500/10 px-4 py-3 sm:px-6 sm:py-4 text-center"
            dir="rtl"
          >
            <p className="arabic-text !text-xl sm:!text-2xl md:!text-[26px] !leading-relaxed font-bold text-blue-700 dark:text-blue-300">
              أَهْلًا وَسَهْلًا فِي مَنَصَّةِ نُورِ الْإِسْلَامِ لِتَعْلِيمِ اللُّغَةِ الْعَرَبِيَّةِ
            </p>
          </div>

          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-2.5 max-w-2xl">
              <DashboardGreeting />
              <p className="text-xs sm:text-sm text-slate-600 dark:text-zinc-400 leading-relaxed">
                Pelajari kosakata (Mufrodat), percakapan (Al-Kalam), tata bahasa
                (Qawa&apos;id), dan bacaan (Qira&apos;ah) dalam {allBab.length}{" "}
                bab terstruktur, lalu ukur pemahamanmu dengan ujian CBT berbasis
                waktu.
              </p>
            </div>

            <div className="grid grid-cols-2 sm:flex sm:flex-row gap-2.5 w-full lg:w-auto shrink-0">
              <Link
                href="/materi"
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold px-4 sm:px-5 min-h-[44px] text-xs sm:text-sm shadow-xs transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#18181B]"
              >
                <BookOpen className="h-4 w-4 shrink-0" />
                <span>Lanjut Belajar</span>
              </Link>
              <Link
                href="/cbt"
                className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white hover:bg-slate-50 dark:bg-zinc-900 dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-100 font-semibold px-4 sm:px-5 min-h-[44px] text-xs sm:text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#18181B]"
              >
                <ClipboardCheck className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                <span>Mulai CBT</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Banner Pengamanan Akun (hanya tampil bila belum punya username/password) */}
      <AccountSecurityBanner />

      {/* Statistik Ringkas & Riwayat */}
      <DashboardStats totalBab={allBab.length} />

      {/* Daftar Modul Kurikulum (Bab 1–4 bergaya LMS Modern) */}
      <section className="space-y-3.5 md:space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-slate-200/80 dark:border-[#27272A] pb-3">
          <div className="space-y-0.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">
              Silabus Kurikulum Bahasa Arab
            </p>
            <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Daftar Bab Pembelajaran
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
            Pilih bab untuk mempelajari materi ajar atau mengerjakan evaluasi
            CBT.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {allBab.map((bab) => (
            <article
              key={bab.id}
              className="group flex flex-col justify-between rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none hover:border-blue-300 dark:hover:border-blue-500/50 transition-colors duration-150 overflow-hidden"
            >
              <div className="p-4 sm:p-5 space-y-3.5">
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-[#27272A] pb-3">
                  <div className="inline-flex items-center gap-2">
                    <span className="inline-flex items-center rounded-md bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-blue-700 dark:text-blue-300 tabular-nums">
                      BAB {String(bab.nomor).padStart(2, "0")}
                    </span>
                    <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                      {bab.mufrodat.length} Mufrodat
                    </span>
                  </div>
                  <span
                    className="font-arabic text-base sm:text-lg font-bold text-slate-900 dark:text-blue-300"
                    dir="rtl"
                  >
                    {bab.judul_arab}
                  </span>
                </div>

                <div>
                  <h3 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
                    {bab.judul}
                  </h3>
                  <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-zinc-400 leading-relaxed line-clamp-2 sm:line-clamp-3">
                    {bab.deskripsi}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  <span className="rounded-md bg-slate-100/80 dark:bg-zinc-800/80 border border-slate-200/70 dark:border-zinc-700/70 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                    Mufrodat
                  </span>
                  {bab.kalam && (
                    <span className="rounded-md bg-slate-100/80 dark:bg-zinc-800/80 border border-slate-200/70 dark:border-zinc-700/70 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                      Al-Kalam
                    </span>
                  )}
                  {bab.qawaid && (
                    <span className="rounded-md bg-slate-100/80 dark:bg-zinc-800/80 border border-slate-200/70 dark:border-zinc-700/70 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                      Qawa&apos;id
                    </span>
                  )}
                  <span className="rounded-md bg-slate-100/80 dark:bg-zinc-800/80 border border-slate-200/70 dark:border-zinc-700/70 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                    Qira&apos;ah
                  </span>
                  {(bab.tadribat?.length ?? 0) > 0 && (
                    <span className="rounded-md bg-slate-100/80 dark:bg-zinc-800/80 border border-slate-200/70 dark:border-zinc-700/70 px-2 py-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300">
                      Tadribat
                    </span>
                  )}
                </div>
              </div>

              <div className="px-4 py-3 sm:px-5 bg-slate-50/70 dark:bg-zinc-900/50 border-t border-slate-200/80 dark:border-[#27272A] grid grid-cols-2 gap-2.5">
                <Link
                  href={`/materi/${bab.id}`}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white font-semibold px-3 min-h-[42px] text-xs sm:text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <BookOpen className="h-4 w-4 shrink-0" />
                  <span>Materi</span>
                </Link>
                <Link
                  href={`/cbt?bab=${bab.id}`}
                  className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-slate-200 dark:border-[#27272A] bg-white hover:bg-slate-100 dark:bg-[#18181B] dark:hover:bg-zinc-800 text-slate-800 dark:text-zinc-100 font-semibold px-3 min-h-[42px] text-xs sm:text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <span>Latihan CBT</span>
                  <ArrowRight className="h-4 w-4 shrink-0 text-teal-600 dark:text-teal-400" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
