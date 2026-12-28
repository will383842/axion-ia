import { lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { OngletsSoulignes, type OngletSouligne } from "../blocs/OngletsSoulignes";
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";

/**
 * Les onglets de « Mes entreprises » : « Vos déclarations », « Demandes reçues » et, annuaire allumé
 * seulement (`avecTrouver`), « Trouver » et « Mes échanges ». Les mêmes sur chaque écran de la rubrique.
 * « Demandes reçues » n'existe que si la page des demandes a quelque chose à montrer (`avecDemandes`,
 * calculé par la vue). En vue
 * administrateur, cet onglet n'a pas de page : rendu sans lien. Serveur.
 */
export function OngletsEntreprises({
  contexte,
  actif,
  avecDemandes,
  avecTrouver = false,
}: {
  contexte: ContexteEspace;
  actif: "declarations" | "demandes" | "trouver" | "echanges";
  avecDemandes: boolean;
  /** Vrai seulement si l'écran « Trouver » et « Mes échanges » répondent à cet apporteur ; jamais en vue administrateur. */
  avecTrouver?: boolean;
}) {
  const onglets: OngletSouligne[] = [
    {
      href: lienOnglet(contexte, "/entreprises"),
      libelle: T.ongletDeclarations,
      actif: actif === "declarations",
    },
  ];
  if (avecTrouver && contexte.mode !== "console")
    onglets.push(
      {
        href: lienOnglet(contexte, "/entreprises/trouver"),
        libelle: T.ongletTrouver,
        actif: actif === "trouver",
      },
      {
        href: lienOnglet(contexte, "/entreprises/echanges"),
        libelle: T.ongletEchanges,
        actif: actif === "echanges",
      },
    );
  if (avecDemandes)
    onglets.push({
      href: contexte.mode === "console" ? null : lienOnglet(contexte, "/demandes"),
      libelle: T.ongletDemandes,
      actif: actif === "demandes",
    });
  return <OngletsSoulignes etiquette={T.etiquetteOnglets} onglets={onglets} />;
}
