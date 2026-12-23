/**
 * Incidents de la Recherche Google (G2-1) : relevé quotidien du fil public des incidents, pour
 * repérer sur les courbes les jours où Google lui-même était perturbé.
 *
 * - Source : fil JSON public, sans clé. Aucune donnée du site n'est envoyée.
 * - Stockage : `ContentGenConfig`, clé `seo:google-incidents`, un seul document remplacé à chaque
 *   passage (aucune migration). Ne retient que début, fin et libellé (borné).
 * - ÉTEINT PAR DÉFAUT : sans `SEO_VEILLE_GOOGLE_ENABLED="true"` exact, la tâche saute AVANT tout appel
 *   réseau. Format inconnu, réponse illisible ou panne : saut avec motif, jamais d'exception.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";
import { requeteBornee, texteBorne, type Fetcher } from "../sondes/http";

export const URL_INCIDENTS_GOOGLE = "https://status.search.google.com/incidents.json";
export const CLE_INCIDENTS_GOOGLE = "seo:google-incidents";
export const INCIDENTS_MAX = 200;
const LIBELLE_MAX = 160;

export interface IncidentGoogle {
  /** Début (ISO 8601 UTC). */
  readonly debut: string;
  /** Fin (ISO 8601 UTC) ; `null` = incident encore ouvert au dernier relevé. */
  readonly fin: string | null;
  readonly libelle: string;
}

export function veilleGoogleActive(
  env: Readonly<Record<string, string | undefined>> = process.env,
): boolean {
  return env["SEO_VEILLE_GOOGLE_ENABLED"] === "true";
}

function ms(v: unknown): number | null {
  if (typeof v !== "string" || v.length === 0) return null;
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
}

function libelleDe(o: Record<string, unknown>): string {
  const brut = [o["external_desc"], o["service_name"]].find(
    (x): x is string => typeof x === "string" && x.trim().length > 0,
  );
  const propre = (brut ?? "Incident Google").replace(/\s+/g, " ").trim();
  return propre.length > LIBELLE_MAX ? `${propre.slice(0, LIBELLE_MAX - 1)}…` : propre;
}

/**
 * Lit le JSON du fil. `null` si la forme n'est pas celle attendue (tableau d'objets avec `begin`).
 * Une entrée sans date de début valide est écartée ; les autres sont gardées. Fonction PURE.
 */
export function lireIncidents(brut: unknown): IncidentGoogle[] | null {
  if (!Array.isArray(brut)) return null;
  const sortie: IncidentGoogle[] = [];
  for (const e of brut) {
    if (typeof e !== "object" || e === null || Array.isArray(e)) continue;
    const o = e as Record<string, unknown>;
    const d = ms(o["begin"]);
    if (d === null) continue;
    const f = ms(o["end"]);
    sortie.push({
      debut: new Date(d).toISOString(),
      fin: f === null || f < d ? null : new Date(f).toISOString(),
      libelle: libelleDe(o),
    });
  }
  // Un tableau non vide dont AUCUNE entrée n'a la forme attendue = format inconnu.
  if (brut.length > 0 && sortie.length === 0) return null;
  return sortie.sort((a, b) => b.debut.localeCompare(a.debut)).slice(0, INCIDENTS_MAX);
}

function t(v: Date | string): number {
  return typeof v === "string" ? Date.parse(v) : v.getTime();
}

/**
 * Vrai si [debut, fin] chevauche un incident (bornes incluses). Un incident sans fin court jusqu'à
 * `maintenant`. Date illisible : faux. Fonction PURE.
 */
export function estPerturbe(
  debut: Date | string,
  fin: Date | string,
  incidents: ReadonlyArray<IncidentGoogle> = [],
  maintenant: Date = new Date(),
): boolean {
  const a = t(debut);
  const b = t(fin);
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  return incidents.some((i) => {
    const d = Date.parse(i.debut);
    const f = i.fin === null ? maintenant.getTime() : Date.parse(i.fin);
    if (Number.isNaN(d) || Number.isNaN(f)) return false;
    return d <= Math.max(a, b) && f >= Math.min(a, b);
  });
}

/** Relit le document STOCKÉ (`debut`, `fin`, `libelle`), de forme différente du fil public. PURE. */
function relireStockes(v: unknown): IncidentGoogle[] {
  if (!Array.isArray(v)) return [];
  return v.flatMap((e: unknown) => {
    if (typeof e !== "object" || e === null) return [];
    const { debut, fin, libelle } = e as Record<string, unknown>;
    if (ms(debut) === null || typeof libelle !== "string") return [];
    return [{ debut: debut as string, fin: ms(fin) === null ? null : (fin as string), libelle }];
  });
}

/** Incidents stockés ; liste vide si la clé est absente, mal formée ou illisible (jamais d'exception). */
export async function lireIncidentsStockes(
  db: Partial<Pick<PrismaClient, "contentGenConfig">>,
): Promise<IncidentGoogle[] | null> {
  if (!db.contentGenConfig) return [];
  try {
    const l = await db.contentGenConfig.findUnique({
      where: { key: CLE_INCIDENTS_GOOGLE },
      select: { value: true },
    });
    const v = l?.value as { incidents?: unknown } | null | undefined;
    return relireStockes(v?.incidents);
  } catch {
    return null;
  }
}

export type IssueVeilleGoogle =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly incidents: number };

export interface DepsVeilleGoogle {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly fetcher?: Fetcher;
  readonly maintenant?: () => Date;
}

export async function tacheVeilleGoogle(deps: DepsVeilleGoogle): Promise<IssueVeilleGoogle> {
  const env = deps.env ?? process.env;
  if (!veilleGoogleActive(env)) return { issue: "saute", motif: "eteint" };
  if (env["DATABASE_URL"]?.includes("stub.invalid")) return { issue: "saute", motif: "build_stub" };
  const r = await requeteBornee(deps.fetcher ?? fetch, URL_INCIDENTS_GOOGLE);
  if (!r.ok) return { issue: "saute", motif: `reseau_${r.motif}` };
  if (!r.res.ok) return { issue: "saute", motif: "reponse_non_ok" };
  let brut: unknown;
  try {
    brut = JSON.parse(await texteBorne(r.res, 5_000_000));
  } catch {
    return { issue: "saute", motif: "json_illisible" };
  }
  const incidents = lireIncidents(brut);
  if (incidents === null) return { issue: "saute", motif: "format_inconnu" };
  try {
    const valeur = {
      releveLe: (deps.maintenant ?? (() => new Date()))().toISOString(),
      incidents,
    };
    await deps.prisma.contentGenConfig.upsert({
      where: { key: CLE_INCIDENTS_GOOGLE },
      create: { key: CLE_INCIDENTS_GOOGLE, value: valeur as never, updatedBy: "seo-veille-google" },
      update: { value: valeur as never, updatedBy: "seo-veille-google" },
    });
  } catch {
    return { issue: "saute", motif: "ecriture_impossible" };
  }
  return { issue: "fait", incidents: incidents.length };
}
