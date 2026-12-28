import { JETON_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/jeton-emprunt";

import { lienOnglet, type ContexteEspace } from "../../_vues/contexte";
import { OngletsSoulignes, type OngletSouligne } from "../blocs/OngletsSoulignes";
import { TEXTES_CARNET } from "../textes-v10/carnet";
import { TEXTES_ENTREPRISES as T } from "../textes-v10/entreprises";

/**
 * Les onglets de « Mes entreprises » : « Vos déclarations », « Trouver » et « Mes échanges » (annuaire
 * allumé seulement, `avecTrouver`), « Demandes reçues » et « Mon carnet ». Les mêmes sur chaque écran de
 * la rubrique.
 * « Mon carnet » : interrupteur allumé et apporteur lui-même seulement.
 * « Demandes reçues » n'existe que si la page des demandes a quelque chose à montrer (`avecDemandes`,
 * calculé par la vue). En vue
 * administrateur, cet onglet n'a pas de page : rendu sans lien. Serveur.
 */
export function OngletsEntreprises({
  contexte,
  actif,
  avecDemandes,
  avecTrouver = false,
  avecCarnet = false,
}: {
  contexte: ContexteEspace;
  actif: "declarations" | "demandes" | "trouver" | "echanges" | "carnet";
  avecDemandes: boolean;
  /** Vrai seulement si « Trouver » et « Mes échanges » répondent à cet apporteur ; jamais en vue administrateur. */
  avecTrouver?: boolean;
  /** `carnetOuvertPour` : interrupteur allumé et contrat en vigueur qui prévoit le carnet. */
  avecCarnet?: boolean;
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
  if (avecCarnet && contexte.mode === "apporteur" && contexte.jeton !== JETON_EMPRUNT)
    onglets.push({
      href: `${lienOnglet(contexte, "/entreprises")}?vue=carnet`,
      libelle: TEXTES_CARNET.onglet,
      actif: actif === "carnet",
    });
  return <OngletsSoulignes etiquette={T.etiquetteOnglets} onglets={onglets} passeALaLigne />;
}
