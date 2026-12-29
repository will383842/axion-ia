// Console : qui a accepté le règlement d'UN challenge (F-M4). Ajout seul en base, lecture ici.
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";

import { acceptationDemandee } from "./acceptation-reglement";

export interface AccordDonne {
  id: string;
  nom: string;
  accepteLe: Date;
  canal: string;
}

/** `null` : ce règlement ne demande aucun accord, il n'y a rien à montrer. */
export async function lireAccordsDonnes(challengeId: string): Promise<AccordDonne[] | null> {
  const c = await prisma.challengeApporteur.findUnique({
    where: { id: challengeId },
    select: { id: true, acceptationRequise: true, version: true, reglement: true },
  });
  if (!c || !acceptationDemandee(c)) return null;
  const lignes = await prisma.challengeAcceptation.findMany({
    where: { challengeId },
    orderBy: { accepteLe: "asc" },
    select: { id: true, apporteurId: true, accepteLe: true, canal: true },
  });
  const personnes = await prisma.apporteurReseau.findMany({
    where: { id: { in: lignes.map((l) => l.apporteurId) } },
    select: { id: true, prenom: true, nom: true },
  });
  const noms = new Map(
    personnes.map((a) => [
      a.id,
      [decryptPii(a.prenom), decryptPii(a.nom)].filter(Boolean).join(" ").trim(),
    ]),
  );
  return lignes.map((l) => ({
    id: l.id,
    nom: noms.get(l.apporteurId) || "Apporteur",
    accepteLe: l.accepteLe,
    canal: l.canal,
  }));
}
