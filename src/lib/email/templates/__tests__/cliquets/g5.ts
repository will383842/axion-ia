/**
 * Cliquet du groupe G5 — formation : stagiaires et entreprise (lot S1).
 *
 * `gabarits` : les noms du groupe (partition du plan §2.3, vérifiée par
 * `chassis-regles.spec.tsx`). `dettes` : l'état RÉEL mesuré le 2026-11-17, règle par
 * règle. Le test exige l'égalité des ensembles : une nouvelle violation rougit, et un
 * gabarit devenu conforme rougit tant qu'il reste listé. Les listes ne font que
 * diminuer : la fiche de migration du groupe n'édite que ce fichier.
 */
export const GROUPE_G5 = {
  gabarits: [
    "qualiopi-convocation",
    "qualiopi-rappel-j7",
    "qualiopi-rappel-j1",
    "qualiopi-satisfaction-j1",
    "qualiopi-suivi-j30",
    "qualiopi-positionnement",
    "qualiopi-questionnaire-relance",
    "qualiopi-enquete-entreprise",
    "qualiopi-liste-stagiaires",
    "qualiopi-adaptation-stagiaire",
    "qualiopi-attestation-disponible",
    "qualiopi-portail-acces",
    "qualiopi-emargement-lien",
    "qualiopi-presence-confirmation",
    "qualiopi-presence-entreprise",
    "documents-nouvelle-version",
    "session-changement-stagiaire",
    "session-changement-entreprise",
  ] as const,
  dettes: {
    nonMigre: [
      "qualiopi-convocation",
      "qualiopi-rappel-j7",
      "qualiopi-rappel-j1",
      "qualiopi-satisfaction-j1",
      "qualiopi-suivi-j30",
      "qualiopi-positionnement",
      "qualiopi-questionnaire-relance",
      "qualiopi-enquete-entreprise",
      "qualiopi-liste-stagiaires",
      "qualiopi-adaptation-stagiaire",
      "qualiopi-attestation-disponible",
      "qualiopi-portail-acces",
      "qualiopi-emargement-lien",
      "qualiopi-presence-confirmation",
      "qualiopi-presence-entreprise",
      "documents-nouvelle-version",
      // L5d : aucun gabarit ne porte encore la marque de migration (comme l'accusé L5c en G2).
      "session-changement-stagiaire",
      "session-changement-entreprise",
    ],
    salutationHorsOuverture: [
      "qualiopi-convocation",
      "qualiopi-rappel-j7",
      "qualiopi-rappel-j1",
      "qualiopi-satisfaction-j1",
      "qualiopi-suivi-j30",
      "qualiopi-positionnement",
      "qualiopi-questionnaire-relance",
      "qualiopi-enquete-entreprise",
      "qualiopi-liste-stagiaires",
      "qualiopi-adaptation-stagiaire",
      "qualiopi-attestation-disponible",
      "qualiopi-portail-acces",
      "qualiopi-emargement-lien",
      "qualiopi-presence-confirmation",
      "qualiopi-presence-entreprise",
      "documents-nouvelle-version",
    ],
    salutationNomComplet: [],
    signatureDansLeCorps: [],
    repondezDansLeCorps: [],
    delaiEnDur: [],
    valeurTechnique: [],
    vocabulaire: [],
  },
  exceptionsDurees: [] as { gabarit: string; constante: string }[],
} as const;
