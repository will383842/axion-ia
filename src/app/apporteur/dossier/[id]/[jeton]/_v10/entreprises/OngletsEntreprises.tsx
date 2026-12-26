import { lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { OngletsSoulignes, type OngletSouligne } from "../blocs/OngletsSoulignes";
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";

/**
 * Les onglets de « Mes entreprises » : « Mes déclarations » et « Demandes reçues » SEULEMENT.
 * Trouver, Ma liste et Mes échanges appartiennent à la phase CRM : ni rendus, ni grisés.
 * « Demandes reçues » n'existe que si la page des demandes a quelque chose à montrer (`avecDemandes`,
 * calculé par la vue). En vue
 * administrateur, cet onglet n'a pas de page : rendu sans lien. Serveur.
 */
export function OngletsEntreprises({
  contexte,
  actif,
  avecDemandes,
}: {
  contexte: ContexteEspace;
  actif: "declarations" | "demandes";
  avecDemandes: boolean;
}) {
  const onglets: OngletSouligne[] = [
    {
      href: lienOnglet(contexte, "/entreprises"),
      libelle: T.ongletDeclarations,
      actif: actif === "declarations",
    },
  ];
  if (avecDemandes)
    onglets.push({
      href: contexte.mode === "console" ? null : lienOnglet(contexte, "/demandes"),
      libelle: T.ongletDemandes,
      actif: actif === "demandes",
    });
  return <OngletsSoulignes etiquette={T.etiquetteOnglets} onglets={onglets} />;
}
