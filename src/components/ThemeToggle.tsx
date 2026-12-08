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
      className={`inline-flex cursor-pointer items-center justify-center gap-2.5 rounded-xl border border-slate-200/80 bg-white text-slate-900 hover:bg-slate-100/80 dark:border-[#27272A] dark:bg-[#18181B] dark:text-zinc-100 dark:hover:bg-zinc-800 shadow-xs min-h-[44px] transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
        showLabel
          ? "px-3.5 w-full justify-start text-xs sm:text-sm font-medium"
          : "min-w-[44px] px-2.5"
      } ${className}`}
    >
      {isDark ? (
        <Sun className="h-4 w-4 sm:h-[18px] sm:w-[18px] shrink-0 text-amber-400" />
      ) : (
        <Moon className="h-4 w-4 sm:h-[18px] sm:w-[18px] shrink-0 text-slate-600" />
      )}
      {showLabel && <span>{hydrated ? label : "Tema Tampilan"}</span>}
    </button>
  );
}
