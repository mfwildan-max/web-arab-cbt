-- ==========================================================
-- Al-Quds Arabic Learning & CBT (Nurul Islam Tengaran)
-- Skema Database & Storage Supabase
-- ==========================================================

-- 1. Tabel Bank Soal CBT
create table if not exists public.cbt_questions (
  id uuid primary key default gen_random_uuid(),
  bab_id text not null,
  maharah text not null check (maharah in ('qiroah', 'istima', 'kitabah', 'kalam')),
  instruksi text not null,
  stimulus_teks text,
  pertanyaan_arab text not null,
  gambar_url text,
  audio_url text,
  opsi_a text not null,
  opsi_b text not null,
  opsi_c text not null,
  opsi_d text not null,
  jawaban_benar text not null check (jawaban_benar in ('A', 'B', 'C', 'D')),
  pembahasan text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_cbt_questions_bab_maharah
  on public.cbt_questions (bab_id, maharah);

-- 2. Tabel Hasil Ujian CBT Siswa
create table if not exists public.cbt_results (
  id uuid primary key default gen_random_uuid(),
  nama_siswa text not null,
  kelas text not null,
  bab_id text not null,
  bab_judul text not null default '',
  skor integer not null,
  jumlah_benar integer not null,
  total_soal integer not null,
  durasi_detik integer not null default 0,
  jawaban_detail jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists idx_cbt_results_bab_created
  on public.cbt_results (bab_id, created_at desc);

-- 3. Tabel Aktivitas & Daftar Siswa
create table if not exists public.student_activities (
  id uuid primary key default gen_random_uuid(),
  nama_siswa text not null,
  kelas text not null,
  aktivitas text not null,
  bab_terakhir text not null default '-',
  created_at timestamptz not null default now()
);

create index if not exists idx_student_activities_created
  on public.student_activities (created_at desc);

-- 4. Row Level Security (RLS)
alter table public.cbt_questions enable row level security;
alter table public.cbt_results enable row level security;
alter table public.student_activities enable row level security;

-- Siswa & publik boleh membaca soal CBT
create policy "Public read cbt_questions"
  on public.cbt_questions for select
  using (true);

-- Hanya Admin (authenticated) yang bisa menambah/edit/hapus soal
create policy "Authenticated manage cbt_questions"
  on public.cbt_questions for all
  to authenticated
  using (true)
  with check (true);

-- Siswa boleh mengirim hasil ujian CBT
create policy "Public insert cbt_results"
  on public.cbt_results for insert
  with check (true);

-- Admin (authenticated) boleh melihat dan menghapus rekap skor
create policy "Authenticated read cbt_results"
  on public.cbt_results for select
  to authenticated
  using (true);

create policy "Authenticated delete cbt_results"
  on public.cbt_results for delete
  to authenticated
  using (true);

-- Siswa boleh mencatat aktivitas masuk & membaca materi
create policy "Public insert student_activities"
  on public.student_activities for insert
  with check (true);

-- Admin (authenticated) boleh membaca dan menghapus log aktivitas siswa
create policy "Authenticated read student_activities"
  on public.student_activities for select
  to authenticated
  using (true);

create policy "Authenticated delete student_activities"
  on public.student_activities for delete
  to authenticated
  using (true);

-- 4. Storage Bucket untuk Gambar & Audio Soal
insert into storage.buckets (id, name, public)
values ('cbt-media', 'cbt-media', true)
on conflict (id) do nothing;

create policy "Public read cbt-media"
  on storage.objects for select
  using (bucket_id = 'cbt-media');

create policy "Authenticated upload cbt-media"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'cbt-media');

create policy "Authenticated delete cbt-media"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'cbt-media');
