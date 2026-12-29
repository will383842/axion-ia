/**
 * Contrat terminé, fiche retirée, compte bancaire et attestation au style B : les textes propres à ces
 * écrans. Les textes du compte bancaire (`textes-compte.ts`), des commissions et de l'accueil sont
 * repris de leurs fichiers, mot pour mot.
 */
export const TEXTES_FIN_V10 = {
  termine: {
    titre: "Contrat",
    accent: "terminé",
    depuis: (date: string) => `Depuis le ${date}`,
    prochain: "Prochain versement",
    auPlusTard: "au plus tard",
    attestation: "Votre attestation est attendue",
    deposer: "Déposer",
    commissions: "Commissions, factures et relevés",
    contrat: "Mon contrat",
    question: "Une question",
  },
  retiree: {
    titre: "Vos commissions restent",
    accent: "dues",
    phrase:
      "Votre fiche n'est plus active. Ce qui vous est dû vous sera versé, comme le prévoit votre contrat.",
    deposer: "Déposer une attestation demandée",
    question: "Poser une question",
  },
  documents: {
    titre: "Vos documents",
    signe: (date: string) => `signé le ${date}`,
    telecharger: "Télécharger le contrat",
    aucun: "Votre contrat n'est pas encore dans votre espace : écrivez-nous pour le recevoir.",
  },
  attestationBloc: {
    titre: "Attestation de vigilance",
    phrase: "Déposez-la seulement si nous vous l'avons demandée.",
  },
  pied: "Vous exercez sous votre propre statut professionnel.",
  aide: "Besoin d'aide ?",
} as const;

export const TEXTES_ATTESTATION_V10 = {
  titre: "Votre attestation de l'URSSAF",
  demandee: (approche: string, seuil: string) =>
    `Nous vous la demandons à partir de ${approche} de commissions. À partir de ${seuil}, le virement attend sans elle.`,
  bloqueeTitre: "Votre virement attend",
  bloquee: "Déposez votre attestation de l'URSSAF et le virement repart.",
  renvoyerTitre: "À renvoyer",
  recueTitre: "Attestation reçue.",
  recue: "Nous la vérifions.",
  ouTitre: "Où la trouver ?",
  ou: "urssaf.fr, « Attestations ». Gratuite.",
} as const;

export const TEXTES_BANQUE_V10 = {
  examen: "Pendant l'examen, vos virements attendent.",
  nousEcrire: "Nous écrire",
  etapes: [
    "Vous confirmez par e-mail",
    "Nous vérifions et vous appelons",
    "Vos virements repartent",
  ],
} as const;
