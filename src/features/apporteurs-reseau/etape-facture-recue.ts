/**
 * Passage quotidien (lot 4-F1) : les alertes à l'équipe sur les primes qui attendent la facture de la personne.
 * Une alerte par palier (clé « une fois »), rien à l'apporteur, aucune écriture sur l'argent.
 * ⚠️ Atteint par le WORKER : aucun `server-only`.
 */
import { prisma } from "@/lib/prisma";
import { prenomEtInitialeDepuisNomComplet } from "@/server/notifications/personne";

import { alerteInterne } from "./alerte-interne";
import { jourParis } from "./autofacture-donnees";
import { joursOuvresAvant } from "./facture-recue-regles";
import { lirePrimesAttendues } from "./facture-recue";
import { primesSurFactureActives } from "./interrupteur-primes-sur-facture";

const dateLisible = (j: string) => j.split("-").reverse().join("/");

export async function etapeFactureRecue(maintenant: Date): Promise<void> {
  if (!primesSurFactureActives()) return;
  const aujourdhui = jourParis(maintenant);
  const primes = await lirePrimesAttendues();
  const factures = await prisma.apporteurFactureRecue.findMany({
    where: { statut: "a_controler" },
    select: { id: true, saisieAt: true, commissionIds: true },
  });
  const avecFacture = new Set(factures.flatMap((f) => f.commissionIds));
  const envoyes = new Set(
    (
      await prisma.activityLog.findMany({
        where: {
          action: "prime.detail_envoye",
          targetId: { in: primes.map((p) => p.commissionId) },
        },
        select: { targetId: true },
      })
    ).map((l) => l.targetId),
  );
  const alerter = (cle: string, code: string, message: string, id: string) =>
    alerteInterne({
      jobId: `prime-facture-${cle}-${id}`,
      code,
      titre: "Prime à payer sur facture",
      message,
      cibleType: "CommissionApporteur",
      cibleId: id,
      chemin: "apporteurs/commissions",
      maintenant,
    });

  for (const p of primes) {
    // Ligne gelée : accepter sa facture est refusé, on ne la réclame pas.
    if (p.litigeDepuis) continue;
    const qui = `${prenomEtInitialeDepuisNomComplet(p.personne)}, « ${p.challengeTitre} »${p.complement ? " (complément)" : ""} : `;
    const promise = p.datePromise;
    const manque = !avecFacture.has(p.commissionId);
    if (!promise) {
      await alerter(
        "date",
        "prime_date_illisible",
        `${qui}date de versement à lire dans le règlement.`,
        p.commissionId,
      );
      continue;
    }
    if (!envoyes.has(p.commissionId) && manque && aujourdhui >= joursOuvresAvant(promise, 13)) {
      await alerter(
        "detail",
        "prime_detail_a_envoyer",
        `${qui}détail de prime à envoyer avant le ${dateLisible(joursOuvresAvant(promise, 10))}.`,
        p.commissionId,
      );
    }
    if (manque && aujourdhui > promise) {
      // Puis chaque mois : la clé porte le mois.
      await alerter(
        `retard-${aujourdhui.slice(0, 7)}`,
        "prime_due_sans_facture",
        `${qui}prime toujours due, facture non reçue.`,
        p.commissionId,
      );
    } else if (manque && aujourdhui >= joursOuvresAvant(promise, 7)) {
      await alerter(
        "attendue",
        "prime_facture_attendue",
        `${qui}facture attendue avant le ${dateLisible(joursOuvresAvant(promise, 5))} pour payer à temps.`,
        p.commissionId,
      );
    }
  }
  for (const f of factures) {
    if (jourParis(f.saisieAt) <= joursOuvresAvant(aujourdhui, 2)) {
      await alerter(
        "controle",
        "prime_facture_a_controler",
        "Facture d'apporteur à contrôler.",
        f.id,
      );
    }
  }
}
