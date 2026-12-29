/**
 * REGISTRE DES COLONNES CHIFFRÉES (#2464 PR P, rotation de la clé `PII_ENCRYPTION_KEY`).
 *
 * ⚠️ PÉRIMÈTRE ACTUEL : LES TABLES D'APPORTEURS SEULEMENT. `PII_ENCRYPTION_KEY` chiffre toute l'application (des
 * dizaines de fichiers) : le reste du dépôt doit entrer ici, dans un lot à part, avant qu'on puisse retirer l'ancienne
 * clé. TANT QUE CE REGISTRE NE COUVRE PAS TOUT, L'ANCIENNE CLÉ NE PEUT PAS ÊTRE RETIRÉE (docs/runbooks/R30-rotation-cle-pii.md).
 *
 * Sans `server-only` : lu par le script `scripts/securite/rotation-cle-pii.ts` (hors Next) et par des tests.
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
}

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
];
