import { Suspense } from "react";
import CbtRunner from "@/components/CbtRunner";

function CbtLoadingFallback() {
  return (
    <div className="bg-white/95 dark:bg-slate-900/90 border border-slate-200/80 dark:border-slate-800 rounded-2xl shadow-sm p-8 text-center text-sm text-slate-500 dark:text-slate-400">
      Menyiapkan ruang ujian CBT...
    </div>
  );
}

export default function CbtPage() {
  return (
    <Suspense fallback={<CbtLoadingFallback />}>
      <CbtRunner />
    </Suspense>
  );
}
