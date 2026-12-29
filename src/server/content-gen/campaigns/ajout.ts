// « Ajouter des articles » à une campagne en cours ou en pause : ce qui est montré avant la case, et
// recalculé sous le verrou du lancement. Lecture seule, SANS contrôle de rôle : l'appelant l'a fait.

import { lireContexteNouvelle } from "@/features/console-contenus/campagnes/lire-nouvelle";
import { STATUTS_NON_ECRITS } from "@/features/console-contenus/campagnes/lancer-pure";
import {
  COUT_MAX_PAR_CONTENU_USD,
  type ContexteNouvelle,
} from "@/features/console-contenus/campagnes/nouvelle-pure";
import { coutAfficheUsd } from "@/server/content-gen/shared/cout-affiche";
import {
  confirmationAjout,
  evaluerDepense,
  type AvertissementDepense,
} from "./confirmation-depense";
import { chiffresDepense, refusSansProduction } from "./controle-lancement-pur";
import type { Tx } from "./lancement";
import { estCampagneATitres } from "./titres-campagne";

export type PlanAjout =
  | {
      readonly ok: true;
      readonly nombre: number;
      readonly totalAvant: number;
      /** Mode ville par ville : le parcours repart de la première ville, pour servir les quotas. */
      readonly villeParVille: boolean;
      /** Vrai s'il y a un avertissement de budget. */
      readonly depassement: boolean;
      /** Toujours présent : un ajout se confirme même quand le budget suffit. */
      readonly avertissement: AvertissementDepense;
    }
  | { readonly ok: false; readonly message: string };

const refus = (motif: string): PlanAjout => ({
  ok: false,
  message: `${motif} Rien n'a été ajouté.`,
});

export async function lireAjout(
  db: Tx,
  id: string,
  nombre: number,
  maintenant: Date,
): Promise<PlanAjout> {
  const c = await db.coverageCampaign.findUnique({
    where: { id },
    select: {
      status: true,
      archivedAt: true,
      dailyArticles: true,
      totalTargetCount: true,
      generatedCount: true,
      durationMode: true,
      endDate: true,
      cityProcessingMode: true,
      contentTypeWeights: true,
    },
  });
  if (!c) return refus("Cette campagne n'existe plus.");
  if (c.archivedAt) return refus("Cette campagne est archivée : désarchivez-la d'abord.");
  if (c.status === "cancelled") return refus("Cette campagne est annulée.");
  if (c.status !== "running" && c.status !== "paused") {
    return refus("Seule une campagne en cours ou en pause peut recevoir des articles.");
  }
  // L'ajout doit pouvoir donner au moins un article : sinon on montrerait un coût pour rien.
  if (c.durationMode === "unlimited") {
    return refus("Cette campagne n'a pas de limite : elle écrit déjà jusqu'à son arrêt.");
  }
  if (await estCampagneATitres({ id, contentTypeWeights: c.contentTypeWeights }, db)) {
    return refus(
      "Cette campagne écrit une liste de titres fixée au lancement : créez une nouvelle campagne pour d'autres titres.",
    );
  }
  const total = c.totalTargetCount + nombre;
  if (total <= c.generatedCount) {
    return refus(
      `Plus d'articles ont déjà été mis en file que ce nouveau total : ajoutez-en au moins ${c.generatedCount - c.totalTargetCount + 1}.`,
    );
  }
  const sansProduction = refusSansProduction(
    { ...c, totalTargetCount: total, nonEcrits: 0 },
    maintenant,
    maintenant,
    "d'ajouter des articles",
  );
  if (sansProduction !== null) return refus(sansProduction);
  const nonEcrits = await db.contentGenJob.count({
    where: { campaignId: id, status: { in: [...STATUTS_NON_ECRITS] } },
  });
  const ctx: ContexteNouvelle = await lireContexteNouvelle(maintenant, db);
  const rythme = Math.max(0, c.dailyArticles || 0);
  const propre = c.status === "running" ? rythme : 0;
  // L'avertissement porte sur tout ce que la campagne pourra encore dépenser, ajout compris.
  const budget = evaluerDepense(
    chiffresDepense(
      { ...c, totalTargetCount: total, nonEcrits },
      ctx,
      Math.max(0, ctx.dejaUtiliseJour - propre),
      Math.max(1, rythme),
    ),
  );
  return {
    ok: true,
    nombre,
    totalAvant: c.totalTargetCount,
    villeParVille: c.cityProcessingMode === "sequential",
    depassement: budget !== null,
    avertissement: confirmationAjout({
      nombre,
      totalAvant: c.totalTargetCount,
      estimeUsd: coutAfficheUsd(nombre),
      maxUsd: nombre * (ctx.coutMaxParContenuUsd ?? COUT_MAX_PAR_CONTENU_USD),
      budget,
    }),
  };
}
