/**
 * REGISTRE DES COLONNES CHIFFRÉES (#2464, rotation de la clé `PII_ENCRYPTION_KEY`).
 *
 * PR-2 : le registre couvre, en plus des tables d'apporteurs, les colonnes chiffrées relevées dans le reste du dépôt
 * (formulaires, candidatures, formateurs, stagiaires, dossier client, visio, audit terrain, 2FA admin).
 * ⚠️ « Couvert » ne veut PAS dire « réécrivable » : les entrées portant `nonReecrivable` ou `nonParcourable` sont
 * connues (inventaire, contrôle) mais le script ne sait pas encore les réécrire ; tant qu'il en reste, L'ANCIENNE
 * CLÉ NE PEUT PAS ÊTRE RETIRÉE (docs/runbooks/R30-rotation-cle-pii.md, blocage 1). Le script
 * `scripts/securite/inventaire-colonnes-chiffrees.ts` compare ce registre à la base réelle : toute colonne
 * chiffrée absente d'ici fait échouer l'inventaire.
 *
 * Sans `server-only` : lu par les scripts `scripts/securite/*` (hors Next) et par des tests.
 * Aucune valeur ni clé ici : des noms de colonnes seulement.
 *
 * Hors base (donc hors registre) : le code à usage unique de `src/server/email/code-en-file.ts` (AAD
 * `file-email:code-a-usage-unique`) vit dans la file Redis, pas dans PostgreSQL ; les morceaux de son de la visio
 * (`AXB1`) vivent dans R2. Ni l'un ni l'autre ne se réécrit avec ce script (TODO PR-3 : décider quoi en faire).
 */

export type FormatColonneChiffree = "v1" | "v2" | "octets";

export interface ColonneChiffree {
  /** Nom du délégué Prisma (`prisma.<modele>`). */
  readonly modele: string;
  /** Champ Prisma de la clé primaire (`id`, `pieceId`, `demandeId`). */
  readonly cle: string;
  readonly champ: string;
  readonly format: FormatColonneChiffree;
  /** Donnée liée (AAD) d'un `enc:v2:`, calculée depuis l'identifiant de la ligne. */
  readonly aad?: (ligne: { id: string }) => string;
  /** La table porte un déclencheur qui n'ouvre la réécriture que sous `SET LOCAL axion.reecriture_pii = 'rotation'`. */
  readonly declencheur?: boolean;
  /**
   * Champ `@updatedAt` de la table, à REMETTRE tel quel à chaque écriture : une rotation n'est pas une activité de la
   * personne, et `majAt` alimente le compteur d'inactivité de la purge RGPD (`purge-rgpd.ts`).
   */
  readonly majAt?: string;
  /**
   * La valeur chiffrée n'est pas la colonne elle-même mais une chaîne DANS une colonne JSON : chemin de clés jusqu'à
   * elle (ex. `["chiffre"]` pour `{ v: 1, chiffre: "enc:v1:…" }`). Le script la LIT (essai, contrôle) ; il ne la
   * réécrit pas (voir `nonReecrivable`).
   */
  readonly json?: readonly string[];
  /** Raison pour laquelle `--appliquer` n'écrit pas cette colonne (elle reste lue, comptée, contrôlée). */
  readonly nonReecrivable?: string;
  /** Raison pour laquelle le script ne la parcourt pas du tout (ex. clé primaire composée). Inventaire seulement. */
  readonly nonParcourable?: string;
}

/**
 * Colonnes `enc:v1:` sans AAD d'un même modèle, clé primaire `id`. `majAt` : champ `@updatedAt` du modèle s'il en a un
 * (Prisma le remettrait à « maintenant » à chaque `updateMany` : on le remet tel quel, comme pour les apporteurs).
 */
function v1(modele: string, champs: readonly string[], majAt?: string): ColonneChiffree[] {
  return champs.map((champ): ColonneChiffree => ({
    modele,
    cle: "id",
    champ,
    format: "v1",
    ...(majAt ? { majAt } : {}),
  }));
}

const RAISON_JSON = "JSON : réécriture conditionnelle non prise en charge (PR-3)";

export const COLONNES_CHIFFREES: readonly ColonneChiffree[] = [
  ...(["prenom", "nom", "email", "telephone", "adresse", "iban"] as const).map(
    (champ): ColonneChiffree => ({
      modele: "apporteurReseau",
      cle: "id",
      champ,
      format: "v1",
      majAt: "majAt",
    }),
  ),
  ...(["personneNom", "personneEmail", "personneTelephone"] as const).map(
    (champ): ColonneChiffree => ({
      modele: "presentationEntreprise",
      cle: "id",
      champ,
      format: "v1",
      majAt: "majAt",
    }),
  ),
  { modele: "apporteurMessageRecu", cle: "id", champ: "excerpt", format: "v1" },
  // Lot 39 : adresse de l'apporteur qui demande sa page « Équipe » (écrite par features/apporteurs-reseau/page-equipe.ts).
  { modele: "teamMember", cle: "id", champ: "contactEmailEnc", format: "v1", majAt: "updatedAt" },
  { modele: "pieceApporteurContenu", cle: "pieceId", champ: "octets", format: "octets" },
  {
    modele: "apporteurChangementIban",
    cle: "id",
    champ: "iban",
    format: "v2",
    aad: (l) => `changement-iban:${l.id}`,
    declencheur: true,
  },
  {
    modele: "apporteurChangementIbanRib",
    cle: "demandeId",
    champ: "octets",
    format: "octets",
    declencheur: true,
  },
  {
    modele: "apporteurIbanHistorique",
    cle: "id",
    champ: "iban",
    format: "v2",
    aad: (l) => `iban-historique:${l.id}`,
    declencheur: true,
  },

  // ── PR-2 : hors des tables d'apporteurs ──────────────────────────────────────────────────────────────────────────
  // Format `v1` sans AAD, sauf mention contraire. Chaque entrée a été relue contre `prisma/schema.prisma` ET contre le
  // code qui l'écrit (fichier cité). Un doute sur une AAD ou un chemin JSON est noté TODO, jamais deviné.

  // Formulaires du site : `encryptPii` (actions.ts, capture-actions.ts, lead-actions.ts, unified-contact, chatbot…).
  ...v1("submission", ["contactName", "contactEmail", "contactPhone"], "updatedAt"),
  // Réponses admin : l'adresse CHIFFRÉE de la fiche est recopiée telle quelle (reply-actions.ts, envoyer-reponse.ts).
  ...v1("submissionReply", ["toEmail"]),
  ...v1("submissionInboundReply", ["excerpt"]),
  ...v1("customerReview", ["contactEmailEnc"], "updatedAt"),
  ...v1("jobApplication", ["firstName", "lastName", "email", "phone"], "updatedAt"),
  ...v1("jobApplicationReply", ["toEmail"]),
  ...v1("jobApplicationInboundReply", ["excerpt"]),
  ...v1("podcastRequest", ["leaderName", "email", "phone"], "updatedAt"),
  ...v1("contactGuideReseau", ["prenom"], "updatedAt"),
  ...v1("teamQuestionnaireInvite", ["contactEmailEnc"]),
  ...v1("emailManuel", ["destinataireChiffre"]),
  // Journal des violations (conformite-rgpd/incidents.ts : CHAMPS_CHIFFRES).
  ...v1(
    "incidentDonnees",
    [
      "description",
      "donneesConcernees",
      "categoriesPersonnes",
      "consequences",
      "mesuresPrises",
      "motifNonDeclaration",
      "motifNonInformation",
    ],
    "majLe",
  ),
  ...v1("trainee", ["handicapDetailsChiffre"], "updatedAt"),

  // Formateurs : IBAN `enc:v2:`. ⚠️ L'AAD de la fiche est `trainer:<id>:iban` (SINGULIER : dossier.ts:352,
  // virement-mission-base.ts:270/387), pas `trainers:`. Celle de la demande est `demande:<id>:iban`
  // (changements-coordonnees.ts:175) ; les demandes d'une autre nature portent une valeur claire (comptée « claire »).
  {
    modele: "trainer",
    cle: "id",
    champ: "iban",
    format: "v2",
    aad: (l) => `trainer:${l.id}:iban`,
    majAt: "updatedAt",
  },
  {
    modele: "demandeChangementFormateur",
    cle: "id",
    champ: "valeur",
    format: "v2",
    aad: (l) => `demande:${l.id}:iban`,
  },
  // Tour de France : AAD par CHAMP (`tour_demandes:<champ>`), identique pour toutes les lignes (chiffrement.ts:25).
  ...(["nom", "email", "telephone"] as const).map((champ): ColonneChiffree => ({
    modele: "tourDemande",
    cle: "id",
    champ,
    format: "v2",
    aad: () => `tour_demandes:${champ}`,
  })),
  // 2FA admin : `enc:v2:`, AAD `admin_users:<id>:two_factor_secret` (auth-2fa-secret.ts:21). Les anciens secrets en
  // clair restent « claires » (migration douce à la première connexion réussie).
  {
    modele: "adminUser",
    cle: "id",
    champ: "twoFactorSecret",
    format: "v2",
    aad: (l) => `admin_users:${l.id}:two_factor_secret`,
    majAt: "updatedAt",
  },

  // Dossier client et visio : `chiffrerParole` (v1 sans AAD, src/lib/chiffrer-parole.ts).
  ...v1("clientNote", ["contenuChiffre"], "updatedAt"),
  ...v1("compteRendu", ["contenu", "verification"]),
  ...v1("fait", [
    "enonce",
    "expressionTemporelle",
    "texteCourt",
    "citation",
    "confirmationCitation",
    "ambiguite",
  ]),
  ...v1("preRemplissage", ["valeurProposee", "valeurRetenue"]),
  ...v1("enregistrementConsentement", ["texteAnnonce", "texteReponse"]),
  ...v1("questionnaireQuestion", ["texte", "reponse"]),
  ...v1("questionnaireAvantAudit", ["destinataire"]),
  ...v1("questionnaireAvantAuditEnvoi", ["donnees"]),
  ...v1("questionnaireAvantAuditBrouillon", ["donnees"]),
  ...v1("rapportAvantAudit", ["baseAudit"], "majLe"),
  ...v1("auditTerrainEvenement", ["donneesChiffrees"]),
  ...v1("auditTerrainRapport", ["contenuChiffre"]),

  // Octets `AXB1` (chiffrerOctetsPii) : pièces des formateurs et des organismes sous-traitants. La longueur chiffrée
  // ne change pas à la réécriture (même en-tête, même IV, même étiquette) : les CHECK de taille restent vrais.
  { modele: "trainerDocumentContenu", cle: "trainerDocumentId", champ: "octets", format: "octets" },
  { modele: "pieceOrganismeContenu", cle: "pieceOrganismeId", champ: "octets", format: "octets" },

  // ── Colonnes JSON : lues et comptées, PAS réécrites (TODO PR-3 : réécriture JSON conditionnelle) ──────────────────
  // TODO : le chemin vient du commentaire du schéma (`{ v: 1, chiffre }`) ; plus aucun code n'écrit cette table
  // (fonction retirée le 04/11/2026), donc aucun écrivain à relire. À confirmer sur la base réelle (inventaire).
  {
    modele: "rapportAvantAudit",
    cle: "id",
    champ: "propositionsFiche",
    format: "v1",
    json: ["chiffre"],
    nonReecrivable: RAISON_JSON,
  },
  // Témoin de clé visio : ligne `settings` `visio.temoin-cle`, valeur `{ chiffre }` (visio/temoin-cle.ts:36).
  // TODO : le parcours lit TOUTES les lignes de `settings` ; celles sans `chiffre` comptent « vides ».
  {
    modele: "setting",
    cle: "key",
    champ: "value",
    format: "v1",
    json: ["chiffre"],
    nonReecrivable: RAISON_JSON,
  },
  // Précision de santé d'un positionnement : clé `detailAdaptationChiffre` à la racine de `questionnaires.reponses`
  // (src/scripts/qualiopi/chiffrer-details-adaptation-positionnement.ts, en-tête).
  {
    modele: "questionnaire",
    cle: "id",
    champ: "reponses",
    format: "v1",
    json: ["detailAdaptationChiffre"],
    nonReecrivable: RAISON_JSON,
  },

  // ── Clé primaire composée : le curseur du script ne sait pas la parcourir (TODO PR-3) ────────────────────────────
  // `@@id([transcriptionId, ordre])`. Texte de la transcription : `chiffrerParole` (v1).
  {
    modele: "transcriptionSegment",
    cle: "transcriptionId",
    champ: "texte",
    format: "v1",
    nonParcourable: "clé primaire composée (transcriptionId, ordre) : curseur à écrire (PR-3)",
  },
];

/** Colonnes que le script réécrit pour de bon (ni JSON, ni clé composée). */
export function colonnesReecrivables(
  colonnes: readonly ColonneChiffree[] = COLONNES_CHIFFREES,
): ColonneChiffree[] {
  return colonnes.filter((c) => !c.nonReecrivable && !c.nonParcourable);
}
