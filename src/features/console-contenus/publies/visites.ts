// Visites des articles pour « Publiés » : Plausible, lecture SEULE, par le client de mesure existant
// (`interrogerPlausible`). Rien n'est écrit, rien n'est changé sur le serveur de mesure.
// Source absente, en panne, trop lente ou réponse illisible : `null` (« — » à l'écran), jamais 0.

import "server-only";
import {
  configPlausible,
  interrogerPlausible,
  LIMITE_LIGNES_PLAUSIBLE,
  type ConfigPlausible,
} from "@/server/seo-pilotage/sources-site/plausible";

/** Les trois rubriques PUBLIQUES où vit un article, dans la langue des articles listés. */
const LANGUE = "fr";
const RUBRIQUES = ["blog", "guides", "actualites"].map((r) => `/${LANGUE}/${r}/`);
const DUREE_CACHE_MS = 10 * 60_000;
/** Temps total accordé à toute la lecture, pages de résultats comprises. */
const DELAI_TOTAL_MS = 5_000;
const PAGES_DE_RESULTATS_MAX = 20;

/** Jours civils de Paris « AAAA-MM-JJ », bornes incluses. */
export type Periode = readonly [string, string];

export interface Periodes {
  /** Le mois en cours, du 1er à aujourd'hui. */
  readonly mois: Periode;
  /**
   * La part du mois en cours comparée (jusqu'à la VEILLE) et la même durée le mois précédent ;
   * `null` le 1er du mois : aucun jour entier à comparer.
   */
  readonly compare: Periode | null;
  readonly precedent: Periode | null;
}

export function periodesDeComparaison(aujourdhui: string): Periodes {
  const [a, m, j] = aujourdhui.split("-").map(Number) as [number, number, number];
  const veille = new Date(Date.UTC(a, m - 1, 0));
  const moisAvant = veille.toISOString().slice(0, 7);
  // Mois précédent plus court (31 mars / février) : les deux côtés s'arrêtent au même quantième.
  const moisCourant = aujourdhui.slice(0, 7);
  if (j === 1) {
    return { mois: [`${moisCourant}-01`, aujourdhui], compare: null, precedent: null };
  }
  const duree = String(Math.min(j - 1, veille.getUTCDate())).padStart(2, "0");
  return {
    mois: [`${moisCourant}-01`, aujourdhui],
    compare: [`${moisCourant}-01`, `${moisCourant}-${duree}`],
    precedent: [`${moisAvant}-01`, `${moisAvant}-${duree}`],
  };
}

export interface VisitesArticles {
  /** Visites par adresse (chemin sans barre finale), pour chacune des trois périodes. */
  readonly mois: ReadonlyMap<string, number>;
  /** `null` : pas de comparaison possible. */
  readonly compare: ReadonlyMap<string, number> | null;
  readonly precedent: ReadonlyMap<string, number> | null;
}

/** Les visites d'un article : les trois rubriques d'un même identifiant d'adresse. */
export function visitesDe(visites: ReadonlyMap<string, number>, slug: string | null): number {
  if (!slug) return 0;
  return RUBRIQUES.reduce((n, r) => n + (visites.get(`${r}${slug}`) ?? 0), 0);
}

function chemin(brut: string): string {
  const sans = brut.split(/[?#]/)[0]!.replace(/\/+$/, "");
  try {
    return decodeURI(sans);
  } catch {
    return sans;
  }
}

async function lirePeriode(
  config: ConfigPlausible,
  periode: Periode,
  echeance: number,
): Promise<ReadonlyMap<string, number>> {
  const parPage = new Map<string, number>();
  for (let i = 0; i < PAGES_DE_RESULTATS_MAX; i++) {
    const reste = echeance - Date.now();
    if (reste <= 0) throw new Error("trop_lent");
    const results = await interrogerPlausible(
      config,
      {
        site_id: config.site,
        metrics: ["visits"],
        date_range: [...periode],
        dimensions: ["event:page"],
        filters: [["contains", "event:page", [...RUBRIQUES]]],
        order_by: [["event:page", "asc"]],
        pagination: { limit: LIMITE_LIGNES_PLAUSIBLE, offset: i * LIMITE_LIGNES_PLAUSIBLE },
      },
      { delaiMs: reste },
    );
    if (!Array.isArray(results)) throw new Error("reponse_illisible");
    for (const l of results as Array<{ dimensions?: unknown; metrics?: unknown }>) {
      const page = Array.isArray(l.dimensions) ? l.dimensions[0] : undefined;
      const n = Array.isArray(l.metrics) ? l.metrics[0] : undefined;
      if (typeof page !== "string" || typeof n !== "number") throw new Error("reponse_illisible");
      const cle = chemin(page);
      parPage.set(cle, (parPage.get(cle) ?? 0) + n);
    }
    if (results.length < LIMITE_LIGNES_PLAUSIBLE) return parPage;
  }
  // Trop de résultats : un total coupé serait faux, donc rien.
  throw new Error("trop_de_resultats");
}

let cache: { cle: string; expire: number; valeur: VisitesArticles } | null = null;

export function viderCacheVisites(): void {
  cache = null;
}

/** Gardé 10 minutes (les lectures réussies seulement). */
export async function lireVisitesArticles(aujourdhui: string): Promise<VisitesArticles | null> {
  const config = configPlausible();
  if (!config) return null;
  const cle = `${config.api}|${config.site}|${aujourdhui}`;
  if (cache && cache.cle === cle && cache.expire > Date.now()) return cache.valeur;
  const p = periodesDeComparaison(aujourdhui);
  const echeance = Date.now() + DELAI_TOTAL_MS;
  try {
    const [mois, precedent, compare] = await Promise.all([
      lirePeriode(config, p.mois, echeance),
      p.precedent ? lirePeriode(config, p.precedent, echeance) : null,
      p.compare ? lirePeriode(config, p.compare, echeance) : null,
    ]);
    const valeur = { mois, precedent, compare };
    cache = { cle, expire: Date.now() + DUREE_CACHE_MS, valeur };
    return valeur;
  } catch (erreur) {
    // Le motif seul : jamais la clé ni le corps de la réponse.
    console.error("[publies] visites indisponibles", (erreur as Error).message);
    return null;
  }
}
