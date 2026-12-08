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
      "bg-blue-50 text-blue-700 border-blue-200/80 dark:bg-blue-500/15 dark:text-blue-300 dark:border-blue-500/30",
  },
  istima: {
    value: "istima",
    label: "Maharah Istima'",
    shortLabel: "Istima'",
    badgeClass:
      "bg-indigo-50 text-indigo-700 border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30",
  },
  kitabah: {
    value: "kitabah",
    label: "Maharah Kitabah",
    shortLabel: "Kitabah",
    badgeClass:
      "bg-amber-50 text-amber-700 border-amber-200/80 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30",
  },
  kalam: {
    value: "kalam",
    label: "Maharah Kalam",
    shortLabel: "Kalam",
    badgeClass:
      "bg-teal-50 text-teal-700 border-teal-200/80 dark:bg-teal-500/15 dark:text-teal-300 dark:border-teal-500/30",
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
