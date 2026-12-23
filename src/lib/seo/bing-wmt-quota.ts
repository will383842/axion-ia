/**
 * P-bing-5 : quota de soumission Bing, lu AVANT `SubmitUrlBatch`. Alerte à 80 %, arrêt à 90 %.
 *
 * `GetUrlSubmissionQuota` rend le RESTANT, pas le plafond. Si le plafond du jour est déclaré
 * (`BING_QUOTA_PLAFOND_JOUR`), les seuils portent sur ce plafond ; sinon on n'envoie jamais plus de
 * 90 % du restant. Aucun plafond n'est supposé. Aucune URL ni clé dans un journal.
 */
export const SEUIL_ALERTE_QUOTA = 0.8;
export const SEUIL_ARRET_QUOTA = 0.9;

export interface QuotaRestant {
  readonly dailyQuota: number | null;
  readonly monthlyQuota: number | null;
}

export interface PlanEnvoiBing {
  readonly envoyer: number;
  readonly retenues: number;
  readonly alerte: boolean;
}

export function plafondDeclare(
  env: Readonly<Record<string, string | undefined>> = process.env,
): number | null {
  const n = Number(env["BING_QUOTA_PLAFOND_JOUR"]);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function planifierEnvoiBing(
  n: number,
  quota: QuotaRestant,
  plafond: number | null,
): PlanEnvoiBing {
  let budget = n;
  let alerte = false;
  const jour = quota.dailyQuota;
  if (jour !== null) {
    if (plafond !== null && plafond >= jour) {
      const consomme = plafond - jour;
      budget = Math.min(budget, Math.floor(plafond * SEUIL_ARRET_QUOTA) - consomme);
      alerte = consomme + Math.min(n, Math.max(0, budget)) >= plafond * SEUIL_ALERTE_QUOTA;
    } else {
      budget = Math.min(budget, Math.floor(jour * SEUIL_ARRET_QUOTA));
      alerte = n >= jour * SEUIL_ALERTE_QUOTA;
    }
  }
  if (quota.monthlyQuota !== null) {
    budget = Math.min(budget, Math.floor(quota.monthlyQuota * SEUIL_ARRET_QUOTA));
    alerte ||= n >= quota.monthlyQuota * SEUIL_ALERTE_QUOTA;
  }
  const envoyer = Math.max(0, budget);
  return { envoyer, retenues: n - envoyer, alerte: alerte || envoyer < n };
}

/** Bing refuse une clé par 401/403, ou par 400 avec `InvalidApiKey` dans le corps. */
export async function cleBingRefusee(res: Response): Promise<boolean> {
  if (res.status === 401 || res.status === 403) return true;
  if (res.status !== 400) return false;
  return /InvalidApiKey/i.test(await res.text().catch(() => ""));
}
