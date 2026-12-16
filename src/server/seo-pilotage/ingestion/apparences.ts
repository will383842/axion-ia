/**
 * Tâche `apparences-gsc` (lot 24) : relevé borné des « apparences dans les résultats »
 * (`searchAppearance`) par type de recherche, sur 90 jours, rangé dans UNE ligne de
 * `ContentGenConfig` (clé `gsc:apparences`). Aucune migration, aucune requête d'internaute.
 *
 * L'API refuse `searchAppearance` combinée à une autre dimension : on liste les apparences
 * (dimension `searchAppearance` seule, période longue), puis chacune en dimension `date` avec le
 * filtre `searchAppearance equals`. Un type qui refuse est « indisponible » pour lui seul, jamais « 0 ».
 *
 * ÉTEINTE PAR DÉFAUT : sans `GSC_APPARENCES_ENABLED="true"` exact, saut avant tout appel.
 */
import type { PrismaClient } from "../../../../prisma/generated/client";

import {
  gscSearchAnalytics,
  TYPES_RECHERCHE,
  type GscLotDeps,
  type GscLotResultat,
  type GscSearchAnalyticsParams,
  type GscTypeRecherche,
} from "@/server/content-gen/seo/gsc-client";
import { ajouterJours, enJour } from "./dates";

export const CLE_APPARENCES = "gsc:apparences";
export const JOURS_APPARENCES = 90;
/** Relevé court : nombre de jours lus, en `dataState: all`. */
export const JOURS_APPARENCES_COURT = 10;
/** Borne dure par type : jamais plus de lignes que ça dans la ligne de config. */
export const LIGNES_MAX_PAR_TYPE = 2000;
/** Les données finales ont ~3 jours de retard : la fenêtre se termine à J-3. */
const RETARD_JOURS = 3;

export interface LigneApparence {
  readonly date: string | null;
  readonly apparence: string;
  readonly clics: number;
  readonly impressions: number;
}

export interface ApparencesType {
  readonly etat: "ok" | "indisponible";
  readonly parDate: boolean;
  readonly lignes: ReadonlyArray<LigneApparence>;
}

/** Relevé court (P-gsc-3) : 10 derniers jours en `dataState: all`, jours incomplets déjà écartés. */
export interface ApparencesCourt {
  readonly debut: string;
  readonly fin: string;
  /** Premier jour incomplet signalé par l'API (jours >= ce jour écartés), si fourni. */
  readonly premierJourIncomplet?: string;
  readonly types: Readonly<Record<string, ApparencesType>>;
}

export interface ValeurApparences {
  readonly calculeLe: string;
  readonly debut: string;
  readonly fin: string;
  readonly types: Readonly<Record<string, ApparencesType>>;
  /** Optionnel : absent tant que le relevé court n'a pas tourné ou a été refusé. */
  readonly court?: ApparencesCourt;
}

export interface DepsApparences {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly recherche?: (p: GscSearchAnalyticsParams, d?: GscLotDeps) => Promise<GscLotResultat>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export type IssueApparences =
  | { readonly issue: "saute"; readonly motif: string }
  | { readonly issue: "fait"; readonly ok: number; readonly indisponibles: number };

const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

type Recherche = NonNullable<DepsApparences["recherche"]>;
type Base = Pick<GscSearchAnalyticsParams, "startDate" | "endDate" | "dataState" | "rowLimit">;
const bloquant = (e: GscLotResultat["etat"]): boolean =>
  e === "quota" || e === "refus" || e === "identifiants_absents";

/** Noms d'apparences vus sur la période (dimension seule : la seule forme que l'API accepte). */
function noms(r: GscLotResultat): string[] {
  const out = new Set<string>();
  for (const l of r.rows) {
    const k = l?.keys?.[0];
    if (typeof k === "string" && k) out.add(k.slice(0, 60));
  }
  return [...out];
}

/**
 * L'API refuse `searchAppearance` avec une autre dimension : une requête par apparence, en
 * dimension `date` filtrée par `searchAppearance equals`. `bloque` = quota/refus/identifiants.
 */
async function serieParApparence(
  recherche: Recherche,
  base: Base,
  type: GscTypeRecherche,
  apparences: ReadonlyArray<string>,
): Promise<{ bloque: GscLotResultat["etat"] | null; type: ApparencesType; premier?: string }> {
  const out: LigneApparence[] = [];
  let premier: string | undefined;
  for (const apparence of apparences) {
    const r = await recherche({
      ...base,
      type,
      dimensions: ["date"],
      searchAppearanceEquals: apparence,
    });
    if (bloquant(r.etat)) return { bloque: r.etat, type: indisponible() };
    if (r.etat !== "ok") return { bloque: null, type: indisponible() };
    if (r.premierJourIncomplet && (!premier || r.premierJourIncomplet < premier)) {
      premier = r.premierJourIncomplet;
    }
    for (const l of r.rows) {
      const date = l?.keys?.[0];
      if (typeof date !== "string") continue;
      out.push({
        date,
        apparence: apparence.slice(0, 60),
        clics: Math.round(n(l.clicks)),
        impressions: Math.round(n(l.impressions)),
      });
      if (out.length >= LIGNES_MAX_PAR_TYPE) break;
    }
    if (out.length >= LIGNES_MAX_PAR_TYPE) break;
  }
  return {
    bloque: null,
    type: { etat: "ok", parDate: true, lignes: out },
    ...(premier ? { premier } : {}),
  };
}

const indisponible = (): ApparencesType => ({ etat: "indisponible", parDate: false, lignes: [] });

/** Relevé court : par apparence, `all`, sans les jours >= `first_incomplete_date`. `null` = non disponible. */
async function releveCourt(
  recherche: Recherche,
  aujourdhui: string,
  apparencesParType: Readonly<Record<string, ReadonlyArray<string>>>,
): Promise<ApparencesCourt | null> {
  const fin = aujourdhui;
  const debut = ajouterJours(fin, -(JOURS_APPARENCES_COURT - 1));
  const base: Base = { startDate: debut, endDate: fin, dataState: "all", rowLimit: 5000 };
  const types: Record<string, ApparencesType> = {};
  let premier: string | undefined;
  for (const type of TYPES_RECHERCHE as ReadonlyArray<GscTypeRecherche>) {
    const liste = apparencesParType[type];
    if (!liste) {
      types[type] = indisponible();
      continue;
    }
    const r = await serieParApparence(recherche, base, type, liste);
    if (r.bloque) return null;
    types[type] = r.type;
    if (r.premier && (!premier || r.premier < premier)) premier = r.premier;
  }
  if (premier) {
    for (const [t, v] of Object.entries(types)) {
      types[t] = { ...v, lignes: v.lignes.filter((l) => l.date !== null && l.date < premier!) };
    }
  }
  return { debut, fin, ...(premier ? { premierJourIncomplet: premier } : {}), types };
}

export async function tacheApparences(deps: DepsApparences): Promise<IssueApparences> {
  if ((deps.env ?? process.env)["GSC_APPARENCES_ENABLED"] !== "true") {
    return { issue: "saute", motif: "eteinte" };
  }
  const recherche = deps.recherche ?? gscSearchAnalytics;
  const maintenant = (deps.maintenant ?? (() => new Date()))();
  const fin = ajouterJours(enJour(maintenant), -RETARD_JOURS);
  const debut = ajouterJours(fin, -(JOURS_APPARENCES - 1));
  const base = { startDate: debut, endDate: fin, dataState: "final" as const, rowLimit: 5000 };

  const types: Record<string, ApparencesType> = {};
  const apparencesParType: Record<string, ReadonlyArray<string>> = {};
  for (const type of TYPES_RECHERCHE as ReadonlyArray<GscTypeRecherche>) {
    const liste = await recherche({ ...base, type, dimensions: ["searchAppearance"] });
    if (bloquant(liste.etat)) return { issue: "saute", motif: liste.etat };
    if (liste.etat !== "ok") {
      types[type] = indisponible();
      continue;
    }
    const apparences = noms(liste);
    apparencesParType[type] = apparences;
    const r = await serieParApparence(recherche, base, type, apparences);
    if (r.bloque) return { issue: "saute", motif: r.bloque };
    types[type] = r.type;
  }
  const court = await releveCourt(recherche, enJour(maintenant), apparencesParType);
  const valeur: ValeurApparences = {
    calculeLe: maintenant.toISOString(),
    debut,
    fin,
    types,
    ...(court ? { court } : {}),
  };
  const json = JSON.parse(JSON.stringify(valeur)) as object;
  await deps.prisma.contentGenConfig.upsert({
    where: { key: CLE_APPARENCES },
    update: { value: json },
    create: {
      key: CLE_APPARENCES,
      value: json,
      description: "Apparences dans les résultats Google par type de recherche (lot 24, 90 jours)",
    },
  });
  const ok = Object.values(types).filter((t) => t.etat === "ok").length;
  return { issue: "fait", ok, indisponibles: Object.keys(types).length - ok };
}
