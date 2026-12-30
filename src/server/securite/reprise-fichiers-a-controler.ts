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
  etatsControle,
  verifierAvantUsage,
  type CibleFichier,
} from "./fichiers-a-controler";

/** Marques lues (les plus récentes) et analyses faites par passage. */
const MARQUES_LUES = 2000;
const ANALYSES_PAR_PASSAGE = 20;
/** Après trois « muet » de suite, l'antivirus est tenu pour absent : on reviendra. */
const MUETS_DE_SUITE = 3;

/** La clé de stockage d'un accord joint : la même à l'écriture et à la reprise. */
export const cleAccord = (dossierId: string, messageId: string): string =>
  `opco-suivi/${dossierId}/accord-${messageId}.pdf`;

async function lireOctets(cible: CibleFichier, id: string): Promise<Uint8Array | null> {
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
export function verifierFichier(
  cible: CibleFichier,
  id: string,
): Promise<"ok" | "infecte" | "muet"> {
  return verifierAvantUsage(cible, id, () => lireOctets(cible, id));
}

export interface BilanReprise {
  readonly sains: number;
  readonly infectes: number;
  readonly muets: number;
}

export async function reprendreFichiersAControler(): Promise<BilanReprise> {
  const marques = await prisma.activityLog.findMany({
    where: { action: ACTION_A_CONTROLER },
    orderBy: { createdAt: "desc" },
    take: MARQUES_LUES,
    select: { targetType: true, targetId: true },
  });
  const parCible = new Map<CibleFichier, string[]>();
  for (const m of marques) {
    if (!m.targetType || !m.targetId) continue;
    const c = m.targetType as CibleFichier;
    parCible.set(c, [...(parCible.get(c) ?? []), m.targetId]);
  }
  const attente: Array<{ cible: CibleFichier; id: string }> = [];
  for (const [cible, ids] of parCible) {
    const etats = await etatsControle(cible, ids);
    for (const id of new Set(ids)) {
      if (etats.get(id) === "a_controler") attente.push({ cible, id });
    }
  }
  // Mélangés : un fichier qui ne reçoit jamais de verdict ne prend pas la place des autres.
  attente.sort(() => Math.random() - 0.5);

  let sains = 0;
  let infectes = 0;
  let muets = 0;
  let deSuite = 0;
  let analyses = 0;
  for (const { cible, id } of attente) {
    if (analyses >= ANALYSES_PAR_PASSAGE || deSuite >= MUETS_DE_SUITE) break;
    let issue: "ok" | "infecte" | "muet";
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
    else muets += 1;
    deSuite = issue === "muet" ? deSuite + 1 : 0;
  }
  return { sains, infectes, muets };
}
