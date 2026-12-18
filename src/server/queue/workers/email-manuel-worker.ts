/**
 * Worker — départ d'un e-mail écrit à la main depuis la console (parcours E1, job « email-manuel »).
 *
 * La charge du job ne porte QUE des identifiants (`emailManuelId`, `piecesIds`) : l'adresse est
 * relue en base, déchiffrée, et ne transite jamais par Redis. Le HTML et le texte envoyés sont ceux
 * que l'administrateur a vus dans l'aperçu (rendu figé à la validation) : rien n'est rendu ici.
 *
 * À CHAQUE départ, dans cet ordre :
 *   1. la ligne est relue : seule une ligne « en_file » part (un job rejoué après coup ne fait rien) ;
 *   2. mise à l'écart (effacement demandé), rebond dur, et — pour un PREMIER contact — opposition,
 *      relus ICI : une panne de lecture relance le job, rien ne part dans le doute ;
 *   3. pièces : seules celles listées dans le job, encore acceptées et saines (une pièce retirée
 *      entre-temps ne part pas), résolues en mode STRICT (introuvable : le job réessaie, jamais un
 *      e-mail qui promet un fichier absent) ;
 *   4. envoi, JAMAIS en `marketing` (garde `aucune-lettre-par-zeptomail`) ;
 *   5. écriture du résultat, sans relancer l'envoi si l'écriture échoue (marqueur Redis).
 *
 * Imports : base, déchiffrement, verdict et pièces seulement (graphe sûr sous `tsx`, comme
 * `verdict-envoi`) ; jamais `suppression.ts` ni rien qui tire `next-auth`.
 */

import { sendEmail as envoyerParLeRelais } from "@/lib/email/client";
import { decryptPii, isDecryptedEmailUsable } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { redis } from "@/lib/redis";
import { jetonOpposition } from "@/server/email/opposition-jeton";
import { resoudrePiecesJointes } from "@/server/email/pieces-jointes";
import { verdictAvantEnvoi } from "@/server/email/verdict-envoi";

import { sansAdresse } from "../lib/sanitize-job-data";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Marqueur posé dès que le relais a accepté : un job rejoué après une panne d'écriture ne renvoie pas. */
export const cleMarqueurEmailManuel = (id: string): string => `envoye:email-manuel:${id}`;
const TTL_MARQUEUR_S = 14 * 24 * 3600;

export interface ContexteEmailManuel {
  /** Numéro de l'essai en cours (1 pour le premier) et nombre d'essais permis. */
  readonly essai: number;
  readonly essaisMax: number;
  /** Rend `rien_parti` (nouvel essai permis) ou `ambigu` (le relais a pu prendre le message). */
  readonly classerEchec: (e: unknown) => "rien_parti" | "ambigu";
}

export type IssueEmailManuel = { retenu: string } | void;

async function ecrireStatut(
  id: string,
  data: Record<string, unknown>,
  depuis: string = "en_file",
): Promise<void> {
  await prisma.emailManuel.updateMany({
    where: { id, statut: depuis },
    data: { ...data, modifieLe: new Date() },
  });
}

async function retenir(id: string, motif: string): Promise<{ retenu: string }> {
  await ecrireStatut(id, { statut: "retenu", motif });
  return { retenu: motif };
}

export async function traiterEmailManuel(
  payload: Record<string, unknown>,
  ctx: ContexteEmailManuel,
): Promise<IssueEmailManuel> {
  const id = payload["emailManuelId"];
  if (typeof id !== "string" || !UUID.test(id)) return;
  const ligne = await prisma.emailManuel.findUnique({ where: { id } });
  // Absente, ou plus « en_file » : déjà partie, retenue, en échec. Un job rejoué ne fait rien.
  if (!ligne || ligne.statut !== "en_file") return;

  // Le relais a déjà accepté ce message (panne d'écriture après l'envoi) : on répare l'état, on ne renvoie pas.
  const marqueur = await redis.get(cleMarqueurEmailManuel(id));
  if (marqueur !== null) {
    await ecrireStatut(id, { statut: "envoye", envoyeLe: new Date() });
    return;
  }

  const adresse = decryptPii(ligne.destinataireChiffre);
  if (!isDecryptedEmailUsable(adresse)) {
    await ecrireStatut(id, {
      statut: "echec",
      echecLe: new Date(),
      motif: "adresse illisible ou effacée",
    });
    return;
  }
  if (ligne.corpsHtml === null || ligne.corpsTexte === null || ligne.messageId === null) {
    await ecrireStatut(id, { statut: "echec", echecLe: new Date(), motif: "rendu figé absent" });
    return;
  }

  // Mise à l'écart, rebond dur et — pour un PREMIER contact seulement — opposition : relus AU DÉPART.
  // `auDepart` : une panne de lecture LÈVE (le job réessaie), rien ne part dans le doute.
  const verdict = await verdictAvantEnvoi(adresse, {
    template: "email-manuel",
    marketing: false,
    sollicitation: ligne.premierContact,
    auDepart: true,
  });
  if (verdict.retenu) {
    return retenir(id, `retenu au départ : ${verdict.motif}`);
  }

  const derniereChance = ctx.essai >= ctx.essaisMax;
  try {
    // Pièces : celles du job, ENCORE acceptées et saines (une pièce retirée ne part pas).
    const demandees = Array.isArray(payload["piecesIds"])
      ? (payload["piecesIds"] as unknown[]).filter(
          (v): v is string => typeof v === "string" && UUID.test(v),
        )
      : [];
    const pieces =
      demandees.length === 0
        ? []
        : await prisma.emailManuelPieceJointe.findMany({
            where: {
              id: { in: demandees },
              emailManuelId: id,
              statut: "acceptee",
              antivirus: "sain",
            },
            orderBy: { creeLe: "asc" },
          });
    // Mode STRICT : aucune pièce `facultative` ; introuvable = le job réessaie.
    const resolues = await resoudrePiecesJointes(
      pieces.map((p) => ({ filename: p.nomFichier, r2Key: p.cleStockage })),
      { silencieux: true },
    );

    let messageIdRelais: string;
    try {
      const r = await envoyerParLeRelais({
        to: adresse,
        subject: ligne.objet,
        html: ligne.corpsHtml,
        text: ligne.corpsTexte,
        // JAMAIS marketing : un message écrit à la main n'est pas une lettre d'information.
        marketing: false,
        messageId: ligne.messageId,
        fromName: ligne.expediteurNom,
        unsubscribeToken: jetonOpposition(adresse),
        ...(resolues.pieces.length > 0 ? { attachments: resolues.pieces } : {}),
      });
      messageIdRelais = r.messageId;
    } catch (e) {
      const motif = sansAdresse(e instanceof Error ? e.message : String(e)).slice(0, 500);
      if (ctx.classerEchec(e) === "ambigu") {
        // Le relais a pu prendre le message : AUCUN nouvel essai (pas de doublon), un humain tranche.
        await ecrireStatut(id, {
          statut: "echec",
          echecLe: new Date(),
          tentatives: ctx.essai,
          motif: `issue incertaine, à vérifier chez le relais avant de renvoyer : ${motif}`,
        });
        return;
      }
      if (!derniereChance) {
        await prisma.emailManuel.updateMany({
          where: { id, statut: "en_file" },
          data: { tentatives: ctx.essai, motif },
        });
        throw e;
      }
      await ecrireStatut(id, {
        statut: "echec",
        echecLe: new Date(),
        tentatives: ctx.essai,
        motif,
      });
      return;
    }

    // Le relais a accepté. Le marqueur d'abord : si l'écriture échoue, un rejeu ne renvoie pas.
    await redis.set(cleMarqueurEmailManuel(id), "1", "EX", TTL_MARQUEUR_S).catch(() => undefined);
    for (let i = 0; i < 3; i++) {
      try {
        await ecrireStatut(id, {
          statut: "envoye",
          envoyeLe: new Date(),
          idRelais: messageIdRelais.slice(0, 500),
          tentatives: ctx.essai,
          motif: null,
        });
        return;
      } catch {
        /* le marqueur protège : on réessaie l'écriture sans jamais relancer l'envoi */
      }
    }
  } catch (e) {
    // Avant l'envoi (pièce introuvable, R2…) : rien n'est parti. Dernier essai : échec écrit, sinon on relance.
    if (!derniereChance) throw e;
    await ecrireStatut(id, {
      statut: "echec",
      echecLe: new Date(),
      tentatives: ctx.essai,
      motif: sansAdresse(e instanceof Error ? e.message : String(e)).slice(0, 500),
    });
  }
}
