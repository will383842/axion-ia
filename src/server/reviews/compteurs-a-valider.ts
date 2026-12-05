// Compteurs « à valider » des avis (menu latéral, tableau de bord, sous-menu Avis).
// Un seul calcul partagé : même définition partout (avis en attente de modération). Ne lève jamais.

import { prisma } from "@/lib/prisma";

export interface CompteursAvisAValider {
  readonly clients: number;
  readonly collaborateurs: number;
}

export const AVIS_A_VALIDER_VIDES: CompteursAvisAValider = { clients: 0, collaborateurs: 0 };

export async function compterAvisAValider(): Promise<CompteursAvisAValider> {
  const [clients, collaborateurs] = await Promise.all([
    prisma.customerReview.count({ where: { status: "pending" } }).catch(() => 0),
    prisma.collaboratorReview.count({ where: { status: "pending" } }).catch(() => 0),
  ]);
  return { clients, collaborateurs };
}
