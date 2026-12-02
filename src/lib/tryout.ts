import { getSupabaseClient } from "@/lib/supabase";
import type { BabMateri } from "@/types/materi";

export type TryoutPackageId = "tryout-1" | "tryout-2" | "tryout-3";

export type TryoutAccessMap = Record<TryoutPackageId, boolean>;

export const TRYOUT_KKM_SCORE = 75;

export const DEFAULT_TRYOUT_ACCESS: TryoutAccessMap = {
  "tryout-1": true,
  "tryout-2": false,
  "tryout-3": false,
};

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

export function normalizeTryoutAccess(raw: unknown): TryoutAccessMap {
  if (!raw || typeof raw !== "object") {
    return { ...DEFAULT_TRYOUT_ACCESS };
  }
  const obj = raw as Record<string, unknown>;
  return {
    "tryout-1":
      typeof obj["tryout-1"] === "boolean"
        ? obj["tryout-1"]
        : DEFAULT_TRYOUT_ACCESS["tryout-1"],
    "tryout-2":
      typeof obj["tryout-2"] === "boolean"
        ? obj["tryout-2"]
        : DEFAULT_TRYOUT_ACCESS["tryout-2"],
    "tryout-3":
      typeof obj["tryout-3"] === "boolean"
        ? obj["tryout-3"]
        : DEFAULT_TRYOUT_ACCESS["tryout-3"],
  };
}

export async function fetchTryoutAccess(): Promise<TryoutAccessMap> {
  const client = getSupabaseClient();
  if (!client) return { ...DEFAULT_TRYOUT_ACCESS };

  try {
    const { data, error } = await client
      .from("app_settings")
      .select("value")
      .eq("key", "tryout_access")
      .maybeSingle();

    if (error || !data) return { ...DEFAULT_TRYOUT_ACCESS };
    return normalizeTryoutAccess((data as { value?: unknown }).value);
  } catch {
    return { ...DEFAULT_TRYOUT_ACCESS };
  }
}

export async function saveTryoutAccess(
  next: TryoutAccessMap
): Promise<{ ok: boolean; error?: string }> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, error: "Konfigurasi Supabase belum tersedia." };
  }

  try {
    const { error } = await client.from("app_settings").upsert(
      {
        key: "tryout_access",
        value: next,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "key" }
    );

    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error:
        err instanceof Error
          ? err.message
          : "Gagal menyimpan pengaturan akses Try Out.",
    };
  }
}
