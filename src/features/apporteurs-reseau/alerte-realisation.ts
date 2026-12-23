/**
 * Réseau d'apporteurs — ALERTE INTERNE « réalisation en attente ».
 *
 * Une commission dont la facture client est payée à 100 % depuis plus de
 * `ALERTE_REALISATION_JOURS` jours, et dont la prestation n'est pas marquée réalisée, est signalée
 * à Williams : c'est une diligence d'Axion, pas une condition du contrat. Aucun e-mail n'est
 * adressé à l'apporteur ; la facturation et le versement ne sont pas retenus (règle du 25/11).
 *
 * Une alerte par COMMISSION (jobId déterministe) : un second passage ne renvoie rien.
 * ⚠️ Tourne dans le WORKER : aucun `server-only`.
 */

import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { prisma } from "@/lib/prisma";
import { enqueueEmail } from "@/server/queue/queues";

import { dateFr } from "./autofacture-donnees";
import { dejaEnvoye } from "./commissions";
import { lirePaiementsIntegrauxParFacture } from "./paiement-integral";
import { ACTIVITE_PRIME_CHALLENGE } from "./prime-challenge";
import { MARQUABLES } from "./realisation";
import { ajouterJours, ALERTE_REALISATION_JOURS } from "./regles";
import { signalerErreurReseau } from "./signaler";

/** Alerte interne, une fois par commission. Rend le nombre d'alertes parties maintenant. */
export async function alerterRealisationsEnAttente(maintenant: Date = new Date()): Promise<number> {
  const seuil = ajouterJours(maintenant, -ALERTE_REALISATION_JOURS);
  let n = 0;
  // Lecture par lots de 500, curseur sur `id` : un seul `take` laisserait les commissions
  // au-delà des 500 premières sans alerte, quel que soit leur nombre.
  let apres: string | undefined;
  for (;;) {
    const lignes = await prisma.commissionApporteur.findMany({
      where: {
        prestationRealiseeAt: null,
        statut: { in: [...MARQUABLES] },
        // Ni une prime de challenge ni une part de parrainage ne sont des prestations à réaliser.
        activite: { not: ACTIVITE_PRIME_CHALLENGE },
        parrainage: false,
        ...(apres ? { id: { gt: apres } } : {}),
      },
      select: { id: true, factureId: true, apporteurId: true },
      orderBy: { id: "asc" },
      take: 500,
    });
    if (lignes.length === 0) break;
    apres = lignes[lignes.length - 1]!.id;
    // Paiement INTÉGRAL de la commande (acompte + solde), même source que l'autofacture.
    const paiements = await lirePaiementsIntegrauxParFacture(lignes.map((l) => l.factureId));
    for (const l of lignes) {
      const paye = paiements.get(l.factureId);
      // « PLUS de soixante jours » : strictement avant le seuil (à 60 jours pile, rien).
      if (!paye || paye.getTime() >= seuil.getTime()) continue;
      try {
        const jobId = `apporteur-realisation-en-attente-${l.id}`;
        if (await dejaEnvoye(jobId)) continue;
        const r = await enqueueEmail(
          "qualiopi-alerte-interne",
          destinataireAlertesInternes(),
          "fr",
          {
            niveau: "important",
            code: "apporteur_realisation_en_attente",
            titre: "Prestation non marquée réalisée depuis plus de soixante jours",
            message: `Le client a payé l'intégralité de la commande le ${dateFr(paye)}, il y a plus de ${ALERTE_REALISATION_JOURS} jours, et la prestation n'est toujours pas marquée réalisée. Cela ne retient ni la facturation ni le versement de la commission (elle est due au paiement intégral) : c'est la diligence d'Axion qui est en cause. À constater dans la console (Commissions apporteurs).`,
            cibleType: "CommissionApporteur",
            cibleId: l.id,
            rubrique: "apporteurs",
            chemin: "apporteurs/commissions",
            createdAt: maintenant.toLocaleDateString("fr-FR"),
          },
          { jobId, entityType: "CommissionApporteur", entityId: l.id },
        );
        if (r.enqueued === true) n += 1;
      } catch (err) {
        signalerErreurReseau("alerte réalisation en attente", err);
      }
    }
    if (lignes.length < 500) break;
  }
  return n;
}
