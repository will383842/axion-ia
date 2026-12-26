// « L'état de ma page web » : trois étapes lues dans l'état déjà connu de la fiche (`lireVuePageEquipe` ou `…V2`),
// sans rien recalculer ni migrer. Fonction pure : un état de fiche → une étape et ses mots.
import type { EtatPageEquipeV2 } from "@/features/apporteurs-reseau/page-equipe-lecture";

export type EtapePageWeb = "preparation" | "a_valider" | "en_ligne";

export const ETAPES_PAGE_WEB: readonly EtapePageWeb[] = ["preparation", "a_valider", "en_ligne"];

export const TEXTES_ETAT_PAGE_WEB = {
  titre: "L'état de ma page web",
  etapes: {
    preparation: "En préparation",
    a_valider: "À valider",
    en_ligne: "En ligne",
  } satisfies Record<EtapePageWeb, string>,
  /** Une phrase par état réel de la fiche : l'étape seule ne dit pas tout. */
  phrases: {
    aucune: "Votre page sur Axion-IA.com n'est pas encore prête. Remplissez-la à votre rythme.",
    brouillon: "Vous avez commencé votre page. Vos réponses sont gardées.",
    photo_a_refaire: "Votre page attend une photo. Ajoutez-en une pour continuer.",
    retiree: "Votre page web est retirée. Vous pouvez en demander une nouvelle.",
    refusee:
      "Vous avez choisi de ne pas avoir de page. Vous pouvez changer d'avis quand vous voulez.",
    non_retenue: "Votre page n'a pas été publiée telle quelle. Un mot de l'équipe vous attend.",
    accord_a_renouveler: "Votre page attend un nouvel accord de votre part.",
    preparation: "Nous préparons votre page web.",
    apercu_repli: "Votre aperçu est prêt. Relisez-le avant de l'envoyer.",
    apercu_pret: "Votre aperçu est prêt. Relisez-le avant de l'envoyer.",
    en_relecture: "Votre page est envoyée. L'équipe d'Axion-IA.com la relit avant de la publier.",
    en_ligne: "Votre page est publiée sur Axion-IA.com. Vos clients peuvent la voir.",
  } satisfies Record<EtatPageEquipeV2, string>,
  /** Le lien vers « Ma page web » ; absent : rien à faire de votre côté. */
  liens: {
    aucune: "Préparer ma page",
    brouillon: "Continuer ma page",
    photo_a_refaire: "Ajouter ma photo",
    retiree: "Préparer ma page",
    refusee: "Revoir mon choix",
    non_retenue: "Lire le mot de l'équipe",
    accord_a_renouveler: "Donner mon accord",
    preparation: null,
    apercu_repli: "Voir mon aperçu",
    apercu_pret: "Voir mon aperçu",
    en_relecture: null,
    en_ligne: "Voir ma page",
  } satisfies Record<EtatPageEquipeV2, string | null>,
  indisponible: "L'état de votre page : information indisponible pour le moment.",
  numeroEtape: (n: number) => `Étape ${n}`,
} as const;

/** Envoyée ou à relire : « À valider » ; publiée : « En ligne » ; tout le reste : « En préparation ». */
export function etapeDePage(etat: EtatPageEquipeV2): EtapePageWeb {
  if (etat === "en_ligne") return "en_ligne";
  if (etat === "en_relecture" || etat === "apercu_pret" || etat === "apercu_repli")
    return "a_valider";
  return "preparation";
}

export function libelleEtapePage(etat: EtatPageEquipeV2): string {
  return TEXTES_ETAT_PAGE_WEB.etapes[etapeDePage(etat)];
}
