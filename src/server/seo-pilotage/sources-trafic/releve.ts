/**
 * R18 — lecture hebdomadaire Plausible (API Stats v2, lecture SEULE) des sources bing, ddg, qwant,
 * ecosia, yahoo et des IA, sur 7 jours, et les 7 jours d'avant pour comparer. Conversions
 * (réservation, formulaire) par source en comptes agrégés. Absente ou en erreur : « indisponible ».
 * Objectifs lus dans `PLAUSIBLE_GOAL_RESERVATION` et `PLAUSIBLE_GOAL_FORMULAIRE` (noms d'objectifs).
 */
import { classerSource, type SourceTrafic } from "./sources";
import type { LigneSource, ResultatSourcesTrafic, SemaineSources } from "./types";

type Env = Readonly<Record<string, string | undefined>>;
type Fetcheur = (url: string, init: RequestInit) => Promise<Response>;

const DELAI_MS = 5_000;
const LIMITE = 1000;
const JOUR_MS = 86_400_000;

interface Ligne {
  dimensions?: unknown;
  metrics?: unknown;
}
const lignes = (r: unknown): Ligne[] => (Array.isArray(r) ? (r as Ligne[]) : []);
const dim = (l: Ligne, i: number): string => {
  const d = Array.isArray(l.dimensions) ? l.dimensions[i] : undefined;
  return typeof d === "string" ? d : "";
};
const met = (l: Ligne): number => {
  const v = Array.isArray(l.metrics) ? l.metrics[0] : undefined;
  return typeof v === "number" && Number.isFinite(v) ? v : 0;
};

/** Lignes `[source, référent]` → total par source suivie. */
export function totauxParSource(rows: unknown): Map<SourceTrafic, number> {
  const m = new Map<SourceTrafic, number>();
  for (const l of lignes(rows)) {
    const s = classerSource(dim(l, 0), dim(l, 1));
    if (s) m.set(s, (m.get(s) ?? 0) + met(l));
  }
  return m;
}

/** Assemble les lignes d'une semaine ; `null` pour un objectif non lu. */
export function assemblerSemaine(
  debut: string,
  fin: string,
  visites: Map<SourceTrafic, number>,
  reservations: Map<SourceTrafic, number> | null,
  formulaires: Map<SourceTrafic, number> | null,
): SemaineSources {
  const sources = new Set<SourceTrafic>([
    ...visites.keys(),
    ...(reservations?.keys() ?? []),
    ...(formulaires?.keys() ?? []),
  ]);
  const out: LigneSource[] = [...sources].sort().map((source) => ({
    source,
    visites: visites.get(source) ?? 0,
    reservations: reservations ? (reservations.get(source) ?? 0) : null,
    formulaires: formulaires ? (formulaires.get(source) ?? 0) : null,
  }));
  return { debut, fin, lignes: out };
}

const jour = (t: number): string => new Date(t).toISOString().slice(0, 10);

/** Fenêtres `[debut, fin]` : les 7 jours finissant HIER (UTC), puis les 7 d'avant. */
export function fenetres(maintenant: Date): [[string, string], [string, string]] {
  const hier =
    Date.UTC(maintenant.getUTCFullYear(), maintenant.getUTCMonth(), maintenant.getUTCDate()) -
    JOUR_MS;
  return [
    [jour(hier - 6 * JOUR_MS), jour(hier)],
    [jour(hier - 13 * JOUR_MS), jour(hier - 7 * JOUR_MS)],
  ];
}

export async function lireSourcesTrafic(
  env: Env = process.env,
  appel: Fetcheur = (u, i) => fetch(u, i),
  maintenant: () => Date = () => new Date(),
): Promise<ResultatSourcesTrafic> {
  const cle = env["PLAUSIBLE_API_KEY"];
  const site = env["PLAUSIBLE_SITE_ID"];
  if (!cle || !site) return { statut: "indisponible", raison: "plausible_non_configure" };
  const api = (env["NEXT_PUBLIC_PLAUSIBLE_API_URL"] ?? "https://plausible.axion-ia.com").replace(
    /\/+$/,
    "",
  );
  const post = async (corps: unknown): Promise<unknown> => {
    const res = await appel(`${api}/api/v2/query`, {
      method: "POST",
      headers: { authorization: `Bearer ${cle}`, "content-type": "application/json" },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(DELAI_MS),
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`http_${res.status}`);
    return ((await res.json()) as { results?: unknown }).results ?? [];
  };
  const objRes = env["PLAUSIBLE_GOAL_RESERVATION"]?.trim().slice(0, 100) || null;
  const objForm = env["PLAUSIBLE_GOAL_FORMULAIRE"]?.trim().slice(0, 100) || null;

  const lireSemaine = async ([d, f]: [string, string]): Promise<SemaineSources> => {
    const base = {
      site_id: site,
      metrics: ["visitors"],
      date_range: [d, f],
      dimensions: ["visit:source", "visit:referrer"],
      pagination: { limit: LIMITE, offset: 0 },
    };
    const visites = totauxParSource(await post({ ...base, metrics: ["visits"] }));
    const conv = async (objectif: string | null): Promise<Map<SourceTrafic, number> | null> => {
      if (!objectif) return null;
      try {
        return totauxParSource(
          await post({ ...base, filters: [["is", "event:goal", [objectif]]] }),
        );
      } catch {
        return null;
      }
    };
    return assemblerSemaine(d, f, visites, await conv(objRes), await conv(objForm));
  };

  const [cour, prec] = fenetres(maintenant());
  let courante: SemaineSources;
  try {
    courante = await lireSemaine(cour);
  } catch {
    // Motif fixe : ni la clé, ni l'URL, ni le corps de la réponse.
    return { statut: "indisponible", raison: "plausible_injoignable" };
  }
  let precedente: SemaineSources | null = null;
  try {
    precedente = await lireSemaine(prec);
  } catch {
    precedente = null;
  }
  return { statut: "ok", courante, precedente };
}
