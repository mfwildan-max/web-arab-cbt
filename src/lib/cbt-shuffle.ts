import { deduplicateQuestions } from "@/lib/cbt-question";
import type { CBTQuestion, JawabanOption, MaharahType } from "@/types/materi";

export const CBT_SESSION_QUOTA = 10;
export const CBT_ALL_MAHARAH_QUOTA = 30;
const LAST_QUESTION_IDS_KEY = "last_question_ids";
const OPTION_KEYS: JawabanOption[] = ["A", "B", "C", "D"];
const MAHARAH_ORDER: MaharahType[] = ["qiroah", "istima", "kitabah", "kalam"];

export function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function readLastQuestionIdsMap(): Record<string, string[]> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(LAST_QUESTION_IDS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeLastQuestionIdsForBab(babId: string, ids: string[]): void {
  if (typeof window === "undefined") return;
  try {
    const current = readLastQuestionIdsMap();
    current[babId] = ids;
    window.localStorage.setItem(LAST_QUESTION_IDS_KEY, JSON.stringify(current));
  } catch {
    // Ignore storage quota errors
  }
}

function orderPrioritizingUnseen(
  items: readonly CBTQuestion[],
  lastIds: Set<string>
): CBTQuestion[] {
  const unseen = fisherYatesShuffle(items.filter((q) => !lastIds.has(q.id)));
  const seen = fisherYatesShuffle(items.filter((q) => lastIds.has(q.id)));
  return [...unseen, ...seen];
}

export function shuffleQuestionOptions(question: CBTQuestion): CBTQuestion {
  const entries: { key: JawabanOption; text: string }[] = [
    { key: "A", text: question.opsi_a },
    { key: "B", text: question.opsi_b },
    { key: "C", text: question.opsi_c },
    { key: "D", text: question.opsi_d },
  ];

  const shuffled = fisherYatesShuffle(entries);
  const newCorrectIdx = shuffled.findIndex(
    (entry) => entry.key === question.jawaban_benar
  );
  const newCorrectKey: JawabanOption =
    newCorrectIdx >= 0 ? OPTION_KEYS[newCorrectIdx] : "A";

  return {
    ...question,
    opsi_a: shuffled[0].text,
    opsi_b: shuffled[1].text,
    opsi_c: shuffled[2].text,
    opsi_d: shuffled[3].text,
    jawaban_benar: newCorrectKey,
  };
}

export function selectBalancedAllMaharahQuestions(
  pool: readonly CBTQuestion[],
  babId: string,
  quota: number = CBT_ALL_MAHARAH_QUOTA
): CBTQuestion[] {
  const uniquePool = deduplicateQuestions(pool);
  if (uniquePool.length === 0) return [];

  const targetCount = Math.min(quota, uniquePool.length);
  const lastIds = new Set(readLastQuestionIdsMap()[babId] ?? []);

  // Kelompokkan dan acak per maharah (prioritaskan yang belum muncul)
  const buckets = new Map<MaharahType, CBTQuestion[]>();
  for (const m of MAHARAH_ORDER) {
    buckets.set(
      m,
      orderPrioritizingUnseen(
        uniquePool.filter((q) => q.maharah === m),
        lastIds
      )
    );
  }

  // Ambil bergiliran merata dari keempat maharah hingga targetCount tercapai
  const picked: CBTQuestion[] = [];
  const cursors = new Map<MaharahType, number>(
    MAHARAH_ORDER.map((m) => [m, 0])
  );

  while (picked.length < targetCount) {
    let addedInRound = false;
    for (const m of MAHARAH_ORDER) {
      if (picked.length >= targetCount) break;
      const bucket = buckets.get(m) ?? [];
      const cursor = cursors.get(m) ?? 0;
      if (cursor < bucket.length) {
        picked.push(bucket[cursor]);
        cursors.set(m, cursor + 1);
        addedInRound = true;
      }
    }
    if (!addedInRound) break;
  }

  const finalOrdered = fisherYatesShuffle(picked);
  writeLastQuestionIdsForBab(
    babId,
    finalOrdered.map((q) => q.id)
  );

  return finalOrdered.map(shuffleQuestionOptions);
}

export function selectAndShuffleSessionQuestions(
  pool: readonly CBTQuestion[],
  babId: string,
  maharahFilter: MaharahType | "semua" = "semua"
): CBTQuestion[] {
  const uniquePool = deduplicateQuestions(pool);
  if (uniquePool.length === 0) return [];

  if (maharahFilter === "semua") {
    return selectBalancedAllMaharahQuestions(
      uniquePool,
      babId,
      CBT_ALL_MAHARAH_QUOTA
    );
  }

  const quota = CBT_SESSION_QUOTA;
  let chosen: CBTQuestion[];

  if (uniquePool.length > quota) {
    const lastIds = new Set(readLastQuestionIdsMap()[babId] ?? []);
    const prioritized = orderPrioritizingUnseen(uniquePool, lastIds);
    chosen = fisherYatesShuffle(prioritized.slice(0, quota));
  } else {
    chosen = fisherYatesShuffle(uniquePool);
  }

  writeLastQuestionIdsForBab(
    babId,
    chosen.map((q) => q.id)
  );

  return chosen.map(shuffleQuestionOptions);
}
