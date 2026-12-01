import type { MaharahType } from "@/types/materi";

export interface MaharahMeta {
  value: MaharahType;
  label: string;
  shortLabel: string;
  badgeClass: string;
}

export const MAHARAH_META: Record<MaharahType, MaharahMeta> = {
  qiroah: {
    value: "qiroah",
    label: "Maharah Qira'ah",
    shortLabel: "Qira'ah",
    badgeClass:
      "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
  },
  istima: {
    value: "istima",
    label: "Maharah Istima'",
    shortLabel: "Istima'",
    badgeClass:
      "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30",
  },
  kitabah: {
    value: "kitabah",
    label: "Maharah Kitabah",
    shortLabel: "Kitabah",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  },
  kalam: {
    value: "kalam",
    label: "Maharah Kalam",
    shortLabel: "Kalam",
    badgeClass:
      "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30",
  },
};

export const MAHARAH_OPTIONS: MaharahMeta[] = [
  MAHARAH_META.qiroah,
  MAHARAH_META.istima,
  MAHARAH_META.kitabah,
  MAHARAH_META.kalam,
];

export function getMaharahMeta(maharah: string): MaharahMeta {
  if (maharah in MAHARAH_META) {
    return MAHARAH_META[maharah as MaharahType];
  }
  return MAHARAH_META.qiroah;
}
