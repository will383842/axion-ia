// Lecture du récapitulatif de lancement : la campagne, ses travaux non écrits et le contexte de
// budget. Aucune écriture. La confirmation la rejoue avec la transaction du verrou.
import "server-only";
import { prisma } from "@/lib/prisma";
import {
  lireEtatTitres,
  poidsBlogFromTitreSeul,
} from "@/server/content-gen/campaigns/titres-campagne";
import { planifierLancement, STATUTS_NON_ECRITS, type PlanLancement } from "./lancer-pure";
import { lireContexteNouvelle } from "./lire-nouvelle";

export async function lireLancement(
  id: string,
  maintenant: Date,
  db: Pick<typeof prisma, "coverageCampaign" | "contentGenJob" | "contentGenConfig"> = prisma,
): Promise<PlanLancement> {
  const campagne = await db.coverageCampaign.findUnique({
    where: { id },
    select: {
      id: true,
      name: true,
      status: true,
      dailyArticles: true,
      totalTargetCount: true,
      generatedCount: true,
      durationMode: true,
      startDate: true,
      startedAt: true,
      archivedAt: true,
      contentTypeWeights: true,
      endDate: true,
      pausedAt: true,
    },
  });
  // `generatedCount` compte les mises en file : les travaux pas encore écrits restent à payer.
  const nonEcrits = campagne
    ? await db.contentGenJob.count({
        where: { campaignId: id, status: { in: [...STATUTS_NON_ECRITS] } },
      })
    : 0;
  const titres =
    campagne && poidsBlogFromTitreSeul(campagne) ? await lireEtatTitres(id, db) : undefined;
  return planifierLancement(
    campagne ? { ...campagne, nonEcrits, ...(titres ? { titres } : {}) } : null,
    await lireContexteNouvelle(maintenant, db),
  );
}
