/** Une échéance comme une page de calendrier ; `dit` la dit en toutes lettres. */
import { cn } from "@/lib/utils";

export function FeuilleDate({
  mois,
  jour,
  retard,
  dit,
}: {
  mois: string;
  jour: string | number;
  retard?: boolean;
  dit: string;
}): React.ReactElement {
  return (
    <span
      role="img"
      aria-label={dit}
      className="inline-flex w-[48px] shrink-0 flex-col overflow-hidden rounded-[var(--radius-admin-md)] border border-[color:var(--cd-controle)] bg-white text-center"
    >
      <span
        aria-hidden="true"
        className={cn(
          "text-[14px] leading-[19px] font-bold text-white",
          retard ? "bg-[color:var(--cd-brique)]" : "bg-[color:var(--color-admin-fg-muted)]",
        )}
      >
        {mois}
      </span>
      <span aria-hidden="true" className="text-[20px] leading-[28px] font-bold">
        {jour}
      </span>
    </span>
  );
}
