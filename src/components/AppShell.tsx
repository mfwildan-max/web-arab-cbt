"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  ChevronDown,
  ClipboardCheck,
  LayoutDashboard,
  Lock,
  LogOut,
  ShieldCheck,
  UserRound,
  UserRoundPen,
  X,
} from "lucide-react";
import { useStudentProfile } from "@/components/StudentProfileProvider";
import ThemeToggle from "@/components/ThemeToggle";
import { useActiveCbtSession } from "@/lib/cbt-session";
import type { StudentProfile } from "@/lib/student-profile";
import { getSupabaseClient } from "@/lib/supabase";

const CBT_LOCK_TOAST_MESSAGE =
  "Selesaikan & kumpulkan ujian CBT terlebih dahulu sebelum berpindah halaman";

interface NavItem {
  href: string;
  label: string;
  mobileLabel: string;
  icon: React.ComponentType<{ className?: string }>;
  matchPrefix: string;
}

const MAIN_NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Dashboard",
    mobileLabel: "Dashboard",
    icon: LayoutDashboard,
    matchPrefix: "/",
  },
  {
    href: "/materi",
    label: "Materi",
    mobileLabel: "Materi",
    icon: BookOpen,
    matchPrefix: "/materi",
  },
  {
    href: "/cbt",
    label: "Latihan CBT",
    mobileLabel: "CBT",
    icon: ClipboardCheck,
    matchPrefix: "/cbt",
  },
];

function isRouteActive(pathname: string, matchPrefix: string): boolean {
  if (matchPrefix === "/") {
    return pathname === "/";
  }
  return pathname === matchPrefix || pathname.startsWith(`${matchPrefix}/`);
}

function getInitials(nama?: string): string {
  const clean = (nama ?? "").trim();
  if (!clean) return "S";
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ""}${parts[1][0] ?? ""}`.toUpperCase();
}

function BrandLogo({
  compact = false,
  subtitleBelowLg = false,
  locked = false,
  onLockedClick,
}: {
  compact?: boolean;
  subtitleBelowLg?: boolean;
  locked?: boolean;
  onLockedClick?: () => void;
}) {
  const content = (
    <>
      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-teal-500 text-white shadow-xs">
        <span className="font-arabic text-lg font-bold leading-none" dir="rtl">
          ن
        </span>
      </div>
      <div className="min-w-0 text-left">
        <p className="truncate whitespace-nowrap text-sm font-bold tracking-tight text-slate-900 dark:text-zinc-50 flex items-center gap-1.5">
          <span className="truncate">Nurul Islam Arabic</span>
          {locked && (
            <Lock
              aria-hidden="true"
              className="h-3 w-3 shrink-0 text-amber-500"
            />
          )}
        </p>
        {!compact && (
          <p
            className={`${
              subtitleBelowLg ? "hidden lg:block" : "block"
            } truncate text-[10.5px] lg:text-[11px] font-medium text-slate-500 dark:text-zinc-400`}
          >
            Pesantren Nurul Islam Tengaran
          </p>
        )}
      </div>
    </>
  );

  if (locked) {
    return (
      <button
        type="button"
        aria-disabled="true"
        onClick={onLockedClick}
        className="flex items-center gap-2.5 min-w-0 min-h-[44px] rounded-xl opacity-85 cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      href="/"
      className="flex cursor-pointer items-center gap-2.5 min-w-0 min-h-[44px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded-xl"
    >
      {content}
    </Link>
  );
}

function HeaderProfileMenu({
  variant,
  profile,
  hydrated,
  isLocked,
  onLockedAction,
  onEditProfile,
  onLogoutProfile,
}: {
  variant: "chip" | "avatar";
  profile: StudentProfile | null;
  hydrated: boolean;
  isLocked: boolean;
  onLockedAction: () => void;
  onEditProfile: () => void;
  onLogoutProfile: () => void;
}) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const hasProfile = hydrated && profile !== null;
  const initials = hasProfile ? getInitials(profile.nama) : "?";
  const firstName = hasProfile
    ? profile.nama.trim().split(/\s+/)[0]
    : "Profil";

  return (
    <div ref={containerRef} className="relative shrink-0">
      {variant === "avatar" ? (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label="Menu Profil Siswa"
          className="relative inline-flex cursor-pointer items-center justify-center w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-blue-600 hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs font-bold shadow-xs transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {hasProfile ? initials : <UserRound className="h-4 w-4" />}
          {isLocked && (
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-white ring-2 ring-white dark:ring-[#09090B]"
            >
              <Lock className="h-2.5 w-2.5" />
            </span>
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label="Menu Profil Siswa"
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] hover:bg-slate-50 dark:hover:bg-zinc-800 pl-1.5 pr-3 min-h-[44px] text-xs font-semibold text-slate-900 dark:text-zinc-100 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white text-xs font-bold">
            {hasProfile ? initials : <UserRound className="h-4 w-4" />}
          </span>
          <span className="max-w-[96px] truncate">{firstName}</span>
          {isLocked ? (
            <Lock
              aria-hidden="true"
              className="h-3.5 w-3.5 text-amber-500 shrink-0"
            />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
          )}
        </button>
      )}

      {open && (
        <div
          role="menu"
          aria-label="Opsi Profil Siswa"
          className="absolute right-0 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-white dark:bg-[#18181B] shadow-lg p-2 z-50 space-y-1"
        >
          <div className="px-3 py-2 border-b border-slate-100 dark:border-[#27272A]">
            <p className="truncate text-sm font-bold text-slate-900 dark:text-zinc-50">
              {hasProfile ? profile.nama : "Belum ada profil"}
            </p>
            <p className="truncate text-xs text-blue-600 dark:text-blue-400 font-semibold">
              {hasProfile
                ? `Kelas Bahasa Arab: ${profile.kelas}`
                : "Silakan isi nama & kelas"}
            </p>
          </div>

          <button
            type="button"
            role="menuitem"
            aria-disabled={isLocked || undefined}
            onClick={() => {
              setOpen(false);
              if (isLocked) {
                onLockedAction();
                return;
              }
              onEditProfile();
            }}
            className={`flex w-full items-center justify-between gap-2.5 rounded-lg px-3 min-h-[44px] text-left text-xs sm:text-sm font-semibold transition-colors ${
              isLocked
                ? "text-slate-400 dark:text-zinc-500 cursor-not-allowed opacity-70"
                : "cursor-pointer text-slate-700 dark:text-zinc-200 hover:bg-slate-100 dark:hover:bg-zinc-800"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <UserRoundPen className="h-4 w-4 text-blue-600 dark:text-blue-400 shrink-0" />
              <span className="truncate">Ganti Nama / Kelas</span>
            </span>
            {isLocked && (
              <Lock
                aria-hidden="true"
                className="h-3.5 w-3.5 text-amber-500 shrink-0"
              />
            )}
          </button>

          {hasProfile && (
            <button
              type="button"
              role="menuitem"
              aria-disabled={isLocked || undefined}
              onClick={() => {
                setOpen(false);
                if (isLocked) {
                  onLockedAction();
                  return;
                }
                onLogoutProfile();
              }}
              className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 min-h-[44px] text-left text-xs sm:text-sm font-semibold transition-colors ${
                isLocked
                  ? "text-red-400/70 dark:text-red-400/60 cursor-not-allowed opacity-70"
                  : "text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-500/15"
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <LogOut className="h-4 w-4 shrink-0" />
                <span className="truncate">Keluar Sesi</span>
              </span>
              {isLocked && (
                <Lock
                  aria-hidden="true"
                  className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0"
                />
              )}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function SidebarProfileCard({
  profile,
  hydrated,
  isLocked,
  onLockedAction,
  onEditProfile,
  onLogoutProfile,
}: {
  profile: StudentProfile | null;
  hydrated: boolean;
  isLocked: boolean;
  onLockedAction: () => void;
  onEditProfile: () => void;
  onLogoutProfile: () => void;
}) {
  const hasProfile = hydrated && profile !== null;
  const initials = hasProfile ? getInitials(profile.nama) : "?";

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-[#27272A] bg-slate-50/80 dark:bg-[#09090B]/70 p-2.5 space-y-2">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-600 text-white text-xs font-bold shadow-xs">
          {hasProfile ? initials : <UserRound className="h-4 w-4" />}
          {isLocked && (
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-white ring-2 ring-white dark:ring-[#18181B]"
            >
              <Lock className="h-2.5 w-2.5" />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs sm:text-sm font-bold text-slate-900 dark:text-zinc-50 leading-tight">
            {hasProfile ? profile.nama : "Belum Login"}
          </p>
          <p className="truncate text-[11px] font-semibold text-blue-600 dark:text-blue-400">
            {hasProfile ? profile.kelas : "Isi nama & kelas"}
          </p>
        </div>
      </div>

      {hasProfile ? (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            aria-disabled={isLocked || undefined}
            onClick={() => {
              if (isLocked) {
                onLockedAction();
                return;
              }
              onEditProfile();
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 min-h-[36px] text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isLocked
                ? "border-slate-200/80 bg-slate-100 text-slate-400 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-500 cursor-not-allowed opacity-70"
                : "cursor-pointer border-slate-200/80 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#27272A] dark:bg-[#18181B] dark:text-zinc-200 dark:hover:bg-zinc-800"
            }`}
          >
            <UserRoundPen className="h-3.5 w-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
            <span>Ganti</span>
          </button>

          <button
            type="button"
            aria-disabled={isLocked || undefined}
            onClick={() => {
              if (isLocked) {
                onLockedAction();
                return;
              }
              onLogoutProfile();
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 min-h-[36px] text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 ${
              isLocked
                ? "border-slate-200/80 bg-slate-100 text-red-400/70 dark:border-[#27272A] dark:bg-zinc-900 dark:text-red-400/60 cursor-not-allowed opacity-70"
                : "cursor-pointer border-red-200/80 bg-white text-red-600 hover:bg-red-50 dark:border-red-500/25 dark:bg-[#18181B] dark:text-red-400 dark:hover:bg-red-500/15"
            }`}
          >
            <LogOut className="h-3.5 w-3.5 shrink-0" />
            <span>Keluar</span>
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={onEditProfile}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 min-h-[36px] text-xs font-semibold shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <UserRoundPen className="h-3.5 w-3.5 shrink-0" />
          <span>Masuk / Isi Profil</span>
        </button>
      )}
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const toastRef = useRef<HTMLDivElement>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [toastOpen, setToastOpen] = useState(false);

  const { profile, hydrated, openProfileModal, logoutProfile } =
    useStudentProfile();
  const activeCbtSession = useActiveCbtSession();

  const isCbtLocked = hydrated && activeCbtSession !== null;
  const isRestrictedStudentRoute =
    pathname === "/" ||
    pathname === "/materi" ||
    pathname.startsWith("/materi/");
  const shouldRedirectToCbt = isCbtLocked && isRestrictedStudentRoute;

  useEffect(() => {
    if (shouldRedirectToCbt) {
      router.replace("/cbt");
    }
  }, [shouldRedirectToCbt, router]);

  const hideToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    try {
      const el = toastRef.current as
        | (HTMLDivElement & { hidePopover?: () => void })
        | null;
      if (el && typeof el.hidePopover === "function" && el.matches(":popover-open")) {
        el.hidePopover();
      }
    } catch {
      // Abaikan jika tidak didukung
    }
    setToastOpen(false);
  }, []);

  const scheduleToastDismiss = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      hideToast();
    }, 4500);
  }, [hideToast]);

  const showCbtLockToast = useCallback(() => {
    setToastOpen(true);
    scheduleToastDismiss();
  }, [scheduleToastDismiss]);

  useEffect(() => {
    if (!toastOpen) return;
    const el = toastRef.current as
      | (HTMLDivElement & { showPopover?: () => void })
      | null;
    if (el && typeof HTMLElement !== "undefined" && "popover" in HTMLElement.prototype) {
      try {
        if (!el.matches(":popover-open") && typeof el.showPopover === "function") {
          el.showPopover();
        }
      } catch {
        // Fallback ke fixed overlay biasa
      }
    }
  }, [toastOpen]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const isAdminActive = isRouteActive(pathname, "/admin");
  const isNavItemLocked = (item: NavItem) =>
    isCbtLocked && item.href !== "/cbt";

  const [adminAuthenticated, setAdminAuthenticated] = useState(false);

  useEffect(() => {
    if (!isAdminActive) return;
    const client = getSupabaseClient();
    if (!client) return;

    let active = true;
    client.auth.getSession().then(({ data }) => {
      if (active) setAdminAuthenticated(Boolean(data.session));
    });

    const { data: listener } = client.auth.onAuthStateChange(
      (_event, nextSession) => {
        setAdminAuthenticated(Boolean(nextSession));
      }
    );

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, [isAdminActive]);

  const canToggleTheme =
    hydrated && (isAdminActive ? adminAuthenticated : profile !== null);

  return (
    <div className="min-h-screen w-full bg-[#F8FAFC] text-[#0F172A] dark:bg-[#09090B] dark:text-[#FAFAFA] overflow-x-clip transition-colors duration-200 flex flex-col">
      {/* Persistent Left Sidebar (Tablet md+ & Laptop lg+ — otomatis disembunyikan saat ujian CBT berlangsung) */}
      {!isCbtLocked && (
        <aside
          aria-label="Navigasi Utama"
          className="hidden md:flex md:flex-col md:w-60 lg:w-64 md:fixed md:inset-y-0 md:left-0 bg-white dark:bg-[#18181B] border-r border-slate-200/80 dark:border-[#27272A] z-30 transition-colors duration-200"
        >
          {/* Sidebar Brand */}
          <div className="h-16 px-4 flex items-center border-b border-slate-200/80 dark:border-[#27272A] shrink-0">
            <BrandLogo
              locked={isCbtLocked}
              onLockedClick={showCbtLockToast}
            />
          </div>

          {/* Menu Belajar Vertical */}
          <nav
            aria-label="Menu Belajar"
            className="flex-1 overflow-y-auto px-3 py-4 space-y-1"
          >
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400 dark:text-zinc-500">
              Menu Belajar
            </p>
            {MAIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(pathname, item.matchPrefix);
              const locked = isNavItemLocked(item);

              if (locked) {
                return (
                  <button
                    key={item.href}
                    type="button"
                    aria-disabled="true"
                    onClick={showCbtLockToast}
                    className="relative flex w-full items-center justify-between gap-2.5 rounded-xl px-3 min-h-[44px] text-sm font-semibold text-slate-400 dark:text-zinc-500 opacity-70 cursor-not-allowed"
                  >
                    <span className="flex items-center gap-3 min-w-0">
                      <Icon className="h-[18px] w-[18px] shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </span>
                    <Lock
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-amber-500"
                    />
                  </button>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex cursor-pointer items-center gap-3 rounded-xl px-3 min-h-[44px] text-sm font-semibold transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                    active
                      ? "bg-blue-50 text-blue-700 border border-blue-200/70 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30"
                      : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800/80 dark:hover:text-zinc-100 border border-transparent"
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-full bg-blue-600 dark:bg-blue-400"
                    />
                  )}
                  <Icon className="h-[18px] w-[18px] shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* Sidebar Footer: Profil Santri, Mode Tema & Panel Admin */}
          <div className="p-3 border-t border-slate-200/80 dark:border-[#27272A] space-y-2 shrink-0">
            <SidebarProfileCard
              profile={profile}
              hydrated={hydrated}
              isLocked={isCbtLocked}
              onLockedAction={showCbtLockToast}
              onEditProfile={openProfileModal}
              onLogoutProfile={logoutProfile}
            />
            {canToggleTheme && <ThemeToggle showLabel />}
            <Link
              href="/admin"
              aria-current={isAdminActive ? "page" : undefined}
              className={`inline-flex w-full cursor-pointer items-center gap-2.5 rounded-xl border px-3.5 min-h-[42px] text-xs sm:text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                isAdminActive
                  ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30"
                  : "bg-white text-slate-700 border-slate-200/80 hover:bg-slate-100/80 hover:text-slate-900 dark:bg-[#18181B] dark:text-zinc-200 dark:border-[#27272A] dark:hover:bg-zinc-800"
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-slate-500 dark:text-zinc-400" />
              <span>Panel Admin</span>
            </Link>
          </div>
        </aside>
      )}

      {/* Main Content Area (Full-width di samping Sidebar saat belajar; max-w-6xl terpusat hanya saat Mode Ujian CBT) */}
      <div
        className={
          isCbtLocked
            ? "flex-1 flex flex-col min-w-0"
            : "md:pl-60 lg:pl-64 flex-1 flex flex-col min-w-0"
        }
      >
        {/* Mobile Top Header (< md — tetap presisi untuk HP & disembunyikan saat ujian CBT berlangsung) */}
        {!isCbtLocked && (
          <header className="flex md:hidden sticky top-0 z-30 h-14 items-center justify-between gap-2 backdrop-blur-md bg-white/85 dark:bg-slate-950/85 border-b border-slate-200/80 dark:border-zinc-800/80 px-3.5 transition-colors duration-200">
            <BrandLogo
              compact
              locked={isCbtLocked}
              onLockedClick={showCbtLockToast}
            />
            <div className="flex items-center gap-1.5 shrink-0">
              <HeaderProfileMenu
                variant="avatar"
                profile={profile}
                hydrated={hydrated}
                isLocked={isCbtLocked}
                onLockedAction={showCbtLockToast}
                onEditProfile={openProfileModal}
                onLogoutProfile={logoutProfile}
              />
              {canToggleTheme && <ThemeToggle />}
              <Link
                href="/admin"
                aria-label="Buka Panel Admin"
                aria-current={isAdminActive ? "page" : undefined}
                className={`inline-flex cursor-pointer items-center justify-center rounded-xl border min-h-[44px] min-w-[44px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                  isAdminActive
                    ? "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30"
                    : "bg-white text-slate-600 border-slate-200/80 hover:bg-slate-100 dark:bg-[#18181B] dark:text-zinc-300 dark:border-[#27272A] dark:hover:bg-zinc-800"
                }`}
              >
                <ShieldCheck className="h-4 w-4" />
              </Link>
            </div>
          </header>
        )}

        <main
          className={
            isCbtLocked
              ? "flex-1 w-full max-w-6xl mx-auto px-3.5 sm:px-5 lg:px-8 py-4 sm:py-5 lg:py-6"
              : "flex-1 w-full px-3.5 sm:px-5 md:px-6 lg:px-8 py-4 sm:py-5 md:py-6 lg:py-7 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-10"
          }
        >
          {shouldRedirectToCbt ? (
            <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-white dark:bg-[#18181B] p-6 sm:p-8 text-center space-y-2 shadow-xs">
              <Lock className="h-6 w-6 mx-auto text-amber-500" />
              <p className="text-base font-bold tracking-tight text-slate-900 dark:text-zinc-50">
                Ujian CBT sedang berlangsung
              </p>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400">
                Mengarahkan kembali ke halaman CBT...
              </p>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (< md — otomatis disembunyikan saat ujian CBT berlangsung) */}
      {!isCbtLocked && (
        <nav
          aria-label="Navigasi Bawah"
          className="fixed bottom-0 inset-x-0 backdrop-blur-md bg-white/95 dark:bg-slate-950/95 border-t border-slate-200/80 dark:border-zinc-800 pb-[env(safe-area-inset-bottom)] z-40 md:hidden transition-colors duration-200"
        >
          <div className="grid grid-cols-3">
            {MAIN_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(pathname, item.matchPrefix);
              const locked = isNavItemLocked(item);

              if (locked) {
                return (
                  <button
                    key={item.href}
                    type="button"
                    aria-disabled="true"
                    onClick={showCbtLockToast}
                    className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[54px] text-[11px] font-semibold text-slate-400 dark:text-zinc-500 opacity-75 cursor-not-allowed"
                  >
                    <span className="relative inline-flex items-center justify-center">
                      <Icon className="h-5 w-5 shrink-0" />
                      <Lock
                        aria-hidden="true"
                        className="h-3 w-3 -top-1 -right-2 absolute text-amber-500"
                      />
                    </span>
                    <span>{item.mobileLabel}</span>
                  </button>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`relative flex cursor-pointer flex-col items-center justify-center gap-0.5 py-1.5 min-h-[54px] text-[11px] font-semibold transition-colors ${
                    active
                      ? "text-blue-600 dark:text-blue-400"
                      : "text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-zinc-100"
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute top-0 inset-x-7 h-[2px] rounded-b-full bg-blue-600 dark:bg-blue-400"
                    />
                  )}
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.mobileLabel}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}

      {/* Toast Pemberitahuan Navigasi Terkunci */}
      <div role="region" aria-label="Notifikasi" aria-live="assertive">
        {toastOpen && (
          <div
            ref={toastRef}
            {...({ popover: "manual" } as Record<string, string>)}
            onMouseEnter={() => {
              if (toastTimerRef.current !== null) {
                window.clearTimeout(toastTimerRef.current);
                toastTimerRef.current = null;
              }
            }}
            onMouseLeave={scheduleToastDismiss}
            onFocus={() => {
              if (toastTimerRef.current !== null) {
                window.clearTimeout(toastTimerRef.current);
                toastTimerRef.current = null;
              }
            }}
            onBlur={scheduleToastDismiss}
            className="fixed top-4 bottom-auto left-3 right-3 sm:left-auto sm:right-4 sm:max-w-md m-0 z-50 flex items-start gap-3 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-white/95 dark:bg-[#18181B]/95 backdrop-blur-md px-4 py-3 shadow-xl text-slate-900 dark:text-zinc-50"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
              <Lock className="h-4 w-4" />
            </div>
            <p className="flex-1 text-xs sm:text-sm font-semibold leading-snug pt-0.5">
              {CBT_LOCK_TOAST_MESSAGE}
            </p>
            <button
              type="button"
              onClick={hideToast}
              aria-label="Tutup notifikasi"
              className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
