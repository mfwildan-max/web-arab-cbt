import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

interface CbtSubmitBody {
  student_id?: unknown;
  nama_siswa?: unknown;
  kelas?: unknown;
  bab_id?: unknown;
  bab_judul?: unknown;
  maharah_filter?: unknown;
  skor?: unknown;
  jumlah_benar?: unknown;
  total_soal?: unknown;
  durasi_detik?: unknown;
  jawaban_detail?: unknown;
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";

  if (!supabaseUrl || !supabaseKey || supabaseUrl.includes("your-project")) {
    return NextResponse.json(
      { error: "Supabase belum dikonfigurasi pada server." },
      { status: 500 }
    );
  }

  let body: CbtSubmitBody;
  try {
    body = (await request.json()) as CbtSubmitBody;
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const student_id =
    typeof body.student_id === "string" && body.student_id.trim()
      ? body.student_id.trim()
      : null;
  const nama_siswa =
    typeof body.nama_siswa === "string" ? body.nama_siswa.trim() : "";
  const kelas = typeof body.kelas === "string" ? body.kelas.trim() : "-";
  const bab_id = typeof body.bab_id === "string" ? body.bab_id.trim() : "";
  const bab_judul =
    typeof body.bab_judul === "string" ? body.bab_judul.trim() : "";
  const maharah_filter =
    typeof body.maharah_filter === "string" && body.maharah_filter.trim()
      ? body.maharah_filter.trim()
      : "semua";
  const skor = Number(body.skor);
  const jumlah_benar = Number(body.jumlah_benar);
  const total_soal = Number(body.total_soal);
  const durasi_detik = Number(body.durasi_detik) || 0;
  const jawaban_detail = Array.isArray(body.jawaban_detail)
    ? body.jawaban_detail
    : [];

  if (
    !nama_siswa ||
    !bab_id ||
    !Number.isFinite(skor) ||
    !Number.isFinite(jumlah_benar) ||
    !Number.isFinite(total_soal)
  ) {
    return NextResponse.json(
      { error: "Data hasil ujian CBT tidak lengkap." },
      { status: 400 }
    );
  }

  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const payload = {
    ...(student_id ? { student_id } : {}),
    nama_siswa,
    kelas: kelas || "-",
    bab_id,
    bab_judul,
    maharah_filter,
    skor: Math.round(skor),
    jumlah_benar: Math.round(jumlah_benar),
    total_soal: Math.round(total_soal),
    durasi_detik: Math.max(0, Math.round(durasi_detik)),
    jawaban_detail,
  };

  const { error } = await client.from("cbt_results").insert(payload);
  if (error) {
    return NextResponse.json(
      {
        error: `${error.message}${error.details ? ` (${error.details})` : ""}`,
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
