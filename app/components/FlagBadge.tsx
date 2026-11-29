import type { FlagLevel } from "@/lib/types";
import Icon, { type IconName } from "./Icon";

const STYLES: Record<FlagLevel, { label: string; icon: IconName; classes: string }> = {
  ok: { label: "Participando", icon: "check", classes: "bg-ok-soft text-ok border-ok/30" },
  suspicious: { label: "Em observação", icon: "alert", classes: "bg-suspicious-soft text-suspicious border-suspicious/30" },
  inactive: { label: "Não participando", icon: "x", classes: "bg-inactive-soft text-inactive border-inactive/30" },
};

// Icon + label so status never relies on color alone.
export default function FlagBadge({ level }: { level: FlagLevel }) {
  const style = STYLES[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-medium ${style.classes}`}
    >
      <Icon name={style.icon} size={12} />
      {style.label}
    </span>
  );
}
