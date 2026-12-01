"use client";

import { UserRoundPen } from "lucide-react";
import { useStudentProfile } from "@/components/StudentProfileProvider";

export default function DashboardGreeting() {
  const { profile, hydrated, openProfileModal } = useStudentProfile();
  const hasProfile = hydrated && profile !== null;

  return (
    <div className="space-y-2 max-w-2xl">
      <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/15 backdrop-blur-sm border border-white/20 px-3 py-0.5 text-[11px] sm:text-xs font-semibold text-emerald-50">
          <span>Pondok Pesantren Nurul Islam Tengaran</span>
        </span>
        {hasProfile && (
          <button
            type="button"
            onClick={openProfileModal}
            className="inline-flex items-center gap-1.5 rounded-full bg-emerald-950/35 hover:bg-emerald-950/55 border border-white/20 px-2.5 py-0.5 text-[11px] sm:text-xs font-semibold text-emerald-100 transition-all duration-200"
          >
            <span>Kelas Bahasa Arab: {profile.kelas}</span>
            <UserRoundPen className="h-3 w-3 text-emerald-200" />
            <span>Ganti</span>
          </button>
        )}
      </div>

      <p
        className="font-arabic text-base sm:text-lg md:text-xl leading-[1.9] text-emerald-100 font-bold"
        dir="rtl"
      >
        أَهْلًا وَسَهْلًا فِي مَنَصَّةِ الْقُدْسِ لِتَعْلِيمِ اللُّغَةِ الْعَرَبِيَّةِ
      </p>

      <h1 className="text-lg sm:text-xl md:text-2xl font-bold tracking-tight text-white">
        {hasProfile
          ? `Ahlan wa Sahlan, ${profile.nama}!`
          : "Al-Quds Arabic Learning & CBT"}
      </h1>
    </div>
  );
}
