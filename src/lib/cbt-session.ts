"use client";

import { useSyncExternalStore } from "react";
import type { CBTQuestion, JawabanOption, MaharahType } from "@/types/materi";

export type CbtMaharahFilter = "semua" | MaharahType;

export interface ActiveCbtSession {
  babId: string;
  babJudul: string;
  maharahFilter: CbtMaharahFilter;
  questions: CBTQuestion[];
  answers: Record<string, JawabanOption>;
  currentIndex: number;
  startedAt: number;
  endTime: number;
}

export const ACTIVE_CBT_SESSION_KEY = "active_cbt_session";
export const ACTIVE_CBT_SESSION_EVENT = "alquds-active-cbt-session-change";

const VALID_OPTIONS = new Set<JawabanOption>(["A", "B", "C", "D"]);

export function readActiveCbtSessionRaw(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(ACTIVE_CBT_SESSION_KEY) ?? "";
  } catch {
    return "";
  }
}

export function parseActiveCbtSession(raw: string): ActiveCbtSession | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ActiveCbtSession>;
    if (
      typeof parsed.babId !== "string" ||
      !parsed.babId.trim() ||
      typeof parsed.babJudul !== "string" ||
      !Array.isArray(parsed.questions) ||
      parsed.questions.length === 0 ||
      typeof parsed.startedAt !== "number" ||
      !Number.isFinite(parsed.startedAt) ||
      typeof parsed.endTime !== "number" ||
      !Number.isFinite(parsed.endTime)
    ) {
      return null;
    }

    const sanitizedAnswers: Record<string, JawabanOption> = {};
    if (parsed.answers && typeof parsed.answers === "object") {
      for (const [qId, opt] of Object.entries(parsed.answers)) {
        if (VALID_OPTIONS.has(opt as JawabanOption)) {
          sanitizedAnswers[qId] = opt as JawabanOption;
        }
      }
    }

    const rawIndex =
      typeof parsed.currentIndex === "number" &&
      Number.isFinite(parsed.currentIndex)
        ? Math.floor(parsed.currentIndex)
        : 0;
    const clampedIndex = Math.min(
      Math.max(0, rawIndex),
      parsed.questions.length - 1
    );

    const maharahFilter: CbtMaharahFilter =
      parsed.maharahFilter === "istima" ||
      parsed.maharahFilter === "kalam" ||
      parsed.maharahFilter === "qiroah" ||
      parsed.maharahFilter === "kitabah"
        ? parsed.maharahFilter
        : "semua";

    return {
      babId: parsed.babId,
      babJudul: parsed.babJudul,
      maharahFilter,
      questions: parsed.questions as CBTQuestion[],
      answers: sanitizedAnswers,
      currentIndex: clampedIndex,
      startedAt: parsed.startedAt,
      endTime: parsed.endTime,
    };
  } catch {
    return null;
  }
}

export function readActiveCbtSession(): ActiveCbtSession | null {
  return parseActiveCbtSession(readActiveCbtSessionRaw());
}

export function saveActiveCbtSession(session: ActiveCbtSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      ACTIVE_CBT_SESSION_KEY,
      JSON.stringify(session)
    );
    window.dispatchEvent(new Event(ACTIVE_CBT_SESSION_EVENT));
  } catch {
    // Abaikan jika storage penuh atau diblokir
  }
}

export function updateActiveCbtSessionProgress(patch: {
  answers?: Record<string, JawabanOption>;
  currentIndex?: number;
}): void {
  const existing = readActiveCbtSession();
  if (!existing) return;

  const nextIndex =
    typeof patch.currentIndex === "number" &&
    Number.isFinite(patch.currentIndex)
      ? Math.min(
          Math.max(0, Math.floor(patch.currentIndex)),
          existing.questions.length - 1
        )
      : existing.currentIndex;

  saveActiveCbtSession({
    ...existing,
    answers: patch.answers ?? existing.answers,
    currentIndex: nextIndex,
  });
}

export function clearActiveCbtSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACTIVE_CBT_SESSION_KEY);
    window.dispatchEvent(new Event(ACTIVE_CBT_SESSION_EVENT));
  } catch {
    // Abaikan error storage
  }
}

export function computeRemainingSeconds(endTime: number): number {
  return Math.max(0, Math.floor((endTime - Date.now()) / 1000));
}

function subscribeActiveCbtSession(callback: () => void) {
  const onCustom = () => callback();
  const onStorage = (e: StorageEvent) => {
    if (e.key === ACTIVE_CBT_SESSION_KEY || e.key === null) {
      callback();
    }
  };
  window.addEventListener(ACTIVE_CBT_SESSION_EVENT, onCustom);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(ACTIVE_CBT_SESSION_EVENT, onCustom);
    window.removeEventListener("storage", onStorage);
  };
}

export function useActiveCbtSession(): ActiveCbtSession | null {
  const raw = useSyncExternalStore(
    subscribeActiveCbtSession,
    readActiveCbtSessionRaw,
    () => ""
  );
  return parseActiveCbtSession(raw);
}
