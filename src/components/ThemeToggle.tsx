"use client";

import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/ThemeProvider";

interface ThemeToggleProps {
  showLabel?: boolean;
  className?: string;
}

const emptySubscribe = () => () => {};

export default function ThemeToggle({
  showLabel = false,
  className = "",
}: ThemeToggleProps) {
  const { theme, toggleTheme } = useTheme();
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const isDark = hydrated && theme === "dark";
  const label = isDark ? "Mode Terang" : "Mode Gelap";

  return (
    <button
      type="button"
      onClick={toggleTheme}
      aria-label={isDark ? "Ubah ke Mode Terang" : "Ubah ke Mode Gelap"}
      title={isDark ? "Ubah ke Mode Terang" : "Ubah ke Mode Gelap"}
      className={`inline-flex items-center justify-center gap-2.5 rounded-xl border border-slate-200/80 bg-white/80 text-slate-700 hover:bg-slate-100 hover:text-slate-900 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-200 dark:hover:bg-slate-800 dark:hover:text-white min-h-[48px] transition-all duration-200 ${
        showLabel ? "px-4 w-full justify-start text-sm font-medium" : "min-w-[48px] px-3"
      } ${className}`}
    >
      {isDark ? (
        <Sun className="h-5 w-5 shrink-0 text-amber-400" />
      ) : (
        <Moon className="h-5 w-5 shrink-0 text-slate-600" />
      )}
      {showLabel && <span>{hydrated ? label : "Tema Tampilan"}</span>}
    </button>
  );
}
