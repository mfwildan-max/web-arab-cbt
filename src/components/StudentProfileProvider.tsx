"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { usePathname } from "next/navigation";
import { GraduationCap, Loader2, Sparkles, UserCheck, X } from "lucide-react";
import { logStudentActivity } from "@/lib/student-activity";
import {
  clearStudentProfile,
  isStudentProfileRemembered,
  parseStudentProfile,
  readStudentProfileRaw,
  saveStudentProfile,
  STUDENT_PROFILE_EVENT,
  STUDENT_PROFILE_KEY,
  type StudentProfile,
} from "@/lib/student-profile";
import { useActiveCbtSession } from "@/lib/cbt-session";

interface StudentProfileContextValue {
  profile: StudentProfile | null;
  hydrated: boolean;
  openProfileModal: () => void;
  closeProfileModal: () => void;
  updateProfile: (next: StudentProfile) => void;
  logoutProfile: () => void;
}

const StudentProfileContext = createContext<StudentProfileContextValue | null>(
  null
);

function subscribeProfile(callback: () => void) {
  const onCustom = () => callback();
  const onStorage = (e: StorageEvent) => {
    if (e.key === STUDENT_PROFILE_KEY) callback();
  };
  window.addEventListener(STUDENT_PROFILE_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(STUDENT_PROFILE_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}

const emptySubscribe = () => () => {};

function ProfileModalForm({
  initialProfile,
  initialRememberMe = true,
  canDismiss,
  onSave,
  onCancel,
}: {
  initialProfile: StudentProfile | null;
  initialRememberMe?: boolean;
  canDismiss: boolean;
  onSave: (
    next: StudentProfile,
    isInitialOnboarding: boolean,
    rememberMe: boolean
  ) => void;
  onCancel: () => void;
}) {
  const [nama, setNama] = useState(initialProfile?.nama ?? "");
  const [kelas, setKelas] = useState(initialProfile?.kelas ?? "");
  const [rememberMe, setRememberMe] = useState(initialRememberMe);
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNama = nama.trim();
    const trimmedKelas = kelas.trim();
    if (!trimmedNama || !trimmedKelas) {
      setError("Nama Lengkap dan Kelas Bahasa Arab wajib diisi.");
      return;
    }
    onSave(
      { nama: trimmedNama, kelas: trimmedKelas },
      initialProfile === null,
      rememberMe
    );
  };

  return (
    <form onSubmit={handleSubmit} className="p-5 sm:p-7 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/30">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">Al-Quds Arabic Learning &amp; CBT</span>
            </div>
            <h2
              id="student-onboarding-title"
              className="text-lg sm:text-xl font-bold text-slate-800 dark:text-slate-100"
            >
              {initialProfile
                ? "Ubah Profil Siswa"
                : "Ahlan wa Sahlan, Santri!"}
            </h2>
          </div>
        </div>

        {canDismiss && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Tutup modal profil"
            className="inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 min-h-[48px] min-w-[48px] shrink-0"
          >
            <X className="h-5 w-5" />
          </button>
        )}
      </div>

      <div className="rounded-xl bg-emerald-50/70 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 px-4 py-3 space-y-1">
        <p
          className="arabic-text text-emerald-800 dark:text-emerald-300 font-bold text-right"
          dir="rtl"
        >
          أَهْلًا وَسَهْلًا وَمَرْحَبًا بِكُمْ فِي مَعْهَدِ نُورِ الْإِسْلَامِ
        </p>
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
          {initialProfile
            ? "Perbarui identitas siswa aktif untuk sesi belajar dan pencatatan skor CBT."
            : "Wajib mengisi nama lengkap dan kelas Bahasa Arab terlebih dahulu sebelum mengakses materi dan ujian CBT."}
        </p>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="onboarding-nama"
            className="block text-sm font-bold text-slate-700 dark:text-slate-200"
          >
            Nama Lengkap (Tulis Nama Asli){" "}
            <span className="text-red-500">*</span>
          </label>
          <input
            id="onboarding-nama"
            type="text"
            required
            autoFocus
            autoComplete="name"
            aria-describedby="onboarding-nama-hint"
            value={nama}
            onChange={(e) => {
              setNama(e.target.value);
              if (error) setError("");
            }}
            placeholder="Contoh: Ahmad Fauzan"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 min-h-[48px] text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
          <p
            id="onboarding-nama-hint"
            className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-relaxed"
          >
            Gunakan nama lengkap asli kamu (bukan nama panggilan/samaran) agar
            skor CBT tercatat sesuai daftar hadir.
          </p>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="onboarding-kelas"
            className="block text-sm font-bold text-slate-700 dark:text-slate-200"
          >
            Kelas Bahasa Arab <span className="text-red-500">*</span>
          </label>
          <input
            id="onboarding-kelas"
            type="text"
            required
            value={kelas}
            onChange={(e) => {
              setKelas(e.target.value);
              if (error) setError("");
            }}
            placeholder="Contoh: Dasar 1-A / Dasar 1-H"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 min-h-[48px] text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
        </div>

        <label
          htmlFor="onboarding-remember"
          className="flex items-start gap-3 rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/80 dark:bg-slate-950/60 px-3.5 py-3 min-h-[48px] cursor-pointer hover:border-emerald-300 dark:hover:border-emerald-500/40 transition-colors"
        >
          <input
            id="onboarding-remember"
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 rounded accent-emerald-600 dark:accent-emerald-500 cursor-pointer focus-visible:outline-2 focus-visible:outline-emerald-600 focus-visible:outline-offset-2"
          />
          <span className="min-w-0 space-y-0.5">
            <span className="block text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100">
              Ingat saya di perangkat ini
            </span>
            <span className="block text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Akun tetap masuk di perangkat ini kecuali kamu klik Keluar /
              Ganti Akun.
            </span>
          </span>
        </label>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-xl bg-red-50 border border-red-200 dark:bg-red-500/15 dark:border-red-500/30 px-4 py-2.5 text-xs sm:text-sm font-medium text-red-700 dark:text-red-300"
        >
          {error}
        </p>
      )}

      <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5 pt-2">
        {canDismiss && (
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 min-h-[48px] text-sm font-semibold text-slate-700 dark:text-slate-200 transition-all duration-200"
          >
            Batal
          </button>
        )}
        <button
          type="submit"
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-5 min-h-[48px] text-sm font-semibold text-white dark:text-slate-950 shadow-sm transition-all duration-200"
        >
          <UserCheck className="h-4 w-4" />
          <span>
            {initialProfile ? "Simpan Profil" : "Simpan & Mulai Belajar"}
          </span>
        </button>
      </div>
    </form>
  );
}

export function StudentProfileProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const editDialogRef = useRef<HTMLDialogElement>(null);

  const rawProfile = useSyncExternalStore(
    subscribeProfile,
    readStudentProfileRaw,
    () => ""
  );
  const hydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  const profile = useMemo(() => parseStudentProfile(rawProfile), [rawProfile]);
  const activeCbtSession = useActiveCbtSession();
  const isCbtLocked = hydrated && activeCbtSession !== null;
  const [manualOpen, setManualOpen] = useState(false);

  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isWaitingHydration = !isAdminRoute && !hydrated;
  const isMandatoryGateActive = !isAdminRoute && hydrated && profile === null;
  const isEditDialogOpen =
    hydrated && !isAdminRoute && !isCbtLocked && manualOpen && profile !== null;

  useEffect(() => {
    const dialog = editDialogRef.current;
    if (!dialog) return;
    if (isEditDialogOpen && !dialog.open) {
      dialog.showModal();
    } else if (!isEditDialogOpen && dialog.open) {
      dialog.close();
    }
  }, [isEditDialogOpen]);

  const openProfileModal = useCallback(() => {
    if (isCbtLocked) return;
    setManualOpen(true);
  }, [isCbtLocked]);

  const closeProfileModal = useCallback(() => {
    if (profile !== null) {
      setManualOpen(false);
    }
  }, [profile]);

  const handleSaveProfile = useCallback(
    (
      next: StudentProfile,
      isInitialOnboarding: boolean,
      rememberMe: boolean
    ) => {
      saveStudentProfile(next, rememberMe);
      setManualOpen(false);
      if (isInitialOnboarding) {
        void logStudentActivity({
          nama_siswa: next.nama,
          kelas: next.kelas,
          aktivitas: "Masuk Platform",
          bab_terakhir: "-",
        });
      }
    },
    []
  );

  const updateProfile = useCallback((next: StudentProfile) => {
    saveStudentProfile(next, isStudentProfileRemembered());
    setManualOpen(false);
  }, []);

  const logoutProfile = useCallback(() => {
    if (isCbtLocked) return;
    clearStudentProfile();
    setManualOpen(false);
  }, [isCbtLocked]);

  return (
    <StudentProfileContext.Provider
      value={{
        profile,
        hydrated,
        openProfileModal,
        closeProfileModal,
        updateProfile,
        logoutProfile,
      }}
    >
      {/* Blokir total konten halaman siswa sampai profil tersedia */}
      {isWaitingHydration ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-4">
          <div className="flex items-center gap-2.5 text-sm font-medium text-slate-600 dark:text-slate-300">
            <Loader2 className="h-5 w-5 animate-spin text-emerald-600 dark:text-emerald-400" />
            <span>Memuat platform belajar...</span>
          </div>
        </div>
      ) : isMandatoryGateActive ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-onboarding-title"
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/75 dark:bg-slate-950/90 backdrop-blur-md p-4 sm:p-6 flex items-center justify-center"
        >
          <div className="w-full max-w-md my-auto rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 shadow-2xl">
            <ProfileModalForm
              key="mandatory-onboarding"
              initialProfile={null}
              canDismiss={false}
              onSave={handleSaveProfile}
              onCancel={closeProfileModal}
            />
          </div>
        </div>
      ) : (
        children
      )}

      {/* Modal Ganti Nama / Kelas (hanya ketika siswa sudah punya profil) */}
      <dialog
        ref={editDialogRef}
        aria-labelledby="student-onboarding-title"
        onCancel={() => setManualOpen(false)}
        onClick={(e) => {
          if (e.target === editDialogRef.current) {
            setManualOpen(false);
          }
        }}
        className="m-auto w-[94vw] max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-0 shadow-2xl"
      >
        {isEditDialogOpen && profile && (
          <ProfileModalForm
            key={`${profile.nama}-${profile.kelas}`}
            initialProfile={profile}
            initialRememberMe={isStudentProfileRemembered()}
            canDismiss
            onSave={handleSaveProfile}
            onCancel={closeProfileModal}
          />
        )}
      </dialog>
    </StudentProfileContext.Provider>
  );
}

export function useStudentProfile(): StudentProfileContextValue {
  const ctx = useContext(StudentProfileContext);
  if (!ctx) {
    throw new Error(
      "useStudentProfile harus digunakan di dalam StudentProfileProvider."
    );
  }
  return ctx;
}
