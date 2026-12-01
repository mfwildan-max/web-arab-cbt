import { getMaharahMeta } from "@/lib/maharah";

interface MaharahBadgeProps {
  maharah: string;
  className?: string;
}

export default function MaharahBadge({
  maharah,
  className = "",
}: MaharahBadgeProps) {
  const meta = getMaharahMeta(maharah);
  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${meta.badgeClass} ${className}`}
    >
      {meta.label}
    </span>
  );
}
