/**
 * Trop d'e-mails à un même apporteur (W-P1-14) : DÉTECTION seulement, rien n'est bloqué. Une alerte
 * interne par jour, sans nom ni adresse. Même réglage que la suite d'accueil (éteint : rien).
 */

import { prisma } from "@/lib/prisma";

import { alerteSurveillance } from "../surveillance-passages";

export const SEUIL_EMAILS_PAR_SEMAINE = 7;

/** Rend le nombre de personnes au-delà du seuil sur les sept derniers jours. */
export async function etapeFrequenceEmails(maintenant: Date): Promise<number> {
  const groupes = await prisma.emailLog.groupBy({
    by: ["recipient"],
    where: {
      createdAt: { gt: new Date(maintenant.getTime() - 7 * 86_400_000) },
      status: { not: "failed" },
      entityType: "ApporteurReseau",
    },
    _count: { _all: true },
  });
  const trop = groupes.filter((g) => g._count._all > SEUIL_EMAILS_PAR_SEMAINE).length;
  if (trop > 0) {
    await alerteSurveillance({
      code: "apporteur_emails_frequence",
      cle: "emails-frequence",
      titre: "Réseau d'apporteurs : beaucoup d'e-mails à une même personne",
      message: `${trop} personne(s) ont reçu plus de ${SEUIL_EMAILS_PAR_SEMAINE} e-mails du réseau en sept jours. Rien n'est bloqué : le détail est dans la page « E-mails envoyés ».`,
      cibleId: "emails-frequence",
      maintenant,
      niveau: "important",
    });
  }
  return trop;
}
