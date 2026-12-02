"use client";

import { useSyncExternalStore } from "react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import type { StudentProfile } from "@/lib/student-profile";
import {
  DEFAULT_TRYOUT_ACCESS,
  TRYOUT_KKM_SCORE,
  type TryoutAccessMap,
  type TryoutPackageId,
} from "@/lib/tryout";
import type {
  BabMateri,
  LocalCBTHistoryItem,
  MaharahType,
} from "@/types/materi";

export const HISTORY_STORAGE_KEY = "alquds_cbt_history_v1";
export const HISTORY_CHANGE_EVENT = "alquds-cbt-history-change";

export type MaharahHistoryKey = "semua" | MaharahType;

export interface MaharahProgressSummary {
  completed: boolean;
  highestScore: number;
  attempts: number;
}

export interface TryoutUnlockBabStatus {
  babId: string;
  nomor: number;
  judul: string;
  completedAllMaharah: boolean;
  highestScore: number | null;
}

export interface TryoutUnlockStatus {
  unlocked: boolean;
  completedCount: number;
  totalRequired: number;
  babStatuses: TryoutUnlockBabStatus[];
}

export function readCBTHistoryRaw(): string {
  if (typeof window === "undefined") return "[]";
  try {
    return window.localStorage.getItem(HISTORY_STORAGE_KEY) ?? "[]";
  } catch {
    return "[]";
  }
}

export function parseCBTHistory(raw: string): LocalCBTHistoryItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LocalCBTHistoryItem[]) : [];
  } catch {
    return [];
  }
}

export function readCBTHistory(): LocalCBTHistoryItem[] {
  return parseCBTHistory(readCBTHistoryRaw());
}

export function appendCBTHistory(
  item: LocalCBTHistoryItem
): LocalCBTHistoryItem[] {
  const existing = readCBTHistory();
  const updated = [item, ...existing].slice(0, 100);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(updated));
      window.dispatchEvent(new Event(HISTORY_CHANGE_EVENT));
    } catch {
      // Ignore quota errors on restricted devices
    }
  }
  return updated;
}

function subscribeHistory(callback: () => void) {
  const onStorage = (e: StorageEvent) => {
    if (e.key === HISTORY_STORAGE_KEY || e.key === null) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(HISTORY_CHANGE_EVENT, callback);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(HISTORY_CHANGE_EVENT, callback);
  };
}

export function useCBTHistory(): LocalCBTHistoryItem[] {
  const raw = useSyncExternalStore(
    subscribeHistory,
    readCBTHistoryRaw,
    () => "[]"
  );
  return parseCBTHistory(raw);
}

const VALID_MAHARAH_KEYS = new Set<MaharahHistoryKey>([
  "semua",
  "qiroah",
  "istima",
  "kitabah",
  "kalam",
]);

function normalizeMaharahKey(value: unknown): MaharahHistoryKey {
  if (typeof value === "string") {
    const cleaned = value.trim().toLowerCase() as MaharahHistoryKey;
    if (VALID_MAHARAH_KEYS.has(cleaned)) return cleaned;
  }
  return "semua";
}

function belongsToStudent(
  item: LocalCBTHistoryItem,
  profile: StudentProfile
): boolean {
  if (item.student_id && profile.id) {
    return item.student_id === profile.id;
  }
  const targetNama = (profile.nama_lengkap || profile.nama).trim().toLowerCase();
  const targetKelas = profile.kelas.trim().toLowerCase();
  if (!targetNama || !targetKelas) return false;
  return (
    item.nama_siswa.trim().toLowerCase() === targetNama &&
    item.kelas.trim().toLowerCase() === targetKelas
  );
}

export function filterHistoryForStudent(
  history: readonly LocalCBTHistoryItem[],
  profile: StudentProfile | null
): LocalCBTHistoryItem[] {
  if (!profile) return [];
  return history.filter((item) => belongsToStudent(item, profile));
}

/**
 * Tarik seluruh riwayat ujian siswa dari Supabase RPC `get_student_cbt_history`
 * lalu sinkronkan ke localStorage agar progres tidak hilang lintas perangkat.
 */
export async function syncStudentCbtHistory(
  profile: StudentProfile | null
): Promise<void> {
  if (typeof window === "undefined" || !profile || !profile.id) return;
  if (!isSupabaseConfigured) return;

  try {
    const client = getSupabaseClient();
    if (!client) return;
    const { data, error } = await client.rpc("get_student_cbt_history", {
      p_student_id: profile.id,
      p_nama: profile.nama_lengkap || profile.nama,
    });

    if (error || !Array.isArray(data)) return;

    const dbItems: LocalCBTHistoryItem[] = data.map((row) => {
      const r = row as Record<string, unknown>;
      const maharah = normalizeMaharahKey(r.maharah_filter);
      return {
        id: String(r.id ?? `db-${Math.random().toString(36).slice(2)}`),
        student_id:
          typeof r.student_id === "string" && r.student_id
            ? r.student_id
            : profile.id,
        nama_siswa: String(r.nama_siswa || profile.nama_lengkap || profile.nama),
        kelas: String(r.kelas || profile.kelas),
        bab_id: String(r.bab_id || ""),
        bab_judul: String(r.bab_judul || r.bab_id || ""),
        maharahFilter: maharah,
        maharah_filter: maharah,
        skor: Number(r.skor ?? 0),
        jawaban_benar_count: Number(r.jumlah_benar ?? 0),
        jumlah_soal: Number(r.total_soal ?? 0),
        tanggal: String(r.created_at || new Date().toISOString()),
      };
    });

    let existing: LocalCBTHistoryItem[] = [];
    try {
      const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) existing = parsed as LocalCBTHistoryItem[];
      }
    } catch {
      existing = [];
    }

    // Pertahankan riwayat milik siswa lain; untuk siswa aktif gabungkan DB + lokal belum tersinkron
    const otherStudents = existing.filter(
      (item) => !belongsToStudent(item, profile)
    );
    const localForStudent = existing.filter((item) =>
      belongsToStudent(item, profile)
    );

    const isSameAttempt = (a: LocalCBTHistoryItem, b: LocalCBTHistoryItem) => {
      if (a.id === b.id) return true;
      const tA = Date.parse(a.tanggal);
      const tB = Date.parse(b.tanggal);
      const closeInTime =
        Number.isFinite(tA) && Number.isFinite(tB) && Math.abs(tA - tB) < 60_000;
      return (
        closeInTime &&
        a.bab_id === b.bab_id &&
        a.skor === b.skor &&
        a.jumlah_soal === b.jumlah_soal
      );
    };

    const unsyncedLocal = localForStudent.filter(
      (loc) => !dbItems.some((dbItem) => isSameAttempt(loc, dbItem))
    );

    const merged = [...dbItems, ...unsyncedLocal, ...otherStudents]
      .sort((a, b) => Date.parse(b.tanggal) - Date.parse(a.tanggal))
      .slice(0, 200);

    window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(merged));
    window.dispatchEvent(new Event(HISTORY_CHANGE_EVENT));
  } catch {
    // Non-blocking sync
  }
}

export function getItemMaharahFilter(
  item: LocalCBTHistoryItem
): MaharahHistoryKey {
  const raw = (item.maharahFilter ?? item.maharah_filter ?? "semua")
    .trim()
    .toLowerCase();
  if (
    raw === "qiroah" ||
    raw === "istima" ||
    raw === "kitabah" ||
    raw === "kalam"
  ) {
    return raw;
  }
  return "semua";
}

export function getMaharahProgressForBab(
  studentHistory: readonly LocalCBTHistoryItem[],
  babId: string
): Record<MaharahHistoryKey, MaharahProgressSummary> {
  const result: Record<MaharahHistoryKey, MaharahProgressSummary> = {
    semua: { completed: false, highestScore: 0, attempts: 0 },
    qiroah: { completed: false, highestScore: 0, attempts: 0 },
    istima: { completed: false, highestScore: 0, attempts: 0 },
    kitabah: { completed: false, highestScore: 0, attempts: 0 },
    kalam: { completed: false, highestScore: 0, attempts: 0 },
  };

  for (const item of studentHistory) {
    if (item.bab_id !== babId) continue;
    const key = getItemMaharahFilter(item);
    const prev = result[key];
    result[key] = {
      completed: true,
      attempts: prev.attempts + 1,
      highestScore: prev.completed ? Math.max(prev.highestScore, item.skor) : item.skor,
    };
  }

  return result;
}

export function getTryoutUnlockStatus(
  studentHistory: readonly LocalCBTHistoryItem[],
  allBab: readonly BabMateri[]
): TryoutUnlockStatus {
  const babStatuses: TryoutUnlockBabStatus[] = allBab.map((bab) => {
    const matching = studentHistory.filter(
      (item) =>
        item.bab_id === bab.id && getItemMaharahFilter(item) === "semua"
    );
    const highestScore =
      matching.length > 0
        ? Math.max(...matching.map((m) => m.skor))
        : null;
    return {
      babId: bab.id,
      nomor: bab.nomor,
      judul: bab.judul,
      completedAllMaharah: matching.length > 0,
      highestScore,
    };
  });

  const completedCount = babStatuses.filter((s) => s.completedAllMaharah).length;
  const totalRequired = babStatuses.length;

  return {
    unlocked: totalRequired > 0 && completedCount === totalRequired,
    completedCount,
    totalRequired,
    babStatuses,
  };
}

export interface TryoutPackageGateStatus {
  unlocked: boolean;
  adminOpened: boolean;
  highestScore: number | null;
  lockReason: string | null;
}

function getBestScoreForPackage(
  studentHistory: readonly LocalCBTHistoryItem[],
  babId: TryoutPackageId
): number | null {
  const matching = studentHistory.filter((item) => item.bab_id === babId);
  if (matching.length === 0) return null;
  return Math.max(...matching.map((m) => m.skor));
}

/**
 * Hitung status buka/kunci berjenjang Try Out 1, 2, dan 3:
 * - Try Out 1: Bab 1–4 'Semua Maharah' selesai & admin buka tryout-1
 * - Try Out 2: Try Out 1 terbuka & nilai tryout-1 >= KKM 75 & admin buka tryout-2
 * - Try Out 3: Try Out 2 terbuka & nilai tryout-2 >= KKM 75 & admin buka tryout-3
 */
export function getTryoutPackageStatuses(
  studentHistory: readonly LocalCBTHistoryItem[],
  allBab: readonly BabMateri[],
  tryoutAccess: TryoutAccessMap = DEFAULT_TRYOUT_ACCESS
): Record<TryoutPackageId, TryoutPackageGateStatus> {
  const baseUnlock = getTryoutUnlockStatus(studentHistory, allBab);

  const to1Score = getBestScoreForPackage(studentHistory, "tryout-1");
  const to2Score = getBestScoreForPackage(studentHistory, "tryout-2");
  const to3Score = getBestScoreForPackage(studentHistory, "tryout-3");

  const to1Admin = Boolean(tryoutAccess["tryout-1"]);
  const to1Unlocked = baseUnlock.unlocked && to1Admin;
  let to1Reason: string | null = null;
  if (!baseUnlock.unlocked) {
    to1Reason = `Terkunci — Selesaikan CBT 'Semua Maharah' Bab 1–4 terlebih dahulu (${baseUnlock.completedCount}/${baseUnlock.totalRequired})`;
  } else if (!to1Admin) {
    to1Reason = "Terkunci — Menunggu dibuka oleh Ustadz/Admin";
  }

  const to2Admin = Boolean(tryoutAccess["tryout-2"]);
  const to2PassedPrev = to1Score !== null && to1Score >= TRYOUT_KKM_SCORE;
  const to2Unlocked = to1Unlocked && to2Admin && to2PassedPrev;
  let to2Reason: string | null = null;
  if (!to2Unlocked) {
    if (!to2Admin) {
      to2Reason = "Terkunci — Menunggu dibuka oleh Ustadz/Admin";
    } else if (!to1Unlocked) {
      to2Reason =
        to1Reason ??
        "Terkunci — Selesaikan CBT 'Semua Maharah' Bab 1–4 & Try Out 1 terlebih dahulu";
    } else {
      to2Reason = `Terkunci — Wajib lulus Try Out sebelumnya dengan KKM ${TRYOUT_KKM_SCORE} (Nilai tertinggi kamu: ${to1Score !== null ? to1Score : "belum ada"})`;
    }
  }

  const to3Admin = Boolean(tryoutAccess["tryout-3"]);
  const to3PassedPrev = to2Score !== null && to2Score >= TRYOUT_KKM_SCORE;
  const to3Unlocked = to2Unlocked && to3Admin && to3PassedPrev;
  let to3Reason: string | null = null;
  if (!to3Unlocked) {
    if (!to3Admin) {
      to3Reason = "Terkunci — Menunggu dibuka oleh Ustadz/Admin";
    } else if (!to2Admin) {
      to3Reason =
        "Terkunci — Try Out 2 masih menunggu dibuka oleh Ustadz/Admin";
    } else if (!to1Unlocked) {
      to3Reason =
        to1Reason ??
        "Terkunci — Selesaikan CBT 'Semua Maharah' Bab 1–4 terlebih dahulu";
    } else {
      to3Reason = `Terkunci — Wajib lulus Try Out sebelumnya dengan KKM ${TRYOUT_KKM_SCORE} (Nilai tertinggi kamu: ${to2Score !== null ? to2Score : "belum ada"})`;
    }
  }

  return {
    "tryout-1": {
      unlocked: to1Unlocked,
      adminOpened: to1Admin,
      highestScore: to1Score,
      lockReason: to1Reason,
    },
    "tryout-2": {
      unlocked: to2Unlocked,
      adminOpened: to2Admin,
      highestScore: to2Score,
      lockReason: to2Reason,
    },
    "tryout-3": {
      unlocked: to3Unlocked,
      adminOpened: to3Admin,
      highestScore: to3Score,
      lockReason: to3Reason,
    },
  };
}
