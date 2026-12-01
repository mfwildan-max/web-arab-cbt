import MateriViewer from "@/components/MateriViewer";
import { getAllBab, getDefaultBab } from "@/lib/materi";

export default function MateriIndexPage() {
  const allBab = getAllBab();
  const activeBab = getDefaultBab();

  return <MateriViewer allBab={allBab} activeBab={activeBab} />;
}
