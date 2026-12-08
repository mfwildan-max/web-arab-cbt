"use client";

import { UserRoundPen } from "lucide-react";
import { useStudentProfile } from "@/components/StudentProfileProvider";

export default function DashboardGreeting() {
  const { profile, hydrated, openProfileModal } = useStudentProfile();
  const hasProfile = hydrated && profile !== null;

  return (
    <div className="space-y-2 max-w-2xl">
      <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-zinc-50">
        {hasProfile
          ? `Ahlan wa Sahlan, ${profile.nama}`
          : "Nurul Islam Arabic Learning & CBT"}
      </h1>

      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 dark:bg-blue-500/15 border border-blue-200/80 dark:border-blue-500/30 px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-blue-700 dark:text-blue-300">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rounded-full bg-teal-500 dark:bg-teal-400"
          />
          Pesantren Nurul Islam Tengaran
        </span>
        {hasProfile && (
          <button
            type="button"
            onClick={openProfileModal}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 hover:bg-slate-100 dark:border-zinc-700 dark:bg-zinc-800/80 dark:hover:bg-zinc-800 px-2.5 py-0.5 text-[11px] font-medium text-slate-600 dark:text-zinc-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <span className="tabular-nums font-medium">{profile.kelas}</span>
            <UserRoundPen className="h-3 w-3 text-blue-600 dark:text-blue-400" />
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              Ganti
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
