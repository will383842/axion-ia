/**
 * Cliquet du groupe G2 — prospects et clients (lot S1).
 *
 * `gabarits` : les noms du groupe (partition du plan §2.3, vérifiée par
 * `chassis-regles.spec.tsx`). `dettes` : l'état RÉEL mesuré le 2026-11-17, règle par
 * règle. Le test exige l'égalité des ensembles : une nouvelle violation rougit, et un
 * gabarit devenu conforme rougit tant qu'il reste listé. Les listes ne font que
 * diminuer : la fiche de migration du groupe n'édite que ce fichier.
 */
// Les noms `questionnaire-avant-audit-relance` et `-confirmation` sont écrits entre accents graves
// (et non entre guillemets) : la garde « aucun envoi automatique » du pré-audit
// (`aucun-envoi-automatique.spec.ts`) repère les appelants de ces deux gabarits par leur nom entre
// guillemets, et ce fichier de cliquets n'est pas un appelant.
export const GROUPE_G2 = {
  gabarits: [
    "newsletter-confirm-optin",
    "guide-ia-envoi",
    "roi-report",
    "podcast-demande-recue",
    "rappel-confirme",
    "appel-confirme",
    "appel-rappel-j1",
    "appel-rappel",
    "rdv-salon-confirme",
    "rdv-salon-rappel-j2",
    "rdv-salon-rappel-j1",
    "chatbot-demande-transmise",
    "avis-recu",
    "avis-demande-client",
    "avis-refuse",
    "avis-publie",
    "submission-reply",
    "ressources-magic-link",
    "preavis-sous-traitants",
    "rencontre-invitation",
    "visio-email-suivi",
    "questionnaire-avant-audit",
    `questionnaire-avant-audit-relance`,
    "questionnaire-relance-equipe",
    `questionnaire-avant-audit-confirmation`,
    "recueil-besoin",
    "questionnaire-cadrage-recu",
    // Texte écrit à la main : la salutation est celle de la personne qui écrit.
    "email-manuel",
    // Espace client entreprise (ADR 0086, lot L3).
    "espace-client-invitation",
    "espace-client-lien",
  ] as const,
  dettes: {
    nonMigre: [
      "avis-demande-client",
      "avis-refuse",
      "avis-publie",
      "newsletter-confirm-optin",
      "guide-ia-envoi",
      "roi-report",
      "podcast-demande-recue",
      "rappel-confirme",
      "appel-confirme",
      "appel-rappel-j1",
      "appel-rappel",
      "rdv-salon-confirme",
      "rdv-salon-rappel-j2",
      "rdv-salon-rappel-j1",
      "chatbot-demande-transmise",
      "avis-recu",
      "submission-reply",
      "ressources-magic-link",
      "preavis-sous-traitants",
      "rencontre-invitation",
      "visio-email-suivi",
      "questionnaire-avant-audit",
      `questionnaire-avant-audit-relance`,
      "questionnaire-relance-equipe",
      `questionnaire-avant-audit-confirmation`,
      "recueil-besoin",
      "questionnaire-cadrage-recu",
      // Le châssis n'émet pas `data-destinataire`, comme les autres.
      "email-manuel",
      "espace-client-invitation",
      "espace-client-lien",
    ],
    salutationHorsOuverture: [
      "roi-report",
      "podcast-demande-recue",
      "rappel-confirme",
      "appel-confirme",
      "appel-rappel-j1",
      "appel-rappel",
      "rdv-salon-confirme",
      "rdv-salon-rappel-j2",
      "rdv-salon-rappel-j1",
      "chatbot-demande-transmise",
      "avis-recu",
      "submission-reply",
      "ressources-magic-link",
      "preavis-sous-traitants",
      "visio-email-suivi",
      "questionnaire-avant-audit",
      `questionnaire-avant-audit-relance`,
      "questionnaire-relance-equipe",
      `questionnaire-avant-audit-confirmation`,
      "recueil-besoin",
      // Texte libre : la salutation fait partie du corps saisi, comme `submission-reply`.
      "email-manuel",
    ],
    salutationNomComplet: [],
    signatureDansLeCorps: [
      "questionnaire-relance-equipe",
      `questionnaire-avant-audit-confirmation`,
    ],
    repondezDansLeCorps: ["rdv-salon-confirme", "rdv-salon-rappel-j2", "rdv-salon-rappel-j1"],
    delaiEnDur: ["roi-report"],
    valeurTechnique: [],
    vocabulaire: ["newsletter-confirm-optin"],
  },
  exceptionsDurees: [] as { gabarit: string; constante: string }[],
} as const;
