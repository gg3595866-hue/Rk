import { cn } from "@/lib/utils";
import { SeverityLevel } from "@/types";

interface StatusBadgeProps {
  level: SeverityLevel;
  className?: string;
}

export function StatusBadge({ level, className }: StatusBadgeProps) {
  const config = {
    theoretical: { label: "Theoretical", classes: "bg-success/10 text-success border-success/20" },
    partial: { label: "Partial/Impractical", classes: "bg-destructive/10 text-destructive border-destructive/20" },
    practical: { label: "Practical Threat", classes: "bg-red-500/10 text-red-500 border-red-500/20" }
  };

  const { label, classes } = config[level];

  return (
    <span className={cn("px-2 py-1 text-[10px] font-bold uppercase tracking-widest border rounded-sm inline-flex items-center whitespace-nowrap", classes, className)}>
      <span className="w-1.5 h-1.5 rounded-full bg-current mr-1.5 animate-pulse" />
      {label}
    </span>
  );
}
