// RGPD art. 15 — les ÉCHANGES par e-mail avec la personne (lot L7).
//
// Ce que la personne reçoit : les réponses que NOUS lui avons envoyées
// (`submission_replies`) et celles qu'ELLE nous a écrites
// (`submission_inbound_replies`, texte entier déchiffré depuis `corps_chiffre`).
//
// Règle de Will : AUCUNE suppression automatique. Ce module ne supprime rien :
// il ne fait que lire et mettre en forme.
//
// Un texte illisible (clé absente, chiffré abîmé) n'est jamais un échec de
// l'export : le corps est rendu `null` et un avertissement l'explique, sans
// jamais citer le message d'erreur technique.
import { decryptPii, PII_DECRYPT_PLACEHOLDER } from "@/lib/pii-crypto";
import { hashEmailForLookup } from "@/lib/security/email-hash";

export type ReponseEnvoyeeLue = {
  repliedAt: Date;
  sentAt: Date | null;
  toEmail: string;
  subject: string;
  bodyText: string;
  deliveryStatus: string;
  failedAt: Date | null;
  internalNote: string | null;
  livraisonEvenement: string | null;
  livraisonLe: Date | null;
  livraisonMotif: string | null;
};

export type ReponseRecueLue = {
  receivedAt: Date;
  /** Empreinte de l'expéditeur : jamais exportée, sert à comparer à celle de la personne. */
  fromEmailHash: string;
  subject: string;
  excerpt: string | null;
  corpsChiffre: string | null;
  auto: boolean;
  piecesJointes: number | null;
};

export type ReponseEnvoyeeExportee = {
  ecritLe: Date;
  envoyeLe: Date | null;
  /** `null` si le message est parti à une autre adresse que la vôtre, ou si elle est illisible. */
  adresseDestinataire: string | null;
  objet: string | null;
  texte: string | null;
  etat: string;
  echecLe: Date | null;
  livraisonEvenement: string | null;
  livraisonLe: Date | null;
  livraisonMotif: string | null;
  noteInterne: string | null;
  /** Présente seulement si le message est parti à une autre adresse que la vôtre. */
  mention?: string;
};

export type ReponseRecueExportee = {
  recueLe: Date;
  /** `null` si la réponse vient d'une autre adresse que la vôtre (rattachée à votre demande). */
  objet: string | null;
  /** Extrait court (règle d'avant L5b), toujours rendu s'il existe. */
  extrait: string | null;
  /** Texte entier déchiffré ; `null` si rien n'est gardé ou si le texte est illisible. */
  texte: string | null;
  reponseAutomatique: boolean;
  /** Nombre de pièces jointes (le nombre seulement : elles ne sont pas copiées). */
  piecesJointes: number | null;
  /** Présente seulement si la réponse vient d'une autre adresse que la vôtre. */
  mention?: string;
};

export const MENTION_AUTRE_ADRESSE = "réponse d'une autre adresse rattachée à votre demande";

export const MENTION_ENVOI_AUTRE_ADRESSE =
  "message envoyé à une autre adresse rattachée à votre demande";

export const MENTION_ENVOI_DESTINATAIRE_ILLISIBLE =
  "destinataire illisible, vérification manuelle nécessaire";

export const AVERTISSEMENT_ENVOIS_AUTRE_DEMANDE =
  "reponsesEnvoyees : les messages envoyés depuis la fiche d'une autre demande ne peuvent pas être retrouvés automatiquement ; " +
  "écrivez à contact@axion-ia.com pour une vérification manuelle.";

const AVERTISSEMENT_NOTES_INTERNES =
  "reponsesEnvoyees : les notes internes de notre équipe ne sont pas incluses ; pour les obtenir, écrivez à contact@axion-ia.com.";

const AVERTISSEMENT_ENVOI_ILLISIBLE =
  "reponsesEnvoyees : le destinataire d'un ou plusieurs messages est illisible au moment de l'export ; " +
  "cette rubrique est incomplète. Écrivez à contact@axion-ia.com pour une vérification manuelle.";

const AVERTISSEMENT_ENVOI_AUTRE_ADRESSE =
  "reponsesEnvoyees : un ou plusieurs messages sont partis à une autre adresse que la vôtre, rattachée à votre demande ; " +
  "leur contenu n'est pas rendu ici. Écrivez à contact@axion-ia.com pour une vérification manuelle.";

const AVERTISSEMENT_AUTRE_ADRESSE =
  "reponsesRecues : une ou plusieurs réponses viennent d'une autre adresse que la vôtre, rattachées à votre demande ; " +
  "leur contenu n'est pas rendu ici. Écrivez à contact@axion-ia.com pour une vérification manuelle.";

const AVERTISSEMENT_ILLISIBLE =
  "reponsesRecues : le texte d'une ou plusieurs de vos réponses est illisible au moment de l'export — " +
  "cette rubrique est incomplète. Écrivez à contact@axion-ia.com pour une vérification manuelle.";

const AVERTISSEMENT_NON_RANGE_ILLISIBLE =
  "emailsNonRanges : le texte d'un ou plusieurs messages est illisible au moment de l'export ; " +
  "cette rubrique est incomplète. Demandez une vérification manuelle (adresse : `notice.contactDpo`).";

function lireTexte(chiffre: string | null): { texte: string | null; illisible: boolean } {
  if (chiffre == null || chiffre === "") return { texte: null, illisible: false };
  try {
    const clair = decryptPii(chiffre);
    if (clair === PII_DECRYPT_PLACEHOLDER) return { texte: null, illisible: true };
    return { texte: clair, illisible: false };
  } catch {
    return { texte: null, illisible: true };
  }
}

/** Un réessai date aussi `failedAt` : seul un statut d'échec en fait une date d'échec. */
const dateEchec = (r: { deliveryStatus: string; failedAt: Date | null }): Date | null =>
  r.deliveryStatus === "failed" || r.deliveryStatus === "bounced" ? r.failedAt : null;

export function exporterReponsesEnvoyees(
  lignes: readonly ReponseEnvoyeeLue[],
  lookupHash: string | null,
): { reponses: ReponseEnvoyeeExportee[]; avertissements: string[] } {
  let autreAdresse = false;
  let destinataireIllisible = false;
  const reponses = lignes.map((r): ReponseEnvoyeeExportee => {
    // `toEmail` est chiffré au repos. Si l'adresse n'est pas celle de la
    // personne (renvoi à une autre adresse), indéchiffrable ou si l'empreinte
    // de la personne manque : on ne rend ni adresse, ni objet, ni texte.
    const adresse = lireTexte(r.toEmail).texte;
    const illisible = lookupHash == null || adresse == null;
    if (illisible || hashEmailForLookup(adresse) !== lookupHash) {
      if (illisible) destinataireIllisible = true;
      else autreAdresse = true;
      return {
        ecritLe: r.repliedAt,
        envoyeLe: r.sentAt,
        adresseDestinataire: null,
        objet: null,
        texte: null,
        etat: r.deliveryStatus,
        echecLe: dateEchec(r),
        livraisonEvenement: null,
        livraisonLe: null,
        livraisonMotif: null,
        noteInterne: null,
        mention: illisible ? MENTION_ENVOI_DESTINATAIRE_ILLISIBLE : MENTION_ENVOI_AUTRE_ADRESSE,
      };
    }
    return {
      ecritLe: r.repliedAt,
      envoyeLe: r.sentAt,
      adresseDestinataire: adresse,
      objet: r.subject,
      texte: r.bodyText,
      etat: r.deliveryStatus,
      echecLe: dateEchec(r),
      livraisonEvenement: r.livraisonEvenement,
      livraisonLe: r.livraisonLe,
      livraisonMotif: r.livraisonMotif,
      // La note interne est libre : elle peut citer un tiers. Jamais exportée.
      noteInterne: null,
    };
  });
  return {
    reponses,
    avertissements: [
      ...(autreAdresse ? [AVERTISSEMENT_ENVOI_AUTRE_ADRESSE] : []),
      ...(destinataireIllisible ? [AVERTISSEMENT_ENVOI_ILLISIBLE] : []),
      ...(lignes.length > 0 ? [AVERTISSEMENT_NOTES_INTERNES] : []),
    ],
  };
}

export function exporterReponsesRecues(
  lignes: readonly ReponseRecueLue[],
  lookupHash: string | null,
): {
  reponses: ReponseRecueExportee[];
  avertissements: string[];
} {
  let illisible = false;
  let autreAdresse = false;
  const reponses = lignes.map((r): ReponseRecueExportee => {
    // Une réponse rattachée à la fiche par en-tête peut venir d'une autre
    // adresse : son contenu n'est pas celui de cette personne.
    if (lookupHash == null || r.fromEmailHash !== lookupHash) {
      autreAdresse = true;
      return {
        recueLe: r.receivedAt,
        objet: null,
        extrait: null,
        texte: null,
        reponseAutomatique: r.auto,
        piecesJointes: null,
        mention: MENTION_AUTRE_ADRESSE,
      };
    }
    const lu = lireTexte(r.corpsChiffre);
    const extrait = lireTexte(r.excerpt);
    if (lu.illisible || extrait.illisible) illisible = true;
    return {
      recueLe: r.receivedAt,
      objet: r.subject,
      extrait: extrait.texte,
      texte: lu.texte,
      reponseAutomatique: r.auto,
      piecesJointes: r.piecesJointes,
    };
  });
  const avertissements = [
    ...(illisible ? [AVERTISSEMENT_ILLISIBLE] : []),
    ...(autreAdresse ? [AVERTISSEMENT_AUTRE_ADRESSE] : []),
  ];
  return { reponses, avertissements };
}

/** Ligne de `emails_non_ranges` telle que lue pour l'export (jamais d'identifiant technique). */
export type EmailNonRangeLu = {
  recuLe: Date;
  dossier: string;
  adresseChiffree: string;
  nomChiffre: string | null;
  objetChiffre: string | null;
  extraitChiffre: string | null;
  categorie: string;
  destinataire: string;
  aPieceJointe: boolean;
  traiteLe: Date | null;
  ecarteLe: Date | null;
};

export type EmailNonRangeExporte = {
  recuLe: Date;
  dossier: string;
  adresse: string | null;
  nom: string | null;
  /** `null` si rien n'est gardé (boîtes dpo et handicap, code de connexion) ou si le texte est illisible. */
  objet: string | null;
  extrait: string | null;
  categorie: string;
  destinataire: string;
  pieceJointe: boolean;
  traiteLe: Date | null;
  misALEcartLe: Date | null;
};

/**
 * Messages de la personne gardés sans fiche (« e-mails non rangés »). Une ligne mise à l'écart est rendue
 * aussi : ses textes sont toujours détenus.
 */
export function exporterEmailsNonRanges(lignes: readonly EmailNonRangeLu[]): {
  emails: EmailNonRangeExporte[];
  avertissements: string[];
} {
  let illisible = false;
  const lire = (chiffre: string | null): string | null => {
    const lu = lireTexte(chiffre);
    if (lu.illisible) illisible = true;
    return lu.texte;
  };
  const emails = lignes.map((l): EmailNonRangeExporte => ({
    recuLe: l.recuLe,
    dossier: l.dossier,
    adresse: lire(l.adresseChiffree),
    nom: lire(l.nomChiffre),
    objet: lire(l.objetChiffre),
    extrait: lire(l.extraitChiffre),
    categorie: l.categorie,
    destinataire: l.destinataire,
    pieceJointe: l.aPieceJointe,
    traiteLe: l.traiteLe,
    misALEcartLe: l.ecarteLe,
  }));
  return { emails, avertissements: illisible ? [AVERTISSEMENT_NON_RANGE_ILLISIBLE] : [] };
}
