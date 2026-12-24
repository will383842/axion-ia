// QUI dément une présentation : saisie à la console, table `crm_reseau_dementi`. Seul module qui
// l'écrit (contre-témoin : `__tests__/dementi-saisie.spec.ts`). Rien n'est envoyé ni supprimé ici.
//
// 🔑 Cette écriture ne bloque JAMAIS le démenti : table absente ou base en erreur, on alerte et on
// continue. Une ligne confirmée ou émise n'est jamais modifiée.

import * as Sentry from "@sentry/nextjs";

import { prisma } from "@/lib/prisma";

import { erreurNeutre } from "./nom-erreur-neutre";

export type DementiPar = "entreprise" | "personne";

export function estDementiPar(v: string): v is DementiPar {
  return v === "entreprise" || v === "personne";
}

function alerter(err: unknown, etape: "saisie" | "confirmation"): void {
  Sentry.captureException(erreurNeutre(err, "apporteurs"), {
    tags: { action: `apporteurs-dementi-${etape}` },
  });
}

/** Avant le démenti. Remplace une saisie non confirmée. `false` : rien n'a pu être écrit. */
export async function saisirDementi(
  presentationId: string,
  dementiPar: DementiPar,
): Promise<boolean> {
  const saisie = { dementiPar, saisiLe: new Date() };
  try {
    try {
      await prisma.crmReseauDementi.create({ data: { presentationId, ...saisie } });
    } catch (err) {
      if ((err as { code?: unknown } | null)?.code !== "P2002") throw err;
      await prisma.crmReseauDementi.updateMany({
        where: { presentationId, confirmeLe: null, emisLe: null },
        data: saisie,
      });
    }
    return true;
  } catch (err) {
    alerter(err, "saisie");
    return false;
  }
}

/**
 * Après un démenti réussi : un seul peut l'être par présentation, donc sa réponse fait foi. Elle est
 * réécrite ici, au cas où une saisie concurrente, refusée, l'aurait remplacée entre-temps.
 */
export async function confirmerDementi(
  presentationId: string,
  dementiPar: DementiPar,
): Promise<void> {
  try {
    await prisma.crmReseauDementi.updateMany({
      where: { presentationId, confirmeLe: null, emisLe: null },
      data: { dementiPar, confirmeLe: new Date() },
    });
  } catch (err) {
    alerter(err, "confirmation");
  }
}
