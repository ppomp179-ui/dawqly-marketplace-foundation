import { FlaskConical } from "lucide-react";

import { useLocale } from "@/contexts/locale-context";
import { cn } from "@/lib/utils";

export function DemoBadge({ className }: { className?: string }) {
  const { t } = useLocale();

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-border bg-background/95 px-2.5 py-1 text-[0.68rem] font-semibold text-foreground shadow-sm",
        className,
      )}
    >
      <FlaskConical className="size-3" aria-hidden="true" />
      {t.sample}
    </span>
  );
}
