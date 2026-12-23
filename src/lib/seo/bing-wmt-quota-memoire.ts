/**
 * P-bing-5 : restant Bing vu en début de journée (et de mois), gardé dans `contentGenConfig`.
 *
 * `GetUrlSubmissionQuota` ne rend que le restant : sans ce repère, « 90 % du restant » se recalcule à
 * chaque appel et les envois unitaires épuisent tout. Jour et mois en UTC (l'heure de remise à zéro
 * chez Bing n'est pas connue) : on garde le plus GRAND restant vu, une remise à zéro le relève.
 * Le plus grand restant de chaque jour est gardé 14 jours : il sert à juger le plafond déclaré.
 * Base illisible : `null`, la garde retombe sur la règle par appel. Des nombres seulement.
 */
import type { QuotaDebut, QuotaRestant } from "./bing-wmt-quota";

export const CLE_QUOTA_DEBUT = "seo:bing-quota-debut";
const JOURS_GARDES = 14;

interface Memoire {
  jour?: string;
  restantJour?: number | null;
  mois?: string;
  restantMois?: number | null;
  /** Plus grand restant du jour, par jour (AAAA-MM-JJ). */
  vus?: Record<string, number>;
}

/** Les jours gardés seulement (aujourd'hui compris). */
function vusRecents(v: Memoire, maintenant: Date): Record<string, number> {
  const limite = new Date(maintenant.getTime() - JOURS_GARDES * 86_400_000)
    .toISOString()
    .slice(0, 10);
  const vus = Object.fromEntries(
    Object.entries(v.vus ?? {}).filter(([j, n]) => j > limite && typeof n === "number"),
  );
  if (v.jour && v.jour > limite && typeof v.restantJour === "number") {
    vus[v.jour] = Math.max(vus[v.jour] ?? 0, v.restantJour);
  }
  return vus;
}

export function debutConnu(valeur: unknown, maintenant: Date): QuotaDebut {
  const v = (valeur ?? {}) as Memoire;
  const iso = maintenant.toISOString();
  const vus = Object.values(vusRecents(v, maintenant));
  return {
    maxRecent: vus.length > 0 ? Math.max(...vus) : null,
    joursVus: vus.length,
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
        vus: vusRecents(
          {
            vus: {
              ...vusRecents((ligne?.value ?? {}) as Memoire, maintenant),
              ...(debut.jour === null ? {} : { [iso.slice(0, 10)]: debut.jour }),
            },
          },
          maintenant,
        ),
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
      return debutConnu(value, maintenant);
    }
    return avant;
  } catch {
    console.warn("[bing-submit] repère de quota illisible : règle appliquée par appel");
    return null;
  }
}
