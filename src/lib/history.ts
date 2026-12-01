import type { LocalCBTHistoryItem } from "@/types/materi";

export const HISTORY_STORAGE_KEY = "alquds_cbt_history_v1";
export const HISTORY_CHANGE_EVENT = "alquds-cbt-history-change";

export function readCBTHistory(): LocalCBTHistoryItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendCBTHistory(item: LocalCBTHistoryItem): LocalCBTHistoryItem[] {
  const existing = readCBTHistory();
  const updated = [item, ...existing].slice(0, 50);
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
