/**
 * P-bing-5 : restant Bing vu en début de journée (et de mois), gardé dans `contentGenConfig`.
 *
 * `GetUrlSubmissionQuota` ne rend que le restant : sans ce repère, « 90 % du restant » se recalcule à
 * chaque appel et les envois unitaires épuisent tout. Jour et mois en UTC (l'heure de remise à zéro
 * chez Bing n'est pas connue) : on garde le plus GRAND restant vu, une remise à zéro le relève.
 * Base illisible : `null`, la garde retombe sur la règle par appel. Des nombres seulement.
 */
import type { QuotaDebut, QuotaRestant } from "./bing-wmt-quota";

export const CLE_QUOTA_DEBUT = "seo:bing-quota-debut";

interface Memoire {
  jour?: string;
  restantJour?: number | null;
  mois?: string;
  restantMois?: number | null;
}

export function debutConnu(valeur: unknown, maintenant: Date): QuotaDebut {
  const v = (valeur ?? {}) as Memoire;
  const iso = maintenant.toISOString();
  return {
    jour: v.jour === iso.slice(0, 10) ? (v.restantJour ?? null) : null,
    mois: v.mois === iso.slice(0, 7) ? (v.restantMois ?? null) : null,
  };
}

export async function memoriserDebutQuota(
  quota: QuotaRestant,
  maintenant: Date = new Date(),
): Promise<QuotaDebut | null> {
  try {
    const { prisma } = await import("@/lib/prisma");
    const ligne = await prisma.contentGenConfig.findUnique({ where: { key: CLE_QUOTA_DEBUT } });
    const avant = debutConnu(ligne?.value, maintenant);
    const max = (a: number | null | undefined, b: number | null) =>
      a == null ? b : b === null ? a : Math.max(a, b);
    const debut = {
      jour: max(avant.jour, quota.dailyQuota),
      mois: max(avant.mois, quota.monthlyQuota),
    };
    if (debut.jour !== avant.jour || debut.mois !== avant.mois) {
      const iso = maintenant.toISOString();
      const value = {
        jour: iso.slice(0, 10),
        restantJour: debut.jour,
        mois: iso.slice(0, 7),
        restantMois: debut.mois,
      };
      await prisma.contentGenConfig.upsert({
        where: { key: CLE_QUOTA_DEBUT },
        update: { value },
        create: {
          key: CLE_QUOTA_DEBUT,
          value,
          description: "Quota Bing restant en début de journée et de mois (P-bing-5)",
        },
      });
    }
    return debut;
  } catch {
    console.warn("[bing-submit] repère de quota illisible : règle appliquée par appel");
    return null;
  }
}
