/**
 * La mention que l'écran affiche AVANT une signature, avec la version qu'il renverra.
 *
 * Les textes viennent de `mentionCompleteDocument` et la version de `MENTION_VERSION_DOCUMENT`,
 * c'est-à-dire de la source que `signerDocument` scelle : rien n'est recopié ici.
 *
 * Logique pure : les pages passent la pièce et l'organisme qu'elles ont déjà lus.
 */
import type { PartieSignataire } from "./document-signature-hash";
import { MENTION_VERSION_DOCUMENT, mentionCompleteDocument } from "./mentions-document";
import { circuitPour } from "./parties-requises";

export interface MentionASigner {
  readonly version: string;
  readonly textes: readonly string[];
}

export interface PieceASigner {
  readonly type: string;
  readonly numero: string;
  /** Un devis se désigne par SON numéro, comme sur la page publique de signature. */
  readonly numeroDevis?: string | null;
}

/** La mention d'une partie sur une pièce ; `null` si cette partie ne la signe pas. */
export function mentionPourPartie(
  partie: PartieSignataire,
  piece: PieceASigner,
  organisme: string,
  avecCode = false,
): MentionASigner | null {
  const circuit = circuitPour(piece.type);
  if (circuit === null || !circuit.parties.includes(partie)) return null;
  return {
    version: MENTION_VERSION_DOCUMENT,
    textes: mentionCompleteDocument(
      partie,
      {
        pieceLibelle: circuit.libelle,
        pieceNumero: piece.numeroDevis ?? piece.numero,
        organisme,
      },
      circuit.canal === "maison",
      avecCode,
      MENTION_VERSION_DOCUMENT,
    ),
  };
}

/** Ce que l'organisme lit avant de contresigner UNE pièce. */
export function mentionContresignature(
  piece: PieceASigner,
  organisme: string,
): MentionASigner | null {
  return mentionPourPartie("axionia", piece, organisme);
}

/**
 * Ce que l'organisme lit avant de contresigner un LOT : l'attestation de chaque pièce (elle
 * nomme la pièce), puis les textes communs, une seule fois.
 */
export function mentionContresignatureLot(
  pieces: readonly PieceASigner[],
  organisme: string,
): MentionASigner | null {
  const mentions = pieces
    .map((p) => mentionContresignature(p, organisme))
    .filter((m): m is MentionASigner => m !== null);
  if (mentions.length === 0) return null;
  return {
    version: MENTION_VERSION_DOCUMENT,
    textes: [
      ...new Set([
        ...mentions.map((m) => m.textes[0]!),
        ...mentions.flatMap((m) => m.textes.slice(1)),
      ]),
    ],
  };
}
