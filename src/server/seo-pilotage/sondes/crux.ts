/**
 * Sonde CrUX (lot 15) : Core Web Vitals RÉELS (p75) des 15 pages stratégiques + l'origine, via
 * l'API Chrome UX Report. Clé `CRUX_API_KEY` absente : « indisponible », jamais un zéro.
 * Une page sans assez de visiteurs (404 de l'API) = « sans_donnees » (valeurs `null`), pas 0.
 * Un 5xx, un délai ou une réponse illisible sur UNE page : ligne `erreur`, le passage continue.
 */
import { requeteBornee, type Fetcher, type Indisponible } from "./http";

const URL_CRUX = "https://chromeuxreport.googleapis.com/v1/records:queryRecord";
const URL_CRUX_HISTORIQUE = "https://chromeuxreport.googleapis.com/v1/records:queryHistoryRecord";
/** Points hebdomadaires gardés par courbe (l'API en rend 25 au plus). */
export const POINTS_HISTORIQUE_MAX = 25;
/** Seuils « bon » de Google (p75), pour signaler un dépassement. */
const SEUIL_LCP_MS = 2_500;
const SEUIL_INP_MS = 200;
const SEUIL_CLS = 0.1;

export interface LigneCrux {
  /** Chemin FR, ou « origine ». */
  readonly cible: string;
  readonly etat: "donnees" | "sans_donnees" | "erreur";
  readonly lcp: number | null;
  readonly inp: number | null;
  readonly cls: number | null;
}

export type SondeCruxResultat =
  Indisponible | { readonly statut: "ok" | "signale"; readonly lignes: ReadonlyArray<LigneCrux> };

export interface DepsCrux {
  readonly cle: string | undefined;
  readonly fetcher: Fetcher;
  readonly pages: ReadonlyArray<string>;
  readonly hote?: string;
  readonly delaiMs?: number;
}

function p75(m: unknown): number | null {
  if (typeof m !== "object" || m === null) return null;
  const pct = (m as Record<string, unknown>)["percentiles"];
  if (typeof pct !== "object" || pct === null) return null;
  const v = (pct as Record<string, unknown>)["p75"];
  const n = typeof v === "string" ? Number(v) : v;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

async function lire(
  deps: DepsCrux,
  cle: string,
  corps: Record<string, unknown>,
  cible: string,
): Promise<LigneCrux> {
  const erreur: LigneCrux = { cible, etat: "erreur", lcp: null, inp: null, cls: null };
  const r = await requeteBornee(
    deps.fetcher,
    `${URL_CRUX}?key=${encodeURIComponent(cle)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    },
    deps.delaiMs,
  );
  if (!r.ok) return erreur;
  if (r.res.status === 404) return { cible, etat: "sans_donnees", lcp: null, inp: null, cls: null };
  if (!r.res.ok) return erreur;
  try {
    const j = (await r.res.json()) as { record?: { metrics?: Record<string, unknown> } };
    const m = j.record?.metrics ?? {};
    return {
      cible,
      etat: "donnees",
      lcp: p75(m["largest_contentful_paint"]),
      inp: p75(m["interaction_to_next_paint"]),
      cls: p75(m["cumulative_layout_shift"]),
    };
  } catch {
    return erreur;
  }
}

export async function sondeCrux(deps: DepsCrux): Promise<SondeCruxResultat> {
  if (!deps.cle) return { statut: "indisponible", motif: "clé CrUX absente du worker" };
  const hote = deps.hote ?? "axion-ia.com";
  const lignes: LigneCrux[] = [];
  for (const chemin of deps.pages) {
    lignes.push(
      await lire(deps, deps.cle, { url: `https://${hote}${chemin}`, formFactor: "PHONE" }, chemin),
    );
  }
  lignes.push(
    await lire(deps, deps.cle, { origin: `https://${hote}`, formFactor: "PHONE" }, "origine"),
  );
  const signale = lignes.some(
    (l) =>
      l.etat === "erreur" ||
      (l.lcp !== null && l.lcp > SEUIL_LCP_MS) ||
      (l.inp !== null && l.inp > SEUIL_INP_MS) ||
      (l.cls !== null && l.cls > SEUIL_CLS),
  );
  return { statut: signale ? "signale" : "ok", lignes };
}

// ── Historique hebdomadaire (P-gsc-14) ─────────────────────────────────────────────────────────
// Un appel `records:queryHistoryRecord` par cible et par appareil. On ne garde que le p75 LCP/INP/CLS
// par semaine, 25 points au plus. Pas assez de données (404) = « inconnu », jamais 0. Un dépassement
// de budget est un signal d'alerte : aucune correction automatique.

export type FormFactorCrux = "PHONE" | "DESKTOP";

export interface PointCrux {
  /** Dernier jour de la semaine de collecte (AAAA-MM-JJ), ou null si illisible. */
  readonly semaine: string | null;
  readonly lcp: number | null;
  readonly inp: number | null;
  readonly cls: number | null;
}

export interface SerieCrux {
  readonly cible: string;
  readonly formFactor: FormFactorCrux;
  readonly etat: "donnees" | "inconnu" | "erreur";
  readonly points: ReadonlyArray<PointCrux>;
}

export type SondeCruxHistoriqueResultat =
  Indisponible | { readonly statut: "ok" | "signale"; readonly series: ReadonlyArray<SerieCrux> };

function serieP75(m: unknown): Array<number | null> {
  if (typeof m !== "object" || m === null) return [];
  const ts = (m as Record<string, unknown>)["percentilesTimeseries"];
  if (typeof ts !== "object" || ts === null) return [];
  const v = (ts as Record<string, unknown>)["p75s"];
  if (!Array.isArray(v)) return [];
  return v.map((x) => {
    const n = typeof x === "string" ? Number(x) : x;
    return typeof n === "number" && Number.isFinite(n) && x !== "" ? n : null;
  });
}

function jourPeriode(p: unknown): string | null {
  if (typeof p !== "object" || p === null) return null;
  const d = (p as Record<string, unknown>)["lastDate"];
  if (typeof d !== "object" || d === null) return null;
  const { year, month, day } = d as Record<string, unknown>;
  if (typeof year !== "number" || typeof month !== "number" || typeof day !== "number") return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

async function lireHistorique(
  deps: DepsCrux,
  cle: string,
  corps: Record<string, unknown>,
  cible: string,
  formFactor: FormFactorCrux,
): Promise<SerieCrux> {
  const erreur: SerieCrux = { cible, formFactor, etat: "erreur", points: [] };
  const r = await requeteBornee(
    deps.fetcher,
    `${URL_CRUX_HISTORIQUE}?key=${encodeURIComponent(cle)}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        ...corps,
        formFactor,
        collectionPeriodCount: POINTS_HISTORIQUE_MAX,
        metrics: [
          "largest_contentful_paint",
          "interaction_to_next_paint",
          "cumulative_layout_shift",
        ],
      }),
    },
    deps.delaiMs,
  );
  if (!r.ok) return erreur;
  if (r.res.status === 404) return { cible, formFactor, etat: "inconnu", points: [] };
  if (!r.res.ok) return erreur;
  try {
    const j = (await r.res.json()) as {
      record?: { metrics?: Record<string, unknown>; collectionPeriods?: unknown[] };
    };
    const m = j.record?.metrics ?? {};
    const lcp = serieP75(m["largest_contentful_paint"]);
    const inp = serieP75(m["interaction_to_next_paint"]);
    const cls = serieP75(m["cumulative_layout_shift"]);
    const periodes = j.record?.collectionPeriods ?? [];
    const n = Math.min(Math.max(lcp.length, inp.length, cls.length), POINTS_HISTORIQUE_MAX);
    const debut = Math.max(Math.max(lcp.length, inp.length, cls.length) - n, 0);
    const points: PointCrux[] = [];
    for (let i = debut; i < debut + n; i++) {
      points.push({
        semaine: jourPeriode(periodes[i]),
        lcp: lcp[i] ?? null,
        inp: inp[i] ?? null,
        cls: cls[i] ?? null,
      });
    }
    if (points.length === 0) return { cible, formFactor, etat: "inconnu", points: [] };
    return { cible, formFactor, etat: "donnees", points };
  } catch {
    return erreur;
  }
}

/** Historique hebdomadaire des 15 pages + l'origine, PHONE puis DESKTOP. */
export async function sondeCruxHistorique(deps: DepsCrux): Promise<SondeCruxHistoriqueResultat> {
  if (!deps.cle) return { statut: "indisponible", motif: "clé CrUX absente du worker" };
  const hote = deps.hote ?? "axion-ia.com";
  const series: SerieCrux[] = [];
  for (const formFactor of ["PHONE", "DESKTOP"] as const) {
    for (const chemin of deps.pages) {
      series.push(
        await lireHistorique(
          deps,
          deps.cle,
          { url: `https://${hote}${chemin}` },
          chemin,
          formFactor,
        ),
      );
    }
    series.push(
      await lireHistorique(deps, deps.cle, { origin: `https://${hote}` }, "origine", formFactor),
    );
  }
  const signale = series.some((s) => {
    if (s.etat === "erreur") return true;
    const d = s.points[s.points.length - 1];
    return (
      d !== undefined &&
      ((d.lcp !== null && d.lcp > SEUIL_LCP_MS) ||
        (d.inp !== null && d.inp > SEUIL_INP_MS) ||
        (d.cls !== null && d.cls > SEUIL_CLS))
    );
  });
  return { statut: signale ? "signale" : "ok", series };
}
