/**
 * Espace client (ADR 0086, lot L7) : servir une pièce. Le seul endroit de l'espace qui connaît une clé de
 * stockage, et il ne la rend, ne l'affiche et ne la journalise jamais (elle se devine à partir du numéro).
 *
 * L'ordre compte :
 *   1. forme de la demande, puis débit par membre ;
 *   2. la pièce est cherchée dans le périmètre relu en base : ce que la page montrait ne prouve rien ;
 *   3. le fichier existe ;
 *   4. la session, l'accès et la pièce sont relus et l'ouverture TRACÉE, dans une même transaction : sans
 *      trace, pas de pièce ;
 *   5. alors seulement, une adresse signée courte.
 */
import { isUuid } from "@/lib/is-uuid";
import { prisma } from "@/lib/prisma";
import { documentPdfKey, existsInR2, getSignedUrlR2, isR2Configured } from "@/lib/r2-storage";
import { checkRateLimit } from "@/lib/rate-limit";
import { nomFichierDocument } from "@/server/qualiopi/documents/nom-fichier";
import type { PerimetreClient } from "@/server/qualiopi/espace-client/perimetre-espace-client";

import { tracerAcces } from "../acces/journal";
import { accesOuvert, SELECT_MEMBRE } from "../acces/membre";
import { sessionToujoursOuverte } from "../acces/session";
import { lireInterrupteur } from "../interrupteur";
import { lirePerimetre } from "../lecture/perimetre";
import { trouverPiece, type Fichier, type PieceTrouvee } from "../lecture/pieces";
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

  let perimetre: PerimetreClient | null;
  let piece: PieceTrouvee | null;
  try {
    perimetre = await lirePerimetre(membre.clientId);
    piece = perimetre && (await trouverPiece(perimetre, membre.role, genre, id));
  } catch (e) {
    return echec("lecture", e);
  }
  if (perimetre === null || piece === null) return { etat: "introuvable" };
  const { fichier } = piece;
  if (fichier === null) return echec("aucun fichier");

  if (!isR2Configured()) return echec("stockage non configuré");
  const cle = cleDe(fichier);
  try {
    if (!(await existsInR2(cle))) return echec("fichier absent");
  } catch (e) {
    return echec("stockage", e);
  }

  const { type, numero } = piece;
  const dansCePerimetre = perimetre;
  let relue: "servable" | "introuvable" | "changee";
  try {
    relue = await prisma.$transaction(async (tx) => {
      if (!(await sessionToujoursOuverte(tx, membre))) return "introuvable";
      const actuel = await tx.espaceClientMembre.findFirst({
        where: { id: membre.membreId, clientId: membre.clientId },
        select: SELECT_MEMBRE,
      });
      // Retiré, ou rôle changé, depuis le début de la requête : la pièce n'est plus pour lui.
      if (actuel === null) return "introuvable";
      if ((await accesOuvert(actuel, tx)) !== membre.role) {
        // Fermé, ou illisible ? Une lecture échouée a avorté la transaction : celle-ci échoue alors aussi.
        if ((await lireInterrupteur(tx)) === "illisible") throw new Error("interrupteur illisible");
        return "introuvable";
      }
      // Annulée, remplacée, ou sortie du périmètre depuis ; et le même fichier que celui vérifié plus haut.
      const encore = await trouverPiece(dansCePerimetre, membre.role, genre, id, tx);
      if (encore === null) return "introuvable";
      if (encore.fichier === null || cleDe(encore.fichier) !== cle) return "changee";
      await tracerAcces(tx, {
        action: "piece_ouverte",
        clientId: membre.clientId,
        membreId: membre.membreId,
        acteur: { type: "membre", id: membre.membreId },
        pieceType: type,
        pieceId: id,
      });
      return "servable";
    });
  } catch (e) {
    return echec("journal", e);
  }
  if (relue === "introuvable") return { etat: "introuvable" };
  if (relue === "changee") return echec("fichier changé pendant la requête");

  try {
    const nom = nomFichierDocument({
      type: fichier.type,
      numero,
      ...(fichier.exemplaireSigneKey?.trim() ? { suffixe: "signee" } : {}),
    });
    const url = await getSignedUrlR2(cle, DUREE_ADRESSE_SIGNEE_S, {
      fichier: { nom, disposition },
      cacheControl: "private, no-store",
    });
    return { etat: "servie", url };
  } catch (e) {
    return echec("signature de l'adresse", e);
  }
};
