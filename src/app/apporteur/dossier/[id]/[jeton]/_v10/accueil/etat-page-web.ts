// « L'état de ma page web » : trois étapes lues dans l'état déjà connu de la fiche (`lireVuePageEquipe`),
// sans rien recalculer ni migrer. Fonction pure : un état de fiche → une étape et ses mots.
import type { EtatPageEquipe } from "@/features/apporteurs-reseau/page-equipe-lecture";

export type EtapePageWeb = "preparation" | "a_valider" | "en_ligne";

export const ETAPES_PAGE_WEB: readonly EtapePageWeb[] = ["preparation", "a_valider", "en_ligne"];

export const TEXTES_ETAT_PAGE_WEB = {
  titre: "L'état de ma page web",
  etapes: {
    preparation: "En préparation",
    a_valider: "À valider",
    en_ligne: "En ligne",
  } satisfies Record<EtapePageWeb, string>,
  phrases: {
    preparation:
      "Votre page sur Axion-IA.com n'est pas encore prête. Remplissez-la à votre rythme.",
    a_valider: "Votre page est envoyée. L'équipe d'Axion-IA.com la relit avant de la publier.",
    en_ligne: "Votre page est publiée sur Axion-IA.com. Vos clients peuvent la voir.",
  } satisfies Record<EtapePageWeb, string>,
  lienEnLigne: "Voir ma page",
  lienPreparation: "Préparer ma page",
  numeroEtape: (n: number) => `Étape ${n}`,
} as const;

/** Une fiche absente, à refaire ou retirée reste « En préparation » ; relue : « À valider » ; publiée : « En ligne ». */
// `page.etat` est l'état V1 de `lireVuePageEquipe` ; les états V2 ne sont pas lus ici.
export function etapeDePage(etat: EtatPageEquipe): EtapePageWeb {
  if (etat === "en_ligne") return "en_ligne";
  if (etat === "en_relecture") return "a_valider";
  return "preparation";
}

export function libelleEtapePage(etat: EtatPageEquipe): string {
  return TEXTES_ETAT_PAGE_WEB.etapes[etapeDePage(etat)];
}
