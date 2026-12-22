/**
 * Habillage v2027, lot A de l'espace formateur (« Mon dossier » et « Proposition de mission »).
 *
 * Clé éteinte : les enfants sont rendus tels quels, sans conteneur, sans feuille de style, sans une classe de plus.
 * Clé allumée : la feuille `espace-formateur-a.css` (statique, lue seulement ici) et un conteneur `.efa` dont les
 * règles reprennent l'apparence des champs, boutons et cartes. Habillage seulement : ni droit, ni requête, ni action.
 * SERVEUR, aucun JavaScript client ajouté. `.efa` doit se trouver sous `.p27` (la coquille v2027 ou `CadrePage2027`).
 */
import type { ReactNode } from "react";

import { FeuillePage2027 } from "@/components/pages-2027/socle/FeuillePages2027";

export function HabillageA({
  actif,
  variante,
  children,
}: {
  actif: boolean;
  /** `mission` : page publique par lien, sans menu ; `dossier` : dans la coquille. */
  variante: "dossier" | "mission";
  children: ReactNode;
}) {
  if (!actif) return <>{children}</>;
  return (
    <>
      <FeuillePage2027 cle="espace-formateur-a" />
      <div className={variante === "mission" ? "efa efa-m" : "efa"}>{children}</div>
    </>
  );
}
