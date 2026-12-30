import type { ReactNode } from "react";

export type FondSection = "ivoire" | "sable" | "peche" | "mocha" | "encre" | "brique" | "safran";

/** « encre » : la nuit de l'accueil. Même habillage du texte que « mocha », fond plus sombre. */
const CLASSE_FOND: Record<FondSection, string> = {
  ivoire: "p27-sec",
  sable: "p27-sec p27-sec--sable",
  peche: "p27-sec p27-sec--peche",
  mocha: "p27-sec p27-sec--mocha",
  encre: "p27-sec p27-sec--mocha p27-sec--encre",
  brique: "p27-sec p27-sec--brique",
  safran: "p27-sec p27-sec--safran",
};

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
      className={CLASSE_FOND[fond]}
    >
      <div className="p27-in">{children}</div>
    </section>
  );
}
