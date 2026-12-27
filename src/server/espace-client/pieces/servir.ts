/**
 * Espace client (ADR 0086, lot L7) : servir une pièce. Le seul endroit de l'espace qui connaît une clé de
 * stockage, et il ne la rend, ne l'affiche et ne la journalise jamais (elle se devine à partir du numéro).
 *
 * L'ordre compte :
 *   1. forme de la demande, puis débit par membre ;
 *   2. la pièce est cherchée dans le périmètre relu en base : ce que la page montrait ne prouve rien ;
 *   3. le fichier existe ;
 *   4. l'accès est relu et l'ouverture TRACÉE, dans une même transaction : sans trace, pas de pièce ;
 *   5. alors seulement, une adresse signée courte.
 */
import { isUuid } from "@/lib/is-uuid";
import { prisma } from "@/lib/prisma";
import { documentPdfKey, existsInR2, getSignedUrlR2, isR2Configured } from "@/lib/r2-storage";
import { checkRateLimit } from "@/lib/rate-limit";
import { nomFichierDocument } from "@/server/qualiopi/documents/nom-fichier";

import { tracerAcces } from "../acces/journal";
import { accesOuvert, SELECT_MEMBRE } from "../acces/membre";
import { lirePerimetre } from "../lecture/perimetre";
import { trouverPiece, type Fichier } from "../lecture/pieces";
import {
  GENRES_PIECE,
  type GenrePiece,
  type ResultatPiece,
  type ServirPiece,
} from "../lecture/types";

/** Le temps d'ouvrir le fichier : qui détient l'adresse le lit sans se connecter. */
export const DUREE_ADRESSE_SIGNEE_S = 120;

const DEBIT = { limit: 60, windowSec: 600, surPanne: "refuser" } as const;

const estGenre = (v: string): v is GenrePiece => (GENRES_PIECE as readonly string[]).includes(v);

/** L'exemplaire signé d'abord. Jamais `pdfUrl` : une adresse signée jadis, périmée. */
const cleDe = (f: Fichier): string => f.exemplaireSigneKey?.trim() || documentPdfKey(f);

/** Le nom de l'erreur seulement : son message peut porter la clé de stockage. */
function echec(etape: string, erreur?: unknown): ResultatPiece {
  const nom = erreur === undefined ? "" : ` : ${erreur instanceof Error ? erreur.name : "erreur"}`;
  console.error(`[espace-client] pièce non servie (${etape})${nom}`);
  return { etat: "echec" };
}

export const servirPiece: ServirPiece = async (membre, { genre, id, disposition }) => {
  if (!estGenre(genre) || !isUuid(id)) return { etat: "introuvable" };
  const debit = await checkRateLimit(`espace-client:piece:${membre.membreId}`, DEBIT);
  if (!debit.allowed) return echec("débit");

  const perimetre = await lirePerimetre(membre.clientId);
  if (perimetre === null) return { etat: "introuvable" };
  const piece = await trouverPiece(perimetre, membre.role, genre, id);
  if (piece === null) return { etat: "introuvable" };
  const { fichier } = piece;
  if (fichier === null) return echec("aucun fichier");

  if (!isR2Configured()) return echec("stockage non configuré");
  const cle = cleDe(fichier);
  try {
    if (!(await existsInR2(cle))) return echec("fichier absent");
  } catch (e) {
    return echec("stockage", e);
  }

  let trace: boolean;
  try {
    trace = await prisma.$transaction(async (tx) => {
      const actuel = await tx.espaceClientMembre.findFirst({
        where: { id: membre.membreId, clientId: membre.clientId },
        select: SELECT_MEMBRE,
      });
      // Retiré, ou rôle changé, depuis le début de la requête : la pièce n'est plus pour lui.
      if (actuel === null || (await accesOuvert(actuel, tx)) !== membre.role) return false;
      await tracerAcces(tx, {
        action: "piece_ouverte",
        clientId: membre.clientId,
        membreId: membre.membreId,
        acteur: { type: "membre", id: membre.membreId },
        pieceType: piece.type,
        pieceId: id,
      });
      return true;
    });
  } catch (e) {
    return echec("journal", e);
  }
  if (!trace) return { etat: "introuvable" };

  try {
    const nom = nomFichierDocument({
      type: fichier.type,
      numero: piece.numero,
      ...(fichier.exemplaireSigneKey?.trim() ? { suffixe: "signee" } : {}),
    });
    const url = await getSignedUrlR2(cle, DUREE_ADRESSE_SIGNEE_S, {
      fichier: { nom, disposition },
    });
    return { etat: "servie", url };
  } catch (e) {
    return echec("signature de l'adresse", e);
  }
};
