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
  const userDialogRef = useRef<HTMLDialogElement | null>(null);
  const [editingUser, setEditingUser] = useState<StudentAccount | null>(null);
  const [formUsername, setFormUsername] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formPassword, setFormPassword] = useState("");
  const [showFormPassword, setShowFormPassword] = useState(false);
  const [formNamaLengkap, setFormNamaLengkap] = useState("");
  const [formKelas, setFormKelas] = useState("");
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState("");

  useEffect(() => {
    const dialog = userDialogRef.current;
    if (!dialog) return;
    if (isFormOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isFormOpen]);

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
      <div className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-[#27272A] dark:bg-[#18181B] dark:shadow-none sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-bold tracking-tight text-slate-900 dark:text-zinc-50 sm:text-xl">
              <Users className="h-5 w-5 text-blue-600 dark:text-blue-400" />
              Manajemen Data Pengguna (Siswa)
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-zinc-400">
              Total terdaftar:{" "}
              <span className="font-semibold tabular-nums text-slate-900 dark:text-zinc-50">
                {users.length}
              </span>{" "}
              akun · Menampilkan{" "}
              <span className="font-semibold tabular-nums text-slate-900 dark:text-zinc-50">
                {filteredUsers.length}
              </span>{" "}
              pengguna
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-700 dark:bg-blue-600 dark:hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Plus className="h-4 w-4" />
              Tambah Pengguna
            </button>

            <button
              type="button"
              onClick={handleDownloadTemplateCsv}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <FileSpreadsheet className="h-4 w-4 text-blue-600 dark:text-blue-400" />
              Download Template CSV
            </button>

            <button
              type="button"
              onClick={() => csvInputRef.current?.click()}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-amber-200/80 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100/80 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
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
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              <Download className="h-4 w-4 text-teal-600 dark:text-teal-400" />
              Export CSV
            </button>

            <button
              type="button"
              onClick={() => void fetchUsers()}
              disabled={loading}
              aria-label="Muat ulang daftar pengguna"
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400 dark:text-zinc-500" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama lengkap, username, email, atau kelas..."
              className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50/70 pl-9 pr-3 text-[16px] text-slate-900 outline-none transition-colors placeholder:text-slate-400 focus:border-blue-600 focus:bg-white dark:focus:bg-[#09090B] focus:ring-2 focus:ring-blue-500/20 dark:border-[#27272A] dark:bg-[#09090B] dark:text-zinc-50 dark:placeholder:text-zinc-500 dark:focus:border-blue-500 sm:text-sm"
            />
          </div>

          <select
            value={filterKelas}
            onChange={(e) => setFilterKelas(e.target.value)}
            aria-label="Filter kelas pengguna"
            className="min-h-[44px] w-full cursor-pointer rounded-lg border border-slate-200 bg-slate-50/70 px-3 text-[16px] text-slate-900 outline-none transition-colors focus:border-blue-600 focus:bg-white dark:focus:bg-[#09090B] focus:ring-2 focus:ring-blue-500/20 dark:border-[#27272A] dark:bg-[#09090B] dark:text-zinc-50 dark:focus:border-blue-500 sm:text-sm"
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
          className={`flex items-start justify-between gap-3 rounded-lg border px-4 py-3 text-xs font-medium ${
            actionBanner.type === "success"
              ? "border-emerald-200/80 bg-emerald-50 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
              : "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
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
            className="cursor-pointer rounded-lg p-1 opacity-70 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Panel Pratinjau & Hasil Import CSV */}
      {csvPreview && (
        <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-amber-500/30 dark:bg-amber-500/10 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-sm font-bold text-amber-800 dark:text-amber-300">
                <FileSpreadsheet className="h-4 w-4" />
                Pratinjau Import CSV: {csvPreview.fileName}
              </h3>
              <p className="mt-1 text-xs text-amber-800/90 dark:text-amber-300/90">
                Pemisah terdeteksi:{" "}
                <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono dark:bg-[#09090B]">
                  {csvPreview.delimiter === ";" ? "Titik Koma (;)" : "Koma (,)"}
                </code>{" "}
                ·{" "}
                <span className="font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {csvPreview.validRows.length} baris valid
                </span>
                {csvPreview.invalidRows.length > 0 && (
                  <>
                    {" "}
                    ·{" "}
                    <span className="font-semibold tabular-nums text-rose-700 dark:text-rose-300">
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
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-amber-200/80 bg-white text-amber-700 hover:bg-amber-50 dark:border-amber-500/30 dark:bg-[#18181B] dark:text-amber-300 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {csvPreview.invalidRows.length > 0 && (
            <div className="mt-3 max-h-32 overflow-y-auto rounded-lg border border-rose-200 bg-white p-2.5 text-xs text-rose-700 dark:border-rose-500/30 dark:bg-[#18181B] dark:text-rose-300">
              <p className="mb-1 font-semibold">
                Baris tidak valid (tidak akan diimpor):
              </p>
              <ul className="space-y-0.5 font-mono tabular-nums">
                {csvPreview.invalidRows.map((inv) => (
                  <li key={`${inv.lineNumber}-${inv.rawPreview}`}>
                    Baris {inv.lineNumber} ({inv.rawPreview}): {inv.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {csvImportResult && (
            <div className="mt-3 rounded-lg border border-slate-200/80 bg-white p-3 text-xs dark:border-[#27272A] dark:bg-[#18181B]">
              <p className="font-semibold tabular-nums text-slate-900 dark:text-zinc-50">
                Hasil Import: {csvImportResult.successCount} berhasil
                disimpan, {csvImportResult.failedItems.length} gagal.
              </p>
              {csvImportResult.failedItems.length > 0 && (
                <ul className="mt-1.5 max-h-32 space-y-0.5 overflow-y-auto font-mono tabular-nums text-rose-600 dark:text-rose-400">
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
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
        <div className="rounded-lg border border-rose-200 bg-rose-50 p-5 text-sm text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300">
          {errorMsg}
        </div>
      ) : loading ? (
        <div className="flex min-h-[200px] items-center justify-center rounded-xl border border-slate-200/80 bg-white dark:border-[#27272A] dark:bg-[#18181B]">
          <Loader2 className="h-6 w-6 animate-spin text-blue-600 dark:text-blue-400" />
        </div>
      ) : filteredUsers.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center dark:border-zinc-700 dark:bg-[#18181B]">
          <Users className="mx-auto h-9 w-9 text-blue-600 dark:text-blue-400" />
          <p className="mt-2 text-sm font-semibold text-slate-900 dark:text-zinc-50">
            Belum ada data pengguna yang cocok
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-zinc-400">
            Tambahkan pengguna secara manual atau gunakan tombol Import CSV.
          </p>
        </div>
      ) : (
        <>
          {/* Tampilan Tabel Desktop */}
          <div className="hidden overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-[#27272A] dark:bg-[#18181B] dark:shadow-none md:block">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200/80 bg-slate-50/90 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-[#27272A] dark:bg-zinc-900/80 dark:text-zinc-400">
                  <tr>
                    <th className="px-4 py-3">Nama Lengkap</th>
                    <th className="px-4 py-3">Status Akun</th>
                    <th className="px-4 py-3">Username &amp; Email</th>
                    <th className="px-4 py-3">Kelas</th>
                    <th className="px-4 py-3">Tanggal Daftar</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/80 dark:divide-[#27272A]">
                  {filteredUsers.map((u) => {
                    const isComplete =
                      Boolean(u.username && u.username.trim().length > 0) &&
                      Boolean(u.has_password);

                    return (
                      <tr
                        key={u.id}
                        className="transition-colors hover:bg-slate-50/80 dark:hover:bg-zinc-900/60"
                      >
                        <td className="px-4 py-3 font-semibold text-slate-900 dark:text-zinc-50">
                          {u.nama_lengkap}
                        </td>
                        <td className="px-4 py-3">
                          {isComplete ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              Akun Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                              <ShieldAlert className="h-3.5 w-3.5" />
                              Belum atur akun
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <p
                            className={`text-xs font-medium ${
                              u.username
                                ? "text-blue-600 dark:text-blue-400"
                                : "italic text-slate-400 dark:text-zinc-500"
                            }`}
                          >
                            {u.username ? `@${u.username}` : "Belum ada username"}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-zinc-400">
                            {u.email || "-"}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span className="inline-flex rounded-md border border-slate-200/80 bg-slate-100/80 px-2.5 py-0.5 text-xs font-medium text-slate-800 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-200">
                            {u.kelas}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-xs tabular-nums text-slate-500 dark:text-zinc-400">
                          {formatDateId(u.created_at)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {!isComplete ? (
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-amber-200/80 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 transition-colors hover:bg-amber-100/80 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300 dark:hover:bg-amber-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500"
                              >
                                <KeyRound className="h-3.5 w-3.5" />
                                Atur Akun
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openEditModal(u)}
                                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteUser(u)}
                              disabled={deletingId === u.id}
                              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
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
                  className="rounded-xl border border-slate-200/80 bg-white p-4 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-[#27272A] dark:bg-[#18181B] dark:shadow-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900 dark:text-zinc-50">
                        {u.nama_lengkap}
                      </h3>
                      <p
                        className={`truncate text-xs font-medium ${
                          u.username
                            ? "text-blue-600 dark:text-blue-400"
                            : "italic text-slate-400 dark:text-zinc-500"
                        }`}
                      >
                        {u.username ? `@${u.username}` : "Belum ada username"}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-md border border-slate-200/80 bg-slate-100/80 px-2.5 py-0.5 text-xs font-medium text-slate-800 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-200">
                      {u.kelas}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    {isComplete ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Akun Aktif
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300">
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Belum atur akun
                      </span>
                    )}
                    <span className="text-[11px] tabular-nums text-slate-500 dark:text-zinc-400">
                      {formatDateId(u.created_at)}
                    </span>
                  </div>

                  {u.email && (
                    <p className="mt-1.5 truncate text-xs text-slate-500 dark:text-zinc-400">
                      {u.email}
                    </p>
                  )}

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className={`inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                        !isComplete
                          ? "border-amber-200/80 bg-amber-50 text-amber-800 hover:bg-amber-100/80 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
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
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300 dark:hover:bg-rose-500/25 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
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

      {/* Modal Tambah / Edit Pengguna Manual (Native Dialog) */}
      <dialog
        ref={userDialogRef}
        aria-labelledby="user-form-modal-title"
        onCancel={(e) => {
          e.preventDefault();
          setIsFormOpen(false);
        }}
        onClick={(e) => {
          if (e.target === userDialogRef.current) {
            setIsFormOpen(false);
          }
        }}
        className="m-auto w-[calc(100%-1.5rem)] max-w-md overflow-hidden rounded-xl border border-slate-200/80 bg-white p-0 text-slate-900 shadow-2xl dark:border-[#27272A] dark:bg-[#18181B] dark:text-zinc-50"
      >
        {isFormOpen && (
          <div>
            <div
              aria-hidden="true"
              className="h-1 w-full bg-gradient-to-r from-blue-600 via-blue-500 to-teal-500"
            />
            <div className="p-5 sm:p-6">
              <div className="flex items-center justify-between gap-3">
                <h1
                  id="user-form-modal-title"
                  className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 dark:text-zinc-50"
                >
                  {editingUser ? "Edit Data Pengguna" : "Tambah Pengguna Baru"}
                </h1>
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  aria-label="Tutup modal pengguna"
                  className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {formError && (
                <div
                  role="alert"
                  className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 dark:border-rose-500/30 dark:bg-rose-500/15 dark:text-rose-300"
                >
                  {formError}
                </div>
              )}

              <form onSubmit={handleSaveUser} className="mt-4 space-y-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-900 dark:text-zinc-50">
                    Username {editingUser ? "(Opsional jika belum diatur)" : "*"}
                  </label>
                  <input
                    type="text"
                    autoFocus
                    value={formUsername}
                    onChange={(e) => setFormUsername(e.target.value)}
                    placeholder="ahmad_fauzi"
                    required={!editingUser}
                    className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-[16px] text-slate-900 outline-none transition-colors focus:border-blue-600 focus:bg-white dark:focus:bg-[#09090B] focus:ring-2 focus:ring-blue-500/20 dark:border-[#27272A] dark:bg-[#09090B] dark:text-zinc-50 dark:focus:border-blue-500 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-900 dark:text-zinc-50">
                    Email{" "}
                    <span className="font-normal text-slate-500 dark:text-zinc-400">
                      (opsional)
                    </span>
                  </label>
                  <input
                    type="email"
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="ahmad@sekolah.sch.id (boleh dikosongkan)"
                    className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-[16px] text-slate-900 outline-none transition-colors focus:border-blue-600 focus:bg-white dark:focus:bg-[#09090B] focus:ring-2 focus:ring-blue-500/20 dark:border-[#27272A] dark:bg-[#09090B] dark:text-zinc-50 dark:focus:border-blue-500 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-900 dark:text-zinc-50">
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
                      className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-3 pr-11 text-[16px] text-slate-900 outline-none transition-colors focus:border-blue-600 focus:bg-white dark:focus:bg-[#09090B] focus:ring-2 focus:ring-blue-500/20 dark:border-[#27272A] dark:bg-[#09090B] dark:text-zinc-50 dark:focus:border-blue-500 sm:text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowFormPassword((prev) => !prev)}
                      aria-label={
                        showFormPassword
                          ? "Sembunyikan password"
                          : "Lihat password"
                      }
                      className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 cursor-pointer items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:text-zinc-400 dark:hover:bg-zinc-800 dark:hover:text-zinc-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
                  <label className="mb-1 block text-xs font-semibold text-slate-900 dark:text-zinc-50">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    value={formNamaLengkap}
                    onChange={(e) => setFormNamaLengkap(e.target.value)}
                    placeholder="Ahmad Fauzi"
                    required
                    className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-[16px] text-slate-900 outline-none transition-colors focus:border-blue-600 focus:bg-white dark:focus:bg-[#09090B] focus:ring-2 focus:ring-blue-500/20 dark:border-[#27272A] dark:bg-[#09090B] dark:text-zinc-50 dark:focus:border-blue-500 sm:text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-900 dark:text-zinc-50">
                    Kelas *
                  </label>
                  <input
                    type="text"
                    value={formKelas}
                    onChange={(e) => setFormKelas(e.target.value)}
                    placeholder="X IPA 1"
                    required
                    className="min-h-[44px] w-full rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2 text-[16px] text-slate-900 outline-none transition-colors focus:border-blue-600 focus:bg-white dark:focus:bg-[#09090B] focus:ring-2 focus:ring-blue-500/20 dark:border-[#27272A] dark:bg-[#09090B] dark:text-zinc-50 dark:focus:border-blue-500 sm:text-sm"
                  />
                </div>

                <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setIsFormOpen(false)}
                    disabled={formSubmitting}
                    className="min-h-[44px] cursor-pointer rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-[#27272A] dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={formSubmitting}
                    className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-blue-600 dark:hover:bg-blue-500 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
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
      </dialog>
    </div>
  );
}
