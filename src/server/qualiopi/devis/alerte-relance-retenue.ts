/**
 * Alerte console d'une relance de devis retenue AU DÉPART alors qu'elle portait un lien de signature.
 * L'approbation a déjà révoqué l'ancien lien et le neuf n'a été remis à personne.
 *
 * Module sûr pour le worker d'e-mails (base et modules purs seulement). Lecture seule sur le devis,
 * aucun jeton touché. Une alerte par relance (clé = tâche), même rejouée, même après résolution.
 * ⛔ L'alerte ne porte que le numéro du devis et le geste : ni lien, ni jeton, ni nom, ni adresse.
 * Ne lève jamais : un échec ne fait ni échouer la tâche ni partir la relance.
 */
import { cibleIdAlerteDepuisTexte } from "@/lib/alertes/cible-id";
import { prisma } from "@/lib/prisma";
import { pasSigneParLeClient } from "./pas-signe-par-le-client";
import { devisDansSaValidite } from "@/server/qualiopi/devis/date-validite";

export const CODE_ALERTE_RELANCE_RETENUE = "devis_relance_retenue_lien";

export async function signalerRelanceDevisRetenue(job: {
  template: string;
  jobId: string | undefined;
  entityType?: string | undefined;
  entityId?: string | undefined;
  payload: unknown;
}): Promise<void> {
  if (job.template !== "relance-devis-client") return;
  if (job.entityType !== "Devis" || !job.entityId || !job.jobId) return;
  const url = (job.payload as Record<string, unknown> | null)?.["signatureUrl"];
  if (typeof url !== "string" || url.trim() === "") return;
  try {
    const devis = await prisma.devis.findUnique({
      where: { id: job.entityId },
      select: { numero: true, statut: true, dateValidite: true },
    });
    // Encore signable : envoyé (ni accepté, refusé, expiré ou remplacé), valide, non signé.
    if (
      devis === null ||
      devis.statut !== "envoye" ||
      !devisDansSaValidite(devis.dateValidite, new Date())
    )
      return;
    const nonSigne = await prisma.devis.count({
      where: { id: job.entityId, ...pasSigneParLeClient },
    });
    if (nonSigne === 0) return;
    const code = CODE_ALERTE_RELANCE_RETENUE;
    const cibleId = cibleIdAlerteDepuisTexte(`relance-retenue:${job.jobId}`);
    const existante = await prisma.alerteSysteme.findFirst({
      where: { code, cibleId },
      select: { id: true },
    });
    if (existante) return;
    await prisma.alerteSysteme.create({
      data: {
        code,
        niveau: "important",
        titre: "Relance de devis retenue : le nouveau lien de signature n'a pas été remis",
        message:
          `Devis ${devis.numero} : la relance n'est pas partie et le lien de signature qu'elle portait ` +
          `n'a pas été remis au client. Ouvrez la fiche du devis et, si le client n'a plus de lien ` +
          `valable, renvoyez le devis (après le délai qu'il a demandé, le cas échéant).`,
        cibleType: "EmailLog",
        cibleId,
        metadata: {} as never,
      },
    });
  } catch (e) {
    console.error(
      "[email-worker] alerte « relance de devis retenue » impossible :",
      e instanceof Error ? e.name : "erreur",
    );
  }
}
