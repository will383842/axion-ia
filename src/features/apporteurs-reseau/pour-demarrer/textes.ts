// « Pour démarrer » (lot DS-26) : les phrases du bloc, dans l'ordre. Module PUR (ni base, ni React) :
// l'e-mail d'invitation les reprend EXACTEMENT, mot pour mot et dans le même ordre, par
// `PHRASES_POUR_DEMARRER`. Aucun « ! », aucun nombre restant, aucun décompte ; une phrase = 10 mots au plus.

export type CleEtape = "page" | "carte" | "reseaux";

export interface TexteEtape {
  readonly cle: CleEtape;
  /** La phrase de l'étape : 10 mots au plus. */
  readonly phrase: string;
  /** Le libellé du gros bouton tant que l'étape est à faire. */
  readonly bouton: string;
}

export const TITRE_POUR_DEMARRER = "Pour démarrer";

/** Les trois étapes, dans l'ordre où elles sont montrées. */
export const ETAPES_POUR_DEMARRER: readonly TexteEtape[] = [
  {
    cle: "page",
    phrase: "Répondez à quelques questions pour publier votre page web.",
    bouton: "Créer ma page web",
  },
  {
    cle: "carte",
    phrase: "Votre carte de visite est prête à imprimer.",
    bouton: "Récupérer ma carte de visite",
  },
  {
    cle: "reseaux",
    phrase: "Vos photos de profil et bannières pour vos réseaux.",
    bouton: "Récupérer mes photos de profil et bannières",
  },
];

export const TEXTES_POUR_DEMARRER = {
  titre: TITRE_POUR_DEMARRER,
  aFaire: "À faire",
  fait: "Fait",
  revoir: "Revoir",
  /** Aide de l'étape 1 tant que la page n'est pas publiée : aucun nombre, aucun décompte. */
  aidePage: "Quelques réponses manquent encore.",
} as const;

/** Toutes les phrases visibles, dans l'ordre (titre, puis chaque étape) : ce que l'e-mail reprend. */
export const PHRASES_POUR_DEMARRER: readonly string[] = [
  TITRE_POUR_DEMARRER,
  ...ETAPES_POUR_DEMARRER.map((e) => e.phrase),
];
