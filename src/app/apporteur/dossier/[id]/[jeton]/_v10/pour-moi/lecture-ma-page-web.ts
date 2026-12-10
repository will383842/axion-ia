// « Ma page web » vue depuis « Pour moi » : le sous-titre et l'état de la page.
//
// Ces deux éléments appartiennent à la session 0e (plan de la PR 3522 : la constante `mapageSousTitre`
// dans `textes-espace.ts`, et la fonction de lecture des cinq états). Ni l'une ni l'autre n'est sur main :
// elles sont ISOLÉES ICI, derrière deux petites fonctions, pour qu'un seul fichier change à leur arrivée.
//
// TODO (plan de la PR 3522, lots 1 et 5) : remplacer `SOUS_TITRE_MA_PAGE_WEB` par l'import de
// `mapageSousTitre` et `etatMaPageWeb` par la fonction de lecture de 0e (nom confirmé à l'ouverture de sa PR).
// Ne rien ajouter d'autre ici, et ne pas recopier les textes d'accord : l'écran de 0e les porte.

import type { EtatPageEquipeV2 } from "@/features/apporteurs-reseau/page-equipe-lecture";

/** TODO PR 3522 (lot 1) : importer `mapageSousTitre` au lieu de ce texte. */
export const SOUS_TITRE_MA_PAGE_WEB = "pour booster votre visibilité";

/** Les cinq états côté apporteur (décision de 0e du 10/12) : l'apporteur ne valide jamais sa page. */
export type EtatMaPageWeb =
  "a_remplir" | "agents_preparent" | "validation_axion" | "en_ligne" | "retiree";

/**
 * TODO PR 3522 (lot 5) : remplacer par la fonction de lecture de 0e. En attendant, les états actuels de
 * `lireVuePageEquipeV2` sont rangés dans les cinq états : tout ce qui précède la préparation est « à remplir »,
 * la préparation et les aperçus sont « nos agents préparent », la relecture est « en cours de validation ».
 */
export function etatMaPageWeb(etat: EtatPageEquipeV2): EtatMaPageWeb {
  switch (etat) {
    case "en_ligne":
      return "en_ligne";
    case "retiree":
      return "retiree";
    case "en_relecture":
      return "validation_axion";
    case "preparation":
    case "apercu_repli":
    case "apercu_pret":
      return "agents_preparent";
    default:
      return "a_remplir";
  }
}
