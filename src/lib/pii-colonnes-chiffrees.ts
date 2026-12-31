/**
 * REGISTRE DES COLONNES CHIFFRÉES (#2464, rotation de la clé `PII_ENCRYPTION_KEY`).
 *
 * Trois listes :
 *   - `COLONNES_JSON` : chaînes chiffrées rangées DANS une colonne JSON (réécrites feuille par feuille par
 *     `scripts/securite/rotation-cle-json.ts`) ;
 *   - `COLONNES_CHIFFREES` : une colonne = une valeur chiffrée. Celles qui portent `nonReecrivable` sont comptées et
 *     contrôlées, mais le script ne les réécrit pas (déclencheur en base qui interdit la modification) ;
 *   - `CAS_SPECIAUX` : table à clé double, fichiers dans R2. DÉCLARÉS, PAS TRAITÉS.
 * Tant qu'il reste une colonne `nonReecrivable` ou un cas spécial, L'ANCIENNE CLÉ NE PEUT PAS ÊTRE RETIRÉE
 * (docs/runbooks/R30-rotation-cle-pii.md).
 *
 * Deux garde-fous : `scripts/securite/__tests__/garde-colonnes-chiffrees.spec.ts` (le CODE chiffre une colonne absente
 * d'ici) et `scripts/securite/inventaire-colonnes-chiffrees.ts` (la BASE porte du chiffré absent d'ici).
 *
 * Sans `server-only` : lu par les scripts `scripts/securite/*` (hors Next) et par des tests.
 * Aucune valeur ni clé ici : des noms de colonnes seulement.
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

const RAISON_DECLENCHEUR =
  "un déclencheur en base interdit de modifier cette colonne : il faut une migration (fiche 3)";

/** Table dont un déclencheur refuse l'UPDATE de la colonne chiffrée, sans dérogation pour la rotation. */
const bloquee = (colonnes: ColonneChiffree[]): ColonneChiffree[] =>
  colonnes.map((c) => ({ ...c, nonReecrivable: RAISON_DECLENCHEUR }));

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
  // Déclaration d'entreprise (2026-12-10) : coordonnées séparées de la personne rencontrée et adresse.
  ...(["personnePrenom", "personneNomFamille", "adresse"] as const).map(
    (champ): ColonneChiffree => ({
      modele: "presentationCoordonnees",
      cle: "presentationId",
      champ,
      format: "v1",
      majAt: "majAt",
    }),
  ),
  { modele: "apporteurMessageRecu", cle: "id", champ: "excerpt", format: "v1" },
  // Retours des apporteurs (vide après un effacement).
  { modele: "apporteurRetour", cle: "id", champ: "texteChiffre", format: "v1", majAt: "majAt" },
  // « Compléter une entreprise » : la valeur proposée.
  {
    modele: "presentationComplement",
    cle: "id",
    champ: "valeur",
    format: "v1",
    majAt: "updatedAt",
  },
  { modele: "apporteurAppel", cle: "id", champ: "notes", format: "v1" },
  // Lot 39 : adresse de l'apporteur qui demande sa page « Équipe » (écrite par features/apporteurs-reseau/page-equipe.ts).
  { modele: "teamMember", cle: "id", champ: "contactEmailEnc", format: "v1", majAt: "updatedAt" },
  { modele: "pieceApporteurContenu", cle: "pieceId", champ: "octets", format: "octets" },
  // Lots remis à la place d'une prime (5-G1) : adresse de livraison et preuve de remise.
  {
    modele: "challengeRemiseLot",
    cle: "id",
    champ: "adresseLivraison",
    format: "v1",
    majAt: "majAt",
  },
  { modele: "challengeRemiseLot", cle: "id", champ: "preuveRemise", format: "v1", majAt: "majAt" },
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
  // Changement d'adresse e-mail d'un apporteur (2026-12-12, lot 1) : les deux adresses, en v2 avec donnée liée.
  // Pas de `declencheur` : la table n'interdit que DELETE et TRUNCATE, aucun déclencheur ne garde l'UPDATE ; la
  // rotation réécrit donc par un `updateMany` ordinaire (le plan disait `declencheur: true`, écart voulu).
  {
    modele: "apporteurChangementEmail",
    cle: "id",
    champ: "ancienEmail",
    format: "v2",
    aad: (l) => `changement-email:${l.id}:ancien`,
  },
  {
    modele: "apporteurChangementEmail",
    cle: "id",
    champ: "nouvelEmail",
    format: "v2",
    aad: (l) => `changement-email:${l.id}:nouvel`,
  },
  // Invitation d'avis (2026-12-12, lot 2) : le changement d'adresse e-mail réécrit `emailEnc` des invitations non
  // utilisées ; la colonne est chiffrée en v1 depuis toujours mais n'était pas au registre (la rotation l'oubliait).
  { modele: "reviewInvitation", cle: "id", champ: "emailEnc", format: "v1" },
  // Carnet de l'apporteur (10-D2, 10-D4) : la note de « Ma liste » et les personnes notées.
  { modele: "apporteurListe", cle: "id", champ: "note", format: "v1", majAt: "modifieLe" },
  ...(["prenom", "nom", "fonction", "emailChiffre", "telephoneChiffre"] as const).map(
    (champ): ColonneChiffree => ({
      modele: "apporteurListeInterlocuteur",
      cle: "id",
      champ,
      format: "v1",
      majAt: "modifieLe",
    }),
  ),
  // Copie figée d'un contact transmis (10-E2) ; « [effacé] » n'est pas chiffré.
  { modele: "apporteurTransmission", cle: "id", champ: "chargeChiffree", format: "v1" },
  // E-mails reçus « non rangés » (lot du 28/12/2026).
  ...(["adresseChiffree", "nomChiffre", "objetChiffre", "extraitChiffre"] as const).map(
    (champ): ColonneChiffree => ({
      modele: "emailNonRange",
      cle: "id",
      champ,
      format: "v1",
      majAt: "updatedAt",
    }),
  ),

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
  ...bloquee(
    v1("fait", [
      "enonce",
      "expressionTemporelle",
      "texteCourt",
      "citation",
      "confirmationCitation",
      "ambiguite",
    ]),
  ),
  ...v1("preRemplissage", ["valeurProposee", "valeurRetenue"]),
  ...bloquee(v1("enregistrementConsentement", ["texteAnnonce", "texteReponse"])),
  ...v1("questionnaireQuestion", ["texte", "reponse"]),
  ...v1("questionnaireAvantAudit", ["destinataire"]),
  ...v1("questionnaireAvantAuditEnvoi", ["donnees"]),
  ...v1("questionnaireAvantAuditBrouillon", ["donnees"]),
  ...v1("rapportAvantAudit", ["baseAudit"], "majLe"),
  ...bloquee(v1("auditTerrainEvenement", ["donneesChiffrees"])),
  ...bloquee(v1("auditTerrainRapport", ["contenuChiffre"])),

  // ── Ajouts depuis le 02/12 (relevé du 29/12) ─────────────────────────────────────────────────────────────────────
  // Extrait des e-mails envoyés depuis Zoho (admin-emails/zoho-envoyes/passage.ts).
  ...v1("emailZohoEnvoye", ["extraitChiffre"]),
  // Corps complet d'une réponse reçue (admin-submissions/reponses-entrantes-contact.ts).
  ...v1("submissionInboundReply", ["corpsChiffre"]),
  // Prénom de la personne invitée à donner un avis (server/reviews/invitations*.ts).
  ...v1("reviewInvitation", ["prenomEnc"]),
  // Avis collaborateur : l'adresse CHIFFRÉE de l'invitation est recopiée (features/avis-collaborateurs/depot.ts).
  ...v1("collaboratorReview", ["contactEmailEnc"], "updatedAt"),
  // Adresse interdite de réservation (features/admin-calendly/interdictions-actions.ts).
  ...v1("interdictionReservation", ["emailChiffre"]),
  // Demande de rendez-vous (server/calendly/demande-ecriture.ts).
  ...v1("rendezVousDemande", ["entrepriseChiffree", "unMotChiffre"]),
  // Journal des déclarations d'appel (server/equipe/demandes/parole-appel.ts).
  ...v1("teamMemberDemandeAppel", ["personneJointe", "note", "controleMotif"]),

  // Octets `AXB1` (chiffrerOctetsPii) : pièces des formateurs et des organismes sous-traitants. La longueur chiffrée
  // ne change pas à la réécriture (même en-tête, même IV, même étiquette) : les CHECK de taille restent vrais.
  { modele: "trainerDocumentContenu", cle: "trainerDocumentId", champ: "octets", format: "octets" },
  { modele: "pieceOrganismeContenu", cle: "pieceOrganismeId", champ: "octets", format: "octets" },
];

/** Colonnes que le script réécrit pour de bon (ni déclencheur bloquant, ni clé composée). */
export function colonnesReecrivables(
  colonnes: readonly ColonneChiffree[] = COLONNES_CHIFFREES,
): ColonneChiffree[] {
  return colonnes.filter((c) => !c.nonReecrivable && !c.nonParcourable);
}

/**
 * Une colonne JSON qui porte des chaînes chiffrées (`enc:v1:`, sans donnée liée). La rotation parcourt TOUT le
 * document : un chiffré hors des chemins déclarés est réécrit aussi, et compté « hors chemin ».
 */
export interface ColonneJsonChiffree {
  /** Noms Prisma. */
  readonly modele: string;
  readonly champ: string;
  /** Noms SQL : seuls noms qui entrent dans le SQL du script. */
  readonly table: string;
  readonly colonne: string;
  readonly cle: {
    readonly champ: string;
    readonly colonne: string;
    readonly type: "uuid" | "texte";
  };
  /** Chemins attendus, `[]` = un indice de liste. Seuls ces libellés sortent au journal. */
  readonly chemins: readonly string[];
}

const CLE_ID = { champ: "id", colonne: "id", type: "uuid" } as const;

/** `setting` en premier : le worker relit le témoin de clé, qui sert de canari. */
export const COLONNES_JSON: readonly ColonneJsonChiffree[] = [
  // Témoin de clé visio : ligne `settings` `visio.temoin-cle`, valeur `{ chiffre }` (server/visio/temoin-cle.ts).
  {
    modele: "setting",
    champ: "value",
    table: "settings",
    colonne: "value",
    cle: { champ: "key", colonne: "key", type: "texte" },
    chemins: ["chiffre"],
  },
  // Précision de santé d'un positionnement (scripts/qualiopi/chiffrer-details-adaptation-positionnement.ts).
  {
    modele: "questionnaire",
    champ: "reponses",
    table: "questionnaires",
    colonne: "reponses",
    cle: CLE_ID,
    chemins: ["detailAdaptationChiffre"],
  },
  // Plus aucun code n'écrit `propositionsFiche` (retiré le 04/11/2026) : chemin d'après le commentaire du schéma.
  {
    modele: "rapportAvantAudit",
    champ: "propositionsFiche",
    table: "rapports_avant_audit",
    colonne: "propositions_fiche",
    cle: CLE_ID,
    chemins: ["chiffre"],
  },
  // contact/identite-contact.ts et commercial-application/lead-vsl-details.ts.
  {
    modele: "submission",
    champ: "details",
    table: "submissions",
    colonne: "details",
    cle: CLE_ID,
    chemins: ["identite.prenom", "identite.nomFamille", "retoursVsl[].telephone"],
  },
  // Anciennes et nouvelles coordonnées d'un apporteur (correction-coordonnees.ts, correction-nom.ts),
  // et contenu des envois gardés par le contrôle des formulaires (server/securite/envois-pieges.ts).
  {
    modele: "activityLog",
    champ: "changes",
    table: "activity_logs",
    colonne: "changes",
    cle: CLE_ID,
    chemins: [
      ...["avant", "apres"].flatMap((c) =>
        ["email", "telephone", "prenom", "nom"].map((champ) => `${c}.${champ}`),
      ),
      "contenu",
    ],
  },
  // Faits communiqués après examen d'un appel (server/equipe/demandes/examen-appel.ts).
  {
    modele: "teamMemberEvent",
    champ: "details",
    table: "team_member_events",
    colonne: "details",
    cle: CLE_ID,
    chemins: ["faits"],
  },
];

/** Un endroit chiffré que le script ne sait pas encore réécrire. Déclaré, pas traité. */
export interface CasSpecial {
  readonly genre: "cle-double" | "r2";
  /** `modele.champ` (Prisma) pour une colonne ; libellé libre pour un fichier R2. */
  readonly nom: string;
  readonly raison: string;
  /** Présent quand le script sait au moins COMPTER la valeur (essai, contrôle). */
  readonly lecture?: ColonneChiffree;
}

export const CAS_SPECIAUX: readonly CasSpecial[] = [
  {
    genre: "cle-double",
    nom: "transcriptionSegment.texte",
    raison: "clé primaire double (transcriptionId, ordre) : curseur à écrire (fiche 3)",
    lecture: {
      modele: "transcriptionSegment",
      cle: "transcriptionId",
      champ: "texte",
      format: "v1",
      nonParcourable: "clé primaire double (transcriptionId, ordre) : curseur à écrire (fiche 3)",
    },
  },
  {
    genre: "r2",
    nom: "R2 : morceaux de son des visios",
    raison: "hors base : contrôlé par scripts/securite/rotation-cle-r2.ts",
  },
  {
    genre: "r2",
    nom: "R2 : factures reçues des apporteurs (`apporteurFactureRecue.cleR2`)",
    raison: "hors base : contrôlé par scripts/securite/rotation-cle-r2.ts",
  },
];

/** Tout ce que l'essai et le contrôle parcourent : le registre, plus les cas spéciaux que l'on sait lire. */
export function colonnesALire(): ColonneChiffree[] {
  return [...COLONNES_CHIFFREES, ...CAS_SPECIAUX.flatMap((c) => (c.lecture ? [c.lecture] : []))];
}
