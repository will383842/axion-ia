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

export type ReponseEnvoyeeLue = {
  repliedAt: Date;
  sentAt: Date | null;
  subject: string;
  bodyText: string;
  deliveryStatus: string;
  internalNote: string | null;
};

export type ReponseRecueLue = {
  receivedAt: Date;
  subject: string;
  excerpt: string | null;
  corpsChiffre: string | null;
  auto: boolean;
  piecesJointes: number | null;
};

export type ReponseEnvoyeeExportee = {
  ecritLe: Date;
  envoyeLe: Date | null;
  objet: string;
  texte: string;
  etat: string;
  noteInterne: string | null;
};

export type ReponseRecueExportee = {
  recueLe: Date;
  objet: string;
  /** Extrait court (règle d'avant L5b), toujours rendu s'il existe. */
  extrait: string | null;
  /** Texte entier déchiffré ; `null` si rien n'est gardé ou si le texte est illisible. */
  texte: string | null;
  reponseAutomatique: boolean;
  /** Nombre de pièces jointes (le nombre seulement : elles ne sont pas copiées). */
  piecesJointes: number | null;
};

const AVERTISSEMENT_ILLISIBLE =
  "reponsesRecues : le texte d'une ou plusieurs de vos réponses est illisible au moment de l'export — " +
  "cette rubrique est incomplète. Écrivez à contact@axion-ia.com pour une vérification manuelle.";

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

export function exporterReponsesEnvoyees(
  lignes: readonly ReponseEnvoyeeLue[],
): ReponseEnvoyeeExportee[] {
  return lignes.map((r) => ({
    ecritLe: r.repliedAt,
    envoyeLe: r.sentAt,
    objet: r.subject,
    texte: r.bodyText,
    etat: r.deliveryStatus,
    noteInterne: r.internalNote,
  }));
}

export function exporterReponsesRecues(lignes: readonly ReponseRecueLue[]): {
  reponses: ReponseRecueExportee[];
  avertissements: string[];
} {
  let illisible = false;
  const reponses = lignes.map((r) => {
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
  return { reponses, avertissements: illisible ? [AVERTISSEMENT_ILLISIBLE] : [] };
}
