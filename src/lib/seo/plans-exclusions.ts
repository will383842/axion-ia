/**
 * P-sitemap-8 : liste des adresses retirées du plan du site, lue par `app/sitemap.ts`.
 * ÉTEINTE PAR DÉFAUT (`SEO_PLANS_CORRECTION_AUTO_ENABLED`) ; la liste ne fait qu'AJOUTER des exclusions à
 * `estIndexableAuPlan`. Panne ou build stub : aucune exclusion (le plan reste comme avant).
 */
import { prisma } from "@/lib/prisma";

export const CLE_CONFIG_RETRAITS = "seo:plans-exclusions";

export async function cheminsExclusDuPlan(
  env: Readonly<Record<string, string | undefined>> = process.env,
): Promise<ReadonlySet<string>> {
  if (env["SEO_PLANS_CORRECTION_AUTO_ENABLED"] !== "true") return new Set();
  if (env["DATABASE_URL"]?.includes("stub.invalid")) return new Set();
  try {
    const ligne = await prisma.contentGenConfig.findUnique({
      where: { key: CLE_CONFIG_RETRAITS },
    });
    const exclus = (ligne?.value as { exclus?: unknown } | null | undefined)?.exclus;
    return new Set(typeof exclus === "object" && exclus !== null ? Object.keys(exclus) : []);
  } catch {
    return new Set();
  }
}
