/**
 * Tâche `apparences-gsc` (lot 24) : relevé borné des « apparences dans les résultats »
 * (`searchAppearance`) par type de recherche, sur 90 jours, rangé dans UNE ligne de
 * `ContentGenConfig` (clé `gsc:apparences`). Aucune migration, aucune requête d'internaute.
 *
 * L'API n'accepte pas toujours `searchAppearance` combinée à d'autres dimensions : on essaie
 * date×apparence, puis, sur refus (400), l'apparence seule (`parDate: false`). Un type qui refuse
 * encore est « indisponible » pour lui seul, jamais « 0 ».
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

function lignes(r: GscLotResultat, parDate: boolean): LigneApparence[] {
  const out: LigneApparence[] = [];
  for (const l of r.rows) {
    const k = l?.keys;
    if (!Array.isArray(k) || k.some((x) => typeof x !== "string")) continue;
    const apparence = (parDate ? k[1] : k[0]) as string | undefined;
    if (!apparence) continue;
    out.push({
      date: parDate ? (k[0] as string) : null,
      apparence: apparence.slice(0, 60),
      clics: Math.round(n(l.clicks)),
      impressions: Math.round(n(l.impressions)),
    });
    if (out.length >= LIGNES_MAX_PAR_TYPE) break;
  }
  return out;
}

/** Relevé court : date × apparence, `all`, sans les jours >= `first_incomplete_date`. `null` = non disponible. */
async function releveCourt(
  recherche: NonNullable<DepsApparences["recherche"]>,
  aujourdhui: string,
): Promise<ApparencesCourt | null> {
  const fin = aujourdhui;
  const debut = ajouterJours(fin, -(JOURS_APPARENCES_COURT - 1));
  const base = { startDate: debut, endDate: fin, dataState: "all" as const, rowLimit: 5000 };
  const types: Record<string, ApparencesType> = {};
  let premier: string | undefined;
  for (const type of TYPES_RECHERCHE as ReadonlyArray<GscTypeRecherche>) {
    const r = await recherche({ ...base, type, dimensions: ["date", "searchAppearance"] });
    if (r.etat === "quota" || r.etat === "refus" || r.etat === "identifiants_absents") return null;
    if (r.etat !== "ok") {
      types[type] = { etat: "indisponible", parDate: false, lignes: [] };
      continue;
    }
    if (r.premierJourIncomplet && (!premier || r.premierJourIncomplet < premier)) {
      premier = r.premierJourIncomplet;
    }
    types[type] = { etat: "ok", parDate: true, lignes: lignes(r, true) };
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
  for (const type of TYPES_RECHERCHE as ReadonlyArray<GscTypeRecherche>) {
    let parDate = true;
    let r = await recherche({ ...base, type, dimensions: ["date", "searchAppearance"] });
    if (r.etat === "quota" || r.etat === "refus" || r.etat === "identifiants_absents") {
      return { issue: "saute", motif: r.etat };
    }
    if (r.etat !== "ok") {
      parDate = false;
      r = await recherche({ ...base, type, dimensions: ["searchAppearance"] });
      if (r.etat === "quota" || r.etat === "refus" || r.etat === "identifiants_absents") {
        return { issue: "saute", motif: r.etat };
      }
    }
    types[type] =
      r.etat === "ok"
        ? { etat: "ok", parDate, lignes: lignes(r, parDate) }
        : { etat: "indisponible", parDate: false, lignes: [] };
  }
  const court = await releveCourt(recherche, enJour(maintenant));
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
