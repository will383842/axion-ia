// Noms des gabarits de la règle « appel réel » (lot S3, chantier e-mails). Module PUR, sans React ni import :
// le worker d'e-mails le lit (`relecture-au-depart.ts`) sans tirer les gabarits (mémoire du worker).
//
// Tous ont un émetteur (`server/equipe/demandes/emetteurs-appel.ts`) ; A2, A10a et A10b sont derrière l'interrupteur
// `equipe.e_mails_demande_appel`, A8 derrière son propre interrupteur `equipe.e_mail_reponse_client` (éteint par défaut).
// Chaque émetteur met en file avec `v: 1` dans la charge ; une charge sans `v: 1` fait
// ÉCHOUER le rendu (jamais de repli).

/** Les neuf e-mails de l'apporteur relus au départ (A1 à A9 : interrupteur, opposition, apporteur actif). */
export const NOMS_APPEL_APPORTEUR = {
  offre: `demande-appel-offre`, // A1
  rappelOffre: `demande-appel-rappel-offre`, // A2
  coordonnees: `demande-appel-coordonnees`, // A3
  rappeler: `demande-appel-rappeler`, // A5
  delaiFini: `demande-appel-delai-fini`, // A6
  reservee: `demande-appel-reservee`, // A7
  reponse: `demande-appel-reponse`, // A8
  attribuee: `demande-appel-attribuee`, // A9
} as const;

/** A10a : une question sur la déclaration (relue : ligne déjà tranchée). A10b : la décision (aucun arrêt). */
export const NOM_APPEL_QUESTION_DECLARATION = `demande-appel-question-declaration`;
export const NOM_APPEL_DECISION_DECLARATION = `demande-appel-decision-declaration`;
/** C2 : au client, « nous avons essayé de vous joindre ». */
export const NOM_APPEL_CLIENT_ESSAI = `demande-appel-client-essai`;

export const NOMS_APPEL_A1_A9: readonly string[] = Object.values(NOMS_APPEL_APPORTEUR);

export const NOMS_APPEL_TOUS: readonly string[] = [
  ...NOMS_APPEL_A1_A9,
  NOM_APPEL_QUESTION_DECLARATION,
  NOM_APPEL_DECISION_DECLARATION,
  NOM_APPEL_CLIENT_ESSAI,
];

/** Version de la charge que ces gabarits savent lire. Absente ou autre : échec franc. */
export const VERSION_CHARGE_APPEL = 1;
