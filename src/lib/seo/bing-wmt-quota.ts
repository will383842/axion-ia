/**
 * P-bing-5 : quota de soumission Bing, lu AVANT `SubmitUrlBatch`. Alerte à 80 %, arrêt à 90 %.
 *
 * `GetUrlSubmissionQuota` rend le RESTANT, pas le plafond. Si le plafond du jour est déclaré
 * (`BING_QUOTA_PLAFOND_JOUR`), les seuils portent sur ce plafond ; sinon sur le restant vu en début
 * de journée (`bing-wmt-quota-memoire`), pour que des envois répétés ne l'épuisent pas. Un plafond
 * déclaré qui interdirait tout envoi dès le début de journée est incohérent : il est ignoré.
 * Aucun plafond n'est supposé. Aucune URL ni clé dans un journal.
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
  /** Le plafond déclaré ne correspond pas au quota réel : il a été ignoré. */
  readonly incoherent?: boolean;
}

/** Restant vu en début de journée et de mois ; `null` = inconnu. */
export interface QuotaDebut {
  readonly jour: number | null;
  readonly mois?: number | null;
}

export function plafondDeclare(
  env: Readonly<Record<string, string | undefined>> = process.env,
): number | null {
  const n = Number(env["BING_QUOTA_PLAFOND_JOUR"]);
  return Number.isInteger(n) && n > 0 ? n : null;
}

/**
 * Faux si le plafond est sous le restant (trop bas), ou si, dès le début de journée, le restant
 * était déjà sous les 10 % du plafond (bien trop haut : plus rien ne partirait, chaque jour).
 */
export function plafondCoherent(plafond: number, restant: number, debut: number | null): boolean {
  if (plafond < restant) return false;
  return debut === null || Math.floor(plafond * SEUIL_ARRET_QUOTA) > plafond - debut;
}

export function planifierEnvoiBing(
  n: number,
  quota: QuotaRestant,
  plafond: number | null,
  debut: QuotaDebut | null = null,
): PlanEnvoiBing {
  let budget = n;
  let alerte = false;
  let incoherent = false;
  /** Borne le budget à 90 % de `base`, dont `base - restant` est déjà consommé. */
  const borner = (base: number, restant: number) => {
    const consomme = base - restant;
    budget = Math.min(budget, Math.floor(base * SEUIL_ARRET_QUOTA) - consomme);
    alerte ||= consomme + Math.min(n, Math.max(0, budget)) >= base * SEUIL_ALERTE_QUOTA;
  };
  const jour = quota.dailyQuota;
  if (jour !== null) {
    const debutJour = debut?.jour ?? null;
    incoherent = plafond !== null && !plafondCoherent(plafond, jour, debutJour);
    borner(plafond !== null && !incoherent ? plafond : Math.max(jour, debutJour ?? 0), jour);
  }
  const mois = quota.monthlyQuota;
  if (mois !== null) borner(Math.max(mois, debut?.mois ?? 0), mois);
  const envoyer = Math.max(0, budget);
  return {
    envoyer,
    retenues: n - envoyer,
    alerte: alerte || envoyer < n,
    ...(incoherent ? { incoherent } : {}),
  };
}

/** Bing refuse une clé par 401/403, ou par 400 avec `InvalidApiKey` dans le corps. */
export async function cleBingRefusee(res: Response): Promise<boolean> {
  if (res.status === 401 || res.status === 403) return true;
  if (res.status !== 400) return false;
  return /InvalidApiKey/i.test(await res.text().catch(() => ""));
}
