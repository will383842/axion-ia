// Lectures du formulaire « Nouvelle campagne » (F159) : villes disponibles, plafonds, politiques de
// relecture, rythme déjà engagé. Aucune écriture. Une panne de lecture remonte à `error.tsx` : on ne
// la remplace jamais par un chiffre inventé.
import { prisma } from "@/lib/prisma";
import { REGIONS } from "@/content/regions";
import { VILLES_CORE } from "@/content/villes/core";
import { VILLES_INDEXEES } from "@/content/villes/villes-indexees";
import { readContentGenConfigDirect } from "@/server/content-gen/config-store";
import { lireBudgetRestant } from "@/server/content-gen/campaigns/lire-budget-restant";
import {
  appliqueBudget,
  appliqueGeneration,
  CLE_BUDGET_JOUR_USD,
  CLE_PLAFOND_GENERATION,
  GENERATION_JOUR_DEFAUT,
} from "@/server/content-gen/plafonds-console";
import { OU_RETIRE_JAMAIS_PUBLIE } from "@/server/content-gen/publication/retrait-marque";
import {
  relectureObligatoire,
  type PolitiquesRelecture,
} from "@/server/content-gen/quality/relecture-obligatoire";
import { coutMaxParContenuUsd } from "@/server/content-gen/chaine/journee";
import {
  CLE_INSTANTANE_DRAPEAUX_PLAN_2027,
  envAvecInstantane,
  lireInstantane,
} from "@/server/content-gen/plan-365/instantane-drapeaux";
import { type ContexteNouvelle, type VilleCandidate } from "./nouvelle-pure";

export interface RegionChoisie {
  readonly slug: string;
  readonly nom: string;
  readonly villes: number;
}

/** Régions qui ont au moins une ville indexée, pour le menu. */
export function regionsAvecVilles(): RegionChoisie[] {
  const compte = new Map<string, number>();
  for (const v of VILLES_CORE) {
    if (VILLES_INDEXEES.has(v.slug)) {
      compte.set(v.region, (compte.get(v.region) ?? 0) + 1);
    }
  }
  return REGIONS.filter((r) => compte.has(r.slug)).map((r) => ({
    slug: r.slug,
    nom: r.nameFr,
    villes: compte.get(r.slug) ?? 0,
  }));
}

const STATUTS_SANS_ARTICLE = ["failed", "cancelled"] as const;

/** Tout ce que le calcul demande au serveur, lu au moment de l'affichage ou de l'action. */
export async function lireContexteNouvelle(
  maintenant: Date,
  db: Pick<typeof prisma, "contentGenJob" | "coverageCampaign"> = prisma,
): Promise<ContexteNouvelle> {
  const indexees = VILLES_CORE.filter((v) => VILLES_INDEXEES.has(v.slug));
  const [genereBase, budgetBase, politiques, instantane, parVille, engage] = await Promise.all([
    readContentGenConfigDirect<unknown>(CLE_PLAFOND_GENERATION, null),
    readContentGenConfigDirect<unknown>(CLE_BUDGET_JOUR_USD, null),
    readContentGenConfigDirect<PolitiquesRelecture>("policies", {}),
    readContentGenConfigDirect<unknown>(CLE_INSTANTANE_DRAPEAUX_PLAN_2027, null),
    db.contentGenJob.groupBy({
      by: ["anchorVilleSlug"],
      where: {
        anchorVilleSlug: { in: indexees.map((v) => v.slug) },
        // Un contenu retiré a été écrit : sa ville ne redevient pas « sans article ».
        OR: [{ status: { notIn: [...STATUTS_SANS_ARTICLE] } }, OU_RETIRE_JAMAIS_PUBLIE],
      },
      _count: { _all: true },
    }),
    db.coverageCampaign.aggregate({
      _sum: { dailyArticles: true },
      // Une campagne archivée n'écrit plus : elle n'occupe pas le plafond.
      where: { status: { in: ["running", "scheduled"] }, archivedAt: null },
    }),
  ]);
  const articles = new Map<string, number>(
    parVille.flatMap((l) =>
      l.anchorVilleSlug ? [[l.anchorVilleSlug, l._count._all] as const] : [],
    ),
  );
  const villes: VilleCandidate[] = indexees.map((v) => ({
    slug: v.slug,
    region: v.region,
    population: v.population,
    articles: articles.get(v.slug) ?? 0,
  }));
  const entrees = {
    genereBase,
    publieBase: null,
    budgetBase,
    politiques,
    // Seule variable lue par `appliqueBudget` : jamais tout `process.env`.
    env: { CONTENT_GEN_PLAFOND_JOUR_USD: process.env["CONTENT_GEN_PLAFOND_JOUR_USD"] },
  };
  const reste = await lireBudgetRestant(maintenant);
  return {
    maintenant,
    villes,
    depenseJourUsd: reste.depenseJourUsd,
    resteJourClaudeUsd: reste.resteJourClaudeUsd,
    resteMoisUsd: reste.resteMoisUsd,
    plafondGenerationJour: appliqueGeneration(entrees).valeur ?? GENERATION_JOUR_DEFAUT,
    dejaUtiliseJour: engage._sum.dailyArticles ?? 0,
    // Réglage posé sur le worker seulement : lu dans son instantané. Inconnu = 3 $, la valeur par défaut.
    coutMaxParContenuUsd: coutMaxParContenuUsd(
      envAvecInstantane({}, lireInstantane(instantane, maintenant)),
    ),
    budgetJour: appliqueBudget(entrees),
    relectureObligatoire: relectureObligatoire(politiques),
  };
}
