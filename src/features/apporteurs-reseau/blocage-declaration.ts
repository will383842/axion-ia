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
import { premierJourDeclarable } from "@/server/equipe/demandes/garde-libelles";

import { jjmmParis } from "./expiration-lien";

function codeAbsent(e: unknown): boolean {
  const code = (e as { code?: unknown } | null)?.code;
  return code === "P2021" || code === "P2022";
}

/**
 * Le blocage non levé qui couvre une commande : `debut_at <= date de la commande <= fin_at`.
 * Sert au passage quotidien : une commande passée PENDANT le blocage ne donne aucune commission,
 * même si le blocage est fini depuis. Rend `null` s'il n'y en a pas.
 *
 * Le blocage couvre l'entreprise par son SIREN ou, tant que la demande reprise n'avait pas de SIREN, par
 * l'empreinte d'e-mail du contact (`empreinteEmail`, celle de la présentation).
 *
 * `presentationRecueAt` : une présentation née AVANT la réception de la demande qui a posé le blocage
 * (l'apporteur tenait déjà l'entreprise) n'est jamais frappée par ce blocage : sa commission reste due.
 * Née pendant ou après : bloquée. Demande illisible : bloquée (jamais d'argent versé dans le doute).
 */
export async function blocageCouvrantCommande(
  apporteurId: string,
  siren: string,
  dateCommande: Date,
  contexte: { presentationRecueAt?: Date | null; empreinteEmail?: string | null } = {},
): Promise<{ id: string; motif: string } | null> {
  const ou: Array<Record<string, string>> = [{ siren }];
  if (contexte.empreinteEmail) ou.push({ empreinteEmail: contexte.empreinteEmail });
  try {
    const candidats = await prisma.apporteurBlocageDeclaration.findMany({
      where: {
        apporteurId,
        OR: ou,
        leveAt: null,
        debutAt: { lte: dateCommande },
        finAt: { gte: dateCommande },
      },
      select: { id: true, motif: true, demandeId: true },
    });
    for (const b of candidats) {
      if (contexte.presentationRecueAt) {
        const demande = await prisma.teamMemberDemande.findUnique({
          where: { id: b.demandeId },
          select: { creeAt: true },
        });
        if (demande && contexte.presentationRecueAt.getTime() < demande.creeAt.getTime()) continue;
      }
      return { id: b.id, motif: b.motif };
    }
    return null;
  } catch (e) {
    if (codeAbsent(e)) return null;
    throw e;
  }
}

/**
 * Refus d'une déclaration ou d'une affectation sur une entreprise bloquée pour cet apporteur.
 * Rend le message (« Déclarable à partir du JJ/MM ») ou `null` si rien ne bloque. La date est le
 * premier jour de Paris qui suit la fin du blocage (`premierJourDeclarable`, la même que l'e-mail de reprise).
 * `empreinteEmail` : empreinte du contact déclaré, pour un blocage posé sans SIREN.
 */
export async function messageSiBloque(
  apporteurId: string,
  siren: string,
  maintenant: Date,
  empreinteEmail?: string | null,
): Promise<string | null> {
  const blocages = await lireBlocagesActifs(
    apporteurId,
    { siren, empreinteEmail: empreinteEmail || null },
    maintenant,
  );
  if (blocages.length === 0) return null;
  const fin = blocages.reduce((m, b) => (b.finAt > m ? b.finAt : m), blocages[0]!.finAt);
  return `Déclarable à partir du ${jjmmParis(premierJourDeclarable(fin))}`;
}
