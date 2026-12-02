"use client";

import { useSyncExternalStore } from "react";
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

export function filterHistoryForStudent(
  history: readonly LocalCBTHistoryItem[],
  profile: StudentProfile | null
): LocalCBTHistoryItem[] {
  if (!profile) return [];
  const targetNama = profile.nama.trim().toLowerCase();
  const targetKelas = profile.kelas.trim().toLowerCase();
  if (!targetNama || !targetKelas) return [];

  return history.filter(
    (item) =>
      item.nama_siswa.trim().toLowerCase() === targetNama &&
      item.kelas.trim().toLowerCase() === targetKelas
  );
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
