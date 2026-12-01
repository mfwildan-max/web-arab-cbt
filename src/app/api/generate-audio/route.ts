import { NextResponse } from "next/server";

const INTERACTIONS_ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/interactions";
const GEMINI_TTS_MODEL = "gemini-3.8-flash-lite-tts";
const GEMINI_TIMEOUT_MS = 15_000;

const GOOGLE_TTS_URL = "https://translate.google.com/translate_tts";
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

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

function splitTextForTts(text: string, maxLen = 180): string[] {
  const normalized = text.replace(/\s+/g, " ").trim();
  if (!normalized) return [];
  if (normalized.length <= maxLen) return [normalized];

  const chunks: string[] = [];
  let remaining = normalized;

  while (remaining.length > maxLen) {
    const slice = remaining.slice(0, maxLen + 1);
    let splitIdx = -1;

    // Utamakan pemotongan di tanda baca Arab/Latin
    for (const sep of [".", "،", "؟", "!", "؛", ",", ";", ":"]) {
      const idx = slice.lastIndexOf(sep);
      if (idx >= Math.floor(maxLen * 0.4)) {
        splitIdx = Math.max(splitIdx, idx + 1);
      }
    }

    // Jika tidak ada tanda baca yang pas, potong di spasi terdekat
    if (splitIdx === -1) {
      const spaceIdx = slice.lastIndexOf(" ");
      if (spaceIdx > 0) {
        splitIdx = spaceIdx;
      } else {
        splitIdx = maxLen;
      }
    }

    const piece = remaining.slice(0, splitIdx).trim();
    if (piece) chunks.push(piece);
    remaining = remaining.slice(splitIdx).trim();
  }

  if (remaining) {
    chunks.push(remaining);
  }

  return chunks;
}

async function tryGeminiTts(text: string, apiKey: string): Promise<Buffer | null> {
  if (!apiKey || apiKey.includes("your-gemini-api-key")) {
    return null;
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const res = await fetch(INTERACTIONS_ENDPOINT, {
      method: "POST",
      headers: {
        "x-goog-api-key": apiKey,
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: GEMINI_TTS_MODEL,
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
                    style:
                      "clear, calm, educational Modern Standard Arabic teacher voice",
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
      return null;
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
      return null;
    }

    const decoded = Buffer.from(base64Audio, "base64");
    if (decoded.length === 0) {
      return null;
    }

    const mime = (
      audioItem?.mime_type ??
      audioItem?.mimeType ??
      ""
    ).toLowerCase();
    const isRawPcm = mime.includes("pcm") || mime.includes("l16");
    const isRiffWav =
      decoded.length >= 4 &&
      decoded.subarray(0, 4).toString("ascii") === "RIFF";

    return isRawPcm && !isRiffWav ? wrapPcmWithWavHeader(decoded) : decoded;
  } catch {
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function fetchGoogleTranslateTts(text: string): Promise<Buffer> {
  const chunks = splitTextForTts(text, 180);
  if (chunks.length === 0) {
    throw new Error("Teks audio kosong.");
  }

  const buffers: Buffer[] = [];

  for (const chunk of chunks) {
    const url = `${GOOGLE_TTS_URL}?ie=UTF-8&client=tw-ob&tl=ar&q=${encodeURIComponent(
      chunk
    )}`;
    const res = await fetch(url, {
      method: "GET",
      headers: {
        "User-Agent": BROWSER_USER_AGENT,
        Accept: "audio/mpeg, audio/*;q=0.9, */*;q=0.8",
        Referer: "https://translate.google.com/",
      },
      signal: AbortSignal.timeout(15_000),
    });

    if (!res.ok) {
      throw new Error(`Google TTS fallback gagal (${res.status}).`);
    }

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength > 0) {
      buffers.push(Buffer.from(arrayBuf));
    }
  }

  if (buffers.length === 0) {
    throw new Error("Google TTS tidak mengembalikan data audio.");
  }

  return Buffer.concat(buffers);
}

export async function POST(request: Request) {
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

  const apiKey = process.env.GEMINI_API_KEY ?? "";

  // 1. Coba Gemini TTS terlebih dahulu (timeout 15 detik)
  const geminiWav = await tryGeminiTts(text, apiKey);
  if (geminiWav) {
    return new NextResponse(new Uint8Array(geminiWav), {
      status: 200,
      headers: {
        "Content-Type": "audio/wav",
        "Cache-Control": "no-store",
      },
    });
  }

  // 2. Fallback otomatis ke Google Translate TTS MP3
  try {
    const mp3Buffer = await fetchGoogleTranslateTts(text);
    return new NextResponse(new Uint8Array(mp3Buffer), {
      status: 200,
      headers: {
        "Content-Type": "audio/mpeg",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Gagal menghasilkan audio Arab dari server TTS.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
