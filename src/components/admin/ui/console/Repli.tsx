/** Détail replié : icône, titre, élément en bout de ligne, chevron qui tourne à l'ouverture. */
import { ChevronDown, type LucideIcon } from "lucide-react";

export function Repli({
  icone: Icone,
  titre,
  bout,
  ouvert,
  children,
}: {
  icone?: LucideIcon;
  titre: React.ReactNode;
  bout?: React.ReactNode;
  /** Ouvert au premier affichage. */
  ouvert?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <details className="carte group" {...(ouvert ? { open: true } : {})}>
      <summary className="flex min-h-[60px] items-center gap-3 rounded-[var(--radius-admin-md)] px-5 text-[16px] font-semibold">
        {Icone ? (
          <Icone size={20} aria-hidden="true" className="text-[color:var(--cd-brique-fonce)]" />
        ) : null}
        {titre}
        <span className="ml-auto">{bout}</span>
        <ChevronDown
          size={20}
          aria-hidden="true"
          className="shrink-0 transition-transform group-open:rotate-180"
        />
      </summary>
      <div className="px-5 pb-5">{children}</div>
    </details>
  );
}
