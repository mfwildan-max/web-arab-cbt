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
  Menu,
  ShieldCheck,
  UserRound,
  UserRoundPen,
  X,
} from "lucide-react";
import { useStudentProfile } from "@/components/StudentProfileProvider";
import ThemeToggle from "@/components/ThemeToggle";
import { useActiveCbtSession } from "@/lib/cbt-session";
import type { StudentProfile } from "@/lib/student-profile";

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
  locked = false,
  onLockedClick,
}: {
  compact?: boolean;
  locked?: boolean;
  onLockedClick?: () => void;
}) {
  const content = (
    <>
      <div className="relative flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 text-white shadow-sm ring-1 ring-emerald-500/20">
        <span className="font-arabic text-xl font-bold leading-none" dir="rtl">
          ق
        </span>
      </div>
      <div className="min-w-0 text-left">
        <p className="truncate text-sm font-bold tracking-tight text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
          <span className="truncate">Al-Quds Arabic</span>
          {locked && (
            <Lock
              aria-hidden="true"
              className="h-3 w-3 shrink-0 text-amber-500 dark:text-amber-400"
            />
          )}
        </p>
        {!compact && (
          <p className="truncate text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
            Nurul Islam Tengaran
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
        className="flex items-center gap-2.5 sm:gap-3 min-w-0 min-h-[48px] rounded-xl opacity-85 cursor-not-allowed focus-visible:outline-2 focus-visible:outline-emerald-600"
      >
        {content}
      </button>
    );
  }

  return (
    <Link
      href="/"
      className="flex items-center gap-2.5 sm:gap-3 min-w-0 min-h-[48px] focus-visible:outline-2 focus-visible:outline-emerald-600 rounded-xl"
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
          className="relative inline-flex items-center justify-center w-10 h-10 min-w-[40px] min-h-[40px] rounded-full bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 text-xs font-bold shadow-sm ring-2 ring-emerald-500/20 transition-all duration-200"
        >
          {hasProfile ? initials : <UserRound className="h-4 w-4" />}
          {isLocked && (
            <span
              aria-hidden="true"
              className="absolute -bottom-0.5 -right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-500 text-white ring-2 ring-white dark:ring-slate-950"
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
          className="inline-flex items-center gap-2 rounded-full border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 hover:bg-slate-100 dark:hover:bg-slate-800 pl-1.5 pr-3 min-h-[48px] text-xs font-semibold text-slate-700 dark:text-slate-200 transition-all duration-200"
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-xs font-bold">
            {hasProfile ? initials : <UserRound className="h-4 w-4" />}
          </span>
          <span className="max-w-[96px] truncate">{firstName}</span>
          {isLocked ? (
            <Lock
              aria-hidden="true"
              className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0"
            />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-slate-400 shrink-0" />
          )}
        </button>
      )}

      {open && (
        <div
          role="menu"
          aria-label="Opsi Profil Siswa"
          className="absolute right-0 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md shadow-xl p-2 z-50 space-y-1.5"
        >
          <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
            <p className="truncate text-sm font-bold text-slate-800 dark:text-slate-100">
              {hasProfile ? profile.nama : "Belum ada profil"}
            </p>
            <p className="truncate text-xs text-emerald-700 dark:text-emerald-400 font-medium">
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
            className={`flex w-full items-center justify-between gap-2.5 rounded-xl px-3 min-h-[44px] text-left text-xs sm:text-sm font-semibold transition-colors ${
              isLocked
                ? "text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-70"
                : "text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <UserRoundPen className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="truncate">Ganti Nama / Kelas</span>
            </span>
            {isLocked && (
              <Lock
                aria-hidden="true"
                className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0"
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

  return (
    <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/60 p-3 space-y-2.5">
      <div className="flex items-center gap-2.5 min-w-0">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950 text-xs font-bold">
          {hasProfile ? getInitials(profile.nama) : <UserRound className="h-4 w-4" />}
        </div>
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
            {hasProfile ? profile.nama : "Belum ada profil"}
          </p>
          <p className="truncate text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
            {hasProfile ? profile.kelas : "Silakan isi profil"}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          aria-disabled={isLocked || undefined}
          onClick={isLocked ? onLockedAction : onEditProfile}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 min-h-[40px] text-xs font-semibold transition-colors ${
            isLocked
              ? "border-slate-200/80 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-70"
              : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-emerald-500/15 hover:border-emerald-300 dark:hover:border-emerald-500/30 text-slate-700 dark:text-slate-200"
          }`}
        >
          {isLocked ? (
            <Lock
              aria-hidden="true"
              className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0"
            />
          ) : (
            <UserRoundPen className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
          )}
          <span>Ganti</span>
        </button>
        <button
          type="button"
          disabled={!hasProfile && !isLocked}
          aria-disabled={isLocked || undefined}
          onClick={isLocked ? onLockedAction : onLogoutProfile}
          className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 min-h-[40px] text-xs font-semibold transition-colors ${
            isLocked
              ? "border-slate-200/80 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/60 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-70"
              : "border-red-200/80 dark:border-red-500/30 bg-red-50/80 dark:bg-red-500/15 hover:bg-red-100 dark:hover:bg-red-500/25 disabled:opacity-40 disabled:cursor-not-allowed text-red-600 dark:text-red-300"
          }`}
        >
          {isLocked ? (
            <Lock
              aria-hidden="true"
              className="h-3.5 w-3.5 text-amber-500 dark:text-amber-400 shrink-0"
            />
          ) : (
            <LogOut className="h-3.5 w-3.5 shrink-0" />
          )}
          <span>Keluar</span>
        </button>
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const drawerRef = useRef<HTMLDialogElement>(null);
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

  useEffect(() => {
    const dialog = drawerRef.current;
    if (dialog?.open) {
      dialog.close();
    }
  }, [pathname]);

  const hideToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    try {
      const el = toastRef.current as (HTMLDivElement & { hidePopover?: () => void }) | null;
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
    const el = toastRef.current as (HTMLDivElement & { showPopover?: () => void }) | null;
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

  const openDrawer = () => {
    drawerRef.current?.showModal();
  };

  const closeDrawer = () => {
    drawerRef.current?.close();
  };

  const isAdminActive = isRouteActive(pathname, "/admin");
  const isNavItemLocked = (item: NavItem) =>
    isCbtLocked && item.href !== "/cbt";

  return (
    <div className="min-h-screen w-full bg-slate-50/80 text-slate-800 dark:bg-slate-950 dark:text-slate-100 overflow-x-hidden transition-colors duration-200">
      {/* Desktop Sidebar (lg+) */}
      <aside
        aria-label="Navigasi Utama"
        className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 lg:left-0 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-r border-slate-200/80 dark:border-slate-800 z-30 transition-colors duration-200"
      >
        <div className="flex h-20 items-center px-5 border-b border-slate-100 dark:border-slate-800">
          <BrandLogo locked={isCbtLocked} onLockedClick={showCbtLockToast} />
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1.5" aria-label="Menu Utama">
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
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-4 min-h-[48px] text-sm font-semibold text-slate-400 dark:text-slate-500 bg-slate-50/60 dark:bg-slate-900/40 border border-transparent opacity-70 cursor-not-allowed transition-all duration-200"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="h-5 w-5 shrink-0 text-slate-400 dark:text-slate-500" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <Lock
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400"
                  />
                </button>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex items-center gap-3 rounded-xl px-4 min-h-[48px] text-sm font-semibold transition-all duration-200 ${
                  active
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                    : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100 border border-transparent"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-r-full bg-emerald-600 dark:bg-emerald-400"
                  />
                )}
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    active
                      ? "text-emerald-600 dark:text-emerald-400"
                      : "text-slate-400 dark:text-slate-500"
                  }`}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <SidebarProfileCard
            profile={profile}
            hydrated={hydrated}
            isLocked={isCbtLocked}
            onLockedAction={showCbtLockToast}
            onEditProfile={openProfileModal}
            onLogoutProfile={logoutProfile}
          />
          <ThemeToggle showLabel />
          {isCbtLocked ? (
            <button
              type="button"
              aria-disabled="true"
              onClick={showCbtLockToast}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-4 min-h-[48px] text-sm font-medium text-slate-400 dark:text-slate-500 opacity-70 cursor-not-allowed border border-transparent transition-all duration-200"
            >
              <span className="flex items-center gap-3">
                <ShieldCheck className="h-5 w-5 shrink-0" />
                <span>Panel Admin</span>
              </span>
              <Lock
                aria-hidden="true"
                className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400"
              />
            </button>
          ) : (
            <Link
              href="/admin"
              aria-current={isAdminActive ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-4 min-h-[48px] text-sm font-medium transition-all duration-200 ${
                isAdminActive
                  ? "bg-slate-100 text-slate-900 border border-slate-300 dark:bg-slate-800 dark:text-white dark:border-slate-700"
                  : "text-slate-500 hover:bg-slate-100 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100 border border-transparent"
              }`}
            >
              <ShieldCheck className="h-5 w-5 shrink-0" />
              <span>Panel Admin</span>
            </Link>
          )}
        </div>
      </aside>

      {/* Tablet Top Bar (md to lg) */}
      <header className="hidden md:flex lg:hidden sticky top-0 z-30 h-16 items-center justify-between gap-3 backdrop-blur-md bg-white/80 dark:bg-slate-950/80 border-b border-slate-200/80 dark:border-slate-800 px-5 transition-colors duration-200">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={openDrawer}
            aria-label="Buka menu navigasi"
            className="inline-flex shrink-0 items-center justify-center rounded-xl border border-slate-200/80 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 min-h-[48px] min-w-[48px] transition-all duration-200"
          >
            <Menu className="h-5 w-5" />
          </button>
          <BrandLogo locked={isCbtLocked} onLockedClick={showCbtLockToast} />
        </div>

        <nav className="flex items-center gap-2 shrink-0" aria-label="Menu Tablet">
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
                  className="inline-flex items-center gap-1.5 rounded-xl px-3 min-h-[48px] text-sm font-semibold text-slate-400 dark:text-slate-500 border border-transparent opacity-70 cursor-not-allowed transition-all duration-200"
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.mobileLabel}</span>
                  <Lock
                    aria-hidden="true"
                    className="h-3 w-3 shrink-0 text-amber-500 dark:text-amber-400"
                  />
                </button>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 min-h-[48px] text-sm font-semibold transition-all duration-200 ${
                  active
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                    : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/80 border border-transparent"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
          <HeaderProfileMenu
            variant="chip"
            profile={profile}
            hydrated={hydrated}
            isLocked={isCbtLocked}
            onLockedAction={showCbtLockToast}
            onEditProfile={openProfileModal}
            onLogoutProfile={logoutProfile}
          />
          <ThemeToggle />
          {isCbtLocked ? (
            <button
              type="button"
              aria-label="Panel Admin (Terkunci saat ujian CBT)"
              aria-disabled="true"
              onClick={showCbtLockToast}
              className="relative inline-flex items-center justify-center rounded-xl border min-h-[48px] min-w-[48px] bg-white/70 text-slate-400 border-slate-200/80 dark:bg-slate-900/70 dark:text-slate-500 dark:border-slate-800 opacity-75 cursor-not-allowed transition-all duration-200"
            >
              <ShieldCheck className="h-5 w-5" />
              <Lock
                aria-hidden="true"
                className="h-3 w-3 absolute bottom-1.5 right-1.5 text-amber-500 dark:text-amber-400"
              />
            </button>
          ) : (
            <Link
              href="/admin"
              aria-label="Panel Admin"
              aria-current={isAdminActive ? "page" : undefined}
              className={`inline-flex items-center justify-center rounded-xl border min-h-[48px] min-w-[48px] transition-all duration-200 ${
                isAdminActive
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                  : "bg-white/80 text-slate-600 border-slate-200/80 hover:bg-slate-100 dark:bg-slate-900/90 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800"
              }`}
            >
              <ShieldCheck className="h-5 w-5" />
            </Link>
          )}
        </nav>
      </header>

      {/* Mobile Top Header (< md) */}
      <header className="flex md:hidden sticky top-0 z-30 h-14 items-center justify-between gap-2 backdrop-blur-md bg-white/85 dark:bg-slate-950/85 border-b border-slate-200/80 dark:border-slate-800 px-3.5 transition-colors duration-200">
        <BrandLogo locked={isCbtLocked} onLockedClick={showCbtLockToast} />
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
          <ThemeToggle />
          {isCbtLocked ? (
            <button
              type="button"
              aria-label="Panel Admin (Terkunci saat ujian CBT)"
              aria-disabled="true"
              onClick={showCbtLockToast}
              className="relative inline-flex items-center justify-center rounded-xl border min-h-[48px] min-w-[48px] bg-white/70 text-slate-400 border-slate-200/80 dark:bg-slate-900/70 dark:text-slate-500 dark:border-slate-800 opacity-75 cursor-not-allowed transition-all duration-200"
            >
              <ShieldCheck className="h-5 w-5" />
              <Lock
                aria-hidden="true"
                className="h-3 w-3 absolute bottom-1.5 right-1.5 text-amber-500 dark:text-amber-400"
              />
            </button>
          ) : (
            <Link
              href="/admin"
              aria-label="Buka Panel Admin"
              aria-current={isAdminActive ? "page" : undefined}
              className={`inline-flex items-center justify-center rounded-xl border min-h-[48px] min-w-[48px] transition-all duration-200 ${
                isAdminActive
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                  : "bg-white/80 text-slate-600 border-slate-200/80 hover:bg-slate-100 dark:bg-slate-900/90 dark:text-slate-300 dark:border-slate-800 dark:hover:bg-slate-800"
              }`}
            >
              <ShieldCheck className="h-5 w-5" />
            </Link>
          )}
        </div>
      </header>

      {/* Tablet Slide Drawer using native <dialog> */}
      <dialog
        ref={drawerRef}
        aria-label="Menu Navigasi Samping"
        onClick={(e) => {
          if (e.target === drawerRef.current) {
            closeDrawer();
          }
        }}
        className="m-0 h-full max-h-full w-72 max-w-[85vw] bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-0 shadow-xl border-r border-slate-200 dark:border-slate-800"
      >
        <div className="flex h-full flex-col">
          <div className="flex items-center justify-between px-5 h-16 border-b border-slate-100 dark:border-slate-800">
            <BrandLogo
              compact
              locked={isCbtLocked}
              onLockedClick={() => {
                closeDrawer();
                showCbtLockToast();
              }}
            />
            <button
              type="button"
              onClick={closeDrawer}
              aria-label="Tutup menu"
              className="inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 min-h-[48px] min-w-[48px]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <nav className="flex-1 p-3 space-y-1.5" aria-label="Menu Drawer">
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
                    onClick={() => {
                      closeDrawer();
                      showCbtLockToast();
                    }}
                    className="flex w-full items-center justify-between gap-3 rounded-xl px-4 min-h-[48px] text-sm font-semibold text-slate-400 dark:text-slate-500 opacity-70 cursor-not-allowed border border-transparent"
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="h-5 w-5 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    <Lock
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400"
                    />
                  </button>
                );
              }

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={closeDrawer}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-4 min-h-[48px] text-sm font-semibold transition-all duration-200 ${
                    active
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800 border border-transparent"
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
            <SidebarProfileCard
              profile={profile}
              hydrated={hydrated}
              isLocked={isCbtLocked}
              onLockedAction={() => {
                closeDrawer();
                showCbtLockToast();
              }}
              onEditProfile={() => {
                closeDrawer();
                openProfileModal();
              }}
              onLogoutProfile={() => {
                closeDrawer();
                logoutProfile();
              }}
            />
            <ThemeToggle showLabel />
            {isCbtLocked ? (
              <button
                type="button"
                aria-disabled="true"
                onClick={() => {
                  closeDrawer();
                  showCbtLockToast();
                }}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-4 min-h-[48px] text-sm font-medium text-slate-400 dark:text-slate-500 opacity-70 cursor-not-allowed"
              >
                <span className="flex items-center gap-3">
                  <ShieldCheck className="h-5 w-5 shrink-0" />
                  <span>Panel Admin</span>
                </span>
                <Lock
                  aria-hidden="true"
                  className="h-3.5 w-3.5 shrink-0 text-amber-500 dark:text-amber-400"
                />
              </button>
            ) : (
              <Link
                href="/admin"
                onClick={closeDrawer}
                className="flex items-center gap-3 rounded-xl px-4 min-h-[48px] text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <ShieldCheck className="h-5 w-5 shrink-0" />
                <span>Panel Admin</span>
              </Link>
            )}
          </div>
        </div>
      </dialog>

      {/* Main Content Area */}
      <div className="lg:pl-64 min-h-screen flex flex-col">
        <main className="flex-1 w-full max-w-5xl mx-auto px-3.5 py-4 sm:px-5 sm:py-5 md:px-6 md:py-6 lg:px-8 lg:py-8 pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-8">
          {shouldRedirectToCbt ? (
            <div className="rounded-xl md:rounded-2xl border border-amber-200/80 dark:border-amber-500/30 bg-white/95 dark:bg-slate-900/90 p-5 sm:p-8 text-center space-y-2.5 shadow-sm">
              <Lock className="h-6 w-6 mx-auto text-amber-500 dark:text-amber-400" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                Ujian CBT sedang berlangsung
              </p>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                Mengarahkan kembali ke halaman CBT...
              </p>
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (< md) */}
      <nav
        aria-label="Navigasi Bawah"
        className="fixed bottom-0 inset-x-0 backdrop-blur-md bg-white/85 dark:bg-slate-950/85 border-t border-slate-200/80 dark:border-slate-800 pb-[env(safe-area-inset-bottom)] z-40 md:hidden transition-colors duration-200"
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
                  className="relative flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[54px] text-[11px] font-semibold text-slate-400 dark:text-slate-500 opacity-75 cursor-not-allowed transition-all duration-200"
                >
                  <span className="relative inline-flex items-center justify-center">
                    <Icon className="h-5 w-5 shrink-0" />
                    <Lock
                      aria-hidden="true"
                      className="h-3 w-3 -top-1 -right-2 absolute text-amber-500 dark:text-amber-400"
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
                className={`relative flex flex-col items-center justify-center gap-0.5 py-1.5 min-h-[54px] text-[11px] font-semibold transition-all duration-200 ${
                  active
                    ? "text-emerald-600 dark:text-emerald-400"
                    : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
                }`}
              >
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute top-0 inset-x-6 h-0.5 rounded-b-full bg-emerald-600 dark:bg-emerald-400"
                  />
                )}
                <Icon className="h-5 w-5 shrink-0" />
                <span>{item.mobileLabel}</span>
              </Link>
            );
          })}
        </div>
      </nav>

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
            className="fixed top-4 bottom-auto left-3 right-3 sm:left-auto sm:right-4 sm:max-w-md m-0 z-50 flex items-start gap-3 rounded-2xl border border-amber-300/90 dark:border-amber-500/40 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md px-4 py-3 shadow-xl text-slate-800 dark:text-slate-100"
          >
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 border border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
              <Lock className="h-4 w-4" />
            </div>
            <p className="flex-1 text-xs sm:text-sm font-semibold leading-snug pt-0.5">
              {CBT_LOCK_TOAST_MESSAGE}
            </p>
            <button
              type="button"
              onClick={hideToast}
              aria-label="Tutup notifikasi"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
