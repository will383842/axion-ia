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
    attestationRecue: "Attestation reçue. Nous la vérifions.",
    deposer: "Déposer",
    contrat: "Mon contrat",
    question: "Une question",
  },
  retiree: {
    titre: "Vos commissions restent",
    accent: "dues",
    // La phrase du juge B 1 (C12).
    phrase: "Votre fiche n'est plus active. Vos commissions seront versées selon votre contrat.",
    deposer: "Déposer une attestation demandée",
    question: "Poser une question",
  },
  solde: {
    phrase: "Tout vous a été versé. Vos factures restent ici.",
    factures: "Vos factures",
    facture: (numero: string) => `Facture ${numero}`,
    avoir: (numero: string) => `Avoir ${numero}`,
    le: (date: string) => `du ${date}`,
    telecharger: "Télécharger (PDF)",
  },
  documents: {
    titre: "Vos documents",
    signe: (date: string) => `Signé le ${date}`,
    aucun: "Votre contrat n'est pas encore dans votre espace : écrivez-nous pour le recevoir.",
  },
  attestationBloc: {
    titre: "Attestation de vigilance",
  },
  pied: "Vous exercez sous votre propre statut professionnel.",
  aide: "Besoin d'aide ?",
} as const;

export const TEXTES_ATTESTATION_V10 = {
  titre: "Votre attestation de l'URSSAF",
  demandee: (approche: string, seuil: string) =>
    `Nous vous la demandons à partir de ${approche} de commissions. À partir de ${seuil}, le versement attend sans elle.`,
  bloqueeTitre: "Votre versement attend",
  bloquee: "Déposez votre attestation de l'URSSAF et le versement repart.",
  renvoyerTitre: "À renvoyer",
  recueTitre: "Attestation reçue.",
  recue: "Nous la vérifions.",
  ouTitre: "Où la trouver ?",
  ou: "urssaf.fr, « Attestations ». Gratuite.",
} as const;

export const TEXTES_BANQUE_V10 = {
  /** Le bouton « Bloquer » a son propre lien, dans l'e-mail : la page de confirmation le dit. */
  pasVous: "Ce n'est pas vous ? Cliquez sur « Bloquer cette demande » dans le même e-mail.",
  examen: "Pendant l'examen, vos versements attendent.",
  nousEcrire: "Nous écrire",
  etapes: [
    "Vous confirmez par e-mail",
    "Nous vérifions et vous appelons",
    "Vos versements repartent",
  ],
} as const;

/** La demande en cours, dite côté serveur : `TEXTES_BANQUE_V10` part au navigateur, sans fonction. */
export const TEXTES_DEMANDE_V10 = {
  nouveauCompte: (fin4: string) => `Nouveau compte demandé : se termine par ${fin4}.`,
  messageEnvoye: (adresse: string) => `Message envoyé à ${adresse}.`,
} as const;
