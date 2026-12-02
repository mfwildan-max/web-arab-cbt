"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  LayoutGrid,
  Loader2,
  Lock,
  RotateCcw,
  Trophy,
  UserRound,
  UserRoundPen,
  X,
  XCircle,
} from "lucide-react";
import MaharahBadge from "@/components/MaharahBadge";
import QuestionStimulusBox from "@/components/QuestionStimulusBox";
import { useStudentProfile } from "@/components/StudentProfileProvider";
import ThemeToggle from "@/components/ThemeToggle";
import { containsArabic, formatDurationMMSS } from "@/lib/arabic";
import { deduplicateQuestions } from "@/lib/cbt-question";
import {
  CBT_ALL_MAHARAH_QUOTA,
  CBT_SESSION_QUOTA,
  selectAndShuffleSessionQuestions,
} from "@/lib/cbt-shuffle";
import {
  clearActiveCbtSession,
  computeRemainingSeconds,
  readActiveCbtSession,
  saveActiveCbtSession,
  updateActiveCbtSessionProgress,
} from "@/lib/cbt-session";
import {
  appendCBTHistory,
  filterHistoryForStudent,
  getMaharahProgressForBab,
  getTryoutPackageStatuses,
  getTryoutUnlockStatus,
  syncStudentCbtHistory,
  useCBTHistory,
} from "@/lib/history";
import { MAHARAH_OPTIONS } from "@/lib/maharah";
import {
  getAllBab,
  getBabDurationMinutes,
  getFallbackQuestions,
} from "@/lib/materi";
import {
  DEFAULT_TRYOUT_ACCESS,
  fetchTryoutAccess,
  getBabOrTryoutTitle,
  isTryoutBabId,
  TRYOUT_KKM_SCORE,
  TRYOUT_PACKAGES,
  type TryoutAccessMap,
} from "@/lib/tryout";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  CBTQuestion,
  JawabanOption,
  MaharahType,
} from "@/types/materi";

type CbtPhase = "setup" | "exam" | "result";
type MaharahFilter = "semua" | MaharahType;

const OPTION_KEYS: JawabanOption[] = ["A", "B", "C", "D"];

function getOptionValue(q: CBTQuestion, key: JawabanOption): string {
  switch (key) {
    case "A":
      return q.opsi_a;
    case "B":
      return q.opsi_b;
    case "C":
      return q.opsi_c;
    case "D":
      return q.opsi_d;
  }
}

export default function CbtRunner() {
  const searchParams = useSearchParams();
  const { profile, hydrated, openProfileModal } = useStudentProfile();
  const allBab = useMemo(() => getAllBab(), []);
  const initialBabParam = searchParams.get("bab");
  const initialBabId =
    initialBabParam &&
    (allBab.some((b) => b.id === initialBabParam) ||
      isTryoutBabId(initialBabParam))
      ? initialBabParam
      : allBab[0]?.id ?? "bab-1";

  // Setup state
  const [phase, setPhase] = useState<CbtPhase>("setup");
  const [manualBabId, setManualBabId] = useState<string | null>(null);
  const selectedBabId = manualBabId ?? initialBabId;
  const [maharahFilter, setMaharahFilter] = useState<MaharahFilter>("semua");
  const [formError, setFormError] = useState("");

  const allHistory = useCBTHistory();
  const studentHistory = useMemo(
    () => (hydrated ? filterHistoryForStudent(allHistory, profile) : []),
    [allHistory, hydrated, profile]
  );
  const maharahProgress = useMemo(
    () => getMaharahProgressForBab(studentHistory, selectedBabId),
    [studentHistory, selectedBabId]
  );
  const tryoutUnlock = useMemo(
    () => getTryoutUnlockStatus(studentHistory, allBab),
    [studentHistory, allBab]
  );
  const [tryoutAccess, setTryoutAccess] = useState<TryoutAccessMap>(() => ({
    ...DEFAULT_TRYOUT_ACCESS,
  }));
  const tryoutPackageStatuses = useMemo(
    () => getTryoutPackageStatuses(studentHistory, allBab, tryoutAccess),
    [studentHistory, allBab, tryoutAccess]
  );
  const isSelectedTryout = isTryoutBabId(selectedBabId);
  const selectedTryoutStatus = isSelectedTryout
    ? tryoutPackageStatuses[selectedBabId]
    : null;
  const isLockedSelection =
    isSelectedTryout &&
    selectedTryoutStatus !== null &&
    !selectedTryoutStatus.unlocked;
  const effectiveMaharahFilter: MaharahFilter = isSelectedTryout
    ? "semua"
    : maharahFilter;

  // Questions state
  const [babQuestions, setBabQuestions] = useState<CBTQuestion[]>(() =>
    deduplicateQuestions(getFallbackQuestions(initialBabId))
  );
  const [questionSource, setQuestionSource] = useState<"supabase" | "lokal">(
    "lokal"
  );
  const [loadingQuestions, setLoadingQuestions] = useState(false);

  // Exam state
  const [sessionRestored, setSessionRestored] = useState(false);
  const [examQuestions, setExamQuestions] = useState<CBTQuestion[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, JawabanOption>>({});
  const [totalDurationSeconds, setTotalDurationSeconds] = useState(900);
  const [examEndTime, setExamEndTime] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(900);

  // Result state
  const [finalScore, setFinalScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [saveMessage, setSaveMessage] = useState<string>("");
  const [saveError, setSaveError] = useState<string>("");
  const [cachedAudioUrls, setCachedAudioUrls] = useState<
    Record<string, string>
  >({});

  const mobileNavDialogRef = useRef<HTMLDialogElement>(null);
  const confirmDialogRef = useRef<HTMLDialogElement>(null);
  const submittedRef = useRef(false);
  const resumedSessionRef = useRef(false);
  const audioObjectUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      for (const url of audioObjectUrlsRef.current) {
        URL.revokeObjectURL(url);
      }
      audioObjectUrlsRef.current = [];
    };
  }, []);

  const handleCacheAudioUrl = useCallback(
    (questionId: string, objectUrl: string) => {
      audioObjectUrlsRef.current.push(objectUrl);
      setCachedAudioUrls((prev) => ({ ...prev, [questionId]: objectUrl }));
    },
    []
  );

  // Fetch pengaturan buka/kunci Try Out dari app_settings Supabase
  useEffect(() => {
    let active = true;
    void fetchTryoutAccess().then((access) => {
      if (active) setTryoutAccess(access);
    });
    return () => {
      active = false;
    };
  }, []);

  // Fetch questions for selected Bab (Supabase first, fallback to materi.json if empty)
  useEffect(() => {
    let active = true;

    async function loadBabQuestions() {
      const client = getSupabaseClient();
      await Promise.resolve();
      if (!active) return;

      if (client) {
        setLoadingQuestions(true);
        try {
          const { data, error } = await client
            .from("cbt_questions")
            .select("*")
            .eq("bab_id", selectedBabId)
            .order("created_at", { ascending: true });

          if (!active) return;

          if (!error && Array.isArray(data) && data.length > 0) {
            setBabQuestions(deduplicateQuestions(data as CBTQuestion[]));
            setQuestionSource("supabase");
            setLoadingQuestions(false);
            return;
          }
        } catch {
          // Fall through to local fallback
        }
      }

      if (!active) return;
      setBabQuestions(deduplicateQuestions(getFallbackQuestions(selectedBabId)));
      setQuestionSource("lokal");
      setLoadingQuestions(false);
    }

    void loadBabQuestions();
    return () => {
      active = false;
    };
  }, [selectedBabId]);

  const filteredQuestions = useMemo(() => {
    if (effectiveMaharahFilter === "semua") return babQuestions;
    return babQuestions.filter((q) => q.maharah === effectiveMaharahFilter);
  }, [babQuestions, effectiveMaharahFilter]);

  const sessionQuota =
    effectiveMaharahFilter === "semua"
      ? CBT_ALL_MAHARAH_QUOTA
      : CBT_SESSION_QUOTA;
  const sessionQuestionCount = Math.min(sessionQuota, filteredQuestions.length);

  const estimatedMinutes = useMemo(() => {
    if (sessionQuestionCount <= 0) return 0;
    if (effectiveMaharahFilter === "semua") {
      return Math.max(15, sessionQuestionCount);
    }
    return getBabDurationMinutes(selectedBabId, sessionQuestionCount);
  }, [effectiveMaharahFilter, selectedBabId, sessionQuestionCount]);

  const activeBab = useMemo(
    () => allBab.find((b) => b.id === selectedBabId),
    [allBab, selectedBabId]
  );
  const selectedPackageTitle = useMemo(
    () => getBabOrTryoutTitle(selectedBabId, allBab),
    [selectedBabId, allBab]
  );

  const activeNama = profile?.nama.trim() || "Santri";
  const activeKelas = profile?.kelas.trim() || "-";

  const finishExam = useCallback(async () => {
    if (submittedRef.current) return;
    submittedRef.current = true;

    confirmDialogRef.current?.close();
    mobileNavDialogRef.current?.close();

    const total = examQuestions.length;
    let correct = 0;
    const jawabanDetail = examQuestions.map((q) => {
      const jawabanSiswa = answers[q.id] ?? null;
      const benar = jawabanSiswa === q.jawaban_benar;
      if (benar) {
        correct += 1;
      }
      return {
        question_id: q.id,
        maharah: q.maharah,
        jawaban_siswa: jawabanSiswa,
        jawaban_benar: q.jawaban_benar,
        benar,
      };
    });
    const score = total > 0 ? Math.round((correct / total) * 100) : 0;
    const actualLeft =
      examEndTime !== null ? computeRemainingSeconds(examEndTime) : secondsLeft;
    const usedSeconds = Math.min(
      totalDurationSeconds,
      Math.max(1, totalDurationSeconds - actualLeft)
    );
    const babJudul = selectedPackageTitle;

    setCorrectCount(correct);
    setFinalScore(score);
    setElapsedSeconds(usedSeconds);
    setSaveMessage("");
    setSaveError("");
    setExamEndTime(null);
    setPhase("result");

    appendCBTHistory({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      student_id: profile?.id,
      nama_siswa: activeNama,
      kelas: activeKelas,
      bab_id: selectedBabId,
      bab_judul: babJudul,
      maharah_filter: effectiveMaharahFilter,
      maharahFilter: effectiveMaharahFilter,
      jumlah_soal: total,
      jawaban_benar_count: correct,
      skor: score,
      tanggal: new Date().toISOString(),
    });

    try {
      try {
        const res = await fetch("/api/cbt/submit", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            student_id: profile?.id ?? null,
            nama_siswa: activeNama,
            kelas: activeKelas,
            bab_id: selectedBabId,
            bab_judul: babJudul,
            maharah_filter: effectiveMaharahFilter,
            skor: score,
            jumlah_benar: correct,
            total_soal: total,
            durasi_detik: usedSeconds,
            jawaban_detail: jawabanDetail,
          }),
        });

        const payload = (await res.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
        } | null;

        if (!res.ok || !payload?.ok) {
          const errMsg =
            payload?.error || `HTTP ${res.status} saat menyimpan hasil ujian.`;
          console.error("Gagal menyimpan hasil CBT ke Supabase:", errMsg);
          setSaveError(`Gagal menyimpan ke Supabase: ${errMsg}`);
          setSaveMessage("Riwayat skor tetap tersimpan di perangkat ini.");
        } else {
          setSaveMessage(
            "Skor berhasil disimpan ke database & riwayat perangkat."
          );
          if (profile) {
            void syncStudentCbtHistory(profile);
          }
        }
      } catch (err) {
        console.error("Error saat submit /api/cbt/submit:", err);
        const msg =
          err instanceof Error
            ? err.message
            : "Tidak dapat terhubung ke server.";
        setSaveError(`Gagal menyimpan ke Supabase: ${msg}`);
        setSaveMessage("Riwayat skor tetap tersimpan di perangkat ini.");
      }
    } finally {
      clearActiveCbtSession();
    }
  }, [
    examQuestions,
    answers,
    totalDurationSeconds,
    examEndTime,
    secondsLeft,
    profile,
    activeNama,
    activeKelas,
    selectedBabId,
    selectedPackageTitle,
    effectiveMaharahFilter,
  ]);

  // Pulihkan sesi CBT aktif dari localStorage saat halaman dibuka/refresh
  useEffect(() => {
    if (!hydrated || resumedSessionRef.current) return;
    let active = true;

    async function checkAndRestoreSession() {
      await Promise.resolve();
      if (!active || resumedSessionRef.current) return;
      resumedSessionRef.current = true;

      const saved = readActiveCbtSession();
      if (saved) {
        const restoredQuestions = deduplicateQuestions(saved.questions);
        if (restoredQuestions.length > 0) {
          const durationSec = Math.max(
            1,
            Math.round((saved.endTime - saved.startedAt) / 1000)
          );
          const remaining = computeRemainingSeconds(saved.endTime);
          const safeIndex = Math.min(
            Math.max(0, saved.currentIndex),
            restoredQuestions.length - 1
          );

          submittedRef.current = false;
          setManualBabId(saved.babId);
          setMaharahFilter(saved.maharahFilter);
          setExamQuestions(restoredQuestions);
          setAnswers(saved.answers);
          setCurrentIndex(safeIndex);
          setTotalDurationSeconds(durationSec);
          setExamEndTime(saved.endTime);
          setSecondsLeft(remaining);
          setSaveMessage("");
          setSaveError("");
          setPhase("exam");
        } else {
          clearActiveCbtSession();
        }
      }

      setSessionRestored(true);
    }

    void checkAndRestoreSession();
    return () => {
      active = false;
    };
  }, [hydrated]);

  // Timer berbasis timestamp nyata agar tetap berjalan akurat meski tab ditutup/berpindah
  useEffect(() => {
    if (phase !== "exam" || examEndTime === null) return;

    const syncRemaining = () => {
      setSecondsLeft(computeRemainingSeconds(examEndTime));
    };

    const timer = window.setInterval(syncRemaining, 500);
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        syncRemaining();
      }
    };
    window.addEventListener("focus", syncRemaining);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", syncRemaining);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [phase, examEndTime]);

  // Peringatan browser saat mencoba menutup/merefresh tab ketika ujian berlangsung
  useEffect(() => {
    if (phase !== "exam") return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (submittedRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [phase]);

  useEffect(() => {
    if (
      phase === "exam" &&
      secondsLeft === 0 &&
      examQuestions.length > 0 &&
      !submittedRef.current
    ) {
      void finishExam();
    }
  }, [phase, secondsLeft, examQuestions.length, finishExam]);

  const startSession = useCallback(
    (pool: CBTQuestion[]) => {
      if (!profile) {
        setFormError("Mohon isi Profil Siswa terlebih dahulu sebelum memulai.");
        openProfileModal();
        return;
      }
      if (isLockedSelection) {
        setFormError(
          selectedTryoutStatus?.lockReason ??
            "Paket Try Out ini masih terkunci."
        );
        return;
      }
      if (pool.length === 0) {
        setFormError(
          isSelectedTryout
            ? "Belum ada soal di Supabase untuk paket Try Out ini. Silakan hubungi pengajar/admin."
            : "Tidak ada soal tersedia untuk filter bab & maharah ini."
        );
        return;
      }

      setFormError("");
      submittedRef.current = false;
      const sessionQuestions = selectAndShuffleSessionQuestions(
        pool,
        selectedBabId,
        effectiveMaharahFilter
      );
      const durationMinutes =
        effectiveMaharahFilter === "semua"
          ? Math.max(15, sessionQuestions.length)
          : getBabDurationMinutes(selectedBabId, sessionQuestions.length);
      const durationSec = durationMinutes * 60;
      const startedAt = Date.now();
      const endTime = startedAt + durationSec * 1000;
      const babJudul = selectedPackageTitle;

      saveActiveCbtSession({
        babId: selectedBabId,
        babJudul,
        maharahFilter: effectiveMaharahFilter,
        questions: sessionQuestions,
        answers: {},
        currentIndex: 0,
        startedAt,
        endTime,
      });

      setExamQuestions(sessionQuestions);
      setAnswers({});
      setCurrentIndex(0);
      setTotalDurationSeconds(durationSec);
      setExamEndTime(endTime);
      setSecondsLeft(durationSec);
      setSaveMessage("");
      setSaveError("");
      setPhase("exam");
    },
    [
      profile,
      openProfileModal,
      isLockedSelection,
      selectedTryoutStatus,
      isSelectedTryout,
      selectedBabId,
      effectiveMaharahFilter,
      selectedPackageTitle,
    ]
  );

  const handleStartExam = (e: React.FormEvent) => {
    e.preventDefault();
    startSession(filteredQuestions);
  };

  const handleSelectOption = (questionId: string, option: JawabanOption) => {
    const nextAnswers: Record<string, JawabanOption> = {
      ...answers,
      [questionId]: option,
    };
    setAnswers(nextAnswers);
    updateActiveCbtSessionProgress({ answers: nextAnswers });
  };

  const handleNavigateQuestion = useCallback(
    (nextIndex: number) => {
      if (examQuestions.length === 0) return;
      const clamped = Math.min(
        Math.max(0, nextIndex),
        examQuestions.length - 1
      );
      setCurrentIndex(clamped);
      updateActiveCbtSessionProgress({ currentIndex: clamped });
    },
    [examQuestions.length]
  );

  const handleResetToSetup = () => {
    submittedRef.current = false;
    clearActiveCbtSession();
    setExamEndTime(null);
    setPhase("setup");
    setAnswers({});
    setCurrentIndex(0);
  };

  const answeredCount = useMemo(
    () => examQuestions.filter((q) => Boolean(answers[q.id])).length,
    [examQuestions, answers]
  );

  if (!sessionRestored) {
    return (
      <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm p-8 flex items-center justify-center gap-2.5 text-sm text-slate-600 dark:text-slate-300">
        <Loader2 className="h-4 w-4 animate-spin text-emerald-600 dark:text-emerald-400" />
        <span>Memeriksa sesi ujian CBT...</span>
      </div>
    );
  }

  // =========================================================================
  // STEP 1: PERSIAPAN UJIAN
  // =========================================================================
  if (phase === "setup") {
    return (
      <div className="space-y-4 md:space-y-6">
        <section className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6">
          <div className="flex items-start gap-3 sm:gap-4">
            <div className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20">
              <ClipboardCheck className="h-5 w-5 sm:h-6 sm:w-6" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-slate-800 dark:text-slate-100">
                Latihan CBT Bahasa Arab
              </h1>
              <p className="mt-1 text-xs sm:text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                Uji pemahaman materi 4 Maharah dengan soal pilihan ganda
                berwaktu (soal &amp; pilihan diacak otomatis).
              </p>
            </div>
          </div>
        </section>

        <form
          onSubmit={handleStartExam}
          className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 space-y-5"
        >
          {/* Pilih Bab atau Paket Try Out */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <label
                htmlFor="cbt-bab"
                className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100"
              >
                1. Pilih Bab Pembelajaran atau Try Out
              </label>
              <select
                id="cbt-bab"
                value={selectedBabId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  if (
                    isTryoutBabId(nextId) &&
                    !tryoutPackageStatuses[nextId].unlocked
                  ) {
                    return;
                  }
                  setManualBabId(nextId);
                  if (isTryoutBabId(nextId)) {
                    setMaharahFilter("semua");
                  }
                  setFormError("");
                }}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 sm:px-4 min-h-[44px] sm:min-h-[48px] text-[16px] sm:text-sm font-medium text-slate-800 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-600/20"
              >
                <optgroup label="Materi Per Bab (Bab 1–4)">
                  {allBab.map((bab) => (
                    <option key={bab.id} value={bab.id}>
                      Bab {bab.nomor}: {bab.judul} ({bab.judul_arab})
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Paket Try Out (Gabungan Bab 1–4)">
                  {TRYOUT_PACKAGES.map((pkg) => {
                    const pkgStatus = tryoutPackageStatuses[pkg.id];
                    return (
                      <option
                        key={pkg.id}
                        value={pkg.id}
                        disabled={!pkgStatus.unlocked}
                      >
                        {pkg.label} ({pkg.judul_arab})
                        {!pkgStatus.unlocked ? " — Terkunci" : ""}
                      </option>
                    );
                  })}
                </optgroup>
              </select>
            </div>

            {/* Panel Paket Try Out 1, 2, 3 */}
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/75 dark:bg-slate-950/60 p-3.5 sm:p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600 border border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30">
                    <Trophy className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                      Paket Try Out (Gabungan Bab 1–4)
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {tryoutUnlock.unlocked
                        ? `Berurutan dengan KKM ${TRYOUT_KKM_SCORE} & kontrol akses Ustadz/Admin.`
                        : `Terkunci • Selesaikan CBT 'Semua Maharah' Bab 1–4 terlebih dahulu (Progres: ${tryoutUnlock.completedCount}/${tryoutUnlock.totalRequired} Bab)`}
                    </p>
                  </div>
                </div>

                {(() => {
                  const unlockedCount = TRYOUT_PACKAGES.filter(
                    (p) => tryoutPackageStatuses[p.id].unlocked
                  ).length;
                  return (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold border ${
                        unlockedCount > 0
                          ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                          : "bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30"
                      }`}
                    >
                      {unlockedCount > 0 ? (
                        <>
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>{unlockedCount}/3 Terbuka</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3 shrink-0" />
                          <span>
                            Terkunci ({tryoutUnlock.completedCount}/
                            {tryoutUnlock.totalRequired})
                          </span>
                        </>
                      )}
                    </span>
                  );
                })()}
              </div>

              {!tryoutUnlock.unlocked && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 sm:gap-2">
                  {tryoutUnlock.babStatuses.map((st) => (
                    <div
                      key={st.babId}
                      className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold ${
                        st.completedAllMaharah
                          ? "bg-emerald-50/90 border-emerald-200 text-emerald-800 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300"
                          : "bg-white/80 border-slate-200 text-slate-500 dark:bg-slate-900/80 dark:border-slate-800 dark:text-slate-400"
                      }`}
                    >
                      {st.completedAllMaharah ? (
                        <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                      ) : (
                        <Lock className="h-3 w-3 shrink-0 text-slate-400 dark:text-slate-500" />
                      )}
                      <span className="truncate">Bab {st.nomor}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                {TRYOUT_PACKAGES.map((pkg) => {
                  const isActivePkg = selectedBabId === pkg.id;
                  const pkgStatus = tryoutPackageStatuses[pkg.id];
                  const hasScore = pkgStatus.highestScore !== null;
                  const passedKkm =
                    pkgStatus.highestScore !== null &&
                    pkgStatus.highestScore >= TRYOUT_KKM_SCORE;

                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      disabled={!pkgStatus.unlocked}
                      onClick={() => {
                        setManualBabId(pkg.id);
                        setMaharahFilter("semua");
                        setFormError("");
                      }}
                      className={`flex items-start justify-between gap-2.5 rounded-xl border px-3 py-2.5 min-h-[64px] text-left transition-all duration-200 ${
                        !pkgStatus.unlocked
                          ? "bg-slate-100/80 border-slate-200 text-slate-500 dark:bg-slate-900/50 dark:border-slate-800 dark:text-slate-400 cursor-not-allowed opacity-80"
                          : isActivePkg
                          ? "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500 ring-2 ring-emerald-500/25 shadow-sm"
                          : hasScore
                          ? "bg-emerald-50/90 text-emerald-900 border-emerald-400/80 hover:bg-emerald-100/80 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/60 dark:hover:bg-emerald-500/25"
                          : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100/80 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800"
                      }`}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-xs sm:text-sm font-bold">
                          {pkg.label}
                        </p>
                        <p
                          className={`text-[11px] leading-snug ${
                            !pkgStatus.unlocked
                              ? "text-slate-500 dark:text-slate-400"
                              : isActivePkg
                              ? "text-emerald-50 dark:text-slate-900 font-medium"
                              : hasScore
                              ? "text-emerald-700 dark:text-emerald-300 font-semibold"
                              : "text-slate-500 dark:text-slate-400"
                          }`}
                        >
                          {!pkgStatus.unlocked
                            ? pkgStatus.lockReason
                            : hasScore
                            ? `Nilai Tertinggi: ${pkgStatus.highestScore}${
                                passedKkm ? ` (Lulus KKM ${TRYOUT_KKM_SCORE})` : ""
                              }`
                            : `Siap dikerjakan (KKM ${TRYOUT_KKM_SCORE})`}
                        </p>
                      </div>
                      {!pkgStatus.unlocked ? (
                        <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 dark:text-slate-500" />
                      ) : hasScore ? (
                        <CheckCircle2
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            isActivePkg
                              ? "text-white dark:text-slate-950"
                              : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        />
                      ) : (
                        <Trophy
                          className={`mt-0.5 h-4 w-4 shrink-0 ${
                            isActivePkg
                              ? "text-white dark:text-slate-950"
                              : "text-amber-500 dark:text-amber-400"
                          }`}
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {isLockedSelection && selectedTryoutStatus?.lockReason && (
                <div
                  role="status"
                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs font-medium text-amber-900 dark:border-amber-700/50 dark:bg-amber-950/40 dark:text-amber-200"
                >
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{selectedTryoutStatus.lockReason}</span>
                </div>
              )}
            </div>
          </div>

          {/* Filter Maharah */}
          <fieldset className="space-y-2">
            <legend className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
              {isSelectedTryout
                ? "2. Filter Maharah (Mode Try Out: Semua Maharah)"
                : "2. Filter Maharah (Opsional)"}
            </legend>
            <div
              className={
                isSelectedTryout
                  ? "grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 items-center"
                  : "grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2"
              }
            >
              {(isSelectedTryout
                ? [{ key: "semua" as const, label: "Semua Maharah" }]
                : ([
                    { key: "semua" as const, label: "Semua Maharah" },
                    ...MAHARAH_OPTIONS.map((m) => ({
                      key: m.value,
                      label: m.shortLabel,
                    })),
                  ] as const)
              ).map((opt) => {
                const active = effectiveMaharahFilter === opt.key;
                const stat = maharahProgress[opt.key];

                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setMaharahFilter(opt.key)}
                    className={`flex flex-col items-start justify-center gap-0.5 rounded-xl border px-3 py-2 min-h-[54px] sm:min-h-[58px] text-left transition-all duration-200 ${
                      active
                        ? "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500 ring-2 ring-emerald-500/25 shadow-sm"
                        : stat.completed
                        ? "bg-emerald-50/90 text-emerald-900 border-emerald-400/80 hover:bg-emerald-100/80 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-400/60 dark:hover:bg-emerald-500/25"
                        : "bg-slate-50 text-slate-700 border-slate-200/80 hover:bg-slate-100 dark:bg-slate-800/80 dark:text-slate-200 dark:border-slate-700 dark:hover:bg-slate-800"
                    }`}
                  >
                    <span className="flex w-full items-center justify-between gap-1.5 text-xs sm:text-sm font-semibold">
                      <span className="truncate">{opt.label}</span>
                      {stat.completed && (
                        <CheckCircle2
                          className={`h-3.5 w-3.5 shrink-0 ${
                            active
                              ? "text-white dark:text-slate-950"
                              : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        />
                      )}
                    </span>
                    <span
                      className={`text-[10px] sm:text-[11px] leading-tight truncate w-full ${
                        active
                          ? stat.completed
                            ? "text-emerald-50 dark:text-slate-900 font-semibold"
                            : "text-emerald-100/90 dark:text-slate-800"
                          : stat.completed
                          ? "text-emerald-700 dark:text-emerald-300 font-semibold"
                          : "text-slate-400 dark:text-slate-500"
                      }`}
                    >
                      {stat.completed
                        ? `Nilai Tertinggi: ${stat.highestScore}`
                        : "Belum dikerjakan"}
                    </span>
                  </button>
                );
              })}

              {isSelectedTryout && (
                <p className="sm:col-span-1 lg:col-span-2 rounded-xl border border-emerald-200/70 dark:border-emerald-500/20 bg-emerald-50/60 dark:bg-emerald-500/10 px-3 py-2.5 text-[11px] sm:text-xs text-emerald-800 dark:text-emerald-200 leading-snug">
                  Paket Try Out otomatis menguji seluruh 4 Maharah
                  (Qira&apos;ah, Istima&apos;, Kitabah, dan Kalam) secara
                  terpadu.
                </p>
              )}
            </div>
          </fieldset>

          {/* Profil Siswa Aktif */}
          <div className="space-y-1.5 sm:space-y-2">
            <span className="block text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
              3. Identitas Siswa Aktif
            </span>
            {hydrated && profile ? (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-emerald-200/80 dark:border-emerald-500/30 bg-emerald-50/70 dark:bg-emerald-500/10 px-3.5 py-2.5 sm:px-4 sm:py-3">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                  <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white dark:bg-emerald-500 dark:text-slate-950">
                    <UserRound className="h-4 w-4 sm:h-5 sm:w-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                      {profile.nama}
                    </p>
                    <p className="truncate text-[11px] sm:text-xs font-medium text-emerald-700 dark:text-emerald-300">
                      Kelas Bahasa Arab: {profile.kelas}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={openProfileModal}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-300/80 dark:border-emerald-500/40 bg-white dark:bg-slate-900 hover:bg-emerald-50 dark:hover:bg-slate-800 px-3 min-h-[40px] text-xs font-semibold text-emerald-700 dark:text-emerald-300 transition-all duration-200"
                >
                  <UserRoundPen className="h-3.5 w-3.5" />
                  <span>Ubah</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/70 dark:bg-amber-500/10 px-3.5 py-2.5 sm:px-4 sm:py-3">
                <p className="text-xs sm:text-sm font-medium text-amber-800 dark:text-amber-300">
                  Profil siswa belum diisi. Lengkapi nama &amp; kelas sebelum
                  mulai.
                </p>
                <button
                  type="button"
                  onClick={openProfileModal}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 px-3.5 min-h-[40px] text-xs font-semibold text-white"
                >
                  <UserRoundPen className="h-3.5 w-3.5" />
                  <span>Isi Profil</span>
                </button>
              </div>
            )}
          </div>

          {/* Info Ringkasan Soal & Timer */}
          <div className="rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-3.5 sm:p-5">
            {loadingQuestions ? (
              <div className="flex items-center gap-2 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                <Loader2 className="h-4 w-4 animate-spin text-emerald-600 dark:text-emerald-400" />
                <span>Memuat bank soal untuk {selectedPackageTitle}...</span>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4">
                <div>
                  <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                    Jumlah Soal
                  </p>
                  <p className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
                    {sessionQuestionCount} PG
                  </p>
                  {effectiveMaharahFilter === "semua" &&
                    sessionQuestionCount > 0 && (
                      <p className="text-[10px] sm:text-[11px] text-emerald-700 dark:text-emerald-400 font-medium leading-tight">
                        4 Maharah (maks. {CBT_ALL_MAHARAH_QUOTA})
                      </p>
                    )}
                  {filteredQuestions.length > sessionQuota && (
                    <p className="text-[10px] sm:text-[11px] text-slate-500 dark:text-slate-400 leading-tight">
                      Acak dari {filteredQuestions.length} soal
                    </p>
                  )}
                </div>
                <div>
                  <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                    Durasi Timer
                  </p>
                  <p className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
                    {estimatedMinutes > 0 ? `${estimatedMinutes} Menit` : "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
                    Sumber Soal
                  </p>
                  <p className="text-xs sm:text-sm font-semibold text-emerald-700 dark:text-emerald-400 mt-0.5">
                    {questionSource === "supabase" ? "Supabase" : "Lokal"}
                  </p>
                </div>
              </div>
            )}
          </div>

          {formError && (
            <div
              role="alert"
              className="flex items-center gap-2.5 rounded-xl bg-red-50 border border-red-200 dark:bg-red-500/15 dark:border-red-500/30 px-4 py-3 text-sm font-medium text-red-700 dark:text-red-300"
            >
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{formError}</span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:justify-end gap-3">
            <button
              type="submit"
              disabled={
                isLockedSelection ||
                loadingQuestions ||
                filteredQuestions.length === 0
              }
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 disabled:opacity-50 disabled:cursor-not-allowed text-white dark:text-slate-950 font-semibold px-6 min-h-[48px] text-sm shadow-sm transition-all duration-200"
            >
              <span>Mulai Ujian</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </form>
      </div>
    );
  }

  // =========================================================================
  // STEP 2: MODE UJIAN
  // =========================================================================
  if (phase === "exam") {
    const currentQuestion = examQuestions[currentIndex];
    const isLowTime = secondsLeft < 120;
    const progressPct =
      examQuestions.length > 0
        ? Math.round((answeredCount / examQuestions.length) * 100)
        : 0;

    return (
      <div className="space-y-3.5 md:space-y-5">
        {/* Sticky Header: Nama Bab, Progress Bar, Countdown Timer, ThemeToggle */}
        <div className="sticky top-0 lg:top-4 z-30 backdrop-blur-md bg-white/90 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-sm px-3.5 py-2.5 sm:p-4 space-y-2 transition-colors duration-200">
          <div className="flex items-center justify-between gap-2.5">
            <div className="min-w-0">
              <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                {activeNama} • {activeKelas}
              </p>
              <h1 className="text-xs sm:text-sm md:text-base font-bold text-slate-800 dark:text-slate-100 truncate">
                {selectedPackageTitle}
              </h1>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <ThemeToggle />
              <div
                className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 sm:px-3.5 min-h-[40px] sm:min-h-[44px] text-xs sm:text-sm font-bold tabular-nums transition-all duration-200 ${
                  isLowTime
                    ? "bg-red-50 text-red-700 border-red-300 dark:bg-red-500/20 dark:text-red-300 dark:border-red-500/40 animate-pulse"
                    : "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                }`}
              >
                <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
                <span>{formatDurationMMSS(secondsLeft)}</span>
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>
                Terjawab {answeredCount} dari {examQuestions.length} soal
              </span>
              <span>{progressPct}%</span>
            </div>
            <div className="h-1.5 sm:h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div
                className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 md:gap-6 items-start">
          {/* Kartu Soal (1 Soal per Layar) */}
          <section className="lg:col-span-8 bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 space-y-4 sm:space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3 sm:pb-4">
              <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                Soal {currentIndex + 1} dari {examQuestions.length}
              </span>
              <MaharahBadge maharah={currentQuestion.maharah} />
            </div>

            <div className="space-y-3 sm:space-y-4">
              <p className="text-xs sm:text-sm md:text-base font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
                {currentQuestion.instruksi}
              </p>

              <QuestionStimulusBox
                key={`exam-${currentQuestion.id}-${currentQuestion.audio_url ?? ""}`}
                question={currentQuestion}
                activeBab={activeBab}
                mode="exam"
                cachedAudioUrl={cachedAudioUrls[currentQuestion.id]}
                onCacheAudioUrl={handleCacheAudioUrl}
              />

              <div className="rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/60 dark:border-slate-800 p-3.5 sm:p-4 lg:p-5">
                <p
                  className="arabic-text text-slate-800 dark:text-slate-100 text-right font-semibold whitespace-pre-line"
                  dir="rtl"
                >
                  {currentQuestion.pertanyaan_arab}
                </p>
              </div>
            </div>

            {/* 4 Pilihan Ganda A, B, C, D */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
              {OPTION_KEYS.map((key) => {
                const text = getOptionValue(currentQuestion, key);
                const selected = answers[currentQuestion.id] === key;
                const isArabic = containsArabic(text);

                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => handleSelectOption(currentQuestion.id, key)}
                    className={`flex items-center gap-2.5 sm:gap-3 rounded-xl border p-3 sm:p-4 text-left min-h-[46px] transition-all duration-200 ${
                      selected
                        ? "ring-2 ring-emerald-600 dark:ring-emerald-400 bg-emerald-50 dark:bg-emerald-500/15 border-emerald-600 dark:border-emerald-400 text-slate-900 dark:text-white"
                        : "bg-white dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/70 hover:border-slate-300 dark:hover:border-slate-700 text-slate-800 dark:text-slate-100"
                    }`}
                  >
                    <span
                      className={`flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg text-xs font-bold border transition-colors ${
                        selected
                          ? "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-slate-950 dark:border-emerald-500"
                          : "bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                      }`}
                    >
                      {key}
                    </span>
                    <span
                      dir={isArabic ? "rtl" : "ltr"}
                      className={`flex-1 ${
                        isArabic
                          ? "arabic-text text-right"
                          : "text-xs sm:text-sm font-medium"
                      }`}
                    >
                      {text}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Navigasi Soal */}
            <div className="flex items-center justify-between gap-2 pt-3.5 sm:pt-4 border-t border-slate-100 dark:border-slate-800">
              <button
                type="button"
                disabled={currentIndex === 0}
                onClick={() => handleNavigateQuestion(currentIndex - 1)}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed px-3 sm:px-4 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-all duration-200"
              >
                <ArrowLeft className="h-4 w-4 shrink-0" />
                <span>Sebelumnya</span>
              </button>

              <button
                type="button"
                onClick={() => mobileNavDialogRef.current?.showModal()}
                className="inline-flex lg:hidden items-center justify-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 px-3 sm:px-4 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 transition-all duration-200"
              >
                <LayoutGrid className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="sm:hidden">Soal</span>
                <span className="hidden sm:inline">Daftar Soal</span>
              </button>

              {currentIndex < examQuestions.length - 1 ? (
                <button
                  type="button"
                  onClick={() => handleNavigateQuestion(currentIndex + 1)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3.5 sm:px-5 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm font-semibold text-white dark:text-slate-950 transition-all duration-200"
                >
                  <span>Selanjutnya</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => confirmDialogRef.current?.showModal()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-3.5 sm:px-5 min-h-[44px] sm:min-h-[48px] text-xs sm:text-sm font-semibold text-white dark:text-slate-950 transition-all duration-200"
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Selesai &amp; Kumpulkan</span>
                </button>
              )}
            </div>
          </section>

          {/* Panel Daftar Nomor Soal (Desktop lg+) */}
          <aside className="hidden lg:block lg:col-span-4 bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-5 space-y-4 sticky top-36">
            <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100">
              Daftar Nomor Soal
            </h2>
            <div className="grid grid-cols-5 gap-2">
              {examQuestions.map((q, idx) => {
                const isCurrent = idx === currentIndex;
                const isAnswered = Boolean(answers[q.id]);
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => handleNavigateQuestion(idx)}
                    className={`min-h-[48px] rounded-xl text-sm font-bold border transition-all duration-200 ${
                      isCurrent
                        ? "ring-2 ring-emerald-600 dark:ring-emerald-400 border-emerald-600 bg-emerald-600 dark:bg-emerald-500 text-white dark:text-slate-950"
                        : isAnswered
                        ? "bg-emerald-50 border-emerald-200 text-emerald-700 dark:bg-emerald-500/15 dark:border-emerald-500/30 dark:text-emerald-300"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 dark:bg-slate-800/80 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                    }`}
                  >
                    {idx + 1}
                  </button>
                );
              })}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-emerald-600 dark:bg-emerald-500 inline-block" />
                Aktif
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-emerald-100 border border-emerald-300 dark:bg-emerald-500/20 dark:border-emerald-500/40 inline-block" />
                Terjawab
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-3 w-3 rounded bg-slate-100 border border-slate-300 dark:bg-slate-800 dark:border-slate-700 inline-block" />
                Belum
              </span>
            </div>

            <button
              type="button"
              onClick={() => confirmDialogRef.current?.showModal()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-100 dark:hover:bg-white text-white dark:text-slate-900 font-semibold px-4 min-h-[48px] text-sm transition-all duration-200"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Kumpulkan Ujian</span>
            </button>
          </aside>
        </div>

        {/* Modal Daftar Nomor Soal (Mobile / Tablet) */}
        <dialog
          ref={mobileNavDialogRef}
          aria-labelledby="mobile-nav-title"
          onClick={(e) => {
            if (e.target === mobileNavDialogRef.current) {
              mobileNavDialogRef.current?.close();
            }
          }}
          className="m-auto w-[92vw] max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-5 shadow-xl"
        >
          <div className="flex items-center justify-between mb-4">
            <h2
              id="mobile-nav-title"
              className="text-base font-bold text-slate-800 dark:text-slate-100"
            >
              Daftar Nomor Soal
            </h2>
            <button
              type="button"
              onClick={() => mobileNavDialogRef.current?.close()}
              aria-label="Tutup daftar soal"
              className="inline-flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 min-h-[48px] min-w-[48px]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <div className="grid grid-cols-5 gap-2 mb-5">
            {examQuestions.map((q, idx) => {
              const isCurrent = idx === currentIndex;
              const isAnswered = Boolean(answers[q.id]);
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    handleNavigateQuestion(idx);
                    mobileNavDialogRef.current?.close();
                  }}
                  className={`min-h-[48px] rounded-xl text-sm font-bold border ${
                    isCurrent
                      ? "bg-emerald-600 text-white border-emerald-600 dark:bg-emerald-500 dark:text-slate-950"
                      : isAnswered
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                      : "bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700"
                  }`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            onClick={() => {
              mobileNavDialogRef.current?.close();
              confirmDialogRef.current?.showModal();
            }}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-semibold px-4 min-h-[48px] text-sm"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>Kumpulkan Ujian</span>
          </button>
        </dialog>

        {/* Modal Konfirmasi Pengumpulan */}
        <dialog
          ref={confirmDialogRef}
          aria-labelledby="confirm-submit-title"
          className="m-auto w-[92vw] max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-100 p-6 shadow-xl"
        >
          <h2
            id="confirm-submit-title"
            className="text-lg font-bold text-slate-800 dark:text-slate-100"
          >
            Kumpulkan Jawaban Ujian?
          </h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Kamu telah menjawab{" "}
            <strong className="text-slate-800 dark:text-white">
              {answeredCount} dari {examQuestions.length}
            </strong>{" "}
            soal.{" "}
            {answeredCount < examQuestions.length
              ? "Masih ada soal yang belum dijawab."
              : "Semua soal sudah terjawab."}
          </p>
          <div className="mt-6 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <button
              type="button"
              onClick={() => confirmDialogRef.current?.close()}
              className="inline-flex items-center justify-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 px-4 min-h-[48px] text-sm font-semibold text-slate-700 dark:text-slate-200"
            >
              Periksa Lagi
            </button>
            <button
              type="button"
              onClick={() => void finishExam()}
              className="inline-flex items-center justify-center rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 px-5 min-h-[48px] text-sm font-semibold text-white dark:text-slate-950"
            >
              Ya, Kumpulkan Sekarang
            </button>
          </div>
        </dialog>
      </div>
    );
  }

  // =========================================================================
  // STEP 3: HASIL SKOR & PEMBAHASAN
  // =========================================================================
  return (
    <div className="space-y-4 md:space-y-6">
      <section className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-6 lg:p-8 text-center space-y-3.5 sm:space-y-4">
        <div className="mx-auto flex h-12 w-12 sm:h-16 sm:w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/80 dark:bg-emerald-500/10 dark:text-emerald-400 dark:ring-emerald-500/20">
          <Award className="h-6 w-6 sm:h-8 sm:w-8" />
        </div>

        <div className="space-y-1">
          <p className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
            Hasil Latihan CBT
          </p>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold text-slate-800 dark:text-slate-100">
            Skor Kamu: {finalScore}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {activeNama} ({activeKelas}) • {selectedPackageTitle}
          </p>
        </div>

        <div className="mx-auto grid max-w-lg grid-cols-3 gap-2 sm:gap-3 pt-1">
          <div className="rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/60 dark:border-slate-800 p-2.5 sm:p-3">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">Benar</p>
            <p className="text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400">
              {correctCount}/{examQuestions.length}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/60 dark:border-slate-800 p-2.5 sm:p-3">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              Salah/Kosong
            </p>
            <p className="text-base sm:text-lg font-bold text-slate-700 dark:text-slate-200">
              {examQuestions.length - correctCount}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/60 dark:border-slate-800 p-2.5 sm:p-3">
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">Durasi</p>
            <p className="text-base sm:text-lg font-bold text-slate-700 dark:text-slate-200">
              {formatDurationMMSS(elapsedSeconds)}
            </p>
          </div>
        </div>

        {saveError && (
          <div
            role="alert"
            className="mx-auto max-w-lg flex items-start gap-2.5 text-left rounded-xl bg-red-50 border border-red-200 dark:bg-red-500/15 dark:border-red-500/30 px-4 py-3 text-xs sm:text-sm font-medium text-red-700 dark:text-red-300"
          >
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{saveError}</span>
          </div>
        )}

        {saveMessage && (
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {saveMessage}
          </p>
        )}

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => startSession(filteredQuestions)}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-slate-950 font-semibold px-5 min-h-[48px] text-sm transition-all duration-200"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Kerjakan Lagi</span>
          </button>
          <button
            type="button"
            onClick={handleResetToSetup}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold px-5 min-h-[48px] text-sm transition-all duration-200"
          >
            <span>Pilih Bab Lain</span>
          </button>
          <Link
            href="/"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-semibold px-5 min-h-[48px] text-sm transition-all duration-200"
          >
            <span>Kembali ke Dashboard</span>
          </Link>
        </div>
      </section>

      <section className="space-y-3.5 sm:space-y-4">
        <h2 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-100">
          Pembahasan Jawaban ({examQuestions.length} Soal)
        </h2>
        <div className="space-y-3.5 sm:space-y-4">
          {examQuestions.map((q, idx) => {
            const userChoice = answers[q.id];
            const isCorrect = userChoice === q.jawaban_benar;
            const correctText = getOptionValue(q, q.jawaban_benar);
            const userText = userChoice
              ? getOptionValue(q, userChoice)
              : "Tidak dijawab";

            return (
              <article
                key={q.id}
                className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-xl md:rounded-2xl shadow-[0_1px_3px_rgba(0,0,0,0.04)] dark:shadow-none p-4 sm:p-5 lg:p-6 space-y-3.5 sm:space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">
                      Soal {idx + 1}
                    </span>
                    <MaharahBadge maharah={q.maharah} />
                  </div>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold border ${
                      isCorrect
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30"
                        : "bg-red-50 text-red-700 border-red-200 dark:bg-red-500/15 dark:text-red-300 dark:border-red-500/30"
                    }`}
                  >
                    {isCorrect ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>Benar</span>
                      </>
                    ) : (
                      <>
                        <XCircle className="h-3.5 w-3.5" />
                        <span>Kurang Tepat</span>
                      </>
                    )}
                  </span>
                </div>

                <p className="text-sm text-slate-600 dark:text-slate-300">
                  {q.instruksi}
                </p>

                <QuestionStimulusBox
                  key={`review-${q.id}`}
                  question={q}
                  activeBab={activeBab}
                  mode="review"
                  cachedAudioUrl={cachedAudioUrls[q.id]}
                  onCacheAudioUrl={handleCacheAudioUrl}
                />

                <p
                  className="arabic-text text-slate-800 dark:text-slate-100 text-right bg-slate-50/90 dark:bg-slate-950/70 rounded-xl p-4 border border-slate-200/60 dark:border-slate-800 whitespace-pre-line"
                  dir="rtl"
                >
                  {q.pertanyaan_arab}
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                  <div
                    className={`rounded-xl border p-3.5 ${
                      isCorrect
                        ? "bg-emerald-50/70 border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/30"
                        : "bg-red-50/60 border-red-200 dark:bg-red-500/10 dark:border-red-500/30"
                    }`}
                  >
                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                      Jawaban Kamu ({userChoice ?? "—"})
                    </p>
                    <p
                      dir={containsArabic(userText) ? "rtl" : "ltr"}
                      className={`mt-1 font-semibold text-slate-800 dark:text-slate-100 ${
                        containsArabic(userText) ? "font-arabic text-lg" : ""
                      }`}
                    >
                      {userText}
                    </p>
                  </div>

                  <div className="rounded-xl border bg-emerald-50/70 border-emerald-200 dark:bg-emerald-500/10 dark:border-emerald-500/30 p-3.5">
                    <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                      Kunci Jawaban ({q.jawaban_benar})
                    </p>
                    <p
                      dir={containsArabic(correctText) ? "rtl" : "ltr"}
                      className={`mt-1 font-semibold text-slate-800 dark:text-slate-100 ${
                        containsArabic(correctText) ? "font-arabic text-lg" : ""
                      }`}
                    >
                      {correctText}
                    </p>
                  </div>
                </div>

                {q.pembahasan && (
                  <div className="rounded-xl bg-slate-50/90 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      Pembahasan:{" "}
                    </span>
                    {q.pembahasan}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
}
