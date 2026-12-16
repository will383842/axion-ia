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
  /**
   * Vrai quand la réponse dépassait `LIGNES_MAX_PAR_TYPE` : on a gardé les jours les PLUS RÉCENTS
   * (par date) ou les plus gros (sans date), jamais les plus anciens. Les lecteurs ne comparent
   * alors que des fenêtres entièrement couvertes.
   */
  readonly tronque?: boolean;
}

export interface ValeurApparences {
  readonly calculeLe: string;
  readonly debut: string;
  readonly fin: string;
  readonly types: Readonly<Record<string, ApparencesType>>;
}

export interface DepsApparences {
  readonly prisma: Pick<PrismaClient, "contentGenConfig">;
  readonly recherche?: (p: GscSearchAnalyticsParams, d?: GscLotDeps) => Promise<GscLotResultat>;
  readonly maintenant?: () => Date;
  readonly env?: Readonly<Record<string, string | undefined>>;
}

export type IssueApparences =
  | { readonly issue: "saute"; readonly motif: string }
  | {
      readonly issue: "fait";
      readonly ok: number;
      readonly indisponibles: number;
      /** Types dont la réponse a dépassé la borne : seuls les jours les plus récents sont gardés. */
      readonly tronques: number;
    };

const n = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);

function lignes(
  r: GscLotResultat,
  parDate: boolean,
): { readonly lignes: LigneApparence[]; readonly tronque: boolean } {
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
  }
  if (out.length <= LIGNES_MAX_PAR_TYPE) return { lignes: out, tronque: false };
  // Réponse triée par date croissante : couper la fin supprimerait les jours récents. On garde
  // donc les plus récents (par date) ; sans date, l'ordre de l'API (les plus gros d'abord) est gardé.
  if (parDate) {
    out.sort((a, b) => (a.date ?? "").localeCompare(b.date ?? ""));
    return { lignes: out.slice(-LIGNES_MAX_PAR_TYPE), tronque: true };
  }
  return { lignes: out.slice(0, LIGNES_MAX_PAR_TYPE), tronque: true };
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
    if (r.etat === "ok") {
      const l = lignes(r, parDate);
      types[type] = {
        etat: "ok",
        parDate,
        lignes: l.lignes,
        ...(l.tronque ? { tronque: true } : {}),
      };
    } else {
      types[type] = { etat: "indisponible", parDate: false, lignes: [] };
    }
  }
  const valeur: ValeurApparences = {
    calculeLe: maintenant.toISOString(),
    debut,
    fin,
    types,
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
  const tronques = Object.values(types).filter((t) => t.tronque === true).length;
  return { issue: "fait", ok, indisponibles: Object.keys(types).length - ok, tronques };
}
