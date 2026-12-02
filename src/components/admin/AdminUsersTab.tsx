"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { downloadCsvFile } from "@/lib/csv";
import { formatSupabaseError, getSupabaseClient } from "@/lib/supabase";
import type { StudentAccount } from "@/types/materi";

interface ParsedCsvStudentRow {
  lineNumber: number;
  username: string;
  email: string;
  password: string;
  nama_lengkap: string;
  kelas: string;
}

interface InvalidCsvRow {
  lineNumber: number;
  rawPreview: string;
  reason: string;
}

interface CsvImportPreview {
  fileName: string;
  delimiter: "," | ";";
  validRows: ParsedCsvStudentRow[];
  invalidRows: InvalidCsvRow[];
}

interface CsvImportResult {
  successCount: number;
  failedItems: { lineNumber: number; identifier: string; reason: string }[];
}

function splitCsvLine(line: string, delimiter: "," | ";"): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = "";
    } else {
      current += ch;
    }
  }

  result.push(current.trim());
  return result;
}

function detectCsvDelimiter(headerLine: string): "," | ";" {
  let commaCount = 0;
  let semiCount = 0;
  let inQuotes = false;

  for (const ch of headerLine) {
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commaCount += 1;
      if (ch === ";") semiCount += 1;
    }
  }

  return semiCount > commaCount ? ";" : ",";
}

function parseUsersCsvText(
  text: string,
  fileName: string
): { preview: CsvImportPreview | null; error: string | null } {
  const cleaned = text.replace(/^\uFEFF/, "");
  const lines = cleaned
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim().length > 0);

  if (lines.length === 0) {
    return { preview: null, error: "File CSV kosong." };
  }

  const headerLine = lines[0];
  const delimiter = detectCsvDelimiter(headerLine);
  const rawHeaders = splitCsvLine(headerLine, delimiter).map((h) =>
    h
      .trim()
      .toLowerCase()
      .replace(/^["']|["']$/g, "")
      .replace(/\s+/g, "_")
  );

  const idxUsername = rawHeaders.indexOf("username");
  const idxEmail = rawHeaders.indexOf("email");
  const idxPassword = rawHeaders.indexOf("password");
  const idxNamaLengkap =
    rawHeaders.indexOf("nama_lengkap") >= 0
      ? rawHeaders.indexOf("nama_lengkap")
      : rawHeaders.indexOf("nama");
  const idxKelas = rawHeaders.indexOf("kelas");

  const missingHeaders: string[] = [];
  if (idxUsername < 0) missingHeaders.push("username");
  if (idxEmail < 0) missingHeaders.push("email");
  if (idxPassword < 0) missingHeaders.push("password");

  if (missingHeaders.length > 0) {
    return {
      preview: null,
      error: `Kolom wajib tidak ditemukan di header CSV: ${missingHeaders.join(", ")}. Gunakan Template CSV yang tersedia.`,
    };
  }

  const validRows: ParsedCsvStudentRow[] = [];
  const invalidRows: InvalidCsvRow[] = [];

  for (let i = 1; i < lines.length; i += 1) {
    const lineNumber = i + 1;
    const cols = splitCsvLine(lines[i], delimiter);

    const username = (cols[idxUsername] ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "");
    const email = (cols[idxEmail] ?? "").trim().toLowerCase();
    const password = (cols[idxPassword] ?? "").trim();
    const namaLengkap =
      idxNamaLengkap >= 0
        ? (cols[idxNamaLengkap] ?? "").trim()
        : username;
    const kelas = idxKelas >= 0 ? (cols[idxKelas] ?? "").trim() : "Umum";

    if (!username || username.length < 3) {
      invalidRows.push({
        lineNumber,
        rawPreview: username || lines[i].slice(0, 40),
        reason: "Username kosong atau kurang dari 3 karakter.",
      });
      continue;
    }

    if (!email || !email.includes("@")) {
      invalidRows.push({
        lineNumber,
        rawPreview: email || username,
        reason: "Email kosong atau format tidak valid.",
      });
      continue;
    }

    if (!password || password.length < 4) {
      invalidRows.push({
        lineNumber,
        rawPreview: username,
        reason: "Password kosong atau kurang dari 4 karakter.",
      });
      continue;
    }

    validRows.push({
      lineNumber,
      username,
      email,
      password,
      nama_lengkap: namaLengkap || username,
      kelas: kelas || "Umum",
    });
  }

  return {
    preview: {
      fileName,
      delimiter,
      validRows,
      invalidRows,
    },
    error: null,
  };
}

function formatDateId(iso?: string): string {
  if (!iso) return "-";
  try {
    return new Intl.DateTimeFormat("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function AdminUsersTab() {
  const [users, setUsers] = useState<StudentAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [actionBanner, setActionBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterKelas, setFilterKelas] = useState("all");

  // Modal Tambah / Edit
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<StudentAccount | null>(null);
  const [formUsername, setFormUsername] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [formNamaLengkap, setFormNamaLengkap] = useState("");
  const [formKelas, setFormKelas] = useState("");
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  // Hapus user
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Import CSV state
  const csvInputRef = useRef<HTMLInputElement | null>(null);
  const [csvPreview, setCsvPreview] = useState<CsvImportPreview | null>(null);
  const [csvImporting, setCsvImporting] = useState(false);
  const [csvImportResult, setCsvImportResult] =
    useState<CsvImportResult | null>(null);

  const loadUsersFromDb = useCallback(async () => {
    const client = getSupabaseClient();
    if (!client) {
      return {
        rows: [] as StudentAccount[],
        errText: "Konfigurasi Supabase belum tersedia.",
      };
    }

    try {
      const { data, error } = await client
        .from("students")
        .select(
          "id, username, email, nama_lengkap, kelas, has_password, created_at"
        )
        .order("created_at", { ascending: false });

      if (error) throw error;
      return { rows: (data ?? []) as StudentAccount[], errText: "" };
    } catch (err) {
      return {
        rows: [] as StudentAccount[],
        errText: formatSupabaseError(
          err,
          "Gagal memuat daftar pengguna dari tabel students."
        ),
      };
    }
  }, []);

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    setErrorMsg("");
    const { rows, errText } = await loadUsersFromDb();
    if (errText) {
      setErrorMsg(errText);
    } else {
      setUsers(rows);
    }
    setLoading(false);
  }, [loadUsersFromDb]);

  useEffect(() => {
    let active = true;
    void loadUsersFromDb().then(({ rows, errText }) => {
      if (!active) return;
      if (errText) {
        setErrorMsg(errText);
      } else {
        setUsers(rows);
      }
      setLoading(false);
    });
    return () => {
      active = false;
    };
  }, [loadUsersFromDb]);

  const classOptions = useMemo(() => {
    const set = new Set<string>();
    for (const u of users) {
      if (u.kelas?.trim()) set.add(u.kelas.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, "id"));
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (filterKelas !== "all" && u.kelas.trim() !== filterKelas) {
        return false;
      }
      if (!q) return true;
      return (
        u.nama_lengkap.toLowerCase().includes(q) ||
        (u.username ?? "").toLowerCase().includes(q) ||
        (u.email ?? "").toLowerCase().includes(q) ||
        u.kelas.toLowerCase().includes(q)
      );
    });
  }, [users, filterKelas, searchQuery]);

  const openAddModal = () => {
    setEditingUser(null);
    setFormUsername("");
    setFormEmail("");
    setFormPassword("");
    setShowFormPassword(false);
    setFormNamaLengkap("");
    setFormKelas("");
    setFormError("");
    setIsFormOpen(true);
  };

  const openEditModal = (user: StudentAccount) => {
    setEditingUser(user);
    setFormUsername(user.username ?? "");
    setFormEmail(user.email ?? "");
    setFormPassword("");
    setShowFormPassword(false);
    setFormNamaLengkap(user.nama_lengkap);
    setFormKelas(user.kelas);
    setFormError("");
    setIsFormOpen(true);
  };

  const handleSaveUser = async (e: FormEvent) => {
    e.preventDefault();
    const cleanUsername = formUsername.trim().toLowerCase().replace(/\s+/g, "");
    const cleanEmail = formEmail.trim().toLowerCase();
    const cleanNama = formNamaLengkap.trim();
    const cleanKelas = formKelas.trim();
    const cleanPassword = formPassword;

    if (!editingUser && cleanUsername.length < 3) {
      setFormError("Username minimal 3 karakter tanpa spasi.");
      return;
    }
    if (editingUser && cleanUsername.length > 0 && cleanUsername.length < 3) {
      setFormError("Username minimal 3 karakter tanpa spasi.");
      return;
    }
    if (cleanEmail && (!cleanEmail.includes("@") || !cleanEmail.includes("."))) {
      setFormError("Format email tidak valid.");
      return;
    }
    if (!editingUser && cleanPassword.length < 4) {
      setFormError("Password wajib diisi minimal 4 karakter untuk akun baru.");
      return;
    }
    if (editingUser && cleanPassword.length > 0 && cleanPassword.length < 4) {
      setFormError("Password baru minimal 4 karakter.");
      return;
    }
    if (!cleanNama) {
      setFormError("Nama lengkap wajib diisi.");
      return;
    }
    if (!cleanKelas) {
      setFormError("Kelas wajib diisi.");
      return;
    }

    const client = getSupabaseClient();
    if (!client) {
      setFormError("Konfigurasi Supabase belum tersedia.");
      return;
    }

    setFormSubmitting(true);
    setFormError("");
    setActionBanner(null);

    try {
      if (editingUser) {
        const updatePayload: Record<string, string | null> = {
          username: cleanUsername || null,
          email: cleanEmail || null,
          nama_lengkap: cleanNama,
          kelas: cleanKelas,
        };
        if (cleanPassword.length > 0) {
          updatePayload.password = cleanPassword;
        }

        const { error } = await client
          .from("students")
          .update(updatePayload)
          .eq("id", editingUser.id);

        if (error) throw error;
        setActionBanner({
          type: "success",
          text: `Data pengguna "${cleanNama}" berhasil diperbarui.`,
        });
      } else {
        const { error } = await client.from("students").insert({
          username: cleanUsername,
          email: cleanEmail || null,
          password: cleanPassword,
          nama_lengkap: cleanNama,
          kelas: cleanKelas,
        });

        if (error) throw error;
        setActionBanner({
          type: "success",
          text: `Pengguna baru "${cleanNama}" berhasil ditambahkan.`,
        });
      }

      setIsFormOpen(false);
      await fetchUsers();
    } catch (err) {
      const msg = formatSupabaseError(err, "Gagal menyimpan data pengguna.");
      const lower = msg.toLowerCase();
      if (
        lower.includes("23505") ||
        lower.includes("duplicate") ||
        lower.includes("unique")
      ) {
        setFormError("Username atau email sudah dipakai pengguna lain.");
      } else {
        setFormError(msg);
      }
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleDeleteUser = async (user: StudentAccount) => {
    if (
      !window.confirm(
        `Hapus akun "${user.nama_lengkap}" (@${user.username})?\nTindakan ini tidak dapat dibatalkan.`
      )
    ) {
      return;
    }

    const client = getSupabaseClient();
    if (!client) return;

    setDeletingId(user.id);
    setActionBanner(null);
    try {
      const { error } = await client
        .from("students")
        .delete()
        .eq("id", user.id);

      if (error) throw error;

      setUsers((prev) => prev.filter((item) => item.id !== user.id));
      setActionBanner({
        type: "success",
        text: `Pengguna "${user.nama_lengkap}" berhasil dihapus.`,
      });
    } catch (err) {
      setActionBanner({
        type: "error",
        text: formatSupabaseError(err, "Gagal menghapus pengguna."),
      });
    } finally {
      setDeletingId(null);
    }
  };

  const handleDownloadTemplateCsv = () => {
    const headers = ["username", "email", "password", "nama_lengkap", "kelas"];
    const sampleRow = [
      "ahmad_fauzi",
      "ahmad.fauzi@sekolah.sch.id",
      "Rahasia123",
      "Ahmad Fauzi",
      "X IPA 1",
    ];
    downloadCsvFile("template-pengguna.csv", headers, [sampleRow]);
  };

  const handleExportCsv = () => {
    const headers = [
      "username",
      "email",
      "nama_lengkap",
      "kelas",
      "created_at",
    ];
    const rows = filteredUsers.map((u) => [
      u.username ?? "",
      u.email ?? "",
      u.nama_lengkap,
      u.kelas,
      u.created_at ?? "",
    ]);

    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(`daftar-pengguna-${dateStamp}.csv`, headers, rows);
  };

  const handleCsvFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setActionBanner(null);
    setCsvImportResult(null);

    try {
      const text = await file.text();
      const { preview, error } = parseUsersCsvText(text, file.name);
      if (error || !preview) {
        setCsvPreview(null);
        setActionBanner({
          type: "error",
          text: error ?? "Gagal membaca file CSV.",
        });
        return;
      }

      setCsvPreview(preview);
    } catch (err) {
      setActionBanner({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Tidak dapat membaca file CSV yang dipilih.",
      });
    }
  };

  const handleConfirmCsvImport = async () => {
    if (!csvPreview || csvPreview.validRows.length === 0) return;

    const client = getSupabaseClient();
    if (!client) {
      setActionBanner({
        type: "error",
        text: "Konfigurasi Supabase belum tersedia.",
      });
      return;
    }

    setCsvImporting(true);
    setCsvImportResult(null);
    setActionBanner(null);

    let successCount = 0;
    const failedItems: {
      lineNumber: number;
      identifier: string;
      reason: string;
    }[] = [];

    for (const row of csvPreview.validRows) {
      const { error } = await client.from("students").insert({
        username: row.username,
        email: row.email,
        password: row.password,
        nama_lengkap: row.nama_lengkap,
        kelas: row.kelas,
      });

      if (error) {
        const lower = (error.message ?? "").toLowerCase();
        const friendlyReason =
          lower.includes("23505") ||
          lower.includes("duplicate") ||
          lower.includes("unique")
            ? "Username atau email sudah terdaftar."
            : error.message;
        failedItems.push({
          lineNumber: row.lineNumber,
          identifier: `${row.username} (${row.email})`,
          reason: friendlyReason,
        });
      } else {
        successCount += 1;
      }
    }

    setCsvImportResult({ successCount, failedItems });
    setCsvImporting(false);
    await fetchUsers();
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar & Tombol CSV */}
      <div className="rounded-2xl border border-slate-200/80 bg-white/95 p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900 dark:text-slate-100 sm:text-lg">
              <Users className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              Manajemen Data Pengguna (Siswa)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Total terdaftar:{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {users.length}
              </span>{" "}
              akun • Menampilkan{" "}
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {filteredUsers.length}
              </span>{" "}
              pengguna
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
            >
              <Plus className="h-4 w-4" />
              Tambah Pengguna
            </button>

            <button
              type="button"
              onClick={handleDownloadTemplateCsv}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              Download Template CSV
            </button>

            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 transition hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300 dark:hover:bg-amber-950/70"
            >
              <Upload className="h-4 w-4" />
              Import CSV
            </button>

            <input
              ref={csvInputRef}
              type="file"
              accept=".csv,text/csv"
              onChange={handleCsvFileChange}
              className="hidden"
            />

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredUsers.length === 0}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <Download className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={() => void fetchUsers()}
              disabled={loading}
              aria-label="Muat ulang daftar pengguna"
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
            >
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>

        {/* Pencarian & Filter Kelas */}
        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="relative sm:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama lengkap, username, email, atau kelas..."
              className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-[16px] text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:text-sm"
            />
          </div>

          <select
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            aria-label="Filter kelas pengguna"
            className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-[16px] text-slate-900 outline-none transition focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:text-sm"
          >
            <option value="all">Semua Kelas ({users.length})</option>
            {classOptions.map((kelas) => (
              <option key={kelas} value={kelas}>
                {kelas}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Notifikasi Status / Error */}
      {actionBanner && (
        <div
          role="status"
          className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium ${
            actionBanner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
          }`}
        >
          <div className="flex items-start gap-2">
            {actionBanner.type === "success" ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            )}
            <span>{actionBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionBanner(null)}
            aria-label="Tutup notifikasi"
            className="rounded-lg p-1 opacity-70 hover:opacity-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Panel Pratinjau & Hasil Import CSV */}
      {csvPreview && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 shadow-sm dark:border-amber-800/60 dark:bg-amber-950/25 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-amber-950 dark:text-amber-200">
                <FileSpreadsheet className="h-4 w-4" />
                Pratinjau Import CSV: {csvPreview.fileName}
              </h3>
              <p className="mt-1 text-xs text-amber-800 dark:text-amber-300/90">
                Pemisah terdeteksi:{" "}
                <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono dark:bg-slate-900">
                  {csvPreview.delimiter === ";" ? "Titik Koma (;)" : "Koma (,)"}
                </code>{" "}
                •{" "}
                <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                  {csvPreview.validRows.length} baris valid
                </span>
                {csvPreview.invalidRows.length > 0 && (
                  <>
                    {" "}
                    •{" "}
                    <span className="font-semibold text-rose-700 dark:text-rose-300">
                      {csvPreview.invalidRows.length} baris dilewati
                    </span>
                  </>
                )}
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setCsvPreview(null);
                setCsvImportResult(null);
              }}
              aria-label="Tutup pratinjau import CSV"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-amber-300/70 bg-white/70 text-amber-900 hover:bg-white dark:border-amber-700 dark:bg-slate-900 dark:text-amber-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {csvPreview.invalidRows.length > 0 && (
            <div className="mt-3 max-h-32 overflow-y-auto rounded-xl border border-rose-200 bg-white/90 p-2.5 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-slate-900 dark:text-rose-300">
              <p className="mb-1 font-semibold">
                Baris tidak valid (tidak akan diimpor):
              </p>
              <ul className="space-y-0.5">
                {csvPreview.invalidRows.map((inv) => (
                  <li key={`${inv.lineNumber}-${inv.rawPreview}`}>
                    Baris {inv.lineNumber} ({inv.rawPreview}): {inv.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {csvImportResult && (
            <div className="mt-3 rounded-xl border border-slate-200 bg-white p-3 text-xs dark:border-slate-700 dark:bg-slate-900">
              <p className="font-semibold text-slate-900 dark:text-slate-100">
                Hasil Import: {csvImportResult.successCount} berhasil
                disimpan, {csvImportResult.failedItems.length} gagal.
              </p>
              {csvImportResult.failedItems.length > 0 && (
                <ul className="mt-1.5 max-h-32 space-y-0.5 overflow-y-auto text-rose-600 dark:text-rose-400">
                  {csvImportResult.failedItems.map((fail) => (
                    <li key={`${fail.lineNumber}-${fail.identifier}`}>
                      Baris {fail.lineNumber} — {fail.identifier}: {fail.reason}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleConfirmCsvImport}
              disabled={csvImporting || csvPreview.validRows.length === 0}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {csvImporting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Upload className="h-4 w-4" />
              )}
              {csvImporting
                ? "Mengimpor ke Database..."
                : `Simpan ${csvPreview.validRows.length} Pengguna Valid ke Supabase`}
            </button>
          </div>
        </div>
      )}

      {/* State Error / Loading / Kosong / Tabel & Kartu */}
      {errorMsg ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300">
          {errorMsg}
        </div>
      ) : loading ? (
        <div className="flex min-h-[200px] items-center justify-center rounded-2xl border border-slate-200 bg-white/90 dark:border-slate-800 dark:bg-slate-900">
          <Loader2 className="h-6 w-6 animate-spin text-emerald-600" />
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-8 text-center dark:border-slate-700 dark:bg-slate-900/60">
          <Users className="mx-auto h-9 w-9 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-700 dark:text-slate-200">
            Belum ada data pengguna yang cocok
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Tambahkan pengguna secara manual atau gunakan tombol Import CSV.
          </p>
        </div>
      ) : (
        <>
          {/* Tampilan Tabel Desktop */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900 md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500 dark:border-slate-800 dark:bg-slate-800/60 dark:text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Nama Lengkap</th>
                    <th className="px-4 py-3">Status Akun</th>
                    <th className="px-4 py-3">Username &amp; Email</th>
                    <th className="px-4 py-3">Kelas</th>
                    <th className="px-4 py-3">Tanggal Daftar</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredUsers.map((u) => {
                    const isComplete =
                      Boolean(u.username && u.username.trim().length > 0) &&
                      Boolean(u.has_password);

                    return (
                      <tr
                        key={u.id}
                        className="transition hover:bg-slate-50/80 dark:hover:bg-slate-800/40"
                      >
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                          {u.nama_lengkap}
                        </td>
                        <td className="px-4 py-3">
                          {isComplete ? (
                            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Akun Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300">
                              <ShieldAlert className="h-3.5 w-3.5" />
                              Belum atur akun
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p
                            className={`font-mono text-xs ${
                              u.username
                                ? "text-emerald-700 dark:text-emerald-400"
                                : "italic text-slate-400 dark:text-slate-500"
                            }`}
                          >
                            {u.username ? `@${u.username}` : "Belum ada username"}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {u.email || "-"}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {u.kelas}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs text-slate-500 dark:text-slate-400">
                          {formatDateId(u.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {!isComplete ? (
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-900 transition hover:bg-amber-100 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200 dark:hover:bg-amber-950/80"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                Atur Akun
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u)}
                              disabled={deletingId === u.id}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                            >
                              {deletingId === u.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                              Hapus
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tampilan Kartu Mobile */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredUsers.map((u) => {
              const isComplete =
                Boolean(u.username && u.username.trim().length > 0) &&
                Boolean(u.has_password);

              return (
                <div
                  key={u.id}
                  className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900 dark:text-slate-100">
                        {u.nama_lengkap}
                      </h3>
                      <p
                        className={`truncate font-mono text-xs ${
                          u.username
                            ? "text-emerald-700 dark:text-emerald-400"
                            : "italic text-slate-400 dark:text-slate-500"
                        }`}
                      >
                        {u.username ? `@${u.username}` : "Belum ada username"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {u.kelas}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    {isComplete ? (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-800/60 dark:bg-emerald-950/40 dark:text-emerald-300">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Akun Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-700/60 dark:bg-amber-950/40 dark:text-amber-300">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Belum atur akun
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {formatDateId(u.created_at)}
                    </span>
                  </div>

                  {u.email && (
                    <p className="mt-1.5 truncate text-xs text-slate-600 dark:text-slate-400">
                      {u.email}
                    </p>
                  )}

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-semibold ${
                        !isComplete
                          ? "border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700/60 dark:bg-amber-950/50 dark:text-amber-200"
                          : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                      }`}
                    >
                      {!isComplete ? (
                        <>
                          <KeyRound className="h-3.5 w-3.5" />
                          Atur Akun
                        </>
                      ) : (
                        <>
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDeleteUser(u)}
                      disabled={deletingId === u.id}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 disabled:opacity-50 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                      {deletingId === u.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      Hapus
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      {/* Modal Tambah / Edit Pengguna Manual */}
      {isFormOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={editingUser ? "Edit Pengguna" : "Tambah Pengguna"}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/70 p-4 backdrop-blur-sm"
        >
          <div className="my-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-900 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {editingUser ? "Edit Data Pengguna" : "Tambah Pengguna Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                aria-label="Tutup modal pengguna"
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {formError && (
              <div
                role="alert"
                className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-300"
              >
                {formError}
              </div>
            )}

            <form onSubmit={handleSaveUser} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Username {editingUser ? "(Opsional jika belum diatur)" : "*"}
                </label>
                <input
                  type="text"
                  value={formUsername}
                  onChange={(e) => setFormUsername(e.target.value)}
                  placeholder="ahmad_fauzi"
                  required={!editingUser}
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[16px] text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Email <span className="font-normal text-slate-400">(opsional)</span>
                </label>
                <input
                  type="email"
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="ahmad@sekolah.sch.id (boleh dikosongkan)"
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[16px] text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Password {editingUser ? "(Opsional saat edit)" : "*"}
                </label>
                <div className="relative">
                  <input
                    type={showFormPassword ? "text" : "password"}
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder={
                      editingUser
                        ? "Kosongkan jika tidak ingin mengganti"
                        : "Minimal 4 karakter"
                    }
                    required={!editingUser}
                    className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-3 pr-11 text-[16px] text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFormPassword((prev) => !prev)}
                    aria-label={
                      showFormPassword
                        ? "Sembunyikan password"
                        : "Lihat password"
                    }
                    className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-200/60 dark:hover:bg-slate-700"
                  >
                    {showFormPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Nama Lengkap *
                </label>
                <input
                  type="text"
                  value={formNamaLengkap}
                  onChange={(e) => setFormNamaLengkap(e.target.value)}
                  placeholder="Ahmad Fauzi"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[16px] text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Kelas *
                </label>
                <input
                  type="text"
                  value={formKelas}
                  onChange={(e) => setFormKelas(e.target.value)}
                  placeholder="X IPA 1"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-[16px] text-slate-900 outline-none focus:border-emerald-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 sm:text-sm"
                />
              </div>

              <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  disabled={formSubmitting}
                  className="min-h-[44px] rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={formSubmitting}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {formSubmitting && (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  )}
                  {editingUser ? "Simpan Perubahan" : "Tambahkan Pengguna"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
