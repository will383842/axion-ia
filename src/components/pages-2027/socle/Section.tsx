import type { ReactNode } from "react";

export type FondSection = "ivoire" | "sable" | "peche" | "mocha" | "brique" | "safran";

/**
 * Bande de page : fond, conteneur centré. `etiquette` = id du titre de la section (→ `aria-labelledby`) ;
 * à poser sur le `Titre` de la section via sa prop `id`.
 */
export function Section({
  fond = "ivoire",
  id,
  etiquette,
  appelFinal = false,
  children,
}: {
  fond?: FondSection;
  id?: string;
  etiquette?: string;
  /** Encadré de fin portant « Réserver un appel » : la carte d'appel du pied s'efface (`nav-2027.css`). */
  appelFinal?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={etiquette}
      data-appel-final={appelFinal ? "" : undefined}
      className={`p27-sec${fond === "ivoire" ? "" : ` p27-sec--${fond}`}`}
    >
      <div className="p27-in">{children}</div>
    </section>
  );
}
