/** Les onglets communs à « Trouver » et « Mes échanges ». Serveur. */

import { lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { OngletsSoulignes } from "../blocs/OngletsSoulignes";
import { TEXTES_ENTREPRISES } from "../textes-v10/entreprises";
import { cheminEchanges, cheminTrouver } from "./demande";
import { TEXTES_TROUVER } from "./textes";
import { TEXTES_ECHANGES } from "./textes-echanges";

export function OngletsAnnuaire({
  contexte,
  id,
  jeton,
  actif,
}: {
  contexte: ContexteEspace;
  id: string;
  jeton: string;
  actif: "trouver" | "echanges";
}) {
  return (
    <OngletsSoulignes
      etiquette={TEXTES_ENTREPRISES.etiquetteOnglets}
      onglets={[
        {
          href: lienOnglet(contexte, "/entreprises"),
          libelle: TEXTES_ENTREPRISES.ongletDeclarations,
        },
        {
          href: cheminTrouver(id, jeton),
          libelle: TEXTES_TROUVER.onglet,
          actif: actif === "trouver",
        },
        {
          href: cheminEchanges(id, jeton),
          libelle: TEXTES_ECHANGES.onglet,
          actif: actif === "echanges",
        },
      ]}
    />
  );
}
