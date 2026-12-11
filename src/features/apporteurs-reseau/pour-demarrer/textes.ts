// « Pour démarrer » (lot DS-26) : les phrases du bloc, dans l'ordre. Module PUR (ni base, ni React) :
// l'e-mail d'invitation les reprend EXACTEMENT, mot pour mot et dans le même ordre, par
// `PHRASES_POUR_DEMARRER`. Aucun « ! », aucun nombre restant, aucun décompte ; une phrase = 10 mots au plus.

export type CleEtape = "page" | "reseaux" | "carte";

export interface TexteEtape {
  readonly cle: CleEtape;
  /** La phrase de l'étape : 6 mots au plus. */
  readonly phrase: string;
  /** Le libellé du seul bouton de la carte. */
  readonly bouton: string;
}

export const TITRE_POUR_DEMARRER = "Pour démarrer";

/** Les trois étapes, dans l'ordre où elles sont montrées : la page d'abord (photo et nom en dépendent). */
export const ETAPES_POUR_DEMARRER: readonly TexteEtape[] = [
  { cle: "page", phrase: "Publiez votre page sur le site.", bouton: "Faire ma page web" },
  { cle: "reseaux", phrase: "Photos et bannières à votre nom.", bouton: "Récupérer mes visuels" },
  { cle: "carte", phrase: "Cartes et fiches prêtes à imprimer.", bouton: "Mes cartes et fiches" },
];

export const TEXTES_POUR_DEMARRER = {
  titre: TITRE_POUR_DEMARRER,
  fait: "Fait",
  revoir: "Revoir",
  /** Les étapes 2 et 3 tant que la page n'est pas faite (la photo et le nom des visuels en dépendent). */
  apresLaPage: "Après la page",
  dAbord: "Faites d'abord votre page web.",
  /** Le bandeau des écrans 2 et 3 et de « Ma page web » : une phrase, un bouton, identique partout. */
  bandeau: "Faites d'abord votre page web.",
  boutonBandeau: "Faire ma page web",
} as const;

/** Toutes les phrases visibles, dans l'ordre (titre, puis chaque étape). */
export const PHRASES_POUR_DEMARRER: readonly string[] = [
  TITRE_POUR_DEMARRER,
  ...ETAPES_POUR_DEMARRER.map((e) => e.phrase),
];
