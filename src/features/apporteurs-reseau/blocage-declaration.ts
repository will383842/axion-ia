/**
 * Argent et blocages du régime « garde » (lot L4, plan § 7). Aucun montant ici : deux lectures du blocage
 * d'un apporteur sur une entreprise, et le message de refus partagé.
 *
 * Aucun blocage n'existe sans le régime `garde_v3` : un apporteur sans le nouvel avenant n'en a jamais, donc
 * ses droits actuels sont intacts. Table absente (P2021/P2022) : aucun blocage, jamais d'exception.
 * Aucun `server-only` : lu aussi par le worker (passage quotidien).
 */
import { prisma } from "@/lib/prisma";
import { lireBlocagesActifs } from "@/server/equipe/demandes/garde-repository";

import { jjmmParis } from "./expiration-lien";

const UN_JOUR_MS = 24 * 3_600_000;

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/**
 * Le blocage non levé qui couvre une commande : `debut_at <= date de la commande <= fin_at`.
 * Sert au passage quotidien : une commande passée PENDANT le blocage ne donne aucune commission,
 * même si le blocage est fini depuis. Rend `null` s'il n'y en a pas.
 */
export async function blocageCouvrantCommande(
  apporteurId: string,
  siren: string,
  dateCommande: Date,
): Promise<{ id: string; motif: string } | null> {
  try {
    return await prisma.apporteurBlocageDeclaration.findFirst({
      where: {
        apporteurId,
        siren,
        leveAt: null,
        debutAt: { lte: dateCommande },
        finAt: { gte: dateCommande },
      },
      select: { id: true, motif: true },
    });
  } catch (e) {
    if (codeAbsent(e)) return null;
    throw e;
  }
}

/**
 * Refus d'une déclaration ou d'une affectation sur une entreprise bloquée pour cet apporteur.
 * Rend le message (« Déclarable à partir du JJ/MM ») ou `null` si rien ne bloque. La date est le
 * lendemain de la fin du blocage, jour de Paris : à cette date, la déclaration passe à coup sûr.
 */
export async function messageSiBloque(
  apporteurId: string,
  siren: string,
  maintenant: Date,
): Promise<string | null> {
  const blocages = await lireBlocagesActifs(apporteurId, { siren }, maintenant);
  if (blocages.length === 0) return null;
  const fin = blocages.reduce((m, b) => (b.finAt > m ? b.finAt : m), blocages[0]!.finAt);
  return `Déclarable à partir du ${jjmmParis(new Date(fin.getTime() + UN_JOUR_MS))}`;
}
