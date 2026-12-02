import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

interface StudentActivityBody {
  nama_siswa?: unknown;
  kelas?: unknown;
  aktivitas?: unknown;
  bab_terakhir?: unknown;
}

export async function POST(request: Request) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const supabaseKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    "";

  if (!supabaseUrl || !supabaseKey || supabaseUrl.includes("your-project")) {
    return NextResponse.json({ ok: true, skipped: true });
  }

  let body: StudentActivityBody;
  try {
    body = (await request.json()) as StudentActivityBody;
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const nama_siswa =
    typeof body.nama_siswa === "string" ? body.nama_siswa.trim() : "";
  const kelas = typeof body.kelas === "string" ? body.kelas.trim() : "-";
  const aktivitas =
    typeof body.aktivitas === "string" ? body.aktivitas.trim() : "";
  const bab_terakhir =
    typeof body.bab_terakhir === "string" && body.bab_terakhir.trim()
      ? body.bab_terakhir.trim()
      : "-";

  if (!nama_siswa || !aktivitas) {
    return NextResponse.json(
      { error: "nama_siswa dan aktivitas wajib diisi." },
      { status: 400 }
    );
  }

  const client = createClient(supabaseUrl, supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { error } = await client.from("student_activities").insert({
    nama_siswa,
    kelas: kelas || "-",
    aktivitas,
    bab_terakhir,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Gagal mencatat aktivitas siswa." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
