import type { BabMateri } from "@/types/materi";

export type TryoutPackageId = "tryout-1" | "tryout-2" | "tryout-3";

export interface TryoutPackage {
  id: TryoutPackageId;
  nomor: number;
  label: string;
  judul_arab: string;
  deskripsi: string;
}

export const TRYOUT_PACKAGES: readonly TryoutPackage[] = [
  {
    id: "tryout-1",
    nomor: 1,
    label: "Try Out 1",
    judul_arab: "الِاخْتِبَارُ التَّجْرِيبِيُّ الْأَوَّلُ",
    deskripsi: "Simulasi ujian gabungan materi Bab 1–4 (Paket 1)",
  },
  {
    id: "tryout-2",
    nomor: 2,
    label: "Try Out 2",
    judul_arab: "الِاخْتِبَارُ التَّجْرِيبِيُّ الثَّانِي",
    deskripsi: "Simulasi ujian gabungan materi Bab 1–4 (Paket 2)",
  },
  {
    id: "tryout-3",
    nomor: 3,
    label: "Try Out 3",
    judul_arab: "الِاخْتِبَارُ التَّجْرِيبِيُّ الثَّالِثُ",
    deskripsi: "Simulasi ujian gabungan materi Bab 1–4 (Paket 3)",
  },
] as const;

export function isTryoutBabId(babId: string): babId is TryoutPackageId {
  return TRYOUT_PACKAGES.some((pkg) => pkg.id === babId);
}

export function getTryoutPackageById(
  babId: string
): TryoutPackage | undefined {
  return TRYOUT_PACKAGES.find((pkg) => pkg.id === babId);
}

export function getBabOrTryoutTitle(
  babId: string,
  allBab: readonly BabMateri[]
): string {
  const tryout = getTryoutPackageById(babId);
  if (tryout) {
    return `${tryout.label} (Gabungan Bab 1–4)`;
  }
  const bab = allBab.find((b) => b.id === babId);
  return bab ? `Bab ${bab.nomor}: ${bab.judul}` : babId;
}
