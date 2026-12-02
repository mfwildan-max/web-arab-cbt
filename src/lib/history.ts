"use client";

import { useSyncExternalStore } from "react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import type { StudentProfile } from "@/lib/student-profile";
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
