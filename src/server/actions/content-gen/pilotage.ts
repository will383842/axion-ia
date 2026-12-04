/**
 * Pilotage SEO & IA — lectures SEULES pour l'écran de la console (P8).
 * Aucune écriture, aucun appel à un fournisseur. Réservé à super_admin, admin et editor (`requireAdmin`) : l'écran montre le texte brut des requêtes.
 */
"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "./_auth";
import {
  sourceOpportunitesActive,
  type PropositionMaj,
} from "@/server/content-gen/quality/source-opportunites";
import { lireAValider, semainesRecentes } from "@/server/seo-pilotage/maj-propositions/stockage";
import type { ModelePilotage } from "@/server/seo-pilotage/ecran/modele";
import { lireModelePilotage } from "@/server/seo-pilotage/ecran/lecture";
import {
  lireIndexation,
  lireSitemapsEcran,
  type IndexationEcran,
  type SitemapsEcran,
} from "@/server/seo-pilotage/ecran/indexation";
import { lireDecisions, type DecisionsEcran } from "@/server/seo-pilotage/ecran/decisions";

export async function chargerPilotageSeo(
  options: { type?: string | undefined } = {},
): Promise<ModelePilotage> {
  await requireAdmin();
  return lireModelePilotage({
    prisma,
    type: typeof options.type === "string" ? options.type.slice(0, 40) : undefined,
    aujourdhui: new Date().toISOString().slice(0, 10),
  });
}

/** Propositions en attente et modifications en mesure. `null` = indisponible. */
export async function chargerDecisionsSeo(): Promise<DecisionsEcran | null> {
  await requireAdmin();
  return lireDecisions(prisma);
}

/** Lot 22 : propositions de mise à jour d'articles à valider. `null` = indisponible ; éteint = liste vide. */
export async function chargerMajArticlesAValider(): Promise<{
  readonly actif: boolean;
  readonly lignes: ReadonlyArray<PropositionMaj>;
} | null> {
  await requireAdmin();
  if (!sourceOpportunitesActive()) return { actif: false, lignes: [] };
  try {
    const { redis } = await import("@/lib/redis");
    return {
      actif: true,
      lignes: await lireAValider(redis, semainesRecentes(new Date(), 4)),
    };
  } catch {
    return null;
  }
}

/** Onglet « Indexation » (lot 6). `null` = indisponible. */
export async function chargerIndexationSeo(): Promise<IndexationEcran | null> {
  await requireAdmin();
  const { redis } = await import("@/lib/redis");
  return lireIndexation({ prisma, redis });
}

/** Sitemaps lus chez Google (lot 10), éteint par défaut. */
export async function chargerSitemapsSeo(): Promise<SitemapsEcran> {
  await requireAdmin();
  const { gscListerSitemaps } = await import("@/server/content-gen/seo/gsc-client");
  return lireSitemapsEcran({ lister: () => gscListerSitemaps() });
}
