export type MaharahType = "qiroah" | "istima" | "kitabah" | "kalam";

export type DifficultyLevel = "mudah" | "menengah" | "sulit";

export type JawabanOption = "A" | "B" | "C" | "D";

export interface MufrodatItem {
  id: string | number;
  arab: string;
  arti: string;
}

export interface KalamDialogItem {
  pembicara: string;
  arab: string;
  arti: string;
}

export interface KalamSection {
  judul_arab: string;
  dialog: KalamDialogItem[];
}

export interface QawaidAturanItem {
  judul: string;
  contoh_arab: string;
}

export interface QawaidSection {
  judul_arab: string;
  judul_id: string;
  penjelasan: string;
  aturan: QawaidAturanItem[];
}

export interface QiraahSection {
  judul_arab: string;
  paragraf_arab: string[];
  terjemahan: string[];
}

export interface TadribItem {
  no: number;
  soal_arab: string;
  jawaban_arab: string;
  penjelasan: string;
}

export interface TadribSection {
  id: string;
  judul: string;
  judul_arab: string;
  perintah_arab: string;
  perintah_id: string;
  pilihan_kata: string[];
  items: TadribItem[];
}

export interface BabCbtSection {
  durasi_menit?: number;
  soal?: CBTQuestion[];
}

export interface BabMateri {
  id: string;
  nomor: number;
  judul: string;
  judul_arab: string;
  deskripsi: string;
  status: string;
  mufrodat: MufrodatItem[];
  kalam?: KalamSection | null;
  qawaid?: QawaidSection | null;
  qiraah: QiraahSection;
  tadribat?: TadribSection[] | null;
  cbt?: BabCbtSection | null;
}

export interface CBTQuestion {
  id: string;
  bab_id: string;
  maharah: MaharahType;
  instruksi: string;
  stimulus_teks?: string | null;
  pertanyaan_arab: string;
  gambar_url?: string | null;
  audio_url?: string | null;
  opsi_a: string;
  opsi_b: string;
  opsi_c: string;
  opsi_d: string;
  jawaban_benar: JawabanOption;
  pembahasan: string;
  created_at?: string;
}

export interface MateriDataset {
  platform?: {
    nama: string;
    deskripsi: string;
  };
  bab: BabMateri[];
  soal?: CBTQuestion[];
}

export interface JawabanDetailItem {
  question_id: string;
  maharah: MaharahType;
  jawaban_siswa: JawabanOption | null;
  jawaban_benar: JawabanOption;
  benar: boolean;
}

export interface CBTResult {
  id?: string;
  student_id?: string | null;
  nama_siswa: string;
  kelas: string;
  bab_id: string;
  bab_judul?: string;
  maharah_filter?: string;
  skor: number;
  jumlah_benar: number;
  total_soal: number;
  durasi_detik: number;
  jawaban_detail?: JawabanDetailItem[];
  created_at?: string;
}

export interface LocalCBTHistoryItem {
  id: string;
  student_id?: string;
  nama_siswa: string;
  kelas: string;
  bab_id: string;
  bab_judul: string;
  maharah_filter: string;
  maharahFilter?: string;
  jumlah_soal: number;
  jawaban_benar_count: number;
  skor: number;
  tanggal: string;
}

export interface StudentAccount {
  id: string;
  username: string | null;
  email: string | null;
  nama_lengkap: string;
  kelas: string;
  has_password?: boolean;
  created_at?: string;
}

export interface StudentActivity {
  id?: string;
  nama_siswa: string;
  kelas: string;
  aktivitas: string;
  bab_terakhir: string;
  created_at?: string;
}
