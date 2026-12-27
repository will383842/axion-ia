"use client";
// use-client: lit le chemin courant (usePathname) ; un layout ne se re-rend pas à la navigation entre ses pages.

/**
 * Console V10 — fil d'Ariane et barre de section, île client minimale.
 *
 * Le layout serveur ne connaît pas la page active (il ne se re-rend pas quand on passe d'une page
 * à l'autre) : il fournit les sections déjà calculées (liste fermée, droits compris) et cette île
 * lit le chemin courant à chaque navigation. La résolution est la fonction pure `resoudre`, la même
 * qu'au premier rendu serveur : aucune différence d'affichage à l'hydratation.
 */
import { usePathname } from "next/navigation";

import { BarreSection } from "./v10/BarreSection";
import { FilApporteurs } from "./v10/FilApporteurs";
import { cheminRelatif, resoudre, type SectionBarre } from "./v10/sections";

export function NavigationSectionV10({
  adminPrefix,
  sections,
}: {
  adminPrefix: string;
  sections: ReadonlyArray<SectionBarre>;
}): React.ReactElement | null {
  const chemin = usePathname() ?? "";
  // Lot 6-D : rôle limité et challenges éteints = rien à montrer.
  if (sections.length === 0) return null;
  const resolution = resoudre(sections, cheminRelatif(chemin, adminPrefix));
  const base = `/fr/${adminPrefix}`;
  return (
    <>
      <FilApporteurs
        base={base}
        resolution={resolution}
        rubriqueOuverte={sections.some((s) => s.cle === "apporteurs")}
      />
      <BarreSection base={base} resolution={resolution} />
    </>
  );
}
