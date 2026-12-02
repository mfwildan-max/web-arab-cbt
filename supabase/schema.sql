-- ==========================================================
-- Al-Quds Arabic Learning & CBT (Nurul Islam Tengaran)
-- Skema Database, Akun Siswa, RPC & Storage Supabase
-- ==========================================================

create extension if not exists pgcrypto;

-- 1. Tabel Akun Pengguna Siswa
create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  username text,
  email text,
  password text,
  has_password boolean not null default false,
  nama_lengkap text not null,
  kelas text not null default '-',
  created_at timestamptz not null default now()
);

-- Migrasi aman jika tabel sudah ada dengan constraint lama
alter table public.students
  alter column username drop not null;
alter table public.students
  alter column email drop not null;
alter table public.students
  alter column password drop not null;
alter table public.students
  add column if not exists has_password boolean not null default false;

update public.students
set
  username = nullif(trim(username), ''),
  email = nullif(trim(email), ''),
  password = nullif(trim(password), ''),
  has_password = (password is not null and trim(password) <> '');

drop index if exists idx_students_username_lower;
create unique index if not exists idx_students_username_lower
  on public.students (lower(username))
  where username is not null and trim(username) <> '';

drop index if exists idx_students_email_lower;
create unique index if not exists idx_students_email_lower
  on public.students (lower(email))
  where email is not null and trim(email) <> '';

-- Enkripsi password otomatis dengan bcrypt sebelum insert/update & sinkronkan has_password
create or replace function public.encrypt_student_password()
returns trigger
language plpgsql
as $$
begin
  new.username := nullif(lower(trim(coalesce(new.username, ''))), '');
  new.email := nullif(lower(trim(coalesce(new.email, ''))), '');

  if new.password is null or trim(new.password) = '' then
    new.password := null;
    new.has_password := false;
  else
    if tg_op = 'INSERT' or new.password is distinct from old.password then
      if new.password !~ '^\$2[aby]\$' then
        new.password := crypt(new.password, gen_salt('bf'));
      end if;
    end if;
    new.has_password := true;
  end if;
  return new;
end;
$$;

drop trigger if exists trg_encrypt_student_password on public.students;
create trigger trg_encrypt_student_password
  before insert or update on public.students
  for each row execute function public.encrypt_student_password();

-- 2. Tabel Bank Soal CBT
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

-- 3. Tabel Hasil Ujian CBT Siswa
create table if not exists public.cbt_results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid references public.students(id) on delete set null,
  nama_siswa text not null,
  kelas text not null,
  bab_id text not null,
  bab_judul text not null default '',
  maharah_filter text not null default 'semua',
  skor integer not null,
  jumlah_benar integer not null,
  total_soal integer not null,
  durasi_detik integer not null default 0,
  jawaban_detail jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.cbt_results
  add column if not exists student_id uuid references public.students(id) on delete set null;
alter table public.cbt_results
  add column if not exists maharah_filter text not null default 'semua';

create index if not exists idx_cbt_results_bab_created
  on public.cbt_results (bab_id, created_at desc);

create index if not exists idx_cbt_results_student
  on public.cbt_results (student_id, created_at desc);

-- 4. Tabel Aktivitas & Daftar Siswa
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

-- 4b. Tabel Pengaturan Aplikasi (Kontrol Akses Try Out)
create table if not exists public.app_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

insert into public.app_settings (key, value)
values (
  'tryout_access',
  '{"tryout-1": true, "tryout-2": false, "tryout-3": false}'::jsonb
)
on conflict (key) do nothing;

-- 5. RPC Autentikasi Siswa & Sinkronisasi Riwayat CBT
drop function if exists public.student_quick_entry(text, text);
create or replace function public.student_quick_entry(
  p_nama_lengkap text,
  p_kelas text
)
returns table (
  id uuid,
  username text,
  email text,
  nama_lengkap text,
  kelas text,
  has_password boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_nama text := trim(coalesce(p_nama_lengkap, ''));
  v_kelas text := trim(coalesce(p_kelas, ''));
  v_existing record;
begin
  if v_nama = '' or v_kelas = '' then
    raise exception 'Nama lengkap dan kelas wajib diisi.';
  end if;

  -- Cek apakah siswa dengan nama & kelas sama sudah ada
  select s.id, s.username, s.email, s.nama_lengkap, s.kelas,
         (s.has_password or (s.password is not null and trim(s.password) <> '')) as pwd_set
  into v_existing
  from public.students s
  where lower(trim(s.nama_lengkap)) = lower(v_nama)
    and lower(trim(s.kelas)) = lower(v_kelas)
  order by (s.password is not null and trim(s.password) <> '') desc, s.created_at asc
  limit 1;

  if found then
    return query
    select v_existing.id,
           v_existing.username,
           v_existing.email,
           v_existing.nama_lengkap,
           v_existing.kelas,
           coalesce(v_existing.pwd_set, false);
    return;
  end if;

  return query
  insert into public.students (nama_lengkap, kelas)
  values (v_nama, v_kelas)
  returning students.id,
            students.username,
            students.email,
            students.nama_lengkap,
            students.kelas,
            students.has_password;
end;
$$;

drop function if exists public.student_login(text, text);
create or replace function public.student_login(
  p_identifier text,
  p_password text
)
returns table (
  id uuid,
  username text,
  email text,
  nama_lengkap text,
  kelas text,
  has_password boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ident text := lower(trim(coalesce(p_identifier, '')));
begin
  if v_ident = '' or coalesce(p_password, '') = '' then
    return;
  end if;

  return query
  select s.id,
         s.username,
         s.email,
         s.nama_lengkap,
         s.kelas,
         true as has_password
  from public.students s
  where (
    lower(trim(coalesce(s.username, ''))) = v_ident
    or lower(trim(coalesce(s.email, ''))) = v_ident
    or lower(trim(coalesce(s.nama_lengkap, ''))) = v_ident
  )
    and s.password is not null
    and trim(s.password) <> ''
    and s.password = crypt(p_password, s.password)
  order by s.created_at desc
  limit 1;
end;
$$;

drop function if exists public.student_setup_credentials(uuid, text, text, text);
create or replace function public.student_setup_credentials(
  p_student_id uuid,
  p_username text,
  p_email text,
  p_password text
)
returns table (
  id uuid,
  username text,
  email text,
  nama_lengkap text,
  kelas text,
  has_password boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text := nullif(lower(trim(coalesce(p_username, ''))), '');
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_password text := coalesce(p_password, '');
begin
  if p_student_id is null then
    raise exception 'ID siswa tidak valid.';
  end if;

  if v_username is null or length(v_username) < 3 then
    raise exception 'Username wajib diisi (minimal 3 karakter).';
  end if;

  if length(trim(v_password)) < 4 then
    raise exception 'Password wajib diisi minimal 4 karakter.';
  end if;

  if not exists (select 1 from public.students s where s.id = p_student_id) then
    raise exception 'Data siswa tidak ditemukan.';
  end if;

  if exists (
    select 1 from public.students s
    where s.id <> p_student_id
      and lower(trim(coalesce(s.username, ''))) = v_username
  ) then
    raise exception 'Username "%" sudah dipakai pengguna lain.', v_username;
  end if;

  if v_email is not null and exists (
    select 1 from public.students s
    where s.id <> p_student_id
      and lower(trim(coalesce(s.email, ''))) = v_email
  ) then
    raise exception 'Email "%" sudah dipakai pengguna lain.', v_email;
  end if;

  return query
  update public.students as s
  set
    username = v_username,
    email = coalesce(v_email, s.email),
    password = v_password
  where s.id = p_student_id
  returning s.id, s.username, s.email, s.nama_lengkap, s.kelas, s.has_password;
end;
$$;

drop function if exists public.student_register(text, text, text, text, text);
create or replace function public.student_register(
  p_username text,
  p_email text,
  p_password text,
  p_nama_lengkap text,
  p_kelas text
)
returns table (
  id uuid,
  username text,
  email text,
  nama_lengkap text,
  kelas text,
  has_password boolean
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_username text := lower(trim(coalesce(p_username, '')));
  v_email text := nullif(lower(trim(coalesce(p_email, ''))), '');
  v_nama text := trim(coalesce(p_nama_lengkap, ''));
  v_kelas text := trim(coalesce(p_kelas, ''));
begin
  if v_username = '' or coalesce(p_password, '') = '' or v_nama = '' or v_kelas = '' then
    raise exception 'Username, password, nama lengkap, dan kelas wajib diisi.';
  end if;

  if exists (select 1 from public.students s where lower(trim(coalesce(s.username, ''))) = v_username) then
    raise exception 'Username "%" sudah terdaftar.', v_username;
  end if;

  if v_email is not null and exists (select 1 from public.students s where lower(trim(coalesce(s.email, ''))) = v_email) then
    raise exception 'Email "%" sudah terdaftar.', v_email;
  end if;

  return query
  insert into public.students (username, email, password, nama_lengkap, kelas)
  values (v_username, v_email, p_password, v_nama, v_kelas)
  returning students.id, students.username, students.email, students.nama_lengkap, students.kelas, students.has_password;
end;
$$;

create or replace function public.get_student_cbt_history(
  p_student_id uuid,
  p_nama text
)
returns table (
  id uuid,
  student_id uuid,
  nama_siswa text,
  kelas text,
  bab_id text,
  bab_judul text,
  maharah_filter text,
  skor integer,
  jumlah_benar integer,
  total_soal integer,
  durasi_detik integer,
  created_at timestamptz
)
language sql
security definer
set search_path = public
as $$
  select
    r.id,
    r.student_id,
    r.nama_siswa,
    r.kelas,
    r.bab_id,
    r.bab_judul,
    r.maharah_filter,
    r.skor,
    r.jumlah_benar,
    r.total_soal,
    r.durasi_detik,
    r.created_at
  from public.cbt_results r
  where (p_student_id is not null and r.student_id = p_student_id)
     or (r.student_id is null and lower(trim(r.nama_siswa)) = lower(trim(coalesce(p_nama, ''))))
  order by r.created_at desc
  limit 100;
$$;

grant execute on function public.student_quick_entry(text, text) to anon, authenticated;
grant execute on function public.student_login(text, text) to anon, authenticated;
grant execute on function public.student_setup_credentials(uuid, text, text, text) to anon, authenticated;
grant execute on function public.student_register(text, text, text, text, text) to anon, authenticated;
grant execute on function public.get_student_cbt_history(uuid, text) to anon, authenticated;

-- 6. Row Level Security (RLS)
alter table public.students enable row level security;
alter table public.cbt_questions enable row level security;
alter table public.cbt_results enable row level security;
alter table public.student_activities enable row level security;
alter table public.app_settings enable row level security;

create policy "Public read app_settings"
  on public.app_settings for select
  using (true);

create policy "Authenticated manage app_settings"
  on public.app_settings for all
  to authenticated
  using (true)
  with check (true);

-- Hanya Admin (authenticated) yang bisa membaca/mengelola tabel students secara langsung
create policy "Authenticated manage students"
  on public.students for all
  to authenticated
  using (true)
  with check (true);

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

-- 7. Storage Bucket untuk Gambar & Audio Soal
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
