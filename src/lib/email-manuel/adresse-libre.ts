/**
 * Règles PURES de « Écrire à une nouvelle adresse » (F8), partagées par le formulaire et le serveur.
 */

/** D'où vient l'adresse : liste courte, suivie d'une précision. La phrase est lue par la personne. */
export const PROVENANCES = {
  site_entreprise: { choix: "Le site de l'entreprise", phrase: "le site de votre entreprise" },
  recommandation: { choix: "Une recommandation", phrase: "une recommandation" },
  rencontre: { choix: "Une rencontre", phrase: "une rencontre" },
} as const;

export type Provenance = keyof typeof PROVENANCES;

export const CLES_PROVENANCE = Object.keys(PROVENANCES) as [Provenance, ...Provenance[]];

export const PRECISION_MIN = 3;
export const PRECISION_MAX = 120;
export const MOTIF_PERSONNELLE_MIN = 10;

/** La phrase écrite dans le message et gardée sur la ligne. */
export const phraseOrigine = (provenance: Provenance, precision: string): string =>
  `${PROVENANCES[provenance].phrase} (${precision.replace(/\s+/g, " ").trim()})`;
