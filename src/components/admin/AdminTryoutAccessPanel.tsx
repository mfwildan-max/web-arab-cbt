"use client";

import { useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Lock,
  LockOpen,
  ShieldCheck,
  Trophy,
} from "lucide-react";
import {
  DEFAULT_TRYOUT_ACCESS,
  fetchTryoutAccess,
  saveTryoutAccess,
  TRYOUT_KKM_SCORE,
  TRYOUT_PACKAGES,
  type TryoutAccessMap,
  type TryoutPackageId,
} from "@/lib/tryout";

export default function AdminTryoutAccessPanel() {
  const [accessMap, setAccessMap] = useState<TryoutAccessMap>(() => ({
    ...DEFAULT_TRYOUT_ACCESS,
  }));
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<TryoutPackageId | null>(null);
  const [statusMsg, setStatusMsg] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    let active = true;
    void fetchTryoutAccess().then((data) => {
      if (!active) return;
      setAccessMap(data);
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, []);

  const handleToggle = async (pkgId: TryoutPackageId) => {
    if (savingId) return;

    const prevMap = accessMap;
    const nextValue = !prevMap[pkgId];
    const nextMap: TryoutAccessMap = {
      ...prevMap,
      [pkgId]: nextValue,
    };

    setAccessMap(nextMap);
    setSavingId(pkgId);
    setErrorMsg("");
    setStatusMsg("");

    const result = await saveTryoutAccess(nextMap);
    setSavingId(null);

    if (!result.ok) {
      setAccessMap(prevMap);
      setErrorMsg(result.error ?? "Gagal memperbarui akses Try Out.");
      return;
    }

    const pkgLabel =
      TRYOUT_PACKAGES.find((p) => p.id === pkgId)?.label ?? pkgId;
    setStatusMsg(
      `${pkgLabel} sekarang berstatus ${nextValue ? "Terbuka" : "Terkunci"}.`
    );
  };

  return (
    <section
      aria-label="Kontrol Akses Try Out"
      className="bg-white dark:bg-[#18181B] border border-slate-200/80 dark:border-[#27272A] rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:shadow-none p-4 sm:p-5 space-y-3.5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 border border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-400 dark:border-amber-500/30">
            <Trophy className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50">
              Kontrol Akses Try Out
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-zinc-400 leading-snug tabular-nums">
              Atur Try Out yang diizinkan untuk santri (berurutan dengan syarat
              selesai Bab 1–4 &amp; KKM {TRYOUT_KKM_SCORE}).
            </p>
          </div>
        </div>

        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-zinc-900 border border-slate-200/80 dark:border-[#27272A] px-2.5 py-1 text-[11px] font-semibold text-blue-700 dark:text-blue-300 tabular-nums">
          <ShieldCheck className="h-3.5 w-3.5 text-teal-600 dark:text-teal-400" />
          <span>KKM {TRYOUT_KKM_SCORE}</span>
        </span>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-lg border border-emerald-200/80 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {TRYOUT_PACKAGES.map((pkg) => {
          const isOpen = accessMap[pkg.id];
          const isBusy = savingId === pkg.id;

          return (
            <button
              key={pkg.id}
              type="button"
              role="switch"
              aria-checked={isOpen}
              disabled={loading || Boolean(savingId)}
              onClick={() => void handleToggle(pkg.id)}
              className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 min-h-[52px] text-left transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isOpen
                  ? "bg-emerald-50/70 border-emerald-200/80 text-slate-900 hover:bg-emerald-100/70 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-zinc-50 dark:hover:bg-emerald-500/25"
                  : "bg-slate-50 border-slate-200/80 text-slate-600 hover:bg-slate-100 dark:bg-zinc-900 dark:border-[#27272A] dark:text-zinc-300 dark:hover:bg-zinc-800"
              }`}
            >
              <div className="min-w-0">
                <p className="text-xs sm:text-sm font-bold truncate text-slate-900 dark:text-zinc-50">
                  {pkg.label}
                </p>
                <p
                  className={`text-[11px] font-medium ${
                    isOpen
                      ? "text-emerald-700 dark:text-emerald-300"
                      : "text-amber-700 dark:text-amber-300"
                  }`}
                >
                  {loading
                    ? "Memuat..."
                    : isOpen
                    ? "Terbuka untuk Santri"
                    : "Terkunci oleh Admin"}
                </p>
              </div>

              <span
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold shrink-0 ${
                  isOpen
                    ? "bg-emerald-600 text-white"
                    : "bg-amber-50 text-amber-700 border border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
                }`}
              >
                {isBusy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : isOpen ? (
                  <LockOpen className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>{isOpen ? "Terbuka" : "Terkunci"}</span>
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
