// La carte « Vous n'avez pas de facture à écrire » : les textes validés, MOT POUR MOT. Le texte accepté
// et ses cinq points viennent de `accord-facture-prime-texte` (c'est la preuve, on ne le recopie pas).

export const TEXTES_ACCORD = {
  titre: (montant: string) => `Votre prime : ${montant} hors taxes`,
  challenge: (titre: string) => `Challenge « ${titre} ».`,
  sansFacture: "Vous n'avez pas de facture à écrire.",
  avecAccord: "Avec votre accord, nous la faisons pour vous.",
  enVerification:
    "Nous vérifions votre prime. Vous pouvez déjà nous autoriser à faire votre facture : tout sera prêt si la prime est validée.",
  bouton: "J'autorise Axion-IA.com à faire ma facture",
  autreChoix: "Vous préférez faire votre facture vous-même ? C'est possible :",
  voir: "voir ce qu'il faut écrire",
  note: "C'est noté.",
  noteLe: (date: string) => `Vous avez donné votre accord le ${date}.`,
  preparation: "Nous préparons votre facture. Vous la recevrez par e-mail.",
  /** Accord donné d'avance : la prime n'est pas encore validée, rien n'est promis. */
  preparationSiValidee:
    "Nous vérifions votre prime. Si elle est validée, nous ferons votre facture et vous la recevrez par e-mail.",
  attenteTva:
    "Il nous manque votre régime de TVA pour faire la facture. Écrivez-nous à contact@axion-ia.com.",
  attentePieces: "Accord reçu. Nous ferons la facture quand nous aurons vos pièces.",
  dejaRecue: "Nous avons déjà reçu votre facture. Vous n'avez rien d'autre à faire.",
  panne: "Votre accord n'a pas été enregistré. Réessayez, ou écrivez-nous à contact@axion-ia.com.",
  ferme:
    "Votre entreprise n'est plus active : nous ne pouvons pas faire cette facture à votre place. Écrivez-nous, nous vous dirons comment faire.",
  lien: "Un accord à donner pour votre prime",
} as const;

/** « Voir ce qu'il faut écrire » : la même liste que le nouvel espace (un essai les tient égales). */
export const CONTENU_FACTURE: readonly string[] = [
  "Votre nom, votre adresse et votre numéro SIREN.",
  "Le nom, l'adresse et le numéro SIREN d'Axion-IA.com.",
  "Un numéro de facture et une date.",
  "Le nom du challenge et de la prime.",
  "Le montant hors taxes, puis la TVA, ou la mention de franchise de TVA.",
  "L'échéance et les pénalités de retard.",
];
