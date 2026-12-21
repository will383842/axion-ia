/**
 * P-technique-7 — Web Vitals RÉELS (RUM) par gabarit de page, à côté de CrUX.
 *
 * Aucune requête nouvelle : le worker `content-web-vitals-monitor` calcule déjà le p75 sur 24 h
 * et l'écrit dans `ContentGenConfig.web_vitals_p75`. Il y ajoute `par_gabarit` (p75 par
 * `pageType` × métrique) ; ce module contient le calcul pur (partagé avec le worker) et le
 * lecteur de l'instantané. Moins de 5 échantillons = « sans données », jamais 0.
 * Des nombres et des noms de gabarit seulement : aucune URL, aucun identifiant.
 */

/** Minimum d'échantillons pour un p75 fiable (même seuil que le worker). */
export const MIN_ECHANTILLONS_RUM = 5;

export const METRIQUES_RUM = ["LCP", "INP", "CLS"] as const;
export type MetriqueRum = (typeof METRIQUES_RUM)[number];

/** Une ligne de l'instantané : p75 d'une métrique pour un gabarit. */
export interface AgregatGabarit {
  readonly pageType: string;
  readonly metric: string;
  readonly count: number;
  readonly p75: number;
}

export interface EchantillonGabarit {
  readonly pageType: string | null | undefined;
  readonly metric: string;
  readonly value: number;
}

/** 75e percentile (tri croissant, rang ceil(n × 0,75) − 1). */
export function p75(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.max(0, Math.ceil(sorted.length * 0.75) - 1);
  return sorted[idx] ?? 0;
}

/** `pageType` arrive d'un point d'entrée public : forme stricte, sinon écarté. */
const RE_GABARIT = /^[a-z0-9-]{1,40}$/;
/** Nombre maximal de gabarits gardés (les plus échantillonnés). */
export const MAX_GABARITS_RUM = 30;

/**
 * p75 par (gabarit, métrique). Les échantillons sans gabarit, au gabarit hors `^[a-z0-9-]{1,40}$`
 * et les groupes < 5 sont écartés ; seuls les 30 gabarits les plus échantillonnés sont gardés.
 */
export function agregerParGabarit(
  samples: readonly EchantillonGabarit[],
  minEchantillons: number = MIN_ECHANTILLONS_RUM,
): AgregatGabarit[] {
  const groupes = new Map<string, { pageType: string; metric: string; values: number[] }>();
  for (const s of samples) {
    if (!s.pageType || !RE_GABARIT.test(s.pageType) || !Number.isFinite(s.value)) continue;
    const cle = `${s.pageType}\u001f${s.metric}`;
    const g = groupes.get(cle) ?? { pageType: s.pageType, metric: s.metric, values: [] };
    g.values.push(s.value);
    groupes.set(cle, g);
  }
  const gardes = [...groupes.values()].filter((g) => g.values.length >= minEchantillons);
  const total = new Map<string, number>();
  for (const g of gardes) total.set(g.pageType, (total.get(g.pageType) ?? 0) + g.values.length);
  const top = new Set(
    [...total.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, MAX_GABARITS_RUM)
      .map(([k]) => k),
  );
  return gardes
    .filter((g) => top.has(g.pageType))
    .map((g) => ({
      pageType: g.pageType,
      metric: g.metric,
      count: g.values.length,
      p75: p75(g.values),
    }))
    .sort((a, b) => a.pageType.localeCompare(b.pageType) || a.metric.localeCompare(b.metric));
}

export interface LigneRum {
  readonly gabarit: string;
  readonly etat: "donnees" | "sans_donnees";
  /** `null` : moins de 5 échantillons (jamais 0). */
  readonly lcp: number | null;
  readonly inp: number | null;
  readonly cls: number | null;
}

export type ResultatRum =
  | {
      readonly statut: "ok";
      readonly calculeLe: string | null;
      readonly fenetreHeures: number;
      readonly lignes: readonly LigneRum[];
    }
  | { readonly statut: "indisponible"; readonly raison: string };

function nombre(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

/**
 * Lit la valeur de `web_vitals_p75` (aucune requête) et rend une ligne par gabarit avec p75 LCP,
 * INP et CLS. Instantané absent, ancien (sans `par_gabarit`) ou illisible : « indisponible ».
 */
export function lireRum(snapshot: unknown): ResultatRum {
  if (typeof snapshot !== "object" || snapshot === null) {
    return { statut: "indisponible", raison: "instantané absent" };
  }
  const s = snapshot as Record<string, unknown>;
  if (!Array.isArray(s["par_gabarit"])) {
    return { statut: "indisponible", raison: "instantané sans agrégat par gabarit" };
  }
  const parGabarit = new Map<string, Partial<Record<MetriqueRum, number>>>();
  for (const brut of s["par_gabarit"] as unknown[]) {
    if (typeof brut !== "object" || brut === null) continue;
    const r = brut as Record<string, unknown>;
    const pageType = r["pageType"];
    const metric = r["metric"];
    const valeur = nombre(r["p75"]);
    const count = nombre(r["count"]);
    if (typeof pageType !== "string" || typeof metric !== "string") continue;
    if (valeur === null || count === null || count < MIN_ECHANTILLONS_RUM) continue;
    if (!(METRIQUES_RUM as readonly string[]).includes(metric)) continue;
    const m = parGabarit.get(pageType) ?? {};
    m[metric as MetriqueRum] = valeur;
    parGabarit.set(pageType, m);
  }
  const lignes: LigneRum[] = [...parGabarit.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([gabarit, m]) => ({
      gabarit,
      etat: "donnees" as const,
      lcp: m.LCP ?? null,
      inp: m.INP ?? null,
      cls: m.CLS ?? null,
    }));
  if (lignes.length === 0) {
    return { statut: "indisponible", raison: "instantané sans aucune ligne par gabarit" };
  }
  return {
    statut: "ok",
    calculeLe: typeof s["computed_at"] === "string" ? s["computed_at"] : null,
    fenetreHeures: nombre(s["window_hours"]) ?? 24,
    lignes,
  };
}
