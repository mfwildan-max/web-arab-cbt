import { NextResponse } from "next/server";

const INTERACTIONS_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/interactions";
const GEMINI_TTS_MODELS = [
  "gemini-3.8-flash-lite-tts",
  "gemini-3.8-flash-tts",
] as const;
const GEMINI_ATTEMPT_TIMEOUT_MS = 30_000;
const MAX_RETRIES_PER_MODEL = 2;
const RETRY_DELAY_MS = 2_000;
const SPEECH_STYLE =
  "loud, crisp, studio-clear Modern Standard Arabic female teacher voice, steady educational pace, clear articulation of every word and harakat";
const TARGET_PEAK_RATIO = 0.9;

interface InteractionContentItem {
  type?: string;
  data?: string;
  mime_type?: string;
  mimeType?: string;
}

interface InteractionStep {
  type?: string;
  content?: InteractionContentItem[];
}

interface InteractionsResponse {
  steps?: InteractionStep[];
  outputs?: InteractionContentItem[];
  error?: {
    message?: string;
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function wrapPcmWithWavHeader(
  pcmBuffer: Buffer,
  sampleRate = 24000,
  numChannels = 1,
  bitsPerSample = 16
): Buffer {
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBuffer.length;
  const header = Buffer.alloc(44);

  header.write("RIFF", 0);
  header.writeUInt32LE(36 + dataSize, 4);
  header.write("WAVE", 8);
  header.write("fmt ", 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(numChannels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36);
  header.writeUInt32LE(dataSize, 40);

  return Buffer.concat([header, pcmBuffer]);
}

/**
 * Menormalkan volume WAV 16-bit signed PCM secara merata hingga ~90% amplitudo puncak
 * (dengan clamping aman -32768..32767) agar suara Istima' seragam keras dan jernih.
 */
function normalizeWavVolume(
  wavBuffer: Buffer,
  targetPeakRatio = TARGET_PEAK_RATIO
): Buffer {
  if (
    wavBuffer.length < 46 ||
    wavBuffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
    wavBuffer.subarray(8, 12).toString("ascii") !== "WAVE"
  ) {
    return wavBuffer;
  }

  let audioFormat = 1;
  let bitsPerSample = 16;
  let dataOffset = 44;
  let dataSize = wavBuffer.length - 44;

  // Pindai chunk RIFF agar akurat meskipun ada metadata chunk sebelum "data"
  let offset = 12;
  let foundData = false;
  while (offset + 8 <= wavBuffer.length) {
    const chunkId = wavBuffer.subarray(offset, offset + 4).toString("ascii");
    const chunkSize = wavBuffer.readUInt32LE(offset + 4);
    const chunkBodyOffset = offset + 8;

    if (chunkId === "fmt " && chunkBodyOffset + 16 <= wavBuffer.length) {
      audioFormat = wavBuffer.readUInt16LE(chunkBodyOffset);
      bitsPerSample = wavBuffer.readUInt16LE(chunkBodyOffset + 14);
    } else if (chunkId === "data") {
      dataOffset = chunkBodyOffset;
      dataSize = Math.min(chunkSize, wavBuffer.length - chunkBodyOffset);
      foundData = true;
      break;
    }

    const paddedSize = chunkSize + (chunkSize % 2);
    if (paddedSize <= 0 && chunkSize === 0 && offset + 8 >= wavBuffer.length) {
      break;
    }
    offset = chunkBodyOffset + paddedSize;
  }

  if (!foundData) {
    dataOffset = 44;
    dataSize = wavBuffer.length - 44;
  }

  if (audioFormat !== 1 || bitsPerSample !== 16 || dataSize < 2) {
    return wavBuffer;
  }

  const dataEnd = dataOffset + dataSize;
  let maxPeak = 0;

  for (let pos = dataOffset; pos + 1 < dataEnd; pos += 2) {
    const absVal = Math.abs(wavBuffer.readInt16LE(pos));
    if (absVal > maxPeak) {
      maxPeak = absVal;
    }
  }

  if (maxPeak === 0) {
    return wavBuffer;
  }

  const targetPeak = 32767 * targetPeakRatio;
  const gain = Math.min(20, targetPeak / maxPeak);

  if (Math.abs(gain - 1) < 0.02) {
    return wavBuffer;
  }

  const normalized = Buffer.from(wavBuffer);
  for (let pos = dataOffset; pos + 1 < dataEnd; pos += 2) {
    const sample = normalized.readInt16LE(pos);
    const scaled = Math.round(sample * gain);
    const clamped = Math.max(-32768, Math.min(32767, scaled));
    normalized.writeInt16LE(clamped, pos);
  }

  return normalized;
}

class GeminiTtsAttemptError extends Error {
  readonly status: number | null;
  readonly retryable: boolean;

  constructor(message: string, status: number | null, retryable: boolean) {
    super(message);
    this.status = status;
    this.retryable = retryable;
  }
}

async function callGeminiTtsOnce(
  text: string,
  modelName: string,
  apiKey: string
): Promise<Buffer> {
  const controller = new AbortController();
  const timeoutId = setTimeout(
    () => controller.abort(),
    GEMINI_ATTEMPT_TIMEOUT_MS
  );

  try {
    const res = await fetch(INTERACTIONS_ENDPOINT, {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: modelName,
        input: [
          {
            type: "user_input",
            content: [
              {
                type: "text",
                text,
                annotations: [
                  {
                    type: "speech_metadata",
                    style: SPEECH_STYLE,
                  },
                ],
              },
            ],
          },
        ],
        response_format: { type: "audio" },
        generation_config: {
          speech_config: [{ voice: "Kore" }],
        },
      }),
    });

    if (!res.ok) {
      let detail = "";
      try {
        const errJson = (await res.json()) as {
          error?: { message?: string };
        };
        detail = errJson?.error?.message ?? "";
      } catch {
        // Abaikan jika respons error bukan JSON
      }

      const retryable =
        res.status === 503 || res.status === 429 || res.status >= 500;
      throw new GeminiTtsAttemptError(
        `Gemini TTS (${modelName}) merespons ${res.status}${
          detail ? `: ${detail}` : ""
        }.`,
        res.status,
        retryable
      );
    }

    const data = (await res.json()) as InteractionsResponse;
    const modelStep = (data.steps ?? []).find(
      (step) => step.type === "model_output"
    );
    const audioItem =
      modelStep?.content?.find((item) => item.type === "audio" && item.data) ??
      data.outputs?.find((item) => item.type === "audio" && item.data);

    const base64Audio = audioItem?.data;
    if (!base64Audio) {
      throw new GeminiTtsAttemptError(
        `Gemini TTS (${modelName}) tidak mengembalikan data audio.`,
        502,
        true
      );
    }

    const decoded = Buffer.from(base64Audio, "base64");
    if (decoded.length === 0) {
      throw new GeminiTtsAttemptError(
        `Data audio Gemini TTS (${modelName}) kosong.`,
        502,
        true
      );
    }

    const mime = (
      audioItem?.mime_type ??
      audioItem?.mimeType ??
      ""
    ).toLowerCase();
    const isRiffWav =
      decoded.length >= 4 &&
      decoded.subarray(0, 4).toString("ascii") === "RIFF";
    const isRawPcm = mime.includes("pcm") || mime.includes("l16") || !isRiffWav;

    const wavBuffer = isRawPcm && !isRiffWav
      ? wrapPcmWithWavHeader(decoded)
      : decoded;

    return normalizeWavVolume(wavBuffer);
  } catch (err) {
    if (err instanceof GeminiTtsAttemptError) {
      throw err;
    }
    const isTimeout = err instanceof Error && err.name === "AbortError";
    const msg = isTimeout
      ? `Timeout 30 detik saat memanggil Gemini TTS (${modelName}).`
      : err instanceof Error
      ? `Gangguan jaringan saat memanggil Gemini TTS (${modelName}): ${err.message}`
      : `Gangguan jaringan saat memanggil Gemini TTS (${modelName}).`;
    throw new GeminiTtsAttemptError(msg, null, true);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function generateStudioGeminiWav(
  text: string,
  apiKey: string
): Promise<Buffer> {
  let lastError: GeminiTtsAttemptError | null = null;
  const attemptErrors: string[] = [];

  for (const modelName of GEMINI_TTS_MODELS) {
    for (let attempt = 0; attempt <= MAX_RETRIES_PER_MODEL; attempt += 1) {
      try {
        return await callGeminiTtsOnce(text, modelName, apiKey);
      } catch (err) {
        const attemptErr =
          err instanceof GeminiTtsAttemptError
            ? err
            : new GeminiTtsAttemptError(
                err instanceof Error ? err.message : "Gagal memanggil Gemini TTS.",
                502,
                true
              );
        lastError = attemptErr;

        // Catat pesan asli per model agar penyebab kegagalan terlihat jelas
        if (!attemptErrors.includes(attemptErr.message)) {
          attemptErrors.push(attemptErr.message);
        }

        // Jika model diblokir/tidak tersedia (403/404), langsung pindah ke model berikutnya
        if (attemptErr.status === 403 || attemptErr.status === 404) {
          break;
        }

        // Untuk error input/auth non-model (400/401), hentikan segera
        if (!attemptErr.retryable) {
          throw attemptErr;
        }

        if (attempt < MAX_RETRIES_PER_MODEL) {
          await sleep(RETRY_DELAY_MS);
        }
      }
    }
  }

  throw new GeminiTtsAttemptError(
    attemptErrors.join(" | ") ||
      "Gagal menghubungi seluruh model Gemini TTS (Kore).",
    lastError?.status ?? 503,
    false
  );
}

export async function POST(request: Request) {
  const apiKey = process.env.GEMINI_API_KEY ?? "";
  if (!apiKey || apiKey.includes("your-gemini-api-key")) {
    return NextResponse.json(
      {
        error:
          "GEMINI_API_KEY belum dikonfigurasi di environment variables (.env.local atau Vercel).",
      },
      { status: 500 }
    );
  }

  let body: { text?: unknown };
  try {
    body = (await request.json()) as { text?: unknown };
  } catch {
    return NextResponse.json(
      { error: "Payload JSON tidak valid." },
      { status: 400 }
    );
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (!text) {
    return NextResponse.json(
      { error: "Teks Arab wajib diisi untuk membuat audio." },
      { status: 400 }
    );
  }

  try {
    const wavBuffer = await generateStudioGeminiWav(text, apiKey);
    return new NextResponse(new Uint8Array(wavBuffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const status =
      err instanceof GeminiTtsAttemptError && err.status
        ? err.status === 400 ||
          err.status === 401 ||
          err.status === 403 ||
          err.status === 404 ||
          err.status === 429 ||
          err.status === 502 ||
          err.status === 503
          ? err.status
          : 503
        : 503;
    const detail =
      err instanceof Error ? err.message : String(err ?? "Unknown TTS error");

    return NextResponse.json(
      {
        error: detail,
      },
      { status }
    );
  }
}
