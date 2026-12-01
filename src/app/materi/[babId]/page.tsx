import { Suspense } from "react";
import { notFound } from "next/navigation";
import MateriViewer from "@/components/MateriViewer";
import { getAllBab, getBabById } from "@/lib/materi";

export async function generateStaticParams() {
  const ids = getAllBab().map((bab) => ({ babId: bab.id }));
  return ids.length > 0
    ? ids
    : [
        { babId: "bab-1" },
        { babId: "bab-2" },
        { babId: "bab-3" },
        { babId: "bab-4" },
      ];
}

async function MateriBabContent({
  params,
}: {
  params: Promise<{ babId: string }>;
}) {
  const { babId } = await params;
  const allBab = getAllBab();
  const activeBab = getBabById(babId);

  if (!activeBab) {
    notFound();
  }

  return <MateriViewer allBab={allBab} activeBab={activeBab} />;
}

function MateriLoadingFallback() {
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white/95 dark:bg-slate-900/90 p-8 text-center text-sm text-slate-500 dark:text-slate-400">
      Memuat materi bab...
    </div>
  );
}

export default function MateriBabPage({
  params,
}: {
  params: Promise<{ babId: string }>;
}) {
  return (
    <Suspense fallback={<MateriLoadingFallback />}>
      <MateriBabContent params={params} />
    </Suspense>
  );
}
