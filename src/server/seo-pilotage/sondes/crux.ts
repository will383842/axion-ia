/**
 * Sonde CrUX (lot 15) : Core Web Vitals RÉELS (p75) des 15 pages stratégiques + l'origine, via
 * l'API Chrome UX Report. Clé `CRUX_API_KEY` absente : « indisponible », jamais un zéro.
 * Une page sans assez de visiteurs (404 de l'API) = « sans_donnees » (valeurs `null`), pas 0.
 * Un 5xx, un délai ou une réponse illisible sur UNE page : ligne `erreur`, le passage continue.
 */
import { requeteBornee, type Fetcher, type Indisponible } from "./http";

const URL_CRUX = "https://chromeuxreport.googleapis.com/v1/records:queryRecord";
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
