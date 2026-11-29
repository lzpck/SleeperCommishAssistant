import type { FlagLevel } from "@/lib/types";
import Icon, { type IconName } from "./Icon";

const STYLES: Record<FlagLevel, { label: string; icon: IconName; classes: string }> = {
  ok: { label: "Participando", icon: "check", classes: "bg-ok-soft text-ok border-ok/30" },
  suspicious: { label: "Em observação", icon: "alert", classes: "bg-suspicious-soft text-suspicious border-suspicious/30" },
  inactive: { label: "Não participando", icon: "x", classes: "bg-inactive-soft text-inactive border-inactive/30" },
};

// Icon + label so status never relies on color alone.
export default function FlagBadge({ level, large = false }: { level: FlagLevel; large?: boolean }) {
  const style = STYLES[level];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border font-medium ${
        large ? "px-3 py-1 text-sm" : "px-2.5 py-0.5 text-xs"
      } ${style.classes}`}
    >
      <Icon name={style.icon} size={large ? 14 : 12} />
      {style.label}
    </span>
  );
}
