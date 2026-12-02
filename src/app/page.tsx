import Link from "next/link";
import { ArrowRight, BookOpen, ClipboardCheck } from "lucide-react";
import AccountSecurityBanner from "@/components/AccountSecurityBanner";
import DashboardGreeting from "@/components/DashboardGreeting";
import DashboardStats from "@/components/DashboardStats";
import { getAllBab } from "@/lib/materi";

export default function DashboardPage() {
  const allBab = getAllBab();

  return (
    <div className="space-y-4 md:space-y-6">
      {/* Hero Banner Sambutan (Gradasi Emerald-Teal Elegan) */}
      <section className="relative overflow-hidden rounded-xl md:rounded-2xl bg-gradient-to-br from-emerald-800 via-emerald-700 to-teal-800 dark:from-emerald-950 dark:via-emerald-900 dark:to-teal-950 border border-emerald-700/60 dark:border-emerald-800/70 shadow-sm p-4 sm:p-5 lg:p-6 text-white">
        {/* Pola aksen geometris halus */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-white/10 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-10 -bottom-20 h-56 w-56 rounded-full bg-teal-300/15 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-15"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.45) 1px, transparent 0)",
            backgroundSize: "24px 24px",
          }}
        />

        <div className="relative flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-2 max-w-2xl">
            <DashboardGreeting />
            <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
              Pelajari kosakata (Mufrodat), percakapan (Al-Kalam), tata bahasa
              (Qawa&apos;id), dan bacaan (Qira&apos;ah) dalam {allBab.length}{" "}
              bab terstruktur, lalu ukur pemahamanmu dengan ujian CBT berbasis
              waktu.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-row md:flex-col lg:flex-row gap-2.5 sm:gap-3 shrink-0">
            <Link
              href="/materi"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white hover:bg-emerald-50 text-emerald-800 font-semibold px-4 sm:px-5 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm shadow-sm transition-all duration-200"
            >
              <BookOpen className="h-4 w-4" />
              <span>Buka Materi</span>
            </Link>
            <Link
              href="/cbt"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-950/40 hover:bg-emerald-950/60 text-white border border-white/25 font-semibold px-4 sm:px-5 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm backdrop-blur-sm transition-all duration-200"
            >
              <ClipboardCheck className="h-4 w-4 text-emerald-200" />
              <span>Mulai CBT</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Banner Pengamanan Akun (hanya tampil bila belum punya username/password) */}
      <AccountSecurityBanner />

      {/* 3 Kartu Ringkasan (LocalStorage) */}
      <DashboardStats totalBab={allBab.length} />

      {/* Grid 4 Kartu Bab */}
      <section className="space-y-3.5 md:space-y-4">
        <div>
          <h2 className="text-lg sm:text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100">
            Daftar Bab Pembelajaran
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            Pilih bab untuk membaca materi atau langsung mengikuti latihan CBT.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 md:gap-5">
          {allBab.map((bab) => (
            <article
              key={bab.id}
              className="group flex flex-col justify-between bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 hover:border-emerald-300 dark:hover:border-emerald-500/50 hover:shadow-md dark:hover:bg-slate-900 transition-all duration-200"
            >
              <div className="space-y-2.5 sm:space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full bg-emerald-50 border border-emerald-200/80 dark:bg-emerald-500/15 dark:border-emerald-500/30 px-2.5 py-0.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    Bab {bab.nomor}
                  </span>
                  <span className="text-xs font-medium text-slate-400 dark:text-slate-500">
                    {bab.mufrodat.length} Mufrodat
                  </span>
                </div>

                <h3
                  className="arabic-text font-bold text-slate-800 dark:text-slate-100 text-right"
                  dir="rtl"
                >
                  {bab.judul_arab}
                </h3>

                <div>
                  <h4 className="text-sm sm:text-base font-bold text-slate-800 dark:text-slate-100">
                    {bab.judul}
                  </h4>
                  <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed line-clamp-2 sm:line-clamp-3">
                    {bab.deskripsi}
                  </p>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                    Mufrodat
                  </span>
                  {bab.kalam && (
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                      Al-Kalam
                    </span>
                  )}
                  {bab.qawaid && (
                    <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                      Qawa&apos;id
                    </span>
                  )}
                  <span className="rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] sm:text-xs font-medium text-slate-600 dark:text-slate-300">
                    Qira&apos;ah
                  </span>
                </div>
              </div>

              <div className="mt-4 sm:mt-5 pt-3.5 sm:pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 sm:gap-2.5">
                <Link
                  href={`/materi/${bab.id}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-semibold px-3 sm:px-4 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm transition-all duration-200"
                >
                  <BookOpen className="h-4 w-4 shrink-0" />
                  <span>Materi</span>
                </Link>
                <Link
                  href={`/cbt?bab=${bab.id}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-50 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 border border-slate-200/80 hover:border-emerald-200 dark:bg-slate-800/80 dark:hover:bg-emerald-500/15 dark:text-slate-200 dark:hover:text-emerald-300 dark:border-slate-700 dark:hover:border-emerald-500/30 font-semibold px-3 sm:px-4 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm transition-all duration-200"
                >
                  <span>Latihan CBT</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
