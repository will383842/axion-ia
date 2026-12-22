/**
 * Textes propres à /fr/interventions/dirigeant-vision-strategique v2027 (vague 2, 22/12/2026) : la carte des leviers.
 * La carte est un exemple dessiné : aucun levier nommé, aucun gain chiffré, aucun résultat promis.
 */
export const CARTE = {
  titre: "Vos leviers, classés",
  mention: "Exemple",
  axeY: "Impact",
  axeX: "Effort",
  zone: "À lancer d’abord",
  lecture:
    "Carte d’exemple : sept leviers placés selon leur impact et leur effort ; trois sont à lancer d’abord.",
  pastille: { gras: "5 à 10", suite: "leviers classés" },
  lieu: "Partout en France",
} as const;

export const DEMI_JOURNEES = { matin: "Matin", apres: "Après-midi" } as const;

export const NOTE = {
  entete: "Note de cadrage",
  destinataire: "À votre nom",
  objectif: {
    gras: "L’objectif : plus de marge et plus de chiffre d’affaires.",
    suite: "On part de votre entreprise ; l’IA n’est que le moyen.",
  },
} as const;
