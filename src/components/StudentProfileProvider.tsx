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
import { GraduationCap, Sparkles, UserCheck, X } from "lucide-react";
import {
  clearStudentProfile,
  parseStudentProfile,
  readStudentProfileRaw,
  saveStudentProfile,
  STUDENT_PROFILE_EVENT,
  STUDENT_PROFILE_KEY,
  type StudentProfile,
} from "@/lib/student-profile";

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
  canDismiss,
  onSave,
  onCancel,
}: {
  initialProfile: StudentProfile | null;
  canDismiss: boolean;
  onSave: (next: StudentProfile) => void;
  onCancel: () => void;
}) {
  const [nama, setNama] = useState(initialProfile?.nama ?? "");
  const [kelas, setKelas] = useState(initialProfile?.kelas ?? "");
  const [error, setError] = useState("");

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedNama = nama.trim();
    const trimmedKelas = kelas.trim();
    if (!trimmedNama || !trimmedKelas) {
      setError("Nama Lengkap dan Kelas Bahasa Arab wajib diisi.");
      return;
    }
    onSave({ nama: trimmedNama, kelas: trimmedKelas });
  };

  return (
    <form onSubmit={handleSubmit} className="p-6 sm:p-7 space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-500/15 dark:text-emerald-400 dark:ring-emerald-500/30">
            <GraduationCap className="h-6 w-6" />
          </div>
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Al-Quds Arabic Learning &amp; CBT</span>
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
            className="inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 min-h-[48px] min-w-[48px]"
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
            : "Masukkan nama lengkap dan kelasmu terlebih dahulu agar statistik belajar dan skor CBT tercatat sesuai profilmu."}
        </p>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label
            htmlFor="onboarding-nama"
            className="block text-sm font-bold text-slate-700 dark:text-slate-200"
          >
            Nama Lengkap <span className="text-red-500">*</span>
          </label>
          <input
            id="onboarding-nama"
            type="text"
            required
            autoFocus
            autoComplete="name"
            value={nama}
            onChange={(e) => {
              setNama(e.target.value);
              if (error) setError("");
            }}
            placeholder="Contoh: Ahmad Fauzan"
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 min-h-[48px] text-sm text-slate-800 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
          />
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
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-5 min-h-[48px] text-sm font-semibold text-white dark:text-slate-950 shadow-sm transition-all duration-200"
        >
          <UserCheck className="h-4 w-4" />
          <span>{initialProfile ? "Simpan Profil" : "Mulai Belajar"}</span>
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
  const dialogRef = useRef<HTMLDialogElement>(null);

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
  const [manualOpen, setManualOpen] = useState(false);

  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const shouldShowModal =
    hydrated && !isAdminRoute && (manualOpen || profile === null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (shouldShowModal && !dialog.open) {
      dialog.showModal();
    } else if (!shouldShowModal && dialog.open) {
      dialog.close();
    }
  }, [shouldShowModal]);

  const openProfileModal = useCallback(() => {
    setManualOpen(true);
  }, []);

  const closeProfileModal = useCallback(() => {
    if (profile !== null) {
      setManualOpen(false);
    }
  }, [profile]);

  const updateProfile = useCallback((next: StudentProfile) => {
    saveStudentProfile(next);
    setManualOpen(false);
  }, []);

  const logoutProfile = useCallback(() => {
    clearStudentProfile();
    setManualOpen(false);
  }, []);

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
      {children}

      <dialog
        ref={dialogRef}
        aria-labelledby="student-onboarding-title"
        onCancel={(e) => {
          if (profile === null) {
            e.preventDefault();
          } else {
            setManualOpen(false);
          }
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current && profile !== null) {
            setManualOpen(false);
          }
        }}
        className="m-auto w-[94vw] max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-0 shadow-2xl"
      >
        {shouldShowModal && (
          <ProfileModalForm
            key={`${profile?.nama ?? "new"}-${profile?.kelas ?? "new"}`}
            initialProfile={profile}
            canDismiss={profile !== null}
            onSave={updateProfile}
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
