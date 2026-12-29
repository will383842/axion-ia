/** Message en tête d'écran : icône, titre, texte, et au plus un geste. */
import type { LucideIcon } from "lucide-react";

import { cn } from "@/lib/utils";

const TONS = {
  attention: {
    boite: "border-[color:var(--cd-ambre)] bg-[color:var(--cd-ambre-doux)]",
    pastille: "bg-[color:var(--cd-ambre)] text-[color:var(--cd-texte)]",
  },
  ok: {
    boite: "border-[color:var(--cd-vert-doux)] bg-[color:var(--cd-vert-doux)]",
    pastille: "bg-[color:var(--cd-vert)] text-white",
  },
  alerte: {
    boite: "border-[color:var(--cd-brique)] bg-[color:var(--cd-brique-doux)]",
    pastille: "bg-[color:var(--cd-brique)] text-white",
  },
} as const;

export function Bandeau({
  ton = "attention",
  icone: Icone,
  titre,
  children,
  geste,
  annonce,
}: {
  ton?: keyof typeof TONS;
  icone: LucideIcon;
  titre: React.ReactNode;
  children?: React.ReactNode;
  geste?: React.ReactNode;
  /** Annoncé aux lecteurs d'écran : `status` après un geste réussi, `alert` pour une erreur. */
  annonce?: "status" | "alert";
}): React.ReactElement {
  const t = TONS[ton];
  return (
    <div
      {...(annonce ? { role: annonce } : {})}
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-3 rounded-[var(--radius-admin-md)] border p-4",
        t.boite,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "flex h-12 w-12 shrink-0 items-center justify-center rounded-[var(--radius-admin-md)]",
          t.pastille,
        )}
      >
        <Icone size={24} />
      </span>
      <div className="flex-1 max-sm:basis-[60%]">
        <p className="text-[17px] leading-tight font-bold">{titre}</p>
        {children ? <div className="mt-1 text-[16px]">{children}</div> : null}
      </div>
      {geste ? <div className="max-sm:w-full">{geste}</div> : null}
    </div>
  );
}
