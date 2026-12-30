/**
 * REPRISE des fichiers « à contrôler » (worker, toutes les heures) : chaque fichier encore sans
 * verdict est repassé à l'antivirus ; « sain » retire la marque, « infecté » le bloque et prévient
 * l'équipe. Rien n'est effacé.
 */

import { getObjectBufferR2 } from "@/lib/r2-storage";
import { dechiffrerOctetsPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { lireContenuPiece } from "@/features/apporteurs-reseau/pieces-chiffrement";

import {
  ACTION_A_CONTROLER,
  ACTION_CONTROLE_INFECTE,
  ACTION_CONTROLE_SAIN,
  ACTION_CONTROLE_TROP_GROS,
  verifierAvantUsage,
  type CibleFichier,
  type IssueControle,
} from "./fichiers-a-controler";

/** Marques sans verdict lues (les plus récentes) et analyses faites par passage. */
const MARQUES_LUES = 2000;
const ANALYSES_PAR_PASSAGE = 20;
/** Après trois « muet » de suite, l'antivirus est tenu pour absent : on reviendra. */
const MUETS_DE_SUITE = 3;

/** La clé de stockage d'un accord joint : la même à l'écriture et à la reprise. */
export const cleAccord = (dossierId: string, messageId: string): string =>
  `opco-suivi/${dossierId}/accord-${messageId}.pdf`;

/** Les octets d'une pièce enregistrée, déchiffrés. `null` : absents. */
export async function lireOctets(cible: CibleFichier, id: string): Promise<Uint8Array | null> {
  switch (cible) {
    case "PieceApporteur": {
      const c = await prisma.pieceApporteurContenu.findUnique({
        where: { pieceId: id },
        select: { octets: true },
      });
      return c ? lireContenuPiece(c.octets) : null;
    }
    case "ApporteurChangementIbanRib": {
      const c = await prisma.apporteurChangementIbanRib.findUnique({
        where: { demandeId: id },
        select: { octets: true },
      });
      return c?.octets ? lireContenuPiece(c.octets) : null;
    }
    case "ApporteurFactureRecue": {
      const f = await prisma.apporteurFactureRecue.findUnique({
        where: { id },
        select: { cleR2: true },
      });
      const stocke = f?.cleR2 ? await getObjectBufferR2(f.cleR2) : null;
      return stocke ? lireContenuPiece(stocke) : null;
    }
    case "OpcoSuiviMessage": {
      const m = await prisma.opcoSuiviMessage.findUnique({
        where: { id },
        select: { suivi: { select: { dossierId: true } } },
      });
      return m ? await getObjectBufferR2(cleAccord(m.suivi.dossierId, id)) : null;
    }
    case "TrainerDocument": {
      const c = await prisma.trainerDocumentContenu.findUnique({
        where: { trainerDocumentId: id },
        select: { octets: true },
      });
      return c ? new Uint8Array(dechiffrerOctetsPii(Buffer.from(c.octets))) : null;
    }
  }
}

/** Vérifie un fichier enregistré, en allant chercher lui-même ses octets (argent, transmission). */
export function verifierFichier(cible: CibleFichier, id: string): Promise<IssueControle> {
  return verifierAvantUsage(cible, id, () => lireOctets(cible, id));
}

export interface BilanReprise {
  readonly sains: number;
  readonly infectes: number;
  readonly muets: number;
}

export async function reprendreFichiersAControler(): Promise<BilanReprise> {
  // Les marques closes sont écartées par la requête : elles ne prennent pas la place des autres.
  const marques = await prisma.$queryRaw<Array<{ targetType: string; targetId: string }>>`
    SELECT m.target_type AS "targetType", m.target_id::text AS "targetId"
    FROM activity_logs m
    WHERE m.action = ${ACTION_A_CONTROLER}
      AND m.target_type IS NOT NULL
      AND m.target_id IS NOT NULL
      AND NOT EXISTS (
        SELECT 1 FROM activity_logs v
        WHERE v.target_type = m.target_type
          AND v.target_id = m.target_id
          AND v.action IN (
          ${ACTION_CONTROLE_SAIN}, ${ACTION_CONTROLE_INFECTE}, ${ACTION_CONTROLE_TROP_GROS}
        )
      )
    ORDER BY m.created_at DESC
    LIMIT ${MARQUES_LUES}
  `;
  const attente = [
    ...new Map(marques.map((m) => [`${m.targetType}:${m.targetId}`, m])).values(),
  ].map((m) => ({ cible: m.targetType as CibleFichier, id: m.targetId }));
  // Mélangés : un fichier qui ne reçoit jamais de verdict ne prend pas la place des autres.
  attente.sort(() => Math.random() - 0.5);

  let sains = 0;
  let infectes = 0;
  let muets = 0;
  let deSuite = 0;
  let analyses = 0;
  for (const { cible, id } of attente) {
    if (analyses >= ANALYSES_PAR_PASSAGE || deSuite >= MUETS_DE_SUITE) break;
    let issue: IssueControle;
    try {
      const octets = await lireOctets(cible, id);
      // Contenu absent (effacé, stockage indisponible) : ne dit rien de l'antivirus.
      if (!octets) {
        muets += 1;
        continue;
      }
      analyses += 1;
      issue = await verifierAvantUsage(cible, id, async () => octets);
    } catch {
      issue = "muet";
    }
    if (issue === "ok") sains += 1;
    else if (issue === "infecte") infectes += 1;
    else if (issue === "muet") muets += 1;
    deSuite = issue === "muet" ? deSuite + 1 : 0;
  }
  return { sains, infectes, muets };
}
