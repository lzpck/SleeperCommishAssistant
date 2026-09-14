import type { FlagLevel } from "@/lib/types";

const STYLES: Record<FlagLevel, { label: string; icon: string; classes: string }> = {
  ok: {
    label: "Participando",
    icon: "✅",
    classes: "bg-ok-soft text-ok border-ok/30",
  },
  suspicious: {
    label: "Suspeito",
    icon: "⚠️",
    classes: "bg-suspicious-soft text-suspicious border-suspicious/30",
  },
  inactive: {
    label: "Não participando",
    icon: "❌",
    classes: "bg-inactive-soft text-inactive border-inactive/30",
  },
};

export default function FlagBadge({ level }: { level: FlagLevel }) {
  const style = STYLES[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium ${style.classes}`}
    >
      <span aria-hidden>{style.icon}</span>
      {style.label}
    </span>
  );
}
